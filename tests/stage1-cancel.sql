begin;
create function pg_temp.expect_error(q text, expected text) returns void language plpgsql as $$
begin
 begin execute q; exception when others then
 if position(expected in SQLERRM)=0 then raise exception 'Unexpected error: % (expected %)',SQLERRM,expected;end if;return;
 end;
 raise exception 'Expected failure but succeeded: %',q;
end $$;
insert into auth.users(id,email,email_confirmed_at) values
('11000000-0000-4000-8000-000000000001','qa-owner@example.invalid',now()),
('11000000-0000-4000-8000-000000000002','qa-finance@example.invalid',now()),
('11000000-0000-4000-8000-000000000003','qa-authorizer@example.invalid',now());
insert into public.credit_accounts(id,owner_id,account_type,display_name) values
('21000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000001','PF','QA source'),
('21000000-0000-4000-8000-000000000002','11000000-0000-4000-8000-000000000001','PJ','QA destination');
insert into public.payroll_companies(id,owner_id,name) values('41000000-0000-4000-8000-000000000001','11000000-0000-4000-8000-000000000001','QA payroll');
insert into public.payroll_employees(id,company_id,full_name) values('51000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000001','QA employee');
insert into public.payroll_batches(id,company_id,competence,created_by) values('61000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000001','2026-10','11000000-0000-4000-8000-000000000001');
insert into public.payroll_batch_items(batch_id,employee_id,net_amount) values('61000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001',100);
set local role authenticated;
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000002',true);
select pg_temp.expect_error('select public.payroll_cancel(''61000000-0000-4000-8000-000000000001'')','Acesso negado');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000001',true);
select public.payroll_cancel('61000000-0000-4000-8000-000000000001');
select public.payroll_cancel('61000000-0000-4000-8000-000000000001');
select pg_temp.expect_error('select public.payroll_submit(''61000000-0000-4000-8000-000000000001'')','Folha cancelada');
do $$begin if (select count(*) from public.payroll_cancellations where batch_id='61000000-0000-4000-8000-000000000001')<>1 then raise exception 'Missing cancellation';end if;end$$;
reset role;
do $$begin if (select count(*) from credit_private.stage1_audit where entity='payroll_cancellations' and batch_id='61000000-0000-4000-8000-000000000001')<>1 then raise exception 'Missing audit';end if;end$$;
rollback;
select 'PASS cancellation' result;
