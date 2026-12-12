set local lock_timeout='3s';
create table credit_private.assignments(
 user_id uuid primary key references auth.users on delete cascade,
 role_name text not null check(role_name in ('analyst','finance','auditor','operator')));
revoke all on credit_private.assignments from public,anon,authenticated;
alter table credit_private.assignments enable row level security;
create table credit_private.account_rules(
 account_id uuid primary key references public.credit_accounts,
 frozen boolean not null, ceiling numeric(16,2) check(ceiling>0 and ceiling<=1000000));
create table credit_private.returns(
 original uuid primary key references public.credit_client_transfers,
 reversal uuid unique not null references public.credit_client_transfers);
create table credit_private.case_log(
 id uuid primary key default gen_random_uuid(), actor uuid not null, subject uuid not null,
 action text not null, note text not null, at_time timestamptz not null default clock_timestamp());
create index case_subject on credit_private.case_log(subject,at_time desc);
create table credit_private.profile_details(
 profile_id uuid primary key references public.customer_profiles, address text not null,
 postal text not null, representative text, partners text, beneficiaries text,
 sample jsonb not null, version text not null, accepted_at timestamptz not null default clock_timestamp());
revoke all on credit_private.account_rules, credit_private.returns, credit_private.case_log, credit_private.profile_details from public,anon,authenticated;
alter table credit_private.account_rules enable row level security;
alter table credit_private.returns enable row level security;
alter table credit_private.case_log enable row level security;
alter table credit_private.profile_details enable row level security;

create function credit_private.guard_entry() returns trigger language plpgsql security definer set search_path='' as $$
declare r credit_private.account_rules;
begin
 perform 1 from public.credit_accounts where id=new.account_id for update;
 select * into r from credit_private.account_rules where account_id=new.account_id;
 if r.frozen then raise exception 'Conta simulada suspensa'; end if;
 if -new.amount>r.ceiling then raise exception 'Limite por débito excedido'; end if;
 return new;
end $$;
revoke all on function credit_private.guard_entry() from public,anon,authenticated;
create trigger guard_entry before insert on public.credit_account_ledger for each row execute function credit_private.guard_entry();

create function credit_private.ops(op text, target uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); admin_ok boolean; staff text; t public.credit_client_transfers;
 ref uuid; amount_limit numeric; p public.customer_profiles;
 reason text:=trim(payload->>'reason'); decision text:=payload->>'decision';
begin
 if u is null or not credit_private.stage1_session_ok() then raise exception 'Acesso negado';end if;
 admin_ok:=coalesce(auth.jwt()->>'aal'='aal2',false) and exists(select from public.admin_members where user_id=u);
 if auth.jwt()->>'aal'='aal2' then select role_name into staff from credit_private.assignments where user_id=u;end if;
 if op='devices' then
  return coalesce((select jsonb_agg(z) from (select created_at,updated_at,
    s.id::text=auth.jwt()->>'session_id' as current_device,
    case when user_agent ilike '%Android%' then 'Android' when user_agent ~* 'iPhone|iPad' then 'iOS'
    when user_agent ilike '%Windows%' then 'Windows' when user_agent ilike '%Macintosh%' then 'macOS'
    when user_agent ilike '%Linux%' then 'Linux' else 'Outro dispositivo' end device
    from auth.sessions s where user_id=u and (not_after is null or not_after>now()) order by updated_at desc limit 30)z),'[]'::jsonb);
 elsif op='statement' then
  if target is not null and not exists(select from public.credit_accounts where owner_id=u and id=target) then raise exception 'Acesso negado';end if;
  return (with items as (
   select l.id,l.created_at,l.account_id,a.display_name,l.description,l.amount,
    case when tr.source_account_id=a.id then tr.destination_name else tr.source_name end party,
    coalesce(l.client_transfer_id,l.demo_transfer_id,l.id) as reference,
    (l.created_at at time zone 'America/Sao_Paulo')::date as day
   from public.credit_account_ledger l join public.credit_accounts a on l.account_id=a.id
   left join public.credit_client_transfers tr on tr.id=l.client_transfer_id
   where a.owner_id=u and (target is null or a.id=target)
    and (nullif(payload->>'end','') is null or (l.created_at at time zone 'America/Sao_Paulo')::date<=nullif(payload->>'end','')::date)
  ), period as (select * from items where nullif(payload->>'start','') is null or day>=nullif(payload->>'start','')::date),
  lines as (select * from period
    where strpos(lower(description||' '||reference::text||' '||id::text),lower(coalesce(payload->>'search','')))>0
    and strpos(lower(coalesce(party,'')),lower(coalesce(payload->>'party','')))>0
    and abs(amount)>=coalesce(nullif(payload->>'min','')::numeric,0)
    and abs(amount)<=coalesce(nullif(payload->>'max','')::numeric,abs(amount))
    and case payload->>'kind' when 'demo_credit' then amount>0 when 'demo_debit' then amount<0 else true end
    order by created_at desc,id desc limit 5001)
   select jsonb_build_object('closing',(select coalesce(sum(amount),0) from items),
    'opening',(select coalesce(sum(amount),0) from items where day<nullif(payload->>'start','')::date),
    'credit',(select coalesce(sum(amount),0) from period where amount>0),
    'debit',(select coalesce(-sum(amount),0) from period where amount<0),
    'rows',(select jsonb_agg(lines order by created_at desc,id desc) from lines)));
 elsif op='submit' then

  select * into p from public.customer_profiles where id=target and owner_id=u and status='draft' for update;
  if coalesce(length(payload->>'phone'),0)>30 or coalesce(length(payload->>'document'),0)>18 then raise exception 'Cadastro incompleto';end if;
  if p.id is not null then update public.customer_profiles set document_number=coalesce(nullif(payload->>'document',''),document_number),phone=coalesce(nullif(payload->>'phone',''),phone) where id=target returning * into p; end if;
  if p.id is null or nullif(trim(p.document_number),'') is null or nullif(trim(p.email),'') is null
   or coalesce(regexp_replace(p.phone,'[^0-9]','','g'),'') !~ '^[0-9]{10,11}$'
   or coalesce(length(trim(payload->>'address')),0) not between 8 and 200
   or coalesce(payload->>'postal','') !~ '^[0-9]{8}$'
   or payload->'accepted' is distinct from 'true'::jsonb
   or payload->'sample' is distinct from jsonb_build_object('ambiente','simulacao','tipo',p.account_type,'versao',1)
   or (p.account_type='PJ' and exists(select from unnest(array['representative','partners','beneficiaries']) k where coalesce(length(trim(payload->>k)),0) not between 3 and 500))
   then raise exception 'Cadastro incompleto';end if;
  insert into credit_private.profile_details(profile_id,address,postal,representative,partners,beneficiaries,sample,version)
   values(target,trim(payload->>'address'),payload->>'postal',case when p.account_type='PJ' then payload->>'representative' end,
   case when p.account_type='PJ' then payload->>'partners' end,case when p.account_type='PJ' then payload->>'beneficiaries' end,payload->'sample','credit-demo-1');
  update public.customer_profiles set status='submitted' where id=target;
  reason:='Aceite credit-demo-1 e envio de ficha fictícia';
 elsif op='history' then
  if not exists(select from public.customer_profiles where id=target and (owner_id=u or admin_ok)) then raise exception 'Acesso negado';end if;
  return jsonb_build_object('details',(select to_jsonb(d)-'sample' from credit_private.profile_details d where d.profile_id=target),
   'history',(select jsonb_agg(jsonb_build_object('action',action,'reason',note,'at',at_time) order by at_time desc) from credit_private.case_log where subject=target and action in ('submit','approved','rejected','correction')));
 elsif op='support' then
  target:=u;
  if coalesce(length(reason),0) not between 5 and 300 then raise exception 'Descrição obrigatória';end if;
 elsif op='desk' then
  if not admin_ok and staff is null then raise exception 'Acesso negado';end if;
  insert into credit_private.case_log(actor,subject,action,note) values(u,u,'access','Área de trabalho');
  return jsonb_build_object('role',case when admin_ok then 'admin' else staff end,
   'rows',case
    when admin_ok then (select jsonb_agg(a) from credit_private.assignments a)
    when staff='auditor' then (select jsonb_agg(z) from (select occurred_at,entity,operation,record_id from credit_private.stage1_audit order by occurred_at desc limit 100)z)
    when staff='operator' then (select jsonb_agg(z) from (select id,at_time,note from credit_private.case_log where action='support' order by at_time desc limit 100)z)
    when staff='finance' then (select jsonb_agg(z) from (select simulated_at,item_count,total_amount,id,ledger_id is not null as funded from public.payroll_payment_simulations order by simulated_at desc limit 100)z)
    when staff='analyst' then (select jsonb_agg(z) from (select id,account_type,created_at,status from public.customer_profiles where status='submitted' order by created_at limit 100)z) end);
 elsif op='risk' and staff='analyst' then
  if coalesce(length(reason),0) not between 5 and 300 or not exists(select from public.customer_profiles where id=target and status='submitted' and owner_id<>u)
   then raise exception 'Parecer inválido';end if;
 elsif not admin_ok then raise exception 'Acesso negado';
 elsif op='assign' then
  if target is null or target=u or exists(select from public.admin_members where user_id=target)
   or coalesce(length(reason),0) not between 5 and 300 or coalesce(payload->>'role','') not in ('analyst','finance','auditor','operator','remove')
   then raise exception 'Atribuição inválida';end if;
  if payload->>'role'='remove' then delete from credit_private.assignments where user_id=target;
  else insert into credit_private.assignments values(target,payload->>'role') on conflict(user_id) do update set role_name=excluded.role_name;end if;
  reason:=(payload->>'role')||' | '||reason;

 elsif op='overview' then
  insert into credit_private.case_log(actor,subject,action,note) values(u,u,'access','Painel de homologação');
  return jsonb_build_object(
   'PF',(select count(*) from public.customer_profiles where account_type='PF'),
   'PJ',(select count(*) from public.customer_profiles where account_type='PJ'),
   'Pendentes',(select count(*) from public.customer_profiles where status in ('submitted','under_review')),
   'Aprovados',(select count(*) from public.customer_profiles where status='approved'),
   'Reprovados',(select count(*) from public.customer_profiles where status='rejected'),
   'Contas suspensas',(select count(*) from credit_private.account_rules where frozen),
   'Transferências entre clientes',(select count(*) from public.credit_client_transfers),
   'Volume bruto simulado (R$)',(select coalesce(sum(amount),0) from public.credit_client_transfers),
   'Estornos',(select count(*) from credit_private.returns),
   'Folhas simuladas',(select count(*) from public.payroll_payment_simulations),
   'Folhas sem origem histórica',(select count(*) from public.payroll_payment_simulations where funding_account_id is null),
   'events',(select jsonb_agg(e) from (select * from credit_private.case_log order by at_time desc limit 50)e),
   'audit',(select jsonb_agg(e) from (select occurred_at,entity,operation,record_id from credit_private.stage1_audit order by occurred_at desc limit 50)e));
 elsif op='accounts' then
  return coalesce((select jsonb_agg(z) from (select a.id,a.display_name,a.account_type,coalesce(r.frozen,false) frozen,r.ceiling from public.credit_accounts a left join credit_private.account_rules r on r.account_id=a.id where target is null or a.id=target order by a.created_at desc limit 100)z),'[]'::jsonb);
 elsif coalesce(length(reason),0) not between 5 and 300 then raise exception 'Justificativa obrigatória';
 elsif op='review' then
  select * into p from public.customer_profiles where id=target and status='submitted' for update;
  if p.id is null or p.owner_id=u or coalesce(decision,'') not in ('approved','rejected','correction') then raise exception 'Revisão indisponível';end if;
  if decision='approved' and not exists(select from credit_private.profile_details where profile_id=target) then raise exception 'Solicite correção do cadastro';end if;
  update public.customer_profiles set status=case when decision='correction' then 'rejected' else decision end where id=target;
  if decision='correction' then
   insert into public.customer_profiles(owner_id,account_type,full_name,legal_name,email,phone)
    values(p.owner_id,p.account_type,p.full_name,p.legal_name,p.email,p.phone) returning id into ref;
  end if;
  op:=decision;
 elsif op='rules' then
  perform 1 from public.credit_accounts where id=target for update;
  if not found or exists(select from public.credit_accounts where id=target and owner_id=u) or jsonb_typeof(payload->'frozen') is distinct from 'boolean' or not (payload?'ceiling') then raise exception 'Parâmetros inválidos';end if;
  amount_limit:=(payload->>'ceiling')::numeric;
  if amount_limit<>round(amount_limit,2) then raise exception 'Centavos inválidos';end if;
  insert into credit_private.account_rules values(target,(payload->>'frozen')::boolean,amount_limit)
   on conflict(account_id) do update set frozen=excluded.frozen,ceiling=excluded.ceiling;
  reason:=reason||' | suspensão='||(payload->>'frozen')||' | limite='||coalesce(amount_limit::text,'padrão');
 elsif op='reverse' then
  select * into t from public.credit_client_transfers where id=target for update;
  if t.id is null or u in(t.sender_id,t.recipient_id) or exists(select from credit_private.returns where reversal=target) then raise exception 'Estorno indisponível';end if;
  select reversal into ref from credit_private.returns where original=target;
  if found then return jsonb_build_object('id',ref,'replayed',true);end if;
  perform 1 from public.credit_accounts where id in(t.source_account_id,t.destination_account_id) order by id for update;
  if (select count(*) from public.credit_account_ledger where client_transfer_id=target)<>2
    or not exists(select from public.credit_account_ledger where client_transfer_id=target and account_id=t.source_account_id and amount=-t.amount)
    or not exists(select from public.credit_account_ledger where client_transfer_id=target and account_id=t.destination_account_id and amount=t.amount)
    or (select coalesce(sum(amount),0) from public.credit_account_ledger where account_id=t.destination_account_id)<t.amount then raise exception 'Verifique saldo e conciliação';end if;
  insert into public.credit_client_transfers(sender_id,recipient_id,source_account_id,destination_account_id,request_id,amount,description,source_name,destination_name)
   values(t.recipient_id,t.sender_id,t.destination_account_id,t.source_account_id,gen_random_uuid(),t.amount,'Estorno simulado '||target,t.destination_name,t.source_name) returning id into ref;
  insert into public.credit_account_ledger(account_id,amount,description,entry_type,client_transfer_id) values
   (t.destination_account_id,-t.amount,'Estorno simulado '||target,'demo_debit',ref),
   (t.source_account_id,t.amount,'Estorno simulado '||target,'demo_credit',ref);
  insert into credit_private.returns values(target,ref);
 elsif op in ('incident','risk') then target:=coalesce(target,u);
 else raise exception 'Operação não disponível';end if;
 insert into credit_private.case_log(actor,subject,action,note) values(u,target,op,reason);
 return jsonb_build_object('id',coalesce(ref,target));
end $$;
create function public.credit_ops(op text,target uuid default null,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select credit_private.ops(op,target,payload)$$;
revoke all on function public.credit_ops(text,uuid,jsonb),credit_private.ops(text,uuid,jsonb) from public,anon;
grant execute on function public.credit_ops(text,uuid,jsonb),credit_private.ops(text,uuid,jsonb) to authenticated;
-- Reviews and submissions require a dossier and a logged decision. Draft edits stay available.
create policy credit_draft_only on public.customer_profiles as restrictive for update to authenticated
 using (owner_id=auth.uid() and status='draft') with check(owner_id=auth.uid() and status='draft');
create policy credit_new_draft on public.customer_profiles as restrictive for insert to authenticated
 with check(owner_id=auth.uid() and status='draft');
