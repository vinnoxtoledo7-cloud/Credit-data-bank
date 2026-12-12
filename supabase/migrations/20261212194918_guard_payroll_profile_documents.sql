-- Preserve historical simulations and function bodies. Only funded execution remains available.
revoke execute on function public.payroll_simulate_payment(uuid),
 credit_private.payroll_simulate_payment(uuid) from public, anon, authenticated, service_role;

create function credit_private.check_profile_document() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
 d text := upper(regexp_replace(new.document_number,'[./ -]','','g'));
 i int; j int; total int; digit int;
begin
 if tg_op='UPDATE' and new.document_number is not distinct from old.document_number
    and new.account_type is not distinct from old.account_type then return new; end if;
 if d is null then return new; end if;
 if not ((new.account_type='PF' and d ~ '^[0-9]{11}$') or
         (new.account_type='PJ' and d ~ '^[A-Z0-9]{12}[0-9]{2}$'))
    or d=repeat(left(d,1),length(d)) then raise exception 'Documento inválido' using errcode='22023'; end if;
 for j in length(d)-1..length(d) loop
  total:=0;
  for i in 1..j-1 loop
   total:=total+(ascii(substr(d,i,1))-48)*
    (case when new.account_type='PF' then j-i+1 else 2+mod(j-i-1,8) end);
  end loop;
  digit:=mod(11-mod(total,11),11);
  if digit=10 then digit:=0; end if;
  if digit<>substr(d,j,1)::int then raise exception 'Documento inválido' using errcode='22023'; end if;
 end loop;
 new.document_number:=d;
 return new;
end $$;
revoke all on function credit_private.check_profile_document() from public,anon,authenticated;
create trigger validate_profile_document before insert or update of account_type,document_number
 on public.customer_profiles for each row execute function credit_private.check_profile_document();
