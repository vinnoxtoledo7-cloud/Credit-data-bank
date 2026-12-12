import {plan} from './plans.js';
const brl=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const cents=n=>{
  if(n==null || !Number.isSafeInteger(Math.round(Number(n)*100))) throw Error();
  return Math.round(Number(n)*100);
};
async function rows(query) {
  const {data,error}=await query;
  if(error || !Array.isArray(data)) throw Error();
  return data;
}
export function dashboard(root,db,owner) {
  const output=['balance-amount','today-in','today-out'].map(id=>root.querySelector('#'+id));
  const eye=root.querySelector('#toggle-balance');
  const caption=root.querySelector('.balance-caption');
  let detail='';
  let hidden=false, values=['…','…','…'], busy=false;
  function paint(){
    output.forEach((node,i)=>node.textContent=hidden?'••••••':values[i]);
    root.querySelector('#position').textContent=hidden?'':detail;
    eye.setAttribute('aria-label',hidden?'Mostrar valores':'Ocultar valores');
  }
  eye.onclick=()=>{hidden=!hidden;paint()};
  async function refresh(){
    if(busy || !root.isConnected || document.hidden)return;
    busy=true;detail='';
    try {
      const accounts=await rows(db.from('credit_accounts').select('id').eq('owner_id',owner).eq('status','sandbox'));
      const ids=accounts.map(x=>x.id);
      if(!ids.length){
        values=['—','—','—'];caption.textContent='Nenhuma conta simulada cadastrada';return;
      }
      const balances=await plan(db,'balances');
      const total=key=>ids.reduce((s,id)=>s+cents(balances.find(x=>x.account_id===id)?.[key]),0);
      const sum=total('available');
      detail='Contábil '+brl.format(total('balance')/100)+' · Reservado '+brl.format(total('reserved')/100)+' · Bloqueado '+brl.format(total('blocked')/100)+' · Pendente dentro da reserva '+brl.format(total('pending')/100);
      values=[brl.format(sum/100),'—','—'];
      caption.textContent='Total simulado de '+ids.length+' conta(s) · Hoje em Brasília';
      const start=new Date(Date.now()-10800000).toISOString().slice(0,10)+'T00:00:00-03:00';
      let credit=0,debit=0;
      try{
        for(let offset=0;;offset+=250){
          const items=await rows(db.from('credit_account_ledger').select('amount').in('account_id',ids)
            .gte('created_at',start).order('created_at').order('id').range(offset,offset+249));
          for(const item of items){
            const n=cents(item.amount);
            if(n>0) credit+=n;else debit-=n;
          }
          if(items.length<250)break;
          if(offset>=9750)throw Error();
        }
        values[1]=brl.format(credit/100);values[2]=brl.format(debit/100);
      }catch{caption.textContent+=' · Movimentação diária indisponível'}
    }catch{
      values=['—','—','—'];caption.textContent='Saldo indisponível. Nova consulta automática em até 60 s.';
    }finally{busy=false;paint()}
  }
  const timer=setInterval(refresh,60000);
  window.addEventListener('focus',refresh);
  window.addEventListener('pageshow',refresh);
  document.addEventListener('visibilitychange',refresh);
  paint();refresh();
  return ()=>{
    clearInterval(timer);
    window.removeEventListener('focus',refresh);
    window.removeEventListener('pageshow',refresh);
    document.removeEventListener('visibilitychange',refresh);
  };
}
