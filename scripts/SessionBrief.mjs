// Read-only handoff. Never starts BAZIS, consumes grants or certifies liveness.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {canonical,read} from './local-preparation.mjs';
import {describeWorkerFailure} from './worker-diagnostics.mjs';

const json=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));
const get=(d,n)=>fs.existsSync(path.join(d,n))?json(path.join(d,n)):null;
const has=(d,n)=>fs.existsSync(path.join(d,n));
const text=v=>typeof v==='string'?v.slice(0,180):null;
const num=v=>Number.isFinite(v)?v:null;
const bool=v=>typeof v==='boolean'?v:null;
const diff=d=>d===null?null:({field:text(d?.field),row:text(d?.row),actualRow:text(d?.actualRow),expected:num(d?.expected),actual:num(d?.actual)});
export function summarizeProbeReport(report){
 if(!report)return null;
 const stages=['afterImport','adjusted','placed','numbered','committed','reopened','restoredSetting','reopenedOriginal'];
 return {status:text(report.status),restored:bool(report.restored),message:text(report.message),recoveryError:text(report.recoveryError),
   originalAccuracy:num(report.originalAccuracy??report.initialAccuracy),fineAccuracy:num(report.fineAccuracy),
   results:(Array.isArray(report.results)?report.results:[]).slice(0,16).map(r=>{
     if(typeof r.mode==='string'){
       return {mode:text(r.mode),status:text(r.status),message:text(r.message),
         ...Object.fromEntries(stages.filter(k=>Array.isArray(r[k])).map(k=>[k,r[k].slice(0,4).map(diff)]))};
     }
     return {requested:num(r.requested),before:num(r.beforeImport?.mesh?.triangles),imported:num(r.afterImport?.mesh?.triangles),
       adjusted:num(r.afterPostImportAccuracy?.mesh?.triangles),restored:num(r.afterRestoreAccuracy?.mesh?.triangles),
       exactImport:bool(r.exactOriginalMesh),exactRestore:bool(r.restoreExactOriginalMesh)};
   })};
}
export function localSessionBrief(lab){
 if(!lab||!fs.existsSync(lab))return {labPresent:false,hosts:[],workers:[],probes:[],extensions:[],measured:[]};
 canonical(lab);
 const dirs=fs.readdirSync(lab,{withFileTypes:true}).filter(e=>e.isDirectory()&&!e.isSymbolicLink());
 function recent(pattern,manifest,limit,describe){
   return dirs.filter(e=>pattern.test(e.name)).map(e=>path.join(lab,e.name))
     .map(d=>{try{canonical(d);const f=path.join(d,manifest);canonical(f);return {d,time:fs.statSync(f).mtimeMs};}catch{return null;}})
     .filter(Boolean).sort((a,b)=>b.time-a.time||a.d.localeCompare(b.d)).slice(0,limit)
     .map(({d})=>{try{return {id:path.basename(d),...describe(d,json(path.join(d,manifest)))};}
       catch(error){return {id:path.basename(d),status:'unreadable',message:text(error.message)};}});
 }
 return {labPresent:true,
   hosts:recent(/^host-[a-f0-9]{32}$/,'host.json',3,(d,m)=>{
     const ready=get(d,'host-ready.json'),stopped=get(d,'host-stopped.json');
     return {revision:text(m.Revision),readyMarker:!!ready,stoppedMarker:!!stopped,stopRequested:has(d,'stop.json'),
       requestPresent:has(d,'request.json'),batchStopped:has(d,'batch-stopped.json'),
       attempted:has(d,'host-attempted'),message:text(stopped?.message),liveness:'unknown'};
   }),
   measured:recent(/^measured-[a-f0-9]{32}$/,'manifest.json',8,(d,m)=>{
     // Observations only. Review-MeasuredBatch validates these files and the model.
     const terminal=get(d,'resident-result.json'),complete=get(d,'host-complete.json');
     return {revision:text(m.revision),resident:m.resident===true,attempted:has(d,'draft-attempted'),
       claimed:has(d,'host-claimed'),rejected:has(d,'host-measured-rejected.json'),
       hostFailure:has(d,'host-failure.json'),failurePresent:has(d,'failure.json'),
       receiptPresent:has(d,'receipt.json'),status:text(terminal?.status),stage:text(terminal?.stage),
       hostComplete:!!complete,hostAnchorRestored:bool(complete?.anchorRestored),liveness:'unknown'};
   }),
   workers:recent(/^movento-worker-[a-f0-9]{32}$/,'session.json',3,(d,m)=>{
     const terminal=get(d,'resident-result.json');
     return {revision:text(m.Revision),family:text(m.Family??m.Mode),status:text(terminal?.status),stage:text(terminal?.stage),
       anchorRestored:bool(terminal?.anchorRestored),attempted:has(d,'worker-attempted'),claimed:has(d,'host-claimed'),
       evidence:describeWorkerFailure(lab,d)};
   }),
   extensions:recent(/^extension-probe-[a-f0-9]{32}$/,'probe.json',5,(d,m)=>{
     const native=get(d,'report.json'),terminal=get(d,'resident-result.json'),complete=get(d,'host-complete.json');
     return {revision:text(m.Revision),rear:bool(m.Rear),drawer:bool(m.Drawer),plannedPanels:num(m.PlannedPanels),plannedHoles:num(m.PlannedHoles),
       attempted:has(d,'attempted'),claimed:has(d,'host-claimed'),candidatePresent:has(d,'candidate.b3d'),nativeStatus:text(native?.status),
       stage:text(native?.stage??terminal?.stage),message:text(native?.message??terminal?.message),restored:bool(native?.restored),
       panels:num(native?.panels),calculatedHoles:num(native?.calculatedHoles),receiptStatus:text(terminal?.status),anchorRestored:bool(complete?.anchorRestored),
       rejected:has(d,'host-extension-rejected.json'),liveness:'unknown',published:false};
   }),
   probes:recent(/^mesh-probe-[a-f0-9]{32}$/,'probe.json',3,(d,m)=>{
     const report=get(d,'report.json');
     return {revision:text(m.Revision),mode:text(m.Mode),attempted:has(d,'attempted'),reportPresent:!!report,report:summarizeProbeReport(report)};
   })};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.length!==2)throw Error('Usage: node scripts/SessionBrief.mjs');
 const root=fileURLToPath(new URL('../',import.meta.url)),git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
 const revision=git('rev-parse','HEAD'),trackedDirty=!!git('status','--porcelain','--untracked-files=no');
 const local=localSessionBrief(process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'BazisMcpLab'));
 console.log(JSON.stringify({status:'ReadOnlySessionBrief',revision,trackedDirty,node:process.version,...local},null,2));
}
