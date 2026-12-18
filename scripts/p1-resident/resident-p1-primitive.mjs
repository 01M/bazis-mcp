/* Offline adapter core, no CAD binding or executable loader. */
import path from 'node:path';
const w=path.win32,hex=(s,n)=>typeof s==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(s);
const requireTrue=(ok,m)=>{if(!ok)throw Error(m)};
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
const exactKeys=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===keys.slice().sort().join(',');
const approvals=['engineeringApproved','productionApproved','mechanicalTravelVerified','historicalMeshVerified'];
const noApprovals=x=>approvals.every(k=>x?.[k]===false);
const cleanDir=(p,parent,re)=>typeof p==='string'&&same(w.resolve(p),p)&&w.isAbsolute(p)&&same(w.dirname(p),parent)&&re.test(w.basename(p));
const mandatory=(kind)=>kind==='p1-build'?['p1-manifest.json','base-copy.b3d','donor-copy.b3d','offline-copy-receipt.json']:['p1-manifest.json','candidate.b3d','build-report.json','reopen-receipt.json'];
const pathsOf=(dir,kind)=>Object.fromEntries(mandatory(kind).map(n=>[n,w.join(dir,n)]));
function shapePins(pins,required){
 requireTrue(exactKeys(pins,required),'Wrong typed pin inventory');
 for(const k of required)requireTrue(exactKeys(pins[k],['sha256','bytes'])&&hex(pins[k].sha256,64)&&Number.isSafeInteger(pins[k].bytes)&&pins[k].bytes>0&&pins[k].bytes<=128*1024*1024,'Invalid pinned file fingerprint');
}
const pinEqual=(a,b)=>a?.bytes===b?.bytes&&a?.sha256===b?.sha256;
const available=io=>typeof io.isRevoked==='function'&&io.isRevoked()===false;
const anchorReady=(host,io)=>same(io.activeDocument(),host.anchor)&&io.canonicalFile(host.anchor)&&pinEqual(io.fingerprint(host.anchor),host.anchorPin)&&typeof io.anchorClean==='function'&&io.anchorClean()===true;
const fresh=(r,now)=>Number.isSafeInteger(now)&&Number.isSafeInteger(r.startBefore)&&r.startBefore>now&&r.startBefore<=now+30000;
export function admitP1({request:r,approval:a,approvalSha,host,io}){
 const common=['schemaVersion','kind','revision','hostSha256','runId','nonce','approvalSha256','startBefore'];
 requireTrue(exactKeys(r,common)&&r.schemaVersion===1&&['p1-build','p1-reopen'].includes(r.kind),'Unknown or malformed resident request');
 requireTrue(hex(host.revision,40)&&hex(host.scriptSha256,64)&&r.revision===host.revision&&r.hostSha256===host.scriptSha256,'Wrong resident host version');
 requireTrue(hex(r.runId,32)&&hex(r.nonce,32)&&hex(approvalSha,64)&&r.approvalSha256===approvalSha&&fresh(r,io.now()),'Unbound or stale request');
 requireTrue(exactKeys(a,['schemaVersion','kind','runId','nonce','hostSha256','revision','pins'])&&a.schemaVersion===1&&a.kind===r.kind&&a.runId===r.runId&&a.nonce===r.nonce&&a.hostSha256===r.hostSha256&&a.revision===r.revision,'Detached approval does not bind request');
 const dir=w.join(host.lab,'movento-product-p1-'+r.runId), files=pathsOf(dir,r.kind),required=mandatory(r.kind);
 requireTrue(cleanDir(dir,host.lab,/^movento-product-p1-[a-f0-9]{32}$/)&&io.canonicalDirectory(dir),'Unsafe private directory');
 shapePins(a.pins,required);
 const checkInputs=()=>{requireTrue(io.canonicalDirectory(dir),'Private directory drift');for(const n of required){requireTrue(io.canonicalFile(files[n])&&pinEqual(io.fingerprint(files[n]),a.pins[n]),'Pinned resident input changed: '+n);}};
 requireTrue(available(io)&&anchorReady(host,io),'Private anchor not clean or authorization revoked');
 requireTrue(!io.exists(w.join(dir,r.kind+'-host-claimed'))&&!io.exists(w.join(dir,r.kind+'-host-result.json')),'Resident request already claimed');
 if(r.kind==='p1-build')requireTrue(!['candidate.b3d','build-report.json','build-attempted','save-attempted','independent-reopen-attempted'].some(n=>io.exists(w.join(dir,n))),'Build run not unused');
 else requireTrue(io.exists(w.join(dir,'build-attempted'))&&io.exists(w.join(dir,'save-attempted'))&&!io.exists(w.join(dir,'independent-reopen-attempted')),'Reopen requires completed distinct build and unused checked readback');
 checkInputs();
 return Object.freeze({dir,files,active:files[r.kind==='p1-build'?'base-copy.b3d':'candidate.b3d'],checkInputs});
}
export function residentP1Transaction(options){
 const {request:r,host,io}=options;const admitted=admitP1(options);
 requireTrue(fresh(r,io.now()),'Admission expired before claim');
 requireTrue(io.claimExclusive(w.join(admitted.dir,r.kind+'-host-claimed'),r.nonce),'Resident claim already taken');
 const completionBound=io.now()+120000;
 let result,reason=null,restored=false;
 const completionGate=()=>requireTrue(Number.isSafeInteger(io.now())&&io.now()<completionBound&&available(io),'Native completion deadline or revocation');
 try{
  requireTrue(fresh(r,io.now()),'Admission expired before private load');
  admitted.checkInputs();
  requireTrue(available(io)&&anchorReady(host,io),'Private anchor not clean or authorization revoked before load');
  requireTrue(io.loadPrivate(admitted.active)&&same(io.activeDocument(),admitted.active),'Could not open exact private input');
  requireTrue(fresh(r,io.now()),'Admission expired before native operation');admitted.checkInputs();
  if(r.kind==='p1-build'){
   result=io.buildOnly({directory:admitted.dir,paths:admitted.files,candidate:w.join(admitted.dir,'candidate.b3d')});
   requireTrue(result?.status==='P1PrivateSaved'&&noApprovals(result)&&io.canonicalFile(w.join(admitted.dir,'candidate.b3d'))&&pinEqual(io.fingerprint(w.join(admitted.dir,'candidate.b3d')),result.candidateFile),'Build result not independently pinnable');
  }else{
   result=io.reopenOnly({directory:admitted.dir,paths:admitted.files});
   requireTrue(result?.status==='P1ReadOnlyReopened'&&noApprovals(result)&&pinEqual(result.candidateFile,options.approval.pins['candidate.b3d']),'Read-only reopen rejected');
  }
  admitted.checkInputs();completionGate();
 }catch(e){reason=String(e.message).slice(0,500);}
 finally{
  try{requireTrue(io.canonicalFile(host.anchor)&&pinEqual(io.fingerprint(host.anchor),host.anchorPin),'Anchor input changed; do not load');const current=io.activeDocument();if(same(current,host.anchor)){
   requireTrue(anchorReady(host,io),'Anchor already active but cleanliness unproven; no recovery load');
  }else{
   const activeName=r.kind==='p1-build'?'base-copy.b3d':'candidate.b3d';
   requireTrue(same(current,admitted.active)&&io.canonicalFile(admitted.active)&&pinEqual(io.fingerprint(admitted.active),options.approval.pins[activeName]),'Foreign, unnamed or changed active model; recovery load forbidden');
   requireTrue(io.loadAnchor(host.anchor)&&anchorReady(host,io),'Could not restore clean exact anchor');
  }restored=true;}catch(e){reason=reason||String(e.message);}
 }
 if(reason||!restored){try{io.quarantine(admitted.dir,r.kind,reason||'Anchor not restored');}finally{io.terminalStop(reason||'Anchor not restored');}return {status:'P1ResidentTerminalStopped',anchorRestored:restored,reason,engineeringApproved:false,productionApproved:false};}
 const response={status:'P1ResidentAwaitingIndependentAcceptance',kind:r.kind,runId:r.runId,nonce:r.nonce,anchorRestored:true,candidateFile:result.candidateFile,engineeringApproved:false,productionApproved:false};
 try{completionGate();requireTrue(io.publishExclusive(w.join(admitted.dir,r.kind+'-host-result.json'),response),'Cannot publish unique native result');return response;}
 catch(e){reason=String(e.message);try{io.quarantine(admitted.dir,r.kind,reason);}finally{io.terminalStop(reason);}return {status:'P1ResidentTerminalStopped',anchorRestored:true,reason,engineeringApproved:false,productionApproved:false};}
}
