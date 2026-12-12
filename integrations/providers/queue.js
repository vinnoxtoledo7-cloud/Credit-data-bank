// Server only. Caller supplies a restricted SQL connection and verified events.
// No remote calls and no ledger writes. Connection must support query(sql, params).
import {createHash} from 'node:crypto';
import {reconcileConfirmed} from './reconciliation.js';
const providers=['mock','asaas','celcoin'];
export async function enqueueVerified(db,{provider,eventId,reference,raw},verify){
 if(!providers.includes(provider)||![eventId,reference].every(x=>typeof x==='string'&&/^[\w:.-]{1,200}$/.test(x))
    ||typeof raw!=='string'||!raw.length||raw.length>262144)throw Error('invalid_event');
 if(await verify({provider,eventId,reference,raw})!==true)throw Error('unverified');
 const hash=createHash('sha256').update(raw).digest('hex');
 const {rows}=await db.query(`insert into baas_private.integration_jobs as j
  (provider,event_id,resource_reference,payload_sha256,verified_at)
  values ($1,$2,$3,$4,now())
  on conflict(provider,environment,event_id) do update set event_id=j.event_id
   where j.payload_sha256=excluded.payload_sha256 and j.resource_reference=excluded.resource_reference
  returning id`,[provider,eventId,reference,hash]);
 if(!rows.length)throw Error('event_conflict');
 return rows[0].id;
}
export async function processSandboxJob(db,provider,lookup){
 if(!providers.includes(provider))throw Error('invalid_provider');
 await db.query(`update baas_private.integration_jobs set status='dead_letter',lease_token=null,
 lease_until=null,last_error_code='lease_expired' where provider=$1 and status='processing'
 and lease_until<=now() and attempts>=5`,[provider]);
 const {rows:[job]}=await db.query(`with candidate as (
 select id from baas_private.integration_jobs where provider=$1 and environment='sandbox' and attempts<5
 and ((status in ('pending','retry') and available_at<=now()) or (status='processing' and lease_until<=now()))
 order by available_at,created_at,id limit 1 for update skip locked)
 update baas_private.integration_jobs j set status='processing',attempts=attempts+1,
 lease_token=gen_random_uuid(),lease_until=now()+interval '60 seconds'
 from candidate c where j.id=c.id returning j.*`,[provider]);
 if(!job)return null;
 let code=null;
 try{
  const records=await lookup(job.resource_reference);
  if(records.internal.provider!==provider||records.internal.environment!=='sandbox'||
     records.internal.externalId!==job.resource_reference||!reconcileConfirmed(records).consistent)
   code='review_required';
 }catch{code='lookup_error'}
 const status=!code?'processed':code==='review_required'||job.attempts>=5?'dead_letter':'retry';
 const {rows}=await db.query(`update baas_private.integration_jobs set status=$3,last_error_code=$4,
  processed_at=case when $3='processed' then now() end,
  available_at=now()+interval '10 seconds'*power(2,attempts),lease_until=null,lease_token=null
  where id=$1 and lease_token=$2 and lease_until>now() returning status`,[job.id,job.lease_token,status,code]);
 if(!rows.length)throw Error('lease_lost');
 return status;
}
