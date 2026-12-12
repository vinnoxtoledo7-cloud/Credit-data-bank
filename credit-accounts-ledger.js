import {plan,breakdown} from './shared/plans.js';
import {returnForVerification} from './shared/security.js';
import {downloadPDF,download,csvCell} from './shared/receipts.js';
import {watchSession} from './shared/idle.js';
import{createClient}from'https://esm.sh/@supabase/supabase-js@2.49.10';const db=createClient('https://jruspbiljejmknjvnesd.supabase.co','sb_publishable_02sp2eGomD108oDM1Be8yg_-z7URJmT'),el=id=>document.getElementById(id),safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));let user=null,pendingEntryRequest=null,statementPage=0,statementRows=[];const msg=s=>el('msg').textContent=s;async function init(){const r=await db.auth.getUser();user=r.data.user;if(user && await returnForVerification(db.auth))return;el('login').hidden=!!user;el('work').hidden=!user;if(user)await load()}el('auth').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),r=await db.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(r.error)return msg('Falha no login.');await init()};el('selected').onchange=()=>{statementPage=0;statement()};el('entry').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),id=el('selected').value;if(!id)return msg('Selecione uma conta.');const b=e.target.querySelector('button');b.disabled=true;try{const payload={p_account:id,p_kind:f.get('kind'),p_amount:Number(f.get('amount')),p_description:f.get('description').trim()},key='cdb-entry-pending:'+user.id,signature=JSON.stringify(payload),old=JSON.parse(sessionStorage.getItem(key)||'null');payload.p_request=old?.signature===signature?old.id:crypto.randomUUID();sessionStorage.setItem(key,JSON.stringify({signature,id:payload.p_request}));const r=await db.rpc('credit_demo_entry_idempotent',payload);if(r.error)return msg('Lançamento não confirmado: '+r.error.message);sessionStorage.removeItem(key);e.target.reset();msg('Lançamento fictício registrado.');await load();}catch{msg('Falha de conexão. Repita os mesmos dados para consultar a operação sem duplicar.');}finally{b.disabled=false}};
watchSession(db.auth);
let revision=0;
function filters(){
 const amount=id=>{
   const raw=el(id).value.trim().replace(',','.');
   if(!raw)return null;
   if(!/^\d{1,12}(\.\d{1,2})?$/.test(raw))throw Error('Informe valores positivos com até duas casas decimais.');
   return Number(raw);
 };
 const min=amount('min-value'),max=amount('max-value'),from=el('from-date').value,to=el('to-date').value;
 if((min!==null&&max!==null&&min>max)||(from&&to&&from>to))throw Error('Intervalo inválido.');
 return {id:el('selected').value,min,max,from,to,kind:el('filter-kind').value};
}
function query({id,min,max,from,to,kind}){
 let q=db.from('credit_account_ledger').select('id,amount,description,entry_type,created_at')
   .eq('account_id',id).order('created_at',{ascending:false}).order('id',{ascending:false});
 if(from)q=q.gte('created_at',from+'T00:00:00-03:00');
 if(to)q=q.lt('created_at',new Date(Date.parse(to+'T00:00:00-03:00')+86400000).toISOString());
 if(kind==='demo_credit')q=q.gt('amount',0);
 if(kind==='demo_debit')q=q.lt('amount',0);
 if(max!==null)q=q.gte('amount',-max).lte('amount',max);
 if(min!==null)q=q.or('amount.lte.'+(-min)+',amount.gte.'+min);
 return q;
}
const controls=['previous','next','pdf-export','csv-export','all-csv'];
function invalidate(){
 clearReport();
 revision++;
 statementRows=[];
 el('statement').replaceChildren();
 el('balance').textContent='—';
 controls.forEach(k=>el(k).disabled=true);
}
async function statement(){
 invalidate();
 const version=revision;
 try{
   const f=filters();
   if(!f.id)return;
   const [r,totals]=await Promise.all([query(f).range(statementPage*25,statementPage*25+25),plan(db,'balances').then(data=>({data}))]);
   if(version!==revision)return;
   if(r.error||totals.error)throw Error();
   const fmt=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
   const position=totals.data.find(x=>x.account_id===f.id),balance=position?.balance;
   el('balance').textContent=balance==null?'Saldo indisponível':'Saldo contábil fictício: '+fmt(balance)+' · '+breakdown(position);
   statementRows=r.data.slice(0,25);
   el('statement').innerHTML=statementRows.length?statementRows.map(x=>'<p>'+safe(new Date(x.created_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}))+' · '+safe(x.description)+' · '+safe(x.id)+' · '+fmt(x.amount)+' · SIMULAÇÃO</p>').join(''):'<p>Nenhum lançamento fictício.</p>';
   controls.forEach(k=>el(k).disabled=!statementRows.length);
   el('previous').disabled=statementPage===0;
   el('next').disabled=r.data.length<=25;
 }catch(e){if(version===revision)msg(e.message||'Erro ao carregar o extrato.')}
}
function exportCSV(items){
 download('\uFEFF'+[['conta_simulada','id','data_utc','tipo','descricao','valor_ficticio'],...items.map(x=>[el('selected').value,x.id,x.created_at,x.entry_type,x.description,x.amount])].map(row=>row.map(csvCell).join(';')).join('\r\n'),'text/csv;charset=utf-8','extrato-simulacao.csv');
}
el('all-csv').onclick=async()=>{
 const version=revision,items=[],ids=new Set();
 el('all-csv').disabled=true;
 try{
   const f=filters();
   if(!f.id)return;
   for(let i=0;;i+=250){
     const r=await query(f).range(i,i+249);
     if(version!==revision)return;
     if(r.error)throw Error();
     for(const row of r.data){
       if(ids.has(row.id)||items.length>=25000)throw Error();
       ids.add(row.id);items.push(row);
     }
     if(r.data.length<250)break;
   }
   exportCSV(items);
 }catch{msg('Exportação interrompida. Tente novamente ou reduza o período (até 25 mil registros).')}
 finally{if(version===revision)el('all-csv').disabled=false}
};
for(const id of ['from-date','to-date','min-value','max-value','filter-kind'])el(id).oninput=invalidate;
// Initialize after report controls.
el('create').onsubmit=async e=>{e.preventDefault();if(!user)return;const f=new FormData(e.target);const r=await db.from('credit_accounts').insert({owner_id:user.id,account_type:f.get('account_type'),display_name:String(f.get('display_name')).trim()});if(r.error)return msg('Não foi possível criar conta: '+r.error.message);e.target.reset();msg('Conta fictícia criada. Nenhum vínculo bancário foi aberto.');await load()};async function load(){invalidate();const r=await db.from('credit_accounts').select('id,account_type,display_name,status,created_at').eq('owner_id',user.id).eq('status','sandbox').order('created_at',{ascending:false});if(r.error)return msg('Erro ao carregar contas.');const accounts=r.data||[];const all=await plan(db,'balances').then(data=>({data})).catch(()=>({error:true}));if(all.error)return msg('Erro ao consultar saldos.');const balances={};for(const x of all.data||[])balances[x.account_id]=Number(x.balance);const old=el('selected').value;el('selected').innerHTML=accounts.map(x=>'<option value="'+safe(x.id)+'">'+safe(x.account_type)+' · '+safe(x.display_name)+'</option>').join('');if(accounts.some(x=>x.id===old))el('selected').value=old;await statement();el('accounts').innerHTML=accounts.length?accounts.map(x=>'<div class="account"><strong>'+safe(x.account_type)+' · '+safe(x.display_name)+'</strong><p class="muted">Conta de homologação</p><div class="balance">'+(balances[x.id]==null?"Indisponível":balances[x.id].toLocaleString("pt-BR",{style:"currency",currency:"BRL"}))+'</div><p class="muted">Saldo contábil fictício. Consulte o disponível acima.</p><small>Identificador interno: '+safe(x.id)+'</small></div>').join(''):'<p>Nenhuma conta fictícia cadastrada.</p>'}
el('filter').onclick=()=>{statementPage=0;statement()};el('previous').onclick=()=>{if(statementPage>0)statementPage--;statement()};el('next').onclick=()=>{statementPage++;statement()};el('csv-export').onclick=()=>exportCSV(statementRows);el('pdf-export').onclick=()=>downloadPDF(['CREDIT','EXTRATO DE SIMULAÇÃO. SEM VALOR BANCÁRIO.','Conta: '+el('selected').value,'Página: '+(statementPage+1),...statementRows.flatMap(x=>[x.created_at+' | '+x.id,x.description+' | R$ '+x.amount])],'extrato-simulacao');


import {ops} from './shared/cases.js';
import {excel} from './shared/excel.js';
const report=document.createElement('section');
el('statement').parentElement.after(report);
report.className='card';
report.innerHTML=`<h2>Relatório do período</h2>
<p>Usa as datas, o tipo e os valores acima. Os saldos e totais consideram todos os lançamentos do período, mesmo quando a lista está filtrada.</p>
<label>Escopo<select id="scope"><option value="one">Conta selecionada</option><option value="all">Todas as minhas contas</option></select></label>
<label>Descrição ou identificador<input id="search-op" maxlength="150"></label>
<label>Outra parte da transferência entre clientes<input id="party" maxlength="120"></label>
<button id="calculate">Gerar relatório</button><p id="totals" role="status"></p><div id="outputs"></div><div id="report-lines"></div>`;
let reportVersion=0;
function clearReport(){reportVersion++;for(const key of ['totals','outputs','report-lines'])el(key).replaceChildren()}
for(const id of ['scope','selected','search-op','party','from-date','to-date','min-value','max-value','filter-kind'])el(id).addEventListener('input',clearReport);
el('calculate').onclick=async()=>{
 clearReport();const version=reportVersion;el('calculate').disabled=true;
 try{
  const f=filters(),all=el('scope').value==='all';
  if(!all&&!f.id)throw Error();
  const result=await ops(db,'statement',all?null:f.id,{start:f.from,end:f.to,min:f.min,max:f.max,kind:f.kind,search:el('search-op').value.trim(),party:el('party').value.trim()});
  if(reportVersion!==version)return;
  const rows=result.rows||[];
  if(rows.length>5000){el('totals').textContent='Mais de 5.000 registros. Reduza o período.';return}
  const head=[['CREDIT · SIMULAÇÃO SEM VALOR BANCÁRIO'],[all?'Todas as contas próprias':f.id,f.from||'Início',f.to||'Hoje'],
   ['Saldo inicial',result.opening],['Créditos',result.credit],['Débitos',result.debit],['Saldo final',result.closing]];
  const values=rows.map(r=>[r.day,r.display_name,r.account_id,r.party||'',r.description,r.amount,r.reference,r.id]);
  const table=[...head,['Data','Conta','ID da conta','Contraparte','Descrição','Valor BRL','Operação','Lançamento'],...values];
  el('totals').textContent=head.slice(2).map(([k,v])=>k+' '+Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})).join(' · ')+' · '+rows.length+' registros';
  function button(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=fn;el('outputs').append(b);return b}
  button('Excel (.xlsx)',()=>excel(table,'credit-extrato'));
  button('PDF completo',()=>downloadPDF(table.map(row=>row.join(' | ')),'credit-extrato'));
  button('CSV completo',()=>download('\uFEFF'+table.map(row=>row.map(csvCell).join(';')).join('\r\n'),'text/csv','credit-extrato.csv'));
  let page=0;
  const prev=button('Voltar',()=>show(page-1)),next=button('Avançar',()=>show(page+1));
  function show(n){
   page=n;prev.disabled=n===0;next.disabled=(n+1)*25>=values.length;
   el('report-lines').replaceChildren();
   for(const row of values.slice(n*25,n*25+25)){
    const p=document.createElement('p');p.textContent=row.join(' · ');p.style.overflowWrap='anywhere';el('report-lines').append(p);
   }
  }
  show(0);
 }catch{if(reportVersion===version)el('totals').textContent='Confira os filtros e tente novamente.'}
 finally{el('calculate').disabled=false}
};
invalidate();init().catch(()=>msg('Falha ao iniciar.'));
