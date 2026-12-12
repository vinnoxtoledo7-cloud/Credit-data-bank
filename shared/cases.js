import {download} from './receipts.js';
import {documentNumber} from './document.js';
export async function ops(db,op,target=null,payload={}){
 const {data,error}=await db.rpc('credit_ops',{op,target,payload});
 if(error||!data)throw Error('Não foi possível concluir. Confira os campos, a sessão e as permissões.');
 return data;
}
const text=(parent,tag,value)=>{
 const el=document.createElement(tag);el.textContent=value;parent.append(el);return el;
};
const actions={approved:'Aprovado',rejected:'Reprovado',correction:'Correção solicitada',submit:'Enviado'};
export function attachCases(root,db,profiles,reload,admin){
 for(const button of root.querySelectorAll('[data-case]')){
  const id=button.dataset.case,p=profiles.find(x=>x.id===id);
  const area=document.createElement('section');area.className='case-panel';button.after(area);
  button.onclick=async()=>{
   if(area.childNodes.length){area.replaceChildren();return}
   button.disabled=true;
   try{
    const dossier=await ops(db,'history',id);
    const d=dossier.details;
    if(d){
     for(const [key,label] of Object.entries({address:'Endereço',postal:'CEP',representative:'Representante',partners:'Sócios',beneficiaries:'Beneficiários finais',version:'Aceite'}))
      if(d[key])text(area,'p',label+' · '+d[key]);
    }
    for(const h of dossier.history||[])text(area,'p',new Date(h.at).toLocaleString('pt-BR')+' · '+actions[h.action]+' · '+h.reason);
    if(!d&&!dossier.history?.length)text(area,'p','Sem histórico complementar.');
    if(admin&&p.status==='submitted'){
     for(const decision of ['approved','rejected','correction']){
      if(decision==='approved'&&!d)continue;
      const b=text(area,'button',decision==='approved'?'Aprovar':decision==='rejected'?'Reprovar':'Solicitar correção');
      b.className='btn secondary';
      b.onclick=async()=>{
       const reason=prompt('Justificativa de 5 a 300 caracteres, sem dados pessoais')?.trim();
       if(!reason||reason.length<5||reason.length>300)return;
       if(!confirm(b.textContent+'? '+(decision==='correction'?'O pedido atual ficará reprovado e será criado um rascunho.':'')))return;
       b.disabled=true;
       try{await ops(db,'review',id,{reason,decision});await reload()}catch{alert('Não foi possível decidir. Não é permitido analisar o próprio cadastro.');b.disabled=false}
      };
     }
    }
    if(!admin&&p.status==='draft')submission(area,db,p,reload);
   }catch{area.textContent='Falha na consulta. Feche e tente novamente.'}
   finally{button.disabled=false}
  };
 }
}
function submission(area,db,p,reload){
 const form=document.createElement('form');area.append(form);
 const sample={ambiente:'simulacao',tipo:p.account_type,versao:1};
 form.innerHTML=`<h3>Completar cadastro de teste</h3>
 <label class="field">CPF ou CNPJ fictício<input autocomplete="off" name="document" type="password" required maxlength="18"></label>
 <label class="field">Telefone com DDD<input type="tel" name="phone" required maxlength="18"></label>
 <label class="field">CEP fictício<input name="postal" inputmode="numeric" pattern="[0-9]{8}" required></label>
 <label class="field">Rua, número, bairro, cidade e UF<input name="address" required minlength="8" maxlength="200"></label>
 ${p.account_type==='PJ'?['representative','partners','beneficiaries'].map((name,i)=>'<label class="field">'+['Representante legal','Sócios e participações','Beneficiários finais'][i]+'<input required minlength="3" maxlength="500" name="'+name+'"></label>').join(''):''}
 <p>Envie somente o modelo de teste. Arquivos pessoais não são aceitos.</p>
 <button type="button" class="btn secondary">Baixar ficha fictícia</button>
 <label class="field">Ficha JSON até 1 KB<input type="file" required accept=".json" name="file"></label>
 <label><input type="checkbox" required> Li os <a href="/privacidade.html" target="_blank" rel="noopener">termos e aviso de privacidade de teste</a> e confirmo o uso de dados fictícios.</label>
 <button class="btn" type="submit">Enviar para análise</button><p role="status"></p>`;
 form.elements.phone.value=p.phone||'';
 form.querySelector('button').onclick=()=>download(JSON.stringify(sample),'application/json','credit-'+p.account_type+'.json');
 form.onsubmit=async e=>{
  e.preventDefault();const btn=form.querySelector('[type=submit]'),status=form.querySelector('[role=status]');
  btn.disabled=true;
  try{
   const {file,...data}=Object.fromEntries(new FormData(form));
   if(file.size>1024||JSON.stringify(JSON.parse(await file.text()))!==JSON.stringify(sample))throw Error();
   data.document=documentNumber(p.account_type,data.document);
   if(!data.document||!/^\d{10,11}$/.test(data.phone.replace(/\D/g,'')))return void(status.textContent='Confira documento e telefone com DDD.');
   if(!confirm('Confirmar o envio e bloquear a edição desta ficha?'))return;
   await ops(db,'submit',p.id,{...data,sample,accepted:true});await reload();
  }catch{status.textContent='Confira os dados e anexe o modelo original de teste. Verifique o estado antes de repetir.'}
  finally{btn.disabled=false}
 };
}
export function support(root,db){
 const box=document.createElement('section');box.className='card panel';
 box.innerHTML='<h2>Atendimento e privacidade</h2><p><a href="/admin-console.html">Área da equipe autorizada</a></p><a href="/privacidade.html">Termos e privacidade</a> · <a href="/solicitacoes.html">Solicitações de conta</a><p>Registre pedidos de teste sem incluir documentos ou senhas.</p><form><label class="field">Mensagem<input required minlength="5" maxlength="300"></label><button class="btn">Registrar pedido</button><p role="status"></p></form>';
 root.append(box);
 box.querySelector('form').onsubmit=async e=>{
  e.preventDefault();const b=box.querySelector('button'),input=box.querySelector('input'),s=box.querySelector('[role=status]');b.disabled=true;
  try{await ops(db,'support',null,{reason:input.value});input.value='';s.textContent='Pedido registrado na fila interna de teste.'}catch{s.textContent='Pedido não confirmado.'}finally{b.disabled=false}
 };
}
export async function devices(root,db){
 const section=document.createElement('section');section.className='card panel';root.append(section);
 text(section,'h2','Sessões recentes');
 text(section,'p','Até 30 sessões. A identificação do dispositivo é aproximada. O navegador bloqueia a tela após 15 minutos sem atividade.');
 try{
  const rows=await ops(db,'devices');
  for(const row of rows)text(section,'p',row.device+(row.current_device?' · esta sessão':'')+' · atualização em '+new Date(row.updated_at||row.created_at).toLocaleString('pt-BR'));
  if(!rows.length)text(section,'p','Nenhum registro disponível.');
 }catch{text(section,'p','Consulta indisponível. Verifique a autenticação em duas etapas.')}
}
