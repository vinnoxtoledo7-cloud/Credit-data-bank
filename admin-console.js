import {controls,desk} from './shared/controls.js';
import {watchSession} from './shared/idle.js';
import{createClient}from'https://esm.sh/@supabase/supabase-js@2.49.10';import{downloadPDF}from'./shared/receipts.js';
const db=createClient('https://jruspbiljejmknjvnesd.supabase.co','sb_publishable_02sp2eGomD108oDM1Be8yg_-z7URJmT'),el=id=>document.getElementById(id);
watchSession(db.auth);
let lines=[];
async function init(){const r=await db.auth.getUser();if(!r.data.user){el('message').textContent='Entre pela página inicial para continuar.';return;}const assurance=await db.auth.mfa.getAuthenticatorAssuranceLevel();
if(assurance.error||assurance.data?.currentLevel!=='aal2'){
 el('message').textContent='Verifique o segundo fator na página inicial antes de acessar a administração.';return;
}
const role=await desk(db);
el('message').textContent='Acesso de equipe verificado.';
if(role==='admin'){el('panel').hidden=false;await controls(db);}}
el('reconcile').onclick=async()=>{el('reconcile').disabled=true;try{const r=await db.rpc('credit_reconciliation_report');if(r.error)throw r.error;const report=r.data;lines=['CREDIT','RELATÓRIO DE HOMOLOGAÇÃO. SEM VALOR BANCÁRIO.',report.checked_at,`${report.findings.length} divergências encontradas`,...report.findings.map(x=>`${x.kind} | ${x.id} | ${x.issue}`)];el('summary').textContent=lines[3];el('findings').replaceChildren();for(const line of lines.slice(4)){const p=document.createElement('p');p.textContent=line;el('findings').append(p);}el('export').hidden=false;}catch{el('message').textContent='Não foi possível consultar a conciliação. Verifique sua sessão e permissões.';}finally{el('reconcile').disabled=false;}};el('export').onclick=()=>downloadPDF(lines,'conciliacao-homologacao');init().catch(()=>el('message').textContent='Confira a sessão, o segundo fator e a função atribuída.');


db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){lines=[];location.replace('./index.html')}});
