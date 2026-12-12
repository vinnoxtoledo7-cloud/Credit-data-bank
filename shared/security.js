async function checked(request){
 const {data,error}=await request;
 if(error||!data)throw Error();
 return data;
}
function challenge(root,auth,factors,success,cancel){
 root.innerHTML='<section class="card panel"><h2>Verificação em duas etapas</h2><form><label>Autenticador<select></select></label><div id="setup"></div><label>Código de seis dígitos<input required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"></label><button class="btn">Verificar</button><button class="btn secondary" type="button">Cancelar</button></form><p role="status"></p></section>';
 const form=root.querySelector('form'),status=root.querySelector('[role=status]');
 for(const factor of factors)form.querySelector('select').add(new Option(factor.friendly_name||'Aplicativo autenticador',factor.id));
 form.querySelector('[type=button]').onclick=cancel;
 form.onsubmit=async event=>{
   event.preventDefault();
   const factorId=form.querySelector('select').value,code=form.querySelector('input').value;
   form.querySelectorAll('button').forEach(b=>b.disabled=true);
   try{
     await checked(auth.mfa.challengeAndVerify({factorId,code}));
     await success();
   }catch{
     status.textContent='Não foi possível confirmar. Confira o código e tente novamente.';
     form.querySelector('input').value='';
   }finally{form.querySelectorAll('button').forEach(b=>b.disabled=false)}
 };
}
export async function secondStep(root,auth,resume){
 const logout=async()=>{await auth.signOut({scope:'local'});location.reload()};
 try{
   const level=await checked(auth.mfa.getAuthenticatorAssuranceLevel());
   if(level.currentLevel==='aal2'||level.nextLevel!=='aal2')return false;
   const {totp}=await checked(auth.mfa.listFactors());
   if(!totp.length)throw Error();
   challenge(root,auth,totp,resume,logout);
 }catch{
   root.innerHTML='<section class="card panel">Não foi possível verificar a sessão. <button>Repetir</button> <button>Sair</button></section>';
   const [retry,exit]=root.querySelectorAll('button');
   retry.onclick=resume;exit.onclick=logout;
 }
 return true;
}
export function securitySettings(root,auth,resume){
 const box=root.querySelector('#settings-msg');
 box.insertAdjacentHTML('beforebegin','<button id="enroll" class="btn">Ativar autenticação em duas etapas</button><button id="others" class="btn secondary">Encerrar outras sessões</button>');
 root.querySelector('#others').onclick=async()=>{
   if(!confirm('Encerrar as demais sessões? Tokens já emitidos podem permanecer válidos até expirar.'))return;
   const {error}=await auth.signOut({scope:'others'});
   box.textContent=error?'Erro ao encerrar sessões.':'Outras sessões encerradas. Tokens já emitidos podem permanecer válidos até expirar.';
 };
 root.querySelector('#enroll').onclick=async event=>{
   const button=event.currentTarget;
   button.disabled=true;
   try{
     const {totp}=await checked(auth.mfa.listFactors());
     if(totp.length){box.textContent='Autenticador já configurado.';return}
     const factor=await checked(auth.mfa.enroll({factorType:'totp',friendlyName:'Credit '+Date.now()}));
     challenge(root,auth,[factor],resume,async()=>{await auth.mfa.unenroll({factorId:factor.id});await resume()});
     const setup=root.querySelector('#setup');
     setup.textContent='Escaneie no aplicativo autenticador. Guarde o acesso ao aplicativo antes de confirmar. A confirmação encerra as demais sessões.';
     const image=new Image(210,210);
     image.alt='QR para configurar o autenticador';
     image.src=factor.totp.qr_code;
     setup.append(document.createElement('br'),image);
     const manual=document.createElement('details'),label=document.createElement('summary'),key=document.createElement('code');
     label.textContent='Configurar manualmente neste aparelho';
     key.textContent=factor.totp.secret;key.style.overflowWrap='anywhere';
     manual.append(label,key);setup.append(manual);
   }catch{box.textContent='Não foi possível ativar o autenticador.'}
   finally{button.disabled=false}
 };
}

// Navigation aid only. Authorization must be enforced by the database.
export async function returnForVerification(auth){
 const {data,error}=await auth.mfa.getAuthenticatorAssuranceLevel();
 if(error||!data||(data.nextLevel==='aal2'&&data.currentLevel!=='aal2')){
   location.replace('./index.html');
   return true;
 }
 return false;
}
