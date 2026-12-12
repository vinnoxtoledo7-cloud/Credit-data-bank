// Local PostgreSQL fixture only. No external database connection.
const {PGlite}=require('@electric-sql/pglite'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const db=new PGlite();
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 await db.exec(`create role authenticated;create role anon;create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('app.uid',true)::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('aal',current_setting('app.aal',true))$$;
 grant usage on schema auth to authenticated;
 create table payroll_companies(id uuid primary key,owner_id uuid);
 create table payroll_batches(id uuid primary key,company_id uuid,status text,created_by uuid);
 create table payroll_batch_items(batch_id uuid);
 create table payroll_approval_events(batch_id uuid);
 create table payroll_payment_simulations(batch_id uuid);
 create table admin_members(user_id uuid);
 insert into admin_members values('${id(2)}');
 create table customer_profiles(id uuid,owner_id uuid);
 create policy fixture on customer_profiles for select to authenticated using(true);
 grant select on customer_profiles,payroll_batches to authenticated;
 ${['payroll_employees','credit_accounts','credit_account_ledger','credit_beneficiaries','credit_client_transfers'].map(t=>'create table '+t+'(id uuid);').join('')}
 insert into payroll_companies values('${id(1)}','${id(2)}');
 insert into customer_profiles values('${id(10)}','${id(2)}'),('${id(11)}','${id(3)}');
 insert into payroll_batches values ${['draft','pending_finance','pending_authorized','approved','draft'].map((s,i)=>"('"+id(i+4)+"','"+id(1)+"','"+s+"','"+id(2)+"')").join(',')};
 insert into payroll_payment_simulations values('${id(8)}');`);
 await db.exec(`do $$ declare t text;begin for t in select tablename from pg_tables where schemaname='public' loop execute format('alter table %I enable row level security',t);end loop;end $$;
 create policy fixture_batch on payroll_batches for select to authenticated using(true);`);
 await db.exec("create schema credit_private; grant usage on schema credit_private to authenticated;");
 await db.exec('begin;'+fs.readFileSync('supabase/migrations/20261212193232_stage1_cancellation_audit.sql','utf8')+'commit;');

 const cancel=i=>db.exec("select payroll_cancel('"+id(i)+"')");
 const count=async(table,client=db)=>Number((await client.query('select count(*) n from '+table)).rows[0].n);
 await db.exec("set role authenticated;set app.uid='"+id(3)+"';set app.aal='aal1'");
 await assert.rejects(cancel(4),/Acesso negado/);
 assert.equal(await count('customer_profiles'),2);
 await db.exec("set app.uid='"+id(2)+"'");

 await assert.rejects(cancel(4),/Acesso negado/);
 await db.exec("set app.aal='aal2';set app.uid='"+id(2)+"'");
 assert.equal(await count('customer_profiles'),2);
 for(const i of [4,5,6,4])await cancel(i);
 for(const i of [7,8])await assert.rejects(cancel(i),/Lote encerrado/);
 assert.equal(await count('payroll_cancellations'),3);
 await assert.rejects(db.exec('delete from payroll_cancellations'),/permission denied/);
 await db.exec('reset role');
 for(const t of ['payroll_batch_items','payroll_approval_events','payroll_payment_simulations'])
 await assert.rejects(db.exec("insert into "+t+" values('"+id(4)+"')"),/Folha cancelada/);
 await assert.rejects(db.exec("update payroll_batches set status='approved' where id='"+id(5)+"'"),/Folha cancelada/);
 assert.equal(await count('credit_private.stage1_audit'),3);
 const dump=await db.dumpDataDir('gzip');
 await db.close();
 const restored=new PGlite({loadDataDir:dump});
 assert.equal(await count('credit_private.stage1_audit',restored),3);
 assert.equal(await count('payroll_cancellations',restored),3);
 await restored.close();
 console.log('OK: cancelamento, bloqueios, auditoria, políticas e restauração local');
})().catch(e=>{console.error(e.message);process.exitCode=1});
