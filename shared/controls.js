import {plan} from './plans.js';
import {ops} from './cases.js';
import {download,csvCell} from './receipts.js';
const el=id=>document.getElementById(id);
function add(where,tag,s){
 const n=document.createElement(tag);n.textContent=s;where.append(n);return n;
}
export async function controls(db){
 const box=document.createElement('section');el('panel').prepend(box);
 box.innerHTML=`<h2>Visão geral</h2><div class="metrics"></div>
 <button id="metrics-export">Exportar resumo CSV</button>
 <details><summary>Contas, bloqueios e limites</summary>
 <label class="field">Buscar por identificador completo<input id="acct-id"></label>
 <button id="find-acct">Buscar conta</button>
 <label class="field">Até 100 contas recentes<select id="acct"></select></label>
 <label class="field">Teto por débito (R$) · vazio mantém o padrão do sistema<input id="limit" type="number" min="0.01" max="1000000" step="0.01"></label>
 <label><input id="frozen" type="checkbox"> Suspender movimentações nesta conta</label>
 <button id="save-rule">Salvar regra</button></details>
 <details><summary>Estornos, incidentes e análise de risco</summary>
 <label class="field">Identificador da operação ou do caso<input id="subject"></label>
 <p>Somente transferências entre clientes, com saldo e contrapartidas conferidas. O estorno cria uma transferência inversa integral.</p>
 <button data-action="reverse">Estornar simulação</button> <button data-action="risk">Registrar risco</button> <button data-action="incident">Registrar incidente</button></details>
 <p role="status" id="ops-status"></p>
 <details><summary>Atendimento e ações administrativas · últimas 50</summary><div id="events"></div></details>
 <details><summary>Auditoria · últimas 50 alterações</summary><div id="audit"></div></details>`;
 const status=el('ops-status');
 let accounts=[];
 async function load(){
  const {events,audit,...stats}=await ops(db,'overview');
  const journal=await plan(db,'journal');
  Object.assign(stats,{'Operações no diário':journal.operations,'Divergências de partidas':journal.divergences,'Folhas reservadas':journal.reserved,'Vencidas na reserva':journal.due,'Agendamentos com falha':journal.failed});
  const metrics=box.querySelector('.metrics');metrics.replaceChildren();
  for(const [k,v] of Object.entries(stats)){
   const a=add(metrics,'article',k);
   add(a,'strong',Number(v).toLocaleString('pt-BR',k.includes('R$')?{minimumFractionDigits:2}:{}));
  }
  el('metrics-export').onclick=()=>download('\uFEFF'+[['CREDIT · SIMULAÇÃO SEM VALOR BANCÁRIO'],...Object.entries(stats)].map(r=>r.map(csvCell).join(';')).join('\r\n'),'text/csv','credit-resumo.csv');
  el('events').replaceChildren();el('audit').replaceChildren();
  for(const e of events||[])add(el('events'),'article',[e.at_time,e.action,e.note,e.subject,'Operador '+e.actor].join(' · '));
  for(const e of audit||[])add(el('audit'),'article',[e.occurred_at,e.entity,e.operation,e.record_id].join(' · '));
 }
 el('acct').onchange=()=>{
  const a=accounts.find(a=>a.id===el('acct').value);
  el('limit').value=a?.ceiling??'';el('frozen').checked=!!a?.frozen;el('save-rule').disabled=!a;
 };
 async function list(){
  el('acct').replaceChildren();el('save-rule').disabled=true;
  try{
   accounts=await ops(db,'accounts',el('acct-id').value.trim()||null);
   for(const a of accounts)el('acct').add(new Option([a.account_type,a.display_name,a.id].join(' · '),a.id));
   el('acct').onchange();if(!accounts.length)status.textContent='Conta não encontrada.';
  }catch{status.textContent='Confira o identificador da conta.'}
 }
 el('find-acct').onclick=list;
 async function save(b,op,id,data){
  if(!id&&['rules','reverse'].includes(op))return void(status.textContent='Informe o identificador.');
  const reason=prompt('Justifique a ação sem dados pessoais (5 a 300 caracteres)')?.trim();
  if(!reason||reason.length<5||reason.length>300)return void(status.textContent='Ação cancelada ou justificativa inválida.');
  if(!confirm(b.textContent+' · '+(id||'registro interno')+'?'))return;
  b.disabled=true;
  try{
   const r=await ops(db,op,id,{...data,reason});
   status.textContent=(r.replayed?'Estorno já registrado · ':'Ação registrada · ')+r.id;
   try{await load();if(op==='rules'){el('acct-id').value=id;await list()}}catch{status.textContent+=' · Atualize o painel.'}
  }catch{status.textContent='Ação não confirmada. Confira permissões, conta, saldo e histórico antes de repetir.'}
  finally{b.disabled=false}
 }
 el('save-rule').onclick=e=>{
  if(el('limit').reportValidity())save(e.target,'rules',el('acct').value,{ceiling:el('limit').value||null,frozen:el('frozen').checked});
 };
 for(const b of box.querySelectorAll('[data-action]'))b.onclick=()=>save(b,b.dataset.action,el('subject').value.trim()||null,{});
 await load();await list();
}

export async function desk(db){
 const result=await ops(db,'desk');
 const names={admin:'Administração',auditor:'Auditoria de alterações',finance:'Financeiro · folhas simuladas',operator:'Operação · atendimento',analyst:'Análise · cadastros pendentes'};
 const node=document.createElement('details');el('message').after(node);
 add(node,'summary',names[result.role]);
 node.open=result.role!=='admin';
 const list=add(node,'div','');
 function render(rows){
  list.replaceChildren();
  if(!rows?.length)add(list,'p','Sem registros disponíveis.');
  for(const row of rows||[]){
   const card=add(list,'article',Object.values(row).map(v=>names[v]||String(v)).join(' · '));
   if(result.role==='analyst'){
    const button=add(card,'button','Registrar parecer de risco');
    button.onclick=async()=>{
     const reason=prompt('Parecer sem dados pessoais, de 5 a 300 caracteres');
     if(!reason||!confirm('Registrar este parecer?'))return;
     try{await ops(db,'risk',row.id,{reason});button.disabled=true;button.textContent='Parecer registrado'}catch{alert('Parecer não confirmado.')}
    };
   }
  }
 }
 render(result.rows);
 if(result.role==='admin'){
  const form=document.createElement('form');node.prepend(form);node.prepend(node.querySelector('summary'));
  form.innerHTML='<h3>Equipes internas</h3><p>O usuário deve ativar o segundo fator. Atribuição única, sem privilégios administrativos.</p><label class="field">Identificador de usuário<input name="user" required></label><label class="field">Função<select name="role"><option value="auditor">Auditor</option><option value="operator">Operador de suporte</option><option value="finance">Financeiro · consulta</option><option value="analyst">Analista · parecer</option><option value="remove">Retirar função</option></select></label><label class="field">Motivo<input name="reason" minlength="5" maxlength="300" required></label><button>Confirmar atribuição</button><p role="status"></p>';
  form.onsubmit=async e=>{
   e.preventDefault();const {user,...data}=Object.fromEntries(new FormData(form));
   if(!confirm('Confirmar alteração de acesso para '+user+'?'))return;
   const status=form.querySelector('p[role=status]'),button=form.querySelector('button');button.disabled=true;
   try{await ops(db,'assign',user.trim(),data);status.textContent='Alteração registrada.';form.reset();render((await ops(db,'desk')).rows)}
   catch{status.textContent='Consulte novamente a lista de funções antes de repetir.'}
   finally{button.disabled=false}
  };
 }
 return result.role;
}
