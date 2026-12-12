-- Run once with a new, private test schema. No real row data copied.
begin;
create schema credit_qa_reservas;
revoke all on schema credit_qa_reservas from public,anon,authenticated;
do $setup$
declare t text; f record;
begin
 foreach t in array array['credit_accounts','credit_account_ledger','credit_client_transfers','credit_demo_transfers','credit_beneficiaries','credit_audit_events','payroll_companies','payroll_batches','payroll_approval_events','payroll_payment_simulations','payroll_cancellations'] loop
  execute format('create table credit_qa_reservas.%I (like public.%I including defaults including indexes including constraints including identity)',t,t);
 end loop;
 foreach t in array array['demo_entry_requests','account_rules','payroll_orders','payroll_snapshots'] loop
  execute format('create table credit_qa_reservas.%I (like credit_private.%I including defaults including indexes including constraints including identity)',t,t);
 end loop;
 for f in select pg_get_functiondef(p.oid) def from pg_proc p where p.pronamespace='credit_private'::regnamespace
  and p.proname in ('credit_demo_entry','credit_demo_entry_idempotent','credit_demo_transfer','demo_transfer_idempotent','client_transfer','beneficiary_save','transfer_receipt','available_guard','guard_entry','run_payroll','payroll_simulate_funded','one_payroll_path') loop
  execute replace(replace(f.def,'public.','credit_qa_reservas.'),'credit_private.','credit_qa_reservas.');
 end loop;
end $setup$;
set local search_path=credit_qa_reservas;
revoke all on all functions in schema credit_qa_reservas from public,authenticated,anon;
revoke all on all tables in schema credit_qa_reservas from public,authenticated,anon;
create trigger guard_entry before insert on credit_account_ledger for each row execute function guard_entry();
create trigger protect_available before insert on credit_account_ledger for each row execute function available_guard();
create trigger protect_reserved before insert on payroll_payment_simulations for each row execute function one_payroll_path();
insert into credit_accounts(id,owner_id,account_type,display_name) values
 ('bb000000-0000-4000-a000-000000000001','aa000000-0000-4000-a000-000000000001','PF','QA sender'),
 ('bb000000-0000-4000-a000-000000000002','aa000000-0000-4000-a000-000000000002','PJ','QA recipient'),
 ('bb000000-0000-4000-a000-000000000003','aa000000-0000-4000-a000-000000000001','PJ','QA own');
alter table credit_account_ledger enable row level security;
alter table credit_accounts enable row level security;
create policy own_account on credit_accounts for select to authenticated using(owner_id=auth.uid());
create policy own_ledger on credit_account_ledger for select to authenticated using(exists(select from credit_accounts a where a.id=account_id and a.owner_id=auth.uid()));
grant usage on schema credit_qa_reservas to authenticated;
grant select on credit_accounts,credit_account_ledger to authenticated;
grant execute on function credit_demo_entry_idempotent(uuid,text,numeric,text,uuid),client_transfer(uuid,uuid,numeric,text,uuid),beneficiary_save(uuid,text),transfer_receipt(uuid),demo_transfer_idempotent(uuid,uuid,numeric,text,uuid),payroll_simulate_funded(uuid,uuid) to authenticated;
insert into payroll_companies(id,owner_id,name) values('cc000000-0000-4000-a000-000000000001','aa000000-0000-4000-a000-000000000001','QA company');
insert into payroll_batches(id,company_id,competence,created_by,status,payment_timing,scheduled_date) values
 ('dd000000-0000-4000-a000-000000000001','cc000000-0000-4000-a000-000000000001','2026-12','aa000000-0000-4000-a000-000000000001','approved','scheduled',(now() at time zone 'America/Sao_Paulo')::date);
insert into payroll_approval_events(batch_id,actor_id,action) values
 ('dd000000-0000-4000-a000-000000000001','aa000000-0000-4000-a000-000000000002','finance_approve'),
 ('dd000000-0000-4000-a000-000000000001','aa000000-0000-4000-a000-000000000003','authorized_approve');
insert into payroll_snapshots(batch_id,items,total) values ('dd000000-0000-4000-a000-000000000001','[{"amount":5,"method":"pix"}]',5);
commit;
select 'ready' result;
