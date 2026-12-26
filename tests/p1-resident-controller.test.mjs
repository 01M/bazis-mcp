import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {createResidentController,encode} from '../scripts/p1-resident/resident-controller.mjs';
const w=path.win32,sha=b=>createHash('sha256').update(b).digest('hex'),fp=b=>({sha256:sha(b),bytes:b.length});
const setup=(kind='p1-build',fault)=>{
 const lab='C:\\Lab',anchor=w.join(lab,'anchor.B3D'),runId='a'.repeat(32),dir=w.join(lab,'movento-product-p1-'+runId);
 const nonce='b'.repeat(32),revision='c'.repeat(40),hostSha256='d'.repeat(64);
 const files=new Map(),p=n=>w.join(dir,n),add=(n,value)=>files.set(p(n),Buffer.from(value??n));
 const pins={}, pinNames=kind==='p1-build'?['p1-manifest.json','base-copy.b3d','donor-copy.b3d','offline-copy-receipt.json']:['p1-manifest.json','candidate.b3d','build-report.json','reopen-receipt.json'];
 for(const n of pinNames){add(n);pins[n]=fp(files.get(p(n)))}
 if(kind==='p1-reopen'){add('build-attempted');add('save-attempted')}
 files.set(anchor,Buffer.from('anchor'));
 const host={lab,anchor,revision,scriptSha256:hostSha256,anchorPin:fp(files.get(anchor))};
 let active=anchor, now=10, calls=[],stops=[],quarantines=[],permit=true,returnBad=false,anchorLoads=0,privateLoads=0,revoked=false,anchorReads=0;
 const documents={grant:encode({schemaVersion:1,kind,runId,nonce,hostSha256,revision,pins})};
 const trusted={grant:sha(documents.grant)};
 const request={schemaVersion:1,kind,runId,nonce,hostSha256,revision,approvalSha256:trusted.grant,startBefore:39};
 const assertion=kind=>{calls.push(kind);assert.equal(active,p(kind==='build'?'base-copy.b3d':'candidate.b3d'));if(returnBad)throw Error('native failure');
  if(kind==='build')add('candidate.b3d');
  if(fault==='foreign')active='C:\\Foreign.b3d';
  if(fault==='late')now=120010;
  return {status:kind==='build'?'P1PrivateSaved':'P1ReadOnlyReopened',candidateFile:fp(files.get(p('candidate.b3d'))),engineeringApproved:false,productionApproved:false,mechanicalTravelVerified:false,historicalMeshVerified:false};};
 const ctl=createResidentController({host,stock:r=>['stock',r],readDetached:n=>documents[n],approvedPin:n=>trusted[n],
 ports:{now:()=>now,activeDocument:()=>active,canonicalDirectory:x=>x===dir,canonicalFile:x=>files.has(x),fingerprint:x=>fp(files.get(x)),exists:x=>files.has(x),
 claimExclusive:(x,n)=>!files.has(x)&&(files.set(x,Buffer.from(n)),true),loadPrivate:x=>(privateLoads++,fault==='partial'?(active='C:\\Foreign.b3d',false):(active=x,true)),loadAnchor:x=>(anchorLoads++,active=x,true),isRevoked:()=>revoked||(fault==='revoked'&&calls.length>0),anchorClean:()=>++anchorReads>0&&fault!=='dirty'&&!(fault==='dirtyBeforeLoad'&&anchorReads>1),
 buildOnly:()=>assertion('build'),reopenOnly:()=>assertion('reopen'),
 quarantine:(...x)=>quarantines.push(x),terminalStop:r=>stops.push(r),publishExclusive:(x,r)=>!files.has(x)&&(files.set(x,encode(r)),true),
 verifyAcceptanceState:proof=>permit&&active===anchor&&sha(files.get(p(kind+'-host-result.json')))===proof.resultSha256},
 acceptanceMs:20});
 return {ctl,request,documents,trusted,anchor,anchorLoads:()=>anchorLoads,privateLoads:()=>privateLoads,revoke:()=>revoked=true,active:()=>active,calls,stops,quarantines,clock:v=>now=v,bad:()=>returnBad=true,deny:()=>permit=false,
 receipt(result,overrides={}){documents.receipt=encode({schemaVersion:1,kind,runId,nonce,hostSha256,resultSha256:sha(encode(result)),verified:true,productionApproved:false,...overrides});trusted.receipt=sha(documents.receipt);}};
};
for(const k of ['p1-build','p1-reopen'])test(k+' exact route, restores anchor and requires verified receipt',()=>{
 const f=setup(k),r=f.ctl.dispatch(f.request);
 assert.equal(f.active(),f.anchor); assert.deepEqual(f.calls,[k.slice(3)]); assert.equal(f.ctl.tick(),'awaiting');
 assert.throws(()=>f.ctl.dispatch({kind:'stock'}),/unavailable/);
 f.receipt(r); assert.equal(f.ctl.accept(),true);
 assert.deepEqual(f.ctl.dispatch({kind:'stock'}),['stock',{kind:'stock'}]); assert.equal(f.calls.length,1);
 assert.throws(()=>f.ctl.accept(),/No eligible/);assert.throws(()=>f.ctl.dispatch(f.request),/already claimed/);
});
test('wrong raw grant bytes denied before loading/CAD',()=>{const f=setup();f.documents.grant=Buffer.from('{}');assert.throws(()=>f.ctl.dispatch(f.request),/raw pin mismatch/);assert.equal(f.active(),f.anchor);assert.deepEqual(f.calls,[]);});
test('duplicate JSON member denied even on matching raw SHA',()=>{const f=setup();f.documents.grant=Buffer.from(f.documents.grant.toString().replace('"schemaVersion":1','"schemaVersion":1,"schemaVersion":1'));f.trusted.grant=sha(f.documents.grant);f.request.approvalSha256=f.trusted.grant;assert.throws(()=>f.ctl.dispatch(f.request),/Noncanonical/);assert.deepEqual(f.calls,[]);});
test('request cannot self-pin grant',()=>{const f=setup();f.request.approvalSha256='e'.repeat(64);assert.throws(()=>f.ctl.dispatch(f.request),/independently pinned/);assert.deepEqual(f.calls,[]);});
test('native fault restores and quarantines, terminal stop',()=>{const f=setup();f.bad();assert.equal(f.ctl.dispatch(f.request).status,'P1ResidentTerminalStopped');assert.equal(f.active(),f.anchor);assert.equal(f.quarantines.length,1);assert.equal(f.stops.length,1);assert.equal(f.ctl.tick(),'stopped');});
test('missed acceptance expires even though good result and anchor',()=>{const f=setup();f.receipt(f.ctl.dispatch(f.request));f.clock(30);assert.equal(f.ctl.tick(),'stopped');assert.throws(()=>f.ctl.accept(),/No eligible/);assert.equal(f.stops.length,1);});
test('mismatched receipt with correct raw pin revokes reuse',()=>{const f=setup();f.receipt(f.ctl.dispatch(f.request),{resultSha256:'e'.repeat(64)});assert.throws(()=>f.ctl.accept(),/rejected/);assert.equal(f.ctl.tick(),'stopped');});
test('detached receipt cannot override drift from independent check',()=>{const f=setup();f.receipt(f.ctl.dispatch(f.request));f.deny();assert.throws(()=>f.ctl.accept(),/rejected/);assert.equal(f.ctl.tick(),'stopped');});
test('dirty anchor is never replaced before admission or immediately before loading',()=>{for(const fault of ['dirty','dirtyBeforeLoad']){const f=setup('p1-build',fault);if(fault==='dirty')assert.throws(()=>f.ctl.dispatch(f.request),/anchor not clean/);else assert.equal(f.ctl.dispatch(f.request).status,'P1ResidentTerminalStopped');assert.equal(f.active(),f.anchor);assert.equal(f.privateLoads(),0);assert.equal(f.anchorLoads(),0);assert.deepEqual(f.calls,[]);}});
test('revocation while awaiting overrides a correctly pinned receipt',()=>{const f=setup();f.receipt(f.ctl.dispatch(f.request));f.revoke();assert.throws(()=>f.ctl.accept(),/No eligible/);assert.equal(f.ctl.tick(),'stopped');assert.equal(f.stops.length,1);});
test('edited receipt bytes after pin revoke reuse',()=>{const f=setup();f.receipt(f.ctl.dispatch(f.request));f.documents.receipt=Buffer.from('{}');assert.throws(()=>f.ctl.accept(),/raw pin/);assert.equal(f.ctl.tick(),'stopped');});


test('foreign active after callback is never replaced with anchor',()=>{const f=setup('p1-build','foreign');const r=f.ctl.dispatch(f.request);assert.equal(r.status,'P1ResidentTerminalStopped');assert.equal(r.anchorRestored,false);assert.match(r.reason,/Foreign/);assert.equal(f.active(),'C:\\Foreign.b3d');assert.equal(f.anchorLoads(),0);});
test('partial private load leaving unrelated scene never loads anchor',()=>{const f=setup('p1-build','partial');const r=f.ctl.dispatch(f.request);assert.equal(r.status,'P1ResidentTerminalStopped');assert.equal(r.anchorRestored,false);assert.deepEqual(f.calls,[]);assert.equal(f.anchorLoads(),0);});
test('long synchronous result or revoked session never publishes success',()=>{for(const fault of ['late','revoked']){const f=setup('p1-build',fault);const r=f.ctl.dispatch(f.request);assert.equal(r.status,'P1ResidentTerminalStopped');assert.match(r.reason,/deadline or revocation/);assert.equal(f.active(),f.anchor);assert.equal(f.quarantines.length,1);}});
