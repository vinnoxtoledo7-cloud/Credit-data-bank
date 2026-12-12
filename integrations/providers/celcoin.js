// Server only. https://developers.celcoin.com.br/reference/consultar-saldo
export function createCelcoinSandbox({accessToken,fetchImpl=fetch}={}){
 if(typeof accessToken!=='string'||!accessToken.trim()||/\s/.test(accessToken))throw Error('sandbox_credentials_required');
 return Object.freeze({provider:'celcoin',mode:'SANDBOX',async getBalance(account){
  if(typeof account!=='string'||!/^\d{1,32}$/.test(account))throw Error('invalid_account');
  const url=new URL('https://sandbox.openfinance.celcoin.dev/baas/v2/wallet/balance');
  url.searchParams.set('Account',account);
  let response;
  try{
   response=await fetchImpl(url.href,{method:'GET',redirect:'error',cache:'no-store',
    signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+accessToken,accept:'application/json'}});
  }catch{throw Error('provider_transport_error')}
  if(!response.ok)throw Error('provider_http_'+response.status);
  try{return await response.json()}catch{throw Error('provider_invalid_response')}
 }});
}
