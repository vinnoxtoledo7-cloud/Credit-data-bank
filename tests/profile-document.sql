begin;
create temporary table profiles_test(account_type text,document_number text);
create trigger doc before insert or update on profiles_test for each row execute function credit_private.check_profile_document();
insert into profiles_test values ('PF','529.982.247-25'),('PJ','04.252.011/0001-10'),('PJ','12.ABC.345/01DE-35'),('PF',null);
do $$declare d text;begin
 foreach d in array array['00000000000','52998224726','X','12ABC34501DE36','04252011000111'] loop
  begin
   insert into profiles_test values(case when length(d)=14 then 'PJ' else 'PF' end,d);
   raise exception 'invalid accepted';
  exception when invalid_parameter_value then null;end;
 end loop;
 if not exists(select from profiles_test where document_number='12ABC34501DE35') then raise exception 'normalization';end if;
end $$;
rollback;
select 'PASS documents' result;
