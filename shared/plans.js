export async function plan(db,action_name,batch_ref=null,account_ref=null){
 const {data,error}=await db.rpc('credit_payroll_plan',{action_name,batch_ref,account_ref});
 if(error||!data)throw Error('Consulta indisponível');
 return data;
}
const brl=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export function breakdown(row){
 return 'Disponível '+brl(row.available)+' · Reservado '+brl(row.reserved)+' · Bloqueado '+brl(row.blocked)+' · Vencido a processar (incluído na reserva) '+brl(row.pending);
}
export async function schedule(db,batch,refresh,valid){
 const area=document.getElementById('schedule-area'),manual=document.getElementById('simulate'),source=document.getElementById('funding');
 if(batch.payment_timing!=='scheduled'){manual.hidden=false;return}
 let current;
 try{current=await plan(db,'status',batch.id)}
 catch{if(valid())area.textContent='Não foi possível verificar a reserva. Atualize a página.';return}
 if(!valid())return;
 const state=current.state;
 const status=document.createElement('p'),button=document.createElement('button');
 area.replaceChildren(status);
 const label={reserved:'Saldo reservado. Execução automática na data prevista, com verificação a cada cinco minutos.',cancelled:'Reserva cancelada. Sem execução automática.',failed:'Falha no agendamento. Reserva liberada. Confira saldo e limites antes de simular manualmente.',completed:'Simulação concluída. Atualize o relatório.'};
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
 const due=batch.scheduled_date<=today;
 status.textContent=(label[state]||'Sem reserva. O agendamento automático exige confirmação da origem.')+(state?' · '+brl(current.amount)+' · Conta '+current.account_id:'');
 manual.hidden=!due||state==='reserved'||state==='completed';
 if(state&&state!=='reserved'||!state&&batch.scheduled_date<today)return;
 const cancel=state==='reserved';
 button.textContent=cancel?'Cancelar reserva':'Reservar e programar simulação';
 button.type='button';area.append(button);
 button.onclick=async()=>{
  if(!valid())return;
  const account=source.value;
  if(!cancel&&!account){status.textContent='Selecione uma origem.';return}
  const confirmation=cancel?'Cancelar somente a reserva e liberar o saldo?':('Confirmar a simulação automática de '+document.getElementById('total').textContent+' na conta '+source.selectedOptions[0].textContent+' para '+batch.scheduled_date+'? Nenhum pagamento real será enviado.');
  if(!confirm(confirmation))return;
  button.disabled=true;manual.hidden=true;
  try{
   await plan(db,cancel?'cancel':'reserve',batch.id,cancel?null:account);
   if(valid())await refresh();
  }catch{
   status.textContent='Confirmação indisponível. Recarregue para conferir a reserva, os limites e o saldo.';
   button.disabled=false;
  }
 };
}
