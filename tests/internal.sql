begin;
-- Fixtures exist only within this transaction; ROLLBACK preserves all existing data.
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002'),('10000000-0000-4000-8000-000000000003');
insert into public.credit_accounts(id,owner_id,account_type,display_name) values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','PF','TEST Sender'),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','PJ','TEST Receiver');
insert into public.credit_account_ledger(account_id,amount,description,entry_type) values('20000000-0000-4000-8000-000000000001',100,'TEST seed','demo_credit');
insert into public.admin_members(user_id) values('10000000-0000-4000-8000-000000000003');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
declare
 a uuid:='20000000-0000-4000-8000-000000000001'; b uuid:='20000000-0000-4000-8000-000000000002'; pid uuid; fav uuid; t uuid; r jsonb; back uuid;
 data jsonb:='{"address":"Rua da Simulação 111","postal":"00000000","partners":"Teste","representative":"Simulação","beneficiaries":"Teste","accepted":true,"sample":{"ambiente":"simulacao","tipo":"PJ","versao":1}}';
begin
 insert into public.customer_profiles(owner_id,account_type,legal_name,email,phone,document_number,status)
 values(auth.uid(),'PJ','QA Teste','qa@example.invalid','11000000000','04252011000110','draft') returning id into pid;
 begin perform public.credit_ops('submit',pid,data-'accepted');raise exception 'invalid submit';exception when others then if sqlerrm<>'Cadastro incompleto' then raise;end if;end;
 perform public.credit_ops('submit',pid,data);
 if (public.credit_ops('history',pid)#>>'{details,partners}') is distinct from 'Teste' then raise exception 'missing details';end if;
 begin perform public.credit_ops('overview');raise exception 'admin allowed';exception when others then if sqlerrm<>'Acesso negado' then raise;end if;end;
 fav:=(public.credit_beneficiary_save(b,'QA Receiver')->>'id')::uuid;
 t:=(public.credit_client_transfer(a,fav,25,'QA test',gen_random_uuid())->>'id')::uuid;
 perform public.credit_ops('devices');
 r:=public.credit_ops('statement',null,'{"party":"Receiver"}');
 if r->>'closing' is distinct from '75.00' or jsonb_array_length(r->'rows') is distinct from 1 then raise exception 'report %',r;end if;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
 begin perform public.credit_ops('history',pid);raise exception 'cross user';exception when others then if sqlerrm<>'Acesso negado' then raise;end if;end;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 begin perform public.credit_ops('overview');raise exception 'admin weak';exception when others then if sqlerrm<>'Acesso negado' then raise;end if;end;
 perform set_config('request.jwt.claims','{"aal":"aal2","sub":"10000000-0000-4000-8000-000000000003"}',true);
 perform public.credit_ops('overview');
 perform public.credit_ops('assign','10000000-0000-4000-8000-000000000002','{"role":"auditor","reason":"QA auditor"}');
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
 perform set_config('request.jwt.claims','{"aal":"aal2","sub":"10000000-0000-4000-8000-000000000002"}',true);
 if public.credit_ops('desk')->>'role' is distinct from 'auditor' then raise exception 'role';end if;
 begin perform public.credit_ops('overview');raise exception 'auditor wrongly elevated';exception when others then if sqlerrm<>'Acesso negado' then raise;end if;end;
 perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
 perform set_config('request.jwt.claims','{"aal":"aal2","sub":"10000000-0000-4000-8000-000000000003"}',true);
 perform public.credit_ops('assign','10000000-0000-4000-8000-000000000002','{"role":"remove","reason":"QA remover"}');
 perform public.credit_ops('review',pid,'{"decision":"correction","reason":"Revisar dados"}');
 perform public.credit_ops('rules',b,'{"reason":"QA lock","frozen":true,"ceiling":50}');
 begin perform public.credit_ops('reverse',t,'{"reason":"QA estorno"}');raise exception 'frozen allowed';exception when others then if sqlerrm<>'Conta simulada suspensa' then raise;end if;end;
 perform public.credit_ops('rules',b,'{"reason":"QA limit","frozen":false,"ceiling":20}');
 begin perform public.credit_ops('reverse',t,'{"reason":"QA estorno"}');raise exception 'limit allowed';exception when others then if sqlerrm<>'Limite por débito excedido' then raise;end if;end;
 perform public.credit_ops('rules',b,'{"reason":"QA release","frozen":false,"ceiling":25}');
 back:=(public.credit_ops('reverse',t,'{"reason":"QA estorno"}')->>'id')::uuid;
 r:=public.credit_ops('reverse',t,'{"reason":"QA estorno"}');
 if back is null or (r->>'id')::uuid is distinct from back or r->>'replayed' is distinct from 'true' then raise exception 'replay';end if;
end $$;
reset role;
do $$begin
 if (select sum(amount) from public.credit_account_ledger where account_id='20000000-0000-4000-8000-000000000001')<>100 or (select count(*) from public.credit_account_ledger where account_id='20000000-0000-4000-8000-000000000002')<>2 then raise exception 'balance';end if;
end $$;
rollback;
select 'PASS internal' result;
