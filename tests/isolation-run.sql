-- Run after isolation-setup.sql using psql. Only for a private isolated QA schema.
\set ON_ERROR_STOP on
begin;
set local search_path=credit_qa_reservas;
create table evidence(k text primary key,pid int,started timestamptz,ended timestamptz,result jsonb);
revoke all on evidence from public,authenticated,anon;
insert into credit_beneficiaries(id,owner_id,account_id,nickname,recipient_name) values ('ff000000-0000-4000-a000-000000000001','aa000000-0000-4000-a000-000000000001','bb000000-0000-4000-a000-000000000002','QA sample','QA recipient');
set local role authenticated;
select set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000001',true);
select credit_demo_entry_idempotent('bb000000-0000-4000-a000-000000000001','demo_credit',100,'QA isolated seed','ee000000-0000-4000-a000-000000000001');
commit;
begin;
select cron.schedule('credit-qa-reservas-debit1','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-debit1');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;
 set local role authenticated;perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000001',true);
 perform pg_sleep(1);
 select to_jsonb(client_transfer('bb000000-0000-4000-a000-000000000001','ff000000-0000-4000-a000-000000000001',60,'Transfer test','ee000000-0000-4000-a000-000000000002')) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('debit1',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
select cron.schedule('credit-qa-reservas-debit2','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-debit2');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;
 set local role authenticated;perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000001',true);
 perform pg_sleep(1);
 select to_jsonb(client_transfer('bb000000-0000-4000-a000-000000000001','ff000000-0000-4000-a000-000000000001',60,'Transfer test','ee000000-0000-4000-a000-000000000003')) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('debit2',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
select cron.schedule('credit-qa-reservas-recipient','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-recipient');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;
 set local role authenticated;perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000002',true);
 perform pg_sleep(1);
 select to_jsonb((select count(*) from credit_accounts)) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('recipient',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
select cron.schedule('credit-qa-reservas-outsider','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-outsider');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;
 set local role authenticated;perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000003',true);
 perform pg_sleep(1);
 select to_jsonb((select count(*) from credit_account_ledger)) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('outsider',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
commit;
select pg_sleep(15);
do $$begin if exists(select from cron.job where jobname like 'credit-qa-reservas-%') then raise exception 'QA jobs still running';end if;end $$;
begin;
select cron.schedule('credit-qa-reservas-retry1','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-retry1');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;
 set local role authenticated;perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000001',true);
 perform pg_sleep(1);
 select to_jsonb(client_transfer('bb000000-0000-4000-a000-000000000001','ff000000-0000-4000-a000-000000000001',60,'Transfer test','ee000000-0000-4000-a000-000000000002')) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('retry1',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
select cron.schedule('credit-qa-reservas-retry2','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-retry2');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;
 set local role authenticated;perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000001',true);
 perform pg_sleep(1);
 select to_jsonb(client_transfer('bb000000-0000-4000-a000-000000000001','ff000000-0000-4000-a000-000000000001',60,'Transfer test','ee000000-0000-4000-a000-000000000002')) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('retry2',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
select cron.schedule('credit-qa-reservas-own1','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-own1');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;
 set local role authenticated;perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000001',true);
 perform pg_sleep(1);
 select to_jsonb(demo_transfer_idempotent('bb000000-0000-4000-a000-000000000001','bb000000-0000-4000-a000-000000000003',10,'Own test','ee000000-0000-4000-a000-000000000004')) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('own1',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
select cron.schedule('credit-qa-reservas-own2','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-own2');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;
 set local role authenticated;perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000001',true);
 perform pg_sleep(1);
 select to_jsonb(demo_transfer_idempotent('bb000000-0000-4000-a000-000000000001','bb000000-0000-4000-a000-000000000003',10,'Own test','ee000000-0000-4000-a000-000000000004')) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('own2',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
commit;
select pg_sleep(15);
do $$begin if exists(select from cron.job where jobname like 'credit-qa-reservas-%') then raise exception 'QA jobs still running';end if;end $$;
insert into credit_qa_reservas.payroll_orders(batch_id,account_id,owner_id,amount,due,state) select id,'bb000000-0000-4000-a000-000000000001',created_by,5,scheduled_date,'reserved' from credit_qa_reservas.payroll_batches;
begin;select cron.schedule('credit-qa-reservas-pay1','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-pay1');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;

 perform pg_sleep(1);
 select to_jsonb(run_payroll()) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('pay1',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
select cron.schedule('credit-qa-reservas-pay2','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-pay2');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;

 perform pg_sleep(1);
 select to_jsonb(run_payroll()) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('pay2',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
select cron.schedule('credit-qa-reservas-manual','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-manual');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;
 set local role authenticated;perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000001',true);
 perform pg_sleep(1);
 select to_jsonb(payroll_simulate_funded('dd000000-0000-4000-a000-000000000001','bb000000-0000-4000-a000-000000000001')) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('manual',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
select cron.schedule('credit-qa-reservas-seed1','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-seed1');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;
 set local role authenticated;perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000001',true);
 perform pg_sleep(1);
 select to_jsonb(credit_demo_entry_idempotent('bb000000-0000-4000-a000-000000000001','demo_credit',100,'QA isolated seed','ee000000-0000-4000-a000-000000000001')) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('seed1',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);
select cron.schedule('credit-qa-reservas-seed2','10 seconds',$cmd$
select cron.unschedule('credit-qa-reservas-seed2');
do $block$
declare r jsonb; started timestamptz:=clock_timestamp();
begin
 begin
 set local search_path=credit_qa_reservas;
 set local role authenticated;perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000001',true);
 perform pg_sleep(1);
 select to_jsonb(credit_demo_entry_idempotent('bb000000-0000-4000-a000-000000000001','demo_credit',100,'QA isolated seed','ee000000-0000-4000-a000-000000000001')) into r;
 perform pg_sleep(0.3);
 reset role;
 exception when others then r:=jsonb_build_object('state',sqlstate,'reason',sqlerrm);
 end;
 insert into credit_qa_reservas.evidence values('seed2',pg_backend_pid(),started,clock_timestamp(),r);
end $block$;
$cmd$);commit;select count(*) from cron.job where jobname like 'credit-qa-reservas-%'
select pg_sleep(15);
do $$begin if exists(select from cron.job where jobname like 'credit-qa-reservas-%') then raise exception 'QA jobs still running';end if;end $$;

\ir isolation-assert.sql
