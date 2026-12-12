// No credentials or financial records. A new login starts a fresh idle interval.
export function watchSession(auth,timeout=15*60*1000){
 let active=false,last=Date.now(),ended=false;
 const key='credit:last-use';
 function read(){try{return Number(localStorage.getItem(key))||0}catch{return 0}}
 function touch(){
  if(!active||ended)return;
  if(check())return;
  last=Date.now();
  try{localStorage.setItem(key,String(last))}catch{}
 }
 function check(){
  if(!active||ended)return ended;
  const latest=Math.max(last,read());
  if(Date.now()-latest<timeout&&latest<=Date.now()+1000)return false;
  ended=true;
  document.body.replaceChildren();
  const main=document.createElement('main'),button=document.createElement('button');
  main.className='card panel';main.textContent='Sessão bloqueada por inatividade. ';
  button.textContent='Encerrar sessão';
  button.onclick=async()=>{
   try{const {error}=await auth.signOut({scope:'local'});if(error)throw error;location.replace('/')}
   catch{button.textContent='Tentar encerrar novamente'}
  };
  main.append(button);document.body.append(main);button.click();return true;
 }
 auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_OUT'){active=false;location.replace('/');return}
  if(!session||active)return;
  active=true;
  if(event==='INITIAL_SESSION')last=read()||Date.now();
  queueMicrotask(touch);
 });
 for(const ev of ['pointerdown','keydown','wheel','touchstart'])addEventListener(ev,touch,{passive:true,capture:true});
 addEventListener('pageshow',e=>{if(e.persisted)location.reload();else check()});
 document.addEventListener('visibilitychange',check);
 setInterval(check,10000);
}
