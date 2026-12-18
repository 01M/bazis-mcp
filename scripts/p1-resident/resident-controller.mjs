import {createHash} from 'node:crypto';
import {residentP1Transaction} from './resident-p1-primitive.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const fail=m=>{throw Error(m)};
const keys=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&JSON.stringify(Object.keys(x).sort())===JSON.stringify(k.slice().sort());
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[0-9a-f]+$/.test(x);
export const encode=x=>Buffer.from(JSON.stringify(x)+'\n','utf8');
function decode(raw,pin){
 if(!Buffer.isBuffer(raw)||raw.length>32768||!hex(pin,64)||sha(raw)!==pin)fail('Detached raw pin mismatch');
 const x=JSON.parse(raw.toString('utf8'));if(!raw.equals(encode(x)))fail('Noncanonical detached document');
 return x;
}
const detached=(read,kind,runId,nonce,pin)=>decode(read(kind,runId,nonce),pin);
export function createResidentController({stock,ports,host,readDetached,approvedPin,acceptanceMs=15000}){
 if(!Number.isSafeInteger(acceptanceMs)||acceptanceMs<1||acceptanceMs>30000)fail('Invalid receipt window');
 let state='idle', pending;
 const stop=reason=>{state='stopped'; pending=undefined;ports.terminalStop(reason);};
 const tick=()=>{if(state==='awaiting'){let current=false;try{current=ports.isRevoked()===false&&ports.now()<pending.until;}catch{}if(!current)stop('Independent acceptance expired or revoked');}return state;};
 function dispatch(r){
  if(tick()!=='idle')fail('Resident host unavailable');
  if(!['p1-build','p1-reopen'].includes(r?.kind))return stock(r);
  if(!hex(r.runId,32)||!hex(r.nonce,32))fail('Invalid detached locator');
  const pin=approvedPin('grant',r.runId,r.nonce);
  if(pin!==r.approvalSha256)fail('Grant is not independently pinned');
  const approval=detached(readDetached,'grant',r.runId,r.nonce,pin);
  state='running';
  try{
   const result=residentP1Transaction({request:r,approval,approvalSha:pin,host,io:{...ports,
      terminalStop:stop}});
   if(result.status!=='P1ResidentAwaitingIndependentAcceptance')return result;
   const now=ports.now();
   if(!Number.isSafeInteger(now)||!Number.isSafeInteger(now+acceptanceMs))fail('Invalid receipt deadline');
   pending=Object.freeze({kind:r.kind,runId:r.runId,nonce:r.nonce,resultSha256:sha(encode(result)),until:now+acceptanceMs});
   state='awaiting';return result;
  }catch(e){
   // Failed admission before exclusive claim leaves anchor untampered, but this
   // controller conservatively revokes the session after any attempted transaction.
   if(state!=='stopped')stop(String(e.message).slice(0,500));throw e;
  }
 }
 function accept(){
  if(tick()!=='awaiting')fail('No eligible independent acceptance');
  const p=pending;
  try{
   const pin=approvedPin('receipt',p.runId,p.nonce), r=detached(readDetached,'receipt',p.runId,p.nonce,pin);
   if(!keys(r,['schemaVersion','kind','runId','nonce','hostSha256','resultSha256','verified','productionApproved'])||r.schemaVersion!==1||
      r.kind!==p.kind||r.runId!==p.runId||r.nonce!==p.nonce||r.hostSha256!==host.scriptSha256||
      r.resultSha256!==p.resultSha256||r.verified!==true||r.productionApproved!==false||
      ports.now()>=p.until||!ports.verifyAcceptanceState(p))fail('Independent acceptance rejected');
   if(tick()!=='awaiting')fail('Acceptance missed its deadline');
   pending=undefined;state='idle';return true;
  }catch(e){if(state!=='stopped')stop(String(e.message).slice(0,500));throw e;}
 }
 return Object.freeze({dispatch,accept,tick});
}
