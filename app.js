import {attachCases,support,devices} from './shared/cases.js';
import {documentNumber} from './shared/document.js';
import {securitySettings,secondStep} from './shared/security.js';
import {dashboard} from './shared/dashboard.js';
let stopDashboard;
import {watchSession} from './shared/idle.js';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.49.10';
const db=createClient('https://jruspbiljejmknjvnesd.supabase.co','sb_publishable_02sp2eGomD108oDM1Be8yg_-z7URJmT');
watchSession(db.auth);

const app=document.getElementById('app');
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const note='Ambiente de homologação: sem conta bancária, Pix, transferências, saldos ou cartões reais.';
let user=null,admin=false,page='home',profiles=[];
const labels={home:'Visão geral',profile:'Meu cadastro',accounts:'Contas',pix:'Pix',statement:'Extrato',more:'Mais serviços',cards:'Cartões',ai:'Credit AI',admin:'Administração',settings:'Configurações'};
const statusLabel={draft:'Rascunho',submitted:'Enviado para análise',under_review:'Em análise',approved:'Aprovado (cadastro)',rejected:'Rejeitado'};
const feedback=(s,ok=false)=>`<p class="${ok?'success':'error'}" role="status">${safe(s)}</p>`;
function publicView(mode='login',message=''){stopDashboard?.();stopDashboard=null;
 const title={login:'Acesse sua conta',register:'Criar acesso de teste',reset:'Recuperar senha'}[mode];
 const fields=mode==='reset'?'<label class="field"><span>E-mail</span><input type="email" name="email" autocomplete="email" required></label>':`<label class="field"><span>E-mail</span><input type="email" name="email" autocomplete="email" required></label><label class="field"><span>Senha</span><input type="password" name="password" autocomplete="${mode==='register'?'new-password':'current-password'}" minlength="8" required></label>`;
 app.innerHTML=`<section class="login card"><span class="gold">CREDIT</span><h1>${title}</h1><p>Portal de demonstração para pessoas físicas e empresas.</p><form id="auth-form">${fields}<button class="btn" type="submit">${mode==='login'?'Entrar':mode==='register'?'Criar acesso':'Enviar link'}</button></form><div id="auth-message">${feedback(message)}</div><div class="actions"><button class="btn ghost" data-mode="login">Entrar</button><button class="btn ghost" data-mode="register">Criar acesso</button><button class="btn ghost" data-mode="reset">Esqueci a senha</button></div><div class="notice">${note} Nunca informe documentos ou senhas reais para testar funcionalidades.</div></section>`;
 app.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>publicView(b.dataset.mode));
 document.getElementById('auth-form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button[type=submit]');b.disabled=true;const f=new FormData(e.target),email=String(f.get('email')).trim(),password=String(f.get('password')||'');let error=null,success='';try{
 if(mode==='login')({error}=await db.auth.signInWithPassword({email,password}));
 if(mode==='register'){({error}=await db.auth.signUp({email,password,options:{emailRedirectTo:location.origin}}));success='Solicitação recebida. Confirme o e-mail se solicitado e depois faça login.'}
 if(mode==='reset'){({error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin}));success='Se o e-mail estiver cadastrado, você receberá instruções de recuperação.'}
 if(error)document.getElementById('auth-message').innerHTML=feedback('Não foi possível concluir. Verifique os dados ou tente novamente.');else if(mode==='login')await init();else document.getElementById('auth-message').innerHTML=feedback(success,true);
 }catch{document.getElementById('auth-message').innerHTML=feedback('Serviço temporariamente indisponível.')}finally{b.disabled=false}};
}
async function loadProfiles(){let q=db.from('customer_profiles').select('id,owner_id,account_type,full_name,legal_name,email,phone,status,created_at');if(!admin)q=q.eq('owner_id',user.id);const {data,error}=await q.order('created_at',{ascending:false}).order('id',{ascending:false}).limit(100);if(error)throw error;profiles=data||[]}
function navigation(id,label){return `<button type="button" class="nav ${page===id?'active':''}" data-page="${id}">${label}</button>`}
function shell(){stopDashboard?.();stopDashboard=null;
 if(!user)return publicView();if(page==='admin'&&!admin)page='home';
 const nav=[['home','⌂','Início'],['pix','⇄','Pix'],['ai','✦','Credit AI'],['statement','▤','Extrato'],['more','☷','Mais']];
 const extraPages=['accounts','cards','payroll','profile','settings','admin'];
 const moreActive=page==='more'||extraPages.includes(page);
 app.innerHTML=`<div class="bank-shell"><div class="bank-head"><div class="wordmark">Credit<span>.</span><small> | ${profiles.some(p=>p.owner_id===user.id&&p.account_type==='PJ')?'Conta empresa':'Conta digital'}</small></div><div class="head-actions"><span class="pill">HOMOLOGAÇÃO</span><button class="head-profile" data-page="settings" aria-label="Configurações">⚙</button></div></div><main class="bank-main"><div class="welcome"><div><h1>${page==='home'?'Olá, bem-vindo à Credit':labels[page]}</h1><p>${safe(user.email)} <span class="admin-pill">${admin?'✓ Perfil administrador':'✓ Acesso de teste'}</span></p></div></div><div id="page-content"></div><div class="footer">${note}</div></main><nav class="bottom-nav" aria-label="Navegação principal">${nav.map(([id,ico,label])=>`<button type="button" class="bottom-item ${(id==='more'?moreActive:page===id)?'active':''} ${id==='ai'?'ai-tab':''}" data-page="${id}" ${id==='more'?'aria-label="Mais serviços"':''}><span class="nav-ico">${ico}</span><span>${label}</span></button>`).join('')}</nav><div class="utility"><button class="utility-btn" data-page="accounts">Contas</button><button class="utility-btn" data-page="settings">Configurações</button><button class="utility-btn" id="logout">Sair</button></div></div>`;
 app.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{if(b.dataset.page==='payroll'){location.href='./payroll.html';return}page=b.dataset.page;shell()});document.getElementById('logout').onclick=async()=>{await db.auth.signOut();user=null;profiles=[];page='home';publicView()};renderPage();
}
const card=(name,value,caption)=>`<div class="card"><div class="muted">${name}</div><div class="metric">${value}</div><span class="gold">${caption}</span></div>`;
function renderPage(){const el=document.getElementById('page-content');if(!el)return;
 if(page==='more'){const items=[['accounts','▥','Contas'],['cards','▣','Cartões'],['payroll','▤','Folha de pagamento'],['profile','♙','Meu perfil'],['settings','⚙','Configurações'],...(admin?[['admin','♜','Administração']]:[])];el.innerHTML=`<section class="more-panel"><h2>Todos os serviços</h2><p>Encontre aqui as outras funcionalidades da sua conta.</p><div class="more-grid">${items.map(([id,ico,label])=>`<button type="button" class="more-link" data-page="${id}"><span aria-hidden="true">${ico}</span><strong>${label}</strong><span aria-hidden="true">›</span></button>`).join('')}</div></section>`;el.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{if(b.dataset.page==='payroll'){location.href='./payroll.html';return}page=b.dataset.page;shell()});return;}
 if(page==='home'){
 const pending='…';
 const isPJ=profiles.some(p=>p.owner_id===user.id&&p.account_type==='PJ');
 el.innerHTML=`<section class="balance-card"><div class="balance-top"><span>Disponível simulado <button id="toggle-balance" class="eye" aria-label="Ocultar ou mostrar saldo">◉</button></span><span class="balance-mark">━</span></div><div class="balance-amount" id="balance-amount">…</div><div id="position" style="font-size:12px;line-height:1.45"></div><div class="balance-caption">Consultando contas de homologação…</div><button class="balance-link" data-go="statement">▤ Ver extrato ›</button></section>
 <section class="virtual-card" aria-label="Cartão demonstrativo"><div class="card-brand">credit<span>.</span></div><div class="card-side">${isPJ?'Cartão empresarial':'Cartão digital'}<br><strong>DEMO</strong></div><div class="card-bottom"><span>•••• ••••</span><span>Não emitido</span></div></section>
 <section class="quick-grid"><button class="quick" data-go="pix"><span>❖</span>Pix<i></i></button><button class="quick" data-go="accounts"><span>▥</span>Boletos<i></i></button><button class="quick" id="transfer-shortcut"><span>⇄</span>Transferir<i></i></button><button class="quick" data-go="accounts"><span>▤</span>Cobranças<i></i></button></section>
 <section class="white-panel"><h2>${isPJ?'Limite do cartão empresarial':'Cartão e limites'}</h2><div class="limit-cols"><div><small>Limite total</small><strong>Indisponível</strong></div><div><small>Utilizado</small><strong>R$ 0,00</strong></div><div><small>Disponível</small><strong>Indisponível</strong></div></div><div class="progress"><span></span></div><p class="micro">Cartão e crédito sujeitos a contratação e aprovação do parceiro financeiro.</p></section>
 <section class="summary-grid"><div class="summary"><span class="summary-icon green">↗</span><div><small>Recebimentos hoje</small><strong id="today-in">…</strong></div></div><div class="summary"><span class="summary-icon blue">↘</span><div><small>Pagamentos hoje</small><strong id="today-out">…</strong></div></div><div class="summary"><span class="summary-icon navy">✓</span><div><small>Cadastros pendentes</small><strong id="pending-count">${admin?pending:profiles.filter(p=>p.owner_id===user.id&&p.status==='submitted').length}</strong></div></div></section>
 <section class="ai-promo"><div class="ai-promo-top"><span>✦ CREDIT AI</span><span class="ai-chip">ASSISTENTE GUIADO</span></div><h2>Seu próximo passo, mais inteligente.</h2><p>Explore as funcionalidades e tire dúvidas sobre a homologação. Sem acesso a transações ou dados financeiros.</p><button class="btn" data-go="ai">Explorar Credit AI →</button></section><section class="feature"><div><strong>Conheça a Credit</strong><p>Serviços financeiros em preparação. Cadastre-se para análise.</p></div><button class="feature-arrow" data-go="profile">›</button></section>
 <div class="actions extra-actions"><a class="btn" href="credit-clients.html">Beneficiários e transferências</a><a class="btn secondary" href="credit-accounts-ledger.html">Contas e saldos fictícios</a><button class="btn secondary" data-go="profile">Meu cadastro PF/PJ</button>${admin?'<button class="btn secondary" data-go="admin">Painel administrativo</button>':''}</div>`;
 el.querySelector("#transfer-shortcut").onclick=()=>location.assign("./credit-clients.html");stopDashboard=dashboard(el,db,user.id);
 const countNode=el.querySelector('#pending-count');
 let countQuery=db.from('customer_profiles').select('id',{count:'exact',head:true}).in('status',['submitted','under_review']);
 if(!admin)countQuery=countQuery.eq('owner_id',user.id);
 Promise.resolve(countQuery).then(r=>{if(countNode.isConnected&&r.count!=null)countNode.textContent=r.count}).catch(()=>{});
 }
 if(page==='ai')renderAI(el);
 if(page==='accounts')el.innerHTML=`<div class="card panel"><h2>Conta digital PF e PJ</h2><p>Produto em preparação. A aprovação de um cadastro neste portal não abre conta bancária.</p><a class="btn" href="credit-accounts-ledger.html">Abrir contas e extratos fictícios</a></div>`;
 if(page==='pix')el.innerHTML=`<div class="card panel"><h2>Pix</h2><p>Simulação visual: nenhuma chave Pix é cadastrada e nenhum pagamento pode ser realizado.</p><div class="actions"><a class="btn" href="credit-clients.html">Transferência simulada entre clientes</a><button class="btn secondary" disabled>Receber Pix (indisponível)</button></div></div>`;
 if(page==='statement')el.innerHTML=`<div class="card panel"><h2>Extrato</h2><p>Consulte os lançamentos de homologação. Nenhum valor é real.</p><a class="btn" href="credit-accounts-ledger.html">Extrato fictício</a> <a class="btn secondary" href="credit-clients.html">Histórico e comprovantes simulados</a></div>`;
 if(page==='cards')el.innerHTML=`<div class="card panel"><h2>Cartões</h2><p>Emissão e gestão de cartões dependem de fornecedor e homologação.</p><span class="status">Nenhum cartão emitido</span></div>`;
 if(page==='settings')el.innerHTML=`<div class="card panel"><h2>Segurança</h2><p>Conta autenticada: ${safe(user.email)}</p><p>Para administrar cadastros e conciliações, ative a verificação em duas etapas. Não compartilhe credenciais. Use uma senha exclusiva.</p><button class="btn secondary" id="reset-auth">Enviar link de redefinição de senha</button><div id="settings-msg"></div></div>`;
 if(page==='settings'){securitySettings(el,db.auth,async()=>{page='home';await init()});support(el,db);devices(el,db)}
 if(page==='profile')renderProfile(el);
 if(page==='admin'&&admin)renderAdmin(el);
 app.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{page=b.dataset.go;shell()});const reset=document.getElementById('reset-auth');if(reset)reset.onclick=async()=>{reset.disabled=true;const{error}=await db.auth.resetPasswordForEmail(user.email,{redirectTo:location.origin});document.getElementById('settings-msg').innerHTML=feedback(error?'Não foi possível enviar.':'Se o e-mail estiver cadastrado, você receberá instruções.',!error);reset.disabled=false};
}
function renderAI(el){
 const faqs=[['O que já funciona?','Você pode acessar o portal, criar cadastros PF/PJ e acompanhar o envio para análise. Administradores autorizados podem revisar solicitações.'],['Posso fazer Pix?','Ainda não. Pix, transferências, boletos e cartões são recursos visuais de homologação. Não existe movimentação financeira real.'],['Como cadastrar minha empresa?','Abra Perfil, selecione Pessoa jurídica, preencha os dados de teste e salve o rascunho. Depois envie para análise.'],['O que é a Celcoin?','É um possível parceiro de infraestrutura financeira. A integração depende de contrato, APIs, testes e requisitos regulatórios.'],['Como proteger minha conta?','Use senha exclusiva, não compartilhe códigos de acesso e evite inserir dados sensíveis de terceiros em ambiente de testes.']];
 el.innerHTML=`<section class="ai-hero"><div class="ai-orb">✦</div><span class="ai-eyebrow">CREDIT AI · EXPERIÊNCIA DEMONSTRATIVA</span><h2>Como posso ajudar?</h2><p>Assistente guiado com respostas pré-definidas. Uma integração com IA generativa ainda não está ativa.</p></section><div class="card panel ai-panel"><h2>Explore por assunto</h2><div class="ai-questions">${faqs.map((f,i)=>`<button class="ai-question" data-faq="${i}">${safe(f[0])} <span>↗</span></button>`).join('')}</div><div class="ai-answer" id="ai-answer" role="status" aria-live="polite">Selecione uma pergunta para ver a resposta.</div></div><div class="notice">Nenhuma pergunta é enviada a um modelo de IA. Não compartilhe dados bancários, senhas ou documentos neste módulo.</div>`;
 el.querySelectorAll('[data-faq]').forEach(b=>b.onclick=()=>{const f=faqs[Number(b.dataset.faq)];document.getElementById('ai-answer').innerHTML=`<strong>${safe(f[0])}</strong><p>${safe(f[1])}</p>`});
}
function renderProfile(el){const mine=profiles.filter(p=>p.owner_id===user.id);el.innerHTML=`<div class="card panel"><h2>Meus cadastros</h2>${mine.length?mine.map(p=>`<div class="profile-item"><strong>${safe(p.full_name||p.legal_name)}</strong> <span class="status">${safe(statusLabel[p.status]||p.status)}</span><p>${safe(p.account_type)} · ${safe(p.email||'')}</p><button class="btn secondary" data-case="${safe(p.id)}">${p.status==="draft"?"Completar cadastro":"Histórico"}</button></div>`).join(''):'<p>Nenhum cadastro PF/PJ enviado.</p>'}</div><div class="card panel"><h2>Novo cadastro demonstrativo</h2><p>Não envie documentos sensíveis de terceiros. Não há verificação de identidade nesta versão.</p><form id="profile-form"><label class="field"><span>Tipo de cadastro</span><select name="account_type" id="account-type"><option value="PF">Pessoa física</option><option value="PJ">Pessoa jurídica</option></select></label><label class="field"><span id="name-label">Nome completo</span><input name="name" maxlength="160" required></label><label class="field"><span>E-mail de contato</span><input type="email" name="email" value="${safe(user.email)}" required></label><label class="field"><span>CPF ou CNPJ fictício (opcional)</span><input type="password" name="doc" autocomplete="off" maxlength="18" aria-describedby="profile-msg"></label><label class="field"><span>Telefone (opcional)</span><input name="phone" maxlength="30"></label><button class="btn">Salvar rascunho</button><div id="profile-msg" role="status"></div></form></div>`;
 document.getElementById('account-type').onchange=e=>document.getElementById('name-label').textContent=e.target.value==='PJ'?'Razão social':'Nome completo';
 document.getElementById('profile-form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;const f=new FormData(e.target),type=f.get('account_type'),name=String(f.get('name')||'').trim(),email=String(f.get('email')||'').trim();if(!name||!email){b.disabled=false;return}const raw=String(f.get('doc')||'').trim(),doc=documentNumber(type,raw);if(raw&&!doc){b.disabled=false;document.getElementById('profile-msg').textContent='Confira o tipo e os dígitos do CPF ou CNPJ fictício.';return}const row={...(doc?{document_number:doc}:{}),owner_id:user.id,account_type:type,full_name:type==='PF'?name:null,legal_name:type==='PJ'?name:null,email,phone:String(f.get('phone')||'').trim()||null,status:'draft'};const{error}=await db.from('customer_profiles').insert(row);if(error){document.getElementById('profile-msg').innerHTML=feedback('Não foi possível salvar o cadastro. Confira as permissões e tente novamente.');b.disabled=false}else{await refresh();shell()}};
 attachCases(el,db,mine,async()=>{await refresh();shell()},false)}
function renderAdmin(el,list=profiles,offset=0){
 el.innerHTML=`<div class="card panel"><h2>Administração</h2><a class="btn" href="admin-console.html">Indicadores, limites e conciliação</a><h3>Análise cadastral</h3><p>Cadastros consultados nesta página · ${list.length} (até 100). Solicite correção nas fichas antigas sem documentação.</p>
 ${list.map(p=>`<article class="profile-item"><strong>${safe(p.full_name||p.legal_name||p.id)}</strong><p>${safe(p.account_type)} · ${safe(statusLabel[p.status]||p.status)}</p><button class="btn secondary" data-case="${safe(p.id)}">Analisar histórico</button></article>`).join('')}</div>`;
 attachCases(el,db,list,async()=>{await refresh();shell()},true);
 for(const step of [-100,100]){
  if(offset+step<0||(step>0&&list.length<100))continue;
  const b=document.createElement('button');b.className='btn secondary';b.textContent=step>0?'Próximos cadastros':'Anteriores';el.append(b);
  b.onclick=async()=>{
   b.disabled=true;const start=offset+step;
   const r=await db.from('customer_profiles').select('id,owner_id,account_type,full_name,legal_name,email,phone,status,created_at').order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,start+99);
   if(r.error||!r.data?.length){alert(r.error?'Falha na consulta.':'Fim da lista.');b.disabled=false;return}
   if(page==='admin'&&admin&&el.isConnected)renderAdmin(el,r.data,start);
  }
 }
}
async function refresh(){await loadProfiles()}
let recovering=false;
async function init(){const {data:{user:authenticated},error}=await db.auth.getUser();if(recovering)return;if(error||!authenticated){user=null;publicView();return}if(await secondStep(app,db.auth,init)||recovering)return;user=authenticated;const{data:a,error:err}=await db.from('admin_members').select('user_id').eq('user_id',user.id);admin=false;
if(!err&&a?.length){
 const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
 admin=!assurance.error&&assurance.data?.currentLevel==='aal2';
 if(!admin)page='settings';
}
try{await refresh()}catch{profiles=[]}if(!recovering)shell()}
async function recoveryView(){if(!recovering)return;stopDashboard?.();stopDashboard=null;app.replaceChildren();if(await secondStep(app,db.auth,recoveryView)||!recovering)return;stopDashboard=null;app.innerHTML=`<section class="login card"><h1>Definir nova senha</h1><p>Crie uma senha exclusiva com pelo menos 8 caracteres.</p><form id="recovery-form"><label class="field"><span>Nova senha</span><input name="password" type="password" minlength="8" autocomplete="new-password" required></label><label class="field"><span>Confirmar senha</span><input name="confirm" type="password" minlength="8" autocomplete="new-password" required></label><button class="btn">Atualizar senha</button></form><div id="recovery-msg"></div></section>`;document.getElementById('recovery-form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),pass=String(f.get('password'));if(pass!==f.get('confirm')){document.getElementById('recovery-msg').innerHTML=feedback('As senhas não coincidem.');return}const b=e.target.querySelector('button');b.disabled=true;const status=document.getElementById('recovery-msg');
 let updated=false;
 try{
  if(!recovering)throw Error();
  const {error}=await db.auth.updateUser({password:pass});
  if(error)throw error;
  updated=true;e.target.reset();e.target.hidden=true;
  const signout=await db.auth.signOut({scope:'global'});
  if(signout.error)throw signout.error;
  recovering=false;publicView('login','Senha alterada. Faça login novamente.');
 }catch{
  if(updated){
   status.textContent='Senha alterada. Não foi possível confirmar o encerramento das sessões. ';
   const retry=document.createElement('button');retry.className='btn';retry.textContent='Encerrar sessões';
   retry.onclick=async()=>{retry.disabled=true;try{const r=await db.auth.signOut({scope:'global'});if(!r.error)location.replace('/')}finally{retry.disabled=false}};
   status.append(retry);
  }else{status.textContent='Não foi possível atualizar a senha. Confira a conexão ou solicite um novo link.';b.disabled=false}
 }
}}
db.auth.onAuthStateChange((event)=>{
 if(event==='PASSWORD_RECOVERY'){recovering=true;setTimeout(recoveryView,0)}
 if(event==='SIGNED_OUT'){recovering=false;user=null;profiles=[];admin=false;page='home';publicView()}
});
init().catch(()=>publicView('login','Não foi possível iniciar o portal. Tente novamente.'));

