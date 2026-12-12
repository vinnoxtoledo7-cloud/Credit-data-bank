-- Homologação. Aplicar uma vez após revisão de políticas, funções definer e backup.
set local lock_timeout='3s';
create schema if not exists credit_private;
create table public.payroll_cancellations(
 batch_id uuid primary key references public.payroll_batches(id),
 actor_id uuid not null, cancelled_at timestamptz not null default clock_timestamp(),
 previous_status text not null check(previous_status in ('draft','pending_finance','pending_authorized'))
);
alter table public.payroll_cancellations enable row level security;
revoke all on public.payroll_cancellations from public,anon,authenticated;
grant select on public.payroll_cancellations to authenticated;
create policy visible_batch on public.payroll_cancellations for select to authenticated
 using(exists(select 1 from public.payroll_batches b where b.id=payroll_cancellations.batch_id));
-- Applies to direct authenticated queries. Audit every security definer RPC separately.
create function credit_private.stage1_session_ok() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (coalesce(auth.jwt()->>'aal'='aal2',false)
 or not exists(select 1 from public.admin_members where user_id=auth.uid()))
$$;
revoke all on function credit_private.stage1_session_ok() from public,anon;
grant execute on function credit_private.stage1_session_ok() to authenticated;
create function credit_private.payroll_cancel(p_batch uuid) returns void
language plpgsql security definer set search_path='' as $$
declare b public.payroll_batches%rowtype; actor uuid:=auth.uid();
begin
 select * into b from public.payroll_batches where id=p_batch for update;
 if not found or not credit_private.stage1_session_ok() or actor is null or actor is distinct from b.created_by
 or not exists(select 1 from public.payroll_companies c where c.id=b.company_id and c.owner_id=actor)
 then raise exception 'Acesso negado'; end if;
 if exists(select 1 from public.payroll_cancellations where batch_id=p_batch) then return;end if;
 if b.status::text not in ('draft','pending_finance','pending_authorized') or b.status is null
 or exists(select 1 from public.payroll_payment_simulations where batch_id=p_batch)
 then raise exception 'Lote encerrado';end if;
 insert into public.payroll_cancellations(batch_id,actor_id,previous_status) values(p_batch,actor,b.status::text);
end $$;
revoke all on function credit_private.payroll_cancel(uuid) from public,anon;
grant execute on function credit_private.payroll_cancel(uuid) to authenticated;
create function public.payroll_cancel(p_batch uuid) returns void language sql security invoker set search_path='' as 'select credit_private.payroll_cancel(p_batch)';
revoke all on function public.payroll_cancel(uuid) from public,anon;
grant execute on function public.payroll_cancel(uuid) to authenticated;
create function credit_private.guard_cancelled() returns trigger language plpgsql security definer set search_path='' as $$
declare ids uuid[]; k uuid;
begin
 if tg_table_name='payroll_batches' then ids:=array[old.id];
 elsif tg_op='INSERT' then ids:=array[new.batch_id];
 elsif tg_op='DELETE' then ids:=array[old.batch_id];
 else ids:=array[old.batch_id,new.batch_id];end if;
 for k in select id from public.payroll_batches where id=any(ids) order by id for update loop
   if exists(select 1 from public.payroll_cancellations where batch_id=k)
   then raise exception 'Folha cancelada';end if;
 end loop;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
revoke all on function credit_private.guard_cancelled() from public,anon,authenticated;
create trigger cancelled_batch before update or delete on public.payroll_batches for each row execute function credit_private.guard_cancelled();
create trigger cancelled_item before insert or update or delete on public.payroll_batch_items for each row execute function credit_private.guard_cancelled();
create trigger cancelled_approval before insert or update or delete on public.payroll_approval_events for each row execute function credit_private.guard_cancelled();
create trigger cancelled_simulation before insert or update or delete on public.payroll_payment_simulations for each row execute function credit_private.guard_cancelled();

create table credit_private.stage1_audit(
 event_id bigint generated always as identity primary key,
 occurred_at timestamptz not null default clock_timestamp(), actor uuid,
 entity text not null, operation text not null, record_id text, batch_id text, previous_status text,next_status text
);
revoke all on credit_private.stage1_audit from public,anon,authenticated;
create function credit_private.stage1_log() returns trigger language plpgsql security definer set search_path='' as $$
declare before_row jsonb:=to_jsonb(old); after_row jsonb:=to_jsonb(new); item jsonb:=coalesce(after_row,before_row);
begin
 insert into credit_private.stage1_audit(actor,entity,operation,record_id,batch_id,previous_status,next_status)
 values(auth.uid(),tg_table_name,tg_op,item->>'id',item->>'batch_id',coalesce(before_row->>'status',item->>'previous_status'),
 case when tg_table_name='payroll_cancellations' then 'cancelled' else after_row->>'status' end);
 return null;
end $$;
revoke all on function credit_private.stage1_log() from public,anon,authenticated;
do $$
declare t text;
begin
 foreach t in array array['payroll_cancellations','payroll_batches','payroll_batch_items','payroll_approval_events','payroll_payment_simulations','payroll_employees','credit_accounts','credit_account_ledger','credit_beneficiaries','credit_client_transfers','customer_profiles','admin_members']
 loop
 execute format('create trigger stage1_log after insert or update or delete on public.%I for each row execute function credit_private.stage1_log()',t);
 end loop;
end $$;

