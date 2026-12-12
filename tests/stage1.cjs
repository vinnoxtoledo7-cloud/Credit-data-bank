// Run from repository root with Playwright, Chromium, Python and openpyxl. No live network.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const fixture=require('node:child_process').execFileSync('python3',['-c',`
import openpyxl,sys
book=openpyxl.Workbook()
book.active.append(['full_name','employee_code','payment_method'])
book.active.append(['Funcionária Teste','001','pix'])
book.save(sys.stdout.buffer)`]);
function fake(){
 const accounts=['a','b'].map(id=>({id,owner_id:'me',account_type:'PF',display_name:'Conta '+id,status:'sandbox'}));
 const entries=Array.from({length:26},(_,i)=>({id:'item'+i,description:'registro '+i,created_at:new Date().toISOString(),amount:i?-1:50,account_id:'a'}));
 const tables={customer_profiles:[{id:'draft-pj',owner_id:'me',legal_name:'Teste',status:'draft',account_type:'PJ',phone:'11000000000'}],
 admin_members:[{user_id:'admin'}],payroll_cancellations:[],
 payroll_batches:[{id:'draft',company_id:'company',status:'draft',created_by:'me',competence:'11/2026'},{id:'batch',company_id:'company',status:'approved',competence:'12/2026'}],
 payroll_batch_items:[{batch_id:'batch',employee_id:'emp',net_amount:25}],
 payroll_employees:[{id:'emp',full_name:'Teste',company_id:'company',payment_method:'pix'}],
 payroll_payment_simulations:[{id:'sim',batch_id:'batch',item_count:1,total_amount:25,simulated_at:new Date().toISOString()}],
 credit_accounts:accounts,credit_account_ledger:entries,payroll_companies:[{id:'company',name:'Empresa'}],credit_beneficiaries:[]};
 if(location.search==='?scheduled'){
 tables.payroll_batches[1].payment_timing='scheduled';tables.payroll_batches[1].scheduled_date='2099-01-01';tables.payroll_payment_simulations=[];
 }
 const ok=data=>({data,error:null});
 return {
 auth:{getUser:async()=>ok({user:{id:window.isAdmin?'admin':'me',email:'qa@example.invalid'}}),onAuthStateChange(fn){if(location.search==='?recover')queueMicrotask(()=>fn('PASSWORD_RECOVERY'))},
 updateUser:async()=>{window.updates=(window.updates||0)+1;return window.updates===1?{error:true}:ok({})},
 signOut:async({scope})=>{window.scope=scope;return ok({})},mfa:{
 getAuthenticatorAssuranceLevel:async()=>ok({currentLevel:window.verified?'aal2':'aal1',nextLevel:window.step?'aal2':'aal1'}),
 listFactors:async()=>ok({totp:window.isAdmin&&!window.verified?[]:[{id:'test'}]}),
 enroll:async()=>ok({id:'factor',totp:{qr_code:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"></svg>',secret:'FAKE'}}),
 challengeAndVerify:async({code})=>{if(code!=='123456')throw Error();window.step=false;window.verified=true;return ok({})}
 }},
 rpc:async(name,p)=>{
 if(name==='credit_payroll_plan'){
  if(p.action_name==='balances')return window.fail?{error:true}:ok(accounts.map((a,i)=>({account_id:a.id,balance:i?10.01:45,available:i?10.01:25,reserved:i?0:20,blocked:0,pending:0})));
  if(p.action_name==='journal')return ok({operations:4,divergences:0,due:0,failed:0,reserved:1});
  if(p.action_name==='status')return ok(window.reservation||{});
  if(p.action_name==='reserve'||p.action_name==='cancel')return ok(window.reservation={account_id:'a',state:p.action_name==='reserve'?'reserved':'cancelled',amount:25});
 }
 if(name==='credit_ops'){
  if(p.op==='history')return ok({});
  if(p.op==='submit'&&p.payload.accepted&&p.payload.sample.tipo==='PJ'&&p.payload.document==='04252011000110'){tables.customer_profiles[0].status='submitted';return ok({id:p.target})}
  if(p.op==='statement')return ok({opening:2,closing:27,credit:50,debit:25,rows:[{day:'2026-12-12',amount:25,description:'Teste de relatório'}]});
  if(p.op==='desk')return ok({role:'admin',rows:[]});
  if(p.op==='overview')return ok({PF:1001,PJ:100,events:[],audit:[]});
  if(p.op==='accounts')return ok(accounts);
  if(p.op==='devices')return ok([]);
  if(p.op==='rules')return ok({id:p.target});
 }
 if(name==='payroll_cancel'){tables.payroll_cancellations.push({batch_id:p.p_batch,cancelled_at:new Date().toISOString()});return ok(null)}
 if(name==='credit_account_balances')return window.fail?{error:true}:ok([{account_id:'a',balance:'25.00'},{account_id:'b',balance:'10.01'}]);
 if(name==='credit_beneficiary_save'){tables.credit_beneficiaries.push({id:'fav',account_id:p.p_account,nickname:p.p_nickname,recipient_name:'Teste',owner_id:'me'});return ok({id:'fav'})}
 throw Error(name);
 },
 from(table){
 let rows=tables[table]||[];
 return {maybeSingle(){return ok(rows[0])},select(){return this},order(){return this},limit(){return this},eq(k,v){rows=rows.filter(r=>r[k]===v);return this},in(){return this},gte(k,v){rows=rows.filter(r=>r[k]>=v);return this},lte(k,v){rows=rows.filter(r=>r[k]<=v);return this},or(s){const n=Number(s.split('.gte.')[1]);rows=rows.filter(r=>Math.abs(r.amount)>=n);return this},range(a,b){rows=rows.slice(a,b+1);return this},then(resolve){resolve(ok(rows))}};
 }};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const p=await browser.newPage(),errors=[];
 p.setDefaultTimeout(3000);
 p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
 await p.route('**/*',route=>{
 const url=new URL(route.request().url());
 if(url.hostname==='esm.sh')return route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:'export const createClient='+fake.toString()});
 const file=url.pathname.slice(1);
 if(url.hostname!=='test.local'||!/^([\w-]+\/)*[\w-]+\.(html|css|js)$/.test(file)||!fs.existsSync(file))return route.abort();
 return route.fulfill({path:file});
 });
 const go=f=>p.goto('https://test.local/'+f+'.html');
 const has=async(sel,str)=>p.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[sel,str]);
 const fit=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),p.url()+' width '+p.viewportSize().width);
 for(const width of [320,360,390,430,768,1024,1366]){
 await p.setViewportSize({width,height:840});
 await go('index');await has('#balance-amount','35,01');await fit();
 await has('#position','20,00');await has('#today-in','50,00');await has('#today-out','25,00');
 await p.click('#toggle-balance');await has('#balance-amount','••••');assert.equal(await p.textContent('#position'),'');
 await p.evaluate(()=>{window.fail=true;window.dispatchEvent(new Event('focus'))});await has('.balance-caption','indisponível');
 await p.click('#toggle-balance');await has('#balance-amount','—');
 await go('credit-accounts-ledger');await has('#statement','item24');await fit();
 await p.click('#next');await has('#statement','item25');
 await p.selectOption('#selected','b');await has('#statement','Nenhum');assert(await p.isDisabled('#csv-export'));
 await p.selectOption('#selected','a');await has('#statement','item24');
 const [file]=await Promise.all([p.waitForEvent('download'),p.click('#all-csv')]);
 assert.equal(fs.readFileSync(await file.path(),'utf8').split('\r\n').length,27);
 await p.fill('#min-value','2,00');await p.click('#filter');await has('#statement','item0');assert.equal(await p.locator('#statement p').count(),1);
 await go('payroll');await has('#company','Empresa');
 await p.setInputFiles('#csv',{name:'dados.xlsx',mimeType:'application/octet-stream',buffer:fixture});await p.click('#preview');await has('#importpreview','001');await fit();
 console.log(width,'OK');
 }
 await go('credit-accounts-ledger');
 await p.selectOption('#scope','all');await p.click('#calculate');await has('#report-lines','Teste de relatório');
 const [sheet]=await Promise.all([p.waitForEvent('download'),p.click('#outputs button:first-child')]);
 require('node:child_process').execFileSync('python3',['-c',"import openpyxl,sys; w=openpyxl.load_workbook(open(sys.argv[1],'rb')); assert w.active['F8'].value==25",await sheet.path()]);
 await go('index');await p.click('button[data-go=profile]');await p.click('[data-case=draft-pj]');
 const form=p.locator('.case-panel form');
 for(const [name,value] of Object.entries({document:'04252011000110',postal:'00000000',address:'Rua dos Testes',partners:'Teste',representative:'Teste',beneficiaries:'Teste'}))await form.locator('[name='+name+']').fill(value);
 await form.locator('input[type=checkbox]').check();
 await form.locator('[name=file]').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
 await form.locator('button[type=submit]').click();await has('.case-panel [role=status]','modelo original');
 const [sample]=await Promise.all([p.waitForEvent('download'),form.locator('button[type=button]').click()]);
 await form.locator('[name=file]').setInputFiles(await sample.path());
 p.once('dialog',d=>d.accept());await form.locator('button[type=submit]').click();await has('[data-case=draft-pj]','Histórico');
 await go('payroll-batches');
 await p.click('[data-batch=draft]');await has('#approvalstatus','Rascunho');
 p.once('dialog',d=>d.accept());
 await p.click('#cancelbatch');await has('#approvalstatus','Cancelada');
 for(const id of ['itemform','cancelbatch','submitbatch','approvebatch'])assert(await p.isHidden('#'+id));
 await p.click('[data-batch=batch]');await has('#approvalstatus','Dupla aprovação');assert(await p.isHidden('#cancelbatch'));
 await go('admin-console');await has('#message','segundo fator');assert(await p.isHidden('#panel'));
 await go('payroll-payments');
 await has('#reports','Relatório');
 for(const selector of ['#reports button:first-of-type','#items button']){
   const [pdf]=await Promise.all([p.waitForEvent('download'),p.click(selector)]);
   assert(fs.readFileSync(await pdf.path(),'latin1').includes('SEM VALOR'));
 }
 await p.goto('https://test.local/payroll-payments.html?scheduled');
 await p.selectOption('#batch','batch');
 await has('#schedule-area','Reservar e programar');p.once('dialog',d=>d.accept());await p.click('#schedule-area button');
 await has('#schedule-area','Saldo reservado');assert(await p.isHidden('#simulate'));
 p.once('dialog',d=>d.accept());await p.click('#schedule-area button');await has('#schedule-area','Reserva cancelada');
 await p.goto('https://test.local/index.html?recover');
 await p.fill('#recovery-form [name=password]','qa-example-1');await p.fill('#recovery-form [name=confirm]','qa-example-2');
 await p.click('#recovery-form button');await has('#recovery-msg','não coincidem');assert.equal(await p.evaluate(()=>window.updates),undefined);
 await p.fill('#recovery-form [name=confirm]','qa-example-1');await p.click('#recovery-form button');await has('#recovery-msg','Não foi possível');
 await p.click('#recovery-form button');await p.waitForSelector('#auth-form');assert.equal(await p.evaluate(()=>window.scope),'global');
 await p.addInitScript(()=>{window.step=location.pathname==='/index.html'&&!location.search});
 await go('index');await p.fill('input[autocomplete=one-time-code]','000000');await p.click('form button');await has('[role=status]','Confira');
 await p.fill('input[autocomplete=one-time-code]','123456');await p.click('form button');await has('#balance-amount','35,01');
 await go('credit-clients');await has('#source','Conta a');
 await p.fill('[name=account]','20000000-0000-4000-8000-000000000002');await p.fill('[name=nickname]','Contato');
 await p.click('#beneficiary-form button');await has('#beneficiaries','Contato');
 await p.addInitScript(()=>{window.isAdmin=true});

 await p.goto('https://test.local/index.html?admin=1');
 await p.click('#enroll');await has('#setup','Configurar manualmente');
 await p.fill('input[autocomplete=one-time-code]','123456');await p.click('#page-content form button');
 await p.waitForSelector('[data-go=admin]');
 assert.equal(await p.locator('#setup').count(),0);
 await p.addInitScript(()=>{window.verified=true});await go('admin-console');await has('.metrics','1.001');
 await p.click('summary:has-text("Contas, bloqueios")');await p.fill('#limit','50');await p.check('#frozen');p.on('dialog',d=>d.type()==='prompt'?d.accept('Justificativa de teste'):d.accept());
 await p.click('#save-rule');await has('#ops-status','registrada');
 assert.deepEqual(errors,[]);console.log('OK');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
