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
insert into public.payroll_batches(id,company_id,competence,payment_timing,scheduled_date,created_by) values('61000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000001','2026-10','scheduled',(now() at time zone 'America/Sao_Paulo')::date,'11000000-0000-4000-8000-000000000001');
insert into public.payroll_batch_items(batch_id,employee_id,net_amount) values('61000000-0000-4000-8000-000000000001','51000000-0000-4000-8000-000000000001',100);
set local role authenticated;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.expect_error('select public.payroll_approve(null)','Autenticação obrigatória');
select pg_temp.expect_error('select public.payroll_assign_approver(null,null,null)','Autenticação obrigatória');
select pg_temp.expect_error('select public.payroll_submit(null)','Autenticação obrigatória');
select pg_temp.expect_error('select public.payroll_simulate_funded(null,null)','Autenticação obrigatória');
select pg_temp.expect_error('select public.credit_demo_entry(null,null,null,null)','Autenticação obrigatória');
select pg_temp.expect_error('select public.credit_demo_transfer(null,null,null,null)','Autenticação obrigatória');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000001',true);
select public.credit_demo_entry('21000000-0000-4000-8000-000000000001','demo_credit',250,'QA credit');
select public.credit_demo_transfer('21000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000002',25,'QA transfer');
select pg_temp.expect_error($q$select public.credit_demo_entry('21000000-0000-4000-8000-000000000001',null,1,'QA bad')$q$,'Valor ou tipo inválido');
select pg_temp.expect_error($q$select public.credit_demo_entry('21000000-0000-4000-8000-000000000001','demo_debit',226,'QA bad')$q$,'Saldo fictício insuficiente');
select pg_temp.expect_error($q$select public.credit_demo_transfer('21000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000002','NaN','QA bad')$q$,'Valor inválido');
select public.payroll_assign_approver('41000000-0000-4000-8000-000000000001','qa-finance@example.invalid','finance');
select public.payroll_assign_approver('41000000-0000-4000-8000-000000000001','qa-finance@example.invalid','authorized');
select public.payroll_assign_approver('41000000-0000-4000-8000-000000000001','qa-authorizer@example.invalid','authorized');
select pg_temp.expect_error($q$select public.payroll_assign_approver('41000000-0000-4000-8000-000000000001','qa-finance@example.invalid',null)$q$,'Perfil inválido');
select public.payroll_submit('61000000-0000-4000-8000-000000000001');
select pg_temp.expect_error($q$select public.payroll_simulate_funded('61000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000001')$q$,'Dupla aprovação obrigatória');
select pg_temp.expect_error($q$select public.payroll_approve('61000000-0000-4000-8000-000000000001')$q$,'Criador não pode aprovar a própria folha');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000002',true);
select pg_temp.expect_error($q$select public.credit_demo_entry('21000000-0000-4000-8000-000000000001','demo_credit',1,'QA foreign')$q$,'Conta não autorizada');
select pg_temp.expect_error($q$select public.payroll_assign_approver('41000000-0000-4000-8000-000000000001','qa-finance@example.invalid','finance')$q$,'Apenas responsável');
select public.payroll_approve('61000000-0000-4000-8000-000000000001');
select pg_temp.expect_error($q$select public.payroll_approve('61000000-0000-4000-8000-000000000001')$q$,'Aprovações exigem pessoas diferentes');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000003',true);
select public.payroll_approve('61000000-0000-4000-8000-000000000001');
select pg_temp.expect_error($q$select public.payroll_simulate_funded('61000000-0000-4000-8000-000000000001','21000000-0000-4000-8000-000000000001')$q$,'Sem acesso ao lote');
select set_config('request.jwt.claim.sub','11000000-0000-4000-8000-000000000001',true);
do $$
declare b uuid:='61000000-0000-4000-8000-000000000001';a uuid:='21000000-0000-4000-8000-000000000001'; v jsonb;
begin
 v:=public.credit_payroll_plan('reserve',b,a);
 if v->>'state' is distinct from 'reserved' or public.credit_payroll_plan('reserve',b,a) is distinct from v then raise exception 'replay';end if;
 select x into v from jsonb_array_elements(public.credit_payroll_plan('balances')) x where x->>'account_id'=a::text;
 if (v->>'available')::numeric is distinct from 125 or (v->>'pending')::numeric<>100 or (v->>'reserved')::numeric<>100 then raise exception 'balance';end if;
 begin perform public.credit_demo_entry(a,'demo_debit',126,'QA bloqueio');raise exception 'not blocked';exception when others then if sqlerrm not like 'Saldo disponível%' then raise;end if;end;
 begin perform public.payroll_simulate_funded(b,a);raise exception 'manual';exception when others then if sqlerrm not like 'Lote com reserva%' then raise;end if;end;
 begin perform credit_private.run_payroll();raise exception 'worker permission';exception when insufficient_privilege then null;end;
end $$;
reset role;
savepoint reserved;
set local role authenticated;
select public.credit_payroll_plan('cancel','61000000-0000-4000-8000-000000000001');
reset role;
do $$begin
 if credit_private.run_payroll()<>0 then raise exception 'cancel';end if;
end $$;
rollback to reserved;
insert into credit_private.account_rules values('21000000-0000-4000-8000-000000000001',true,null);
do $$begin
 if credit_private.run_payroll()<>0 then raise exception 'frozen';end if;
 if not exists(select from credit_private.payroll_orders where state='failed' and batch_id='61000000-0000-4000-8000-000000000001') then raise exception 'failure tracking';end if;
end $$;
rollback to reserved;
do $$begin
 if credit_private.run_payroll()<>1 then raise exception 'execution';end if;
 if credit_private.run_payroll()<>0 then raise exception 'duplicate';end if;
 if (select sum(amount) from credit_account_ledger where account_id='21000000-0000-4000-8000-000000000001')<>125 then raise exception 'debit';end if;
 if exists(select operation_id from credit_private.journal group by operation_id having count(*)<>2 or sum(signed_amount)<>0) then raise exception 'journal';end if;
end $$;
rollback;
select 'PASS reservas' result;
