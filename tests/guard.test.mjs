import test from 'node:test';
import assert from 'node:assert/strict';
import {documentNumber} from '../shared/document.js';
import {createCelcoinSandbox} from '../integrations/providers/celcoin.js';
import {createAsaasSandbox} from '../integrations/providers/asaas.js';
test('PF and PJ digit validation',()=>{
 for(const [type,d] of [['PF','529.982.247-25'],['PJ','04.252.011/0001-10'],['PJ','12.abc.345/01de-35']]){
  assert.equal(documentNumber(type,d),d.toUpperCase().replace(/\W/g,''));
  assert.equal(documentNumber(type,d.slice(0,-1)+'9'),null);
  assert.equal(documentNumber(type==='PF'?'PJ':'PF',d),null);
 }
 assert.equal(documentNumber('PF','11111111111'),null);
});
test('Celcoin isolated GET',async()=>{
 const c=createCelcoinSandbox({accessToken:'fake',fetchImpl:async(url,init)=>{
  assert.equal(url,'https://sandbox.openfinance.celcoin.dev/baas/v2/wallet/balance?Account=001');
  assert.equal(init.headers.Authorization,'Bearer fake');
  assert.equal(init.redirect,'error');assert.equal(init.method,'GET');return Response.json({ok:true})
 }});
 assert.deepEqual(await c.getBalance('001'),{ok:true});
 await assert.rejects(c.getBalance('001&x=2'),/invalid_account/);
 assert.throws(()=>createCelcoinSandbox(),/credentials/);
});
test('Celcoin sanitizes errors',async()=>{
 for(const fetchImpl of [async()=>{throw Error('secret')},async()=>new Response('secret',{status:403}),async()=>new Response('secret')]){
  await assert.rejects(createCelcoinSandbox({accessToken:'fake',fetchImpl}).getBalance('01'),/^Error: provider_(transport_error|http_403|invalid_response)$/);
 }
});
test('Asaas transfer and Pix queries',async()=>{
 const a=createAsaasSandbox({apiKey:'fake',fetchImpl:async(url,init)=>{
  assert.equal(init.method,'GET');return Response.json(url)
 }});
 assert.equal(await a.getTransfer('id'),'https://api-sandbox.asaas.com/v3/transfers/id');
 assert.equal(await a.listPixKeys(),'https://api-sandbox.asaas.com/v3/pix/addressKeys');
 assert.equal(await a.getPixTransaction('id'),'https://api-sandbox.asaas.com/v3/pix/transactions/id');
 assert.throws(()=>a.getTransfer('../'));
});
