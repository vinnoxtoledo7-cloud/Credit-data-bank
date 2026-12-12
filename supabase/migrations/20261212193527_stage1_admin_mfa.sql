-- Restrict only admin privileges. Sign-in, own profile and TOTP enrollment remain available.
set local lock_timeout='3s';
alter policy admin_profiles_read_v09 on public.customer_profiles using (
 (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.admin_members where user_id=auth.uid()));
alter policy admin_profiles_review_v09 on public.customer_profiles using (
 (select auth.jwt()->>'aal')='aal2' and status='submitted' and exists(select 1 from public.admin_members where user_id=auth.uid()))
 with check ((select auth.jwt()->>'aal')='aal2' and status in ('approved','rejected') and exists(select 1 from public.admin_members where user_id=auth.uid()));
alter policy payroll_companies_insert on public.payroll_companies with check (
 (select auth.jwt()->>'aal')='aal2' and owner_id=auth.uid() and exists(select 1 from public.admin_members where user_id=auth.uid()));
do $stage$
declare def text:=pg_get_functiondef('credit_private.reconciliation_report()'::regprocedure);
 marker text:='raise exception ''Acesso administrativo obrigatório''; end if;';
begin
 if position(marker in def)=0 or position('stage1_session_ok' in def)>0 then raise exception 'Revisar versão da conciliação';end if;
 execute replace(def,marker,marker||' if not credit_private.stage1_session_ok() then raise exception ''Segundo fator obrigatório'';end if;');
end $stage$;
