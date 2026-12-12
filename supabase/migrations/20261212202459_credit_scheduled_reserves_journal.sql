set local lock_timeout='3s';
create table credit_private.payroll_orders(
 id uuid primary key default gen_random_uuid(),batch_id uuid not null references public.payroll_batches,
 account_id uuid not null references public.credit_accounts,owner_id uuid not null,
 amount numeric(18,2) not null check(amount>0 and amount<=1000000),
 due date not null, state text not null check(state in ('reserved','processing','completed','cancelled','failed')),
 created_at timestamptz not null default clock_timestamp(), finished_at timestamptz,
 simulation_id uuid unique references public.payroll_payment_simulations,
 failure_code text, unique(batch_id)
);
create index orders_due on credit_private.payroll_orders(due) where state='reserved';
create index orders_funds on credit_private.payroll_orders(account_id) where state='reserved';
alter table credit_private.payroll_orders enable row level security;
revoke all on credit_private.payroll_orders from public,anon,authenticated;
create trigger order_audit after insert or update on credit_private.payroll_orders for each row execute function credit_private.stage1_log();

-- Derive a read-only two-sided journal from immutable entries. Never book a second customer debit.
create view credit_private.journal as
select coalesce(l.client_transfer_id,l.demo_transfer_id,l.id) operation_id,l.id entry_id,
 l.account_id::text account_ref,l.amount signed_amount,l.created_at
from public.credit_account_ledger l
union all
select l.id,l.id,case when s.id is null then 'sandbox:clearing' else 'sandbox:payroll' end,-l.amount,l.created_at
from public.credit_account_ledger l left join public.payroll_payment_simulations s on s.ledger_id=l.id
where l.demo_transfer_id is null and l.client_transfer_id is null;
revoke all on credit_private.journal from public,anon,authenticated;

create function credit_private.available_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare held numeric;
begin
 if new.amount>=0 then return new;end if;
 perform 1 from public.credit_accounts where id=new.account_id for update;
 select coalesce(sum(amount),0) into held from credit_private.payroll_orders where account_id=new.account_id and state='reserved';
 if (select coalesce(sum(amount),0) from public.credit_account_ledger where account_id=new.account_id)+new.amount<held then
  raise exception 'Saldo disponível insuficiente após reservas';
 end if;
 return new;
end $$;
create trigger protect_available before insert on public.credit_account_ledger for each row execute function credit_private.available_guard();

create function credit_private.one_payroll_path() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from credit_private.payroll_orders where batch_id=new.batch_id and state='reserved') then
  raise exception 'Lote com reserva ativa. Aguarde ou cancele a reserva.';
 end if;
 return new;
end $$;
create trigger protect_reserved before insert on public.payroll_payment_simulations for each row execute function credit_private.one_payroll_path();

create function credit_private.payroll_plan(action_name text,batch_ref uuid,account_ref uuid)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();b public.payroll_batches; o credit_private.payroll_orders;
 a public.credit_accounts; total_due numeric; free numeric; today date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 if u is null or not credit_private.stage1_session_ok() then raise exception 'Sessão inválida';end if;
 if action_name='balances' then
  return coalesce((select jsonb_agg(z order by z.account_id) from (
    select c.id account_id,l.booked balance,h.held reserved,h.pending,
      case when r.frozen then 0 else l.booked-h.held end available,
      case when r.frozen then l.booked-h.held else 0 end blocked
    from public.credit_accounts c left join credit_private.account_rules r on r.account_id=c.id
    cross join lateral (select coalesce(sum(amount),0) booked from public.credit_account_ledger where account_id=c.id)l
    cross join lateral (select coalesce(sum(amount),0) held,coalesce(sum(amount) filter(where due<=today),0) pending
      from credit_private.payroll_orders where account_id=c.id and state='reserved')h
    where c.owner_id=u and c.status='sandbox')z),'[]'::jsonb);
 elsif action_name='journal' then
  if (auth.jwt()->>'aal') is distinct from 'aal2' or not exists(select from public.admin_members where user_id=u) then raise exception 'Acesso negado';end if;
  return (with pairs as (select operation_id,count(*) n,sum(signed_amount) net from credit_private.journal group by operation_id)
   select jsonb_build_object('operations',count(*),'divergences',count(*) filter(where n<>2 or net<>0),
    'failed',(select count(*) from credit_private.payroll_orders where state='failed'),
    'due',(select count(*) from credit_private.payroll_orders where state='reserved' and due<=today),
    'reserved',(select count(*) from credit_private.payroll_orders where state='reserved')) from pairs);
 end if;
 select * into b from public.payroll_batches where id=batch_ref for update;
 if b.id is null or not exists(select from public.payroll_companies where id=b.company_id and owner_id=u) then raise exception 'Sem acesso ao lote';end if;
 select * into o from credit_private.payroll_orders where batch_id=b.id;
 if action_name='status' then return coalesce(to_jsonb(o),'{}'::jsonb);end if;
 if action_name='cancel' then
  if o.state='cancelled' then return to_jsonb(o);end if;
  if o.state is distinct from 'reserved' or o.owner_id<>u then raise exception 'Sem reserva ativa';end if;
  perform 1 from public.credit_accounts where id=o.account_id for update;
  update credit_private.payroll_orders set state='cancelled',finished_at=clock_timestamp() where id=o.id returning * into o;
  return to_jsonb(o);
 end if;
 if action_name is distinct from 'reserve' then raise exception 'Ação inválida';end if;
 if o.id is not null then
  if o.account_id is distinct from account_ref or o.owner_id<>u then raise exception 'Origem divergente';end if;
  return to_jsonb(o);
 end if;
 if b.status<>'approved' or b.payment_timing<>'scheduled' or b.scheduled_date is null or b.scheduled_date<today
   or exists(select from public.payroll_cancellations where batch_id=b.id)
   or exists(select from public.payroll_payment_simulations where batch_id=b.id)
   or (select count(distinct actor_id) from public.payroll_approval_events where batch_id=b.id and actor_id<>b.created_by and action in ('finance_approve','authorized_approve'))<>2
  then raise exception 'Lote não elegível';end if;
 select total into total_due from credit_private.payroll_snapshots where batch_id=b.id;
 select * into a from public.credit_accounts where id=account_ref and owner_id=u and status='sandbox' for update;
 if a.id is null or total_due is null or exists(select from credit_private.account_rules where account_id=a.id and (frozen or ceiling<total_due)) then raise exception 'Origem ou limite indisponível';end if;
 select (select coalesce(sum(amount),0) from public.credit_account_ledger where account_id=a.id)
   -(select coalesce(sum(amount),0) from credit_private.payroll_orders where account_id=a.id and state='reserved') into free;
 if total_due>free then raise exception 'Saldo disponível insuficiente';end if;
 insert into credit_private.payroll_orders(batch_id,account_id,owner_id,amount,due,state)
 values(b.id,a.id,u,total_due,b.scheduled_date,'reserved') returning * into o;
 return to_jsonb(o);
end $$;
create function public.credit_payroll_plan(action_name text,batch_ref uuid default null,account_ref uuid default null)
 returns jsonb language sql security invoker set search_path='' as $$select credit_private.payroll_plan(action_name,batch_ref,account_ref)$$;

-- Worker has no user session and never impersonates a customer. Only explicit locked orders are eligible.
create function credit_private.run_payroll() returns integer language plpgsql security definer set search_path='' as $$
declare b public.payroll_batches; o credit_private.payroll_orders; snap credit_private.payroll_snapshots;
 entry uuid; sim uuid; pix numeric; bank numeric; processed int:=0;
begin
 for b in select p.* from public.payroll_batches p join credit_private.payroll_orders q on p.id=q.batch_id
   where q.state='reserved' and q.due<=(now() at time zone 'America/Sao_Paulo')::date
   order by q.due,q.id limit 25 for update of p skip locked loop
  select * into o from credit_private.payroll_orders where batch_id=b.id and state='reserved' for update;
  if not found then continue;end if;
  begin
   perform 1 from public.credit_accounts where id=o.account_id and owner_id=o.owner_id and status='sandbox' for update;
   if not found or b.status<>'approved' or b.payment_timing<>'scheduled' or b.scheduled_date is distinct from o.due
    or not exists(select from public.payroll_companies where id=b.company_id and owner_id=o.owner_id)
    or exists(select from public.payroll_cancellations where batch_id=b.id)
    or exists(select from public.payroll_payment_simulations where batch_id=b.id)
    or (select count(distinct actor_id) from public.payroll_approval_events where batch_id=b.id and actor_id<>b.created_by and action in ('finance_approve','authorized_approve'))<>2
    then raise exception 'Revisão obrigatória';end if;
   select * into snap from credit_private.payroll_snapshots where batch_id=b.id;
   if snap.total is distinct from o.amount then raise exception 'Divergência';end if;
   select coalesce(sum((i->>'amount')::numeric) filter(where i->>'method'='pix'),0),coalesce(sum((i->>'amount')::numeric) filter(where i->>'method'<>'pix'),0)
    into pix,bank from jsonb_array_elements(snap.items) i;
   update credit_private.payroll_orders set state='processing' where id=o.id;
   insert into public.credit_account_ledger(account_id,amount,description,entry_type)
    values(o.account_id,-o.amount,'Folha agendada simulada '||b.id,'demo_debit') returning id into entry;
   insert into public.payroll_payment_simulations(batch_id,company_id,executed_by,item_count,total_amount,pix_amount,bank_amount,funding_account_id,ledger_id,item_snapshot)
    values(b.id,b.company_id,o.owner_id,jsonb_array_length(snap.items),o.amount,pix,bank,o.account_id,entry,snap.items) returning id into sim;
   insert into public.credit_audit_events(actor_id,action,entity_id,outcome) values(o.owner_id,'payroll_simulation',sim,'success');
   update credit_private.payroll_orders set state='completed',simulation_id=sim,finished_at=clock_timestamp() where id=o.id;
   processed:=processed+1;
  exception when others then
   update credit_private.payroll_orders set state='failed',failure_code=sqlstate,finished_at=clock_timestamp() where id=o.id;
  end;
 end loop;
 return processed;
end $$;
revoke all on function credit_private.run_payroll(),credit_private.available_guard(),credit_private.one_payroll_path() from public,anon,authenticated,service_role;
revoke all on function public.credit_payroll_plan(text,uuid,uuid),credit_private.payroll_plan(text,uuid,uuid) from public,anon;
grant execute on function public.credit_payroll_plan(text,uuid,uuid),credit_private.payroll_plan(text,uuid,uuid) to authenticated;
-- Only the internal worker has permission to execute this job. No HTTP or provider access.
create extension if not exists pg_cron;
do $$begin
 if exists(select from cron.job where jobname='credit-payroll-sandbox-v1') then raise exception 'Nome de tarefa ocupado';end if;
 perform cron.schedule('credit-payroll-sandbox-v1','*/5 * * * *','select credit_private.run_payroll()');
end $$;
