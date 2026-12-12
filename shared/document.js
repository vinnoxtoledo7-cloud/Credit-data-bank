export function documentNumber(type,value){
 const d=value.trim().toUpperCase().replace(/[. /-]/g,'');
 if(!(type==='PF'&&/^\d{11}$/.test(d)||type==='PJ'&&/^[A-Z0-9]{12}\d{2}$/.test(d))||/^(.)\1+$/.test(d))return null;
 for(let j=d.length-2;j<d.length;j++){
  let total=0;
  for(let i=0;i<j;i++)total+=(d.charCodeAt(i)-48)*(type==='PF'?j-i+1:2+(j-i-1)%8);
  if((11-total%11)%11%10!==Number(d[j]))return null;
 }
 return d;
}
