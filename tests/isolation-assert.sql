begin;
set local search_path=credit_qa_reservas;
do $$declare u uuid:='aa000000-0000-4000-a000-000000000001';a uuid:='bb000000-0000-4000-a000-000000000001'; t uuid; own uuid; w numeric;
begin
 select id into strict t from credit_client_transfers;
 select id into strict own from credit_demo_transfers;
 if (select count(distinct pid) from evidence where k in ('recipient','outsider','debit1','debit2'))<>4
 or (select max(started)>=min(ended) from evidence where k in ('recipient','outsider','debit1','debit2')) then raise exception 'sessions';end if;
 if (select count(distinct result) from evidence where k like 'seed%')<>1 or (select count(*) from demo_entry_requests)<>1 then raise exception 'entry replay';end if;
 if (select count(*) from evidence where result->>'error'='Saldo fictício insuficiente' and k like 'debit%')<>1 then raise exception 'overdraft';end if;
 if (select count(*) from evidence where k like 'retry%' and result->>'id'=t::text and result->>'replayed'='true')<>2 then raise exception 'retries';end if;
 if (select count(*) from evidence where k like 'own%' and result #>> '{}' = own::text)<>2 then raise exception 'own replay';end if;
 if (select count(*) from payroll_payment_simulations)<>1 or (select count(*) from payroll_orders where state='completed')<>1
 or (select sum(amount) from credit_account_ledger where account_id=a)<>25 then raise exception 'payroll';end if;
 if (select count(*) from evidence where k like 'pay%' and result in ('1'::jsonb,'0'::jsonb))<>2 then raise exception 'worker';end if;
 if (select count(*) from credit_account_ledger where account_id=a and amount=100)<>1 then raise exception 'seed';end if;
 perform set_config('request.jwt.claim.sub',u::text,true);
 set local role authenticated;
 if (select sum(amount) from credit_account_ledger where account_id=a and demo_transfer_id is null and description not like 'Folha agendada simulada%')<>40 then raise exception 'sender';end if;
 if not (client_transfer('bb000000-0000-4000-a000-000000000001','ff000000-0000-4000-a000-000000000001',59,'Transfer test','ee000000-0000-4000-a000-000000000002') ? 'error') or not (client_transfer('bb000000-0000-4000-a000-000000000001','ff000000-0000-4000-a000-000000000001',41,'Transfer test','ee000000-0000-4000-a000-000000000007') ? 'error') then raise exception 'changed or overdraft';end if;
 if not (beneficiary_save(gen_random_uuid(),'QA missing') ? 'error') then raise exception 'invalid account';end if;
 foreach w in array array[0,-1,0.001,1000001] loop
 if not (client_transfer('bb000000-0000-4000-a000-000000000001','ff000000-0000-4000-a000-000000000001',w,'Transfer test','ee000000-0000-4000-a000-000000000008') ? 'error') then raise exception 'amount';end if;end loop;
 if transfer_receipt(t)->>'reconciled' is distinct from 'true' or transfer_receipt(own)->>'reconciled' is distinct from 'true' then raise exception 'receipts';end if;
 begin perform demo_transfer_idempotent('bb000000-0000-4000-a000-000000000001','bb000000-0000-4000-a000-000000000003',9,'Own test','ee000000-0000-4000-a000-000000000004');raise exception 'mismatch';exception when others then if sqlerrm not like '%outros dados%' then raise;end if;end;
 perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000002',true);
 if transfer_receipt(t)->>'reconciled' is distinct from 'true' then raise exception 'recipient';end if;
 perform set_config('request.jwt.claim.sub','aa000000-0000-4000-a000-000000000003',true);
 if exists(select from credit_account_ledger) or not (client_transfer('bb000000-0000-4000-a000-000000000001','ff000000-0000-4000-a000-000000000001',60,'Transfer test','ee000000-0000-4000-a000-000000000009') ? 'error') then raise exception 'outsider';end if;
 begin perform transfer_receipt(t);raise exception 'visible';exception when others then if sqlerrm<>'Operação não autorizada' then raise;end if;end;
end $$;
rollback;
select 'PASS isolated roles and payroll' result;
