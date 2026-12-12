Voltar à revisão 4582bc6 pela promoção do deployment anterior na Vercel. A UI anterior já chama payroll_simulate_funded. Manter a revogação no banco.
Se o gatilho bloquear cadastros válidos, suspender gravações de cadastro e testar em base isolada antes de executar em transação:
```sql
begin;
drop trigger validate_profile_document on public.customer_profiles;
drop function credit_private.check_profile_document();
commit;
```
A normalização dos novos documentos não recupera pontuação. Nenhuma linha histórica foi reescrita. ACL anterior de execução além do postgres em payroll_simulate_payment(uuid) era authenticated nos dois schemas e service_role em public. Não restaurar essas permissões sem substituir a rotina por uma que exija débito. Confirmar ausência de privilégios com has_function_privilege e repetir as suítes SQL. Não reverter lançamentos por edição.
