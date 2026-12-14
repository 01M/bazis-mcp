// Local operator only: derive an isolated copy from a verified synthetic cabinet.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {cabinetAcceptanceLayout} from './cabinet-probe-layout.mjs';

const check=(ok,message)=>{if(!ok)throw new Error(message);};
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
function canonical(p) {
  check(path.isAbsolute(p)&&same(path.resolve(p),p),'Expected canonical absolute path.');
  for(let q=p;;q=path.dirname(q)){
    check(!fs.lstatSync(q).isSymbolicLink(),'Link in laboratory path.');
    if(path.dirname(q)===q)break;
  }
  check(same(fs.realpathSync(p),p),'Noncanonical path.');
}
function read(p,limit=4*1024*1024){
  canonical(p);
  const st=fs.statSync(p);
  check(st.isFile()&&st.nlink===1&&st.size>0&&st.size<=limit,'Unexpected laboratory file.');
  return fs.readFileSync(p);
}
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const [arg,authorize,...extra]=process.argv.slice(2);
check(process.platform==='win32'&&arg&&authorize==='--authorize'&&extra.length===0,
 'Usage: node scripts/Prepare-HardwareLab.mjs <verified cabinet run directory> --authorize');
const local=process.env.LOCALAPPDATA;
check(local&&path.isAbsolute(local),'LOCALAPPDATA missing.');
const lab=path.join(local,'BazisMcpLab'), run=path.resolve(arg);
canonical(lab);canonical(run);
check(same(path.dirname(run),lab)&&/^cabinet-[a-f0-9]{32}$/i.test(path.basename(run)),
 'Expected verified cabinet laboratory directory.');
const fixture=read(path.join(run,'model.b3d'));
check(fixture.length===31158&&digest(fixture)==='fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b','Original fixture mismatch.');
for(const name of ['probe-failure.json','reopen-failure.json'])
 check(!fs.existsSync(path.join(run,name)),'Previous laboratory failed.');
const json=name=>JSON.parse(read(path.join(run,name)).toString('utf8'));
const plan=json('expected-plan.json'), saved=json('save-result.json'), reopened=json('reopen-result.json');
const layout=cabinetAcceptanceLayout(plan.spec);
check(JSON.stringify(layout)===JSON.stringify(plan)&&layout.spec.doors==='overlay-double16',
 'Expected a planner-derived double-door cabinet.');
check(saved.status==='saved-reopen-required'&&saved.saved===true&&saved.relativePath==='export/result.b3d'&&
 reopened.status==='reopened-verified'&&reopened.sourceUnchanged===true&&reopened.drilling?.matched===true&&
 reopened.nativeCalculatedHoles===16&&reopened.objects===4+layout.placements.length+8&&
 reopened.panelCount===1+layout.placements.length,'Cabinet roundtrip not verified.');
const source=path.join(run,'export','result.b3d'),bytes=read(source,64*1024*1024),sha256=digest(bytes);
check(bytes.subarray(0,4).toString('ascii')==='BZ85'&&saved.bytes===bytes.length&&
 reopened.bytes===bytes.length&&saved.sha256===sha256&&reopened.sha256===sha256,'Saved hash mismatch.');
const dir=path.join(lab,'hardware-'+crypto.randomUUID().replaceAll('-',''));
fs.mkdirSync(dir);canonical(dir);
const filename=path.join(dir,'model.b3d');
fs.writeFileSync(filename,bytes,{flag:'wx'});
check(digest(read(filename,64*1024*1024))===sha256,'Copy mismatch.');
const grant={filename,source,sha256,bytes:bytes.length,layout,expiresAt:Date.now()+15*60*1000};
const runtime=fs.readFileSync(new URL('../bridge/cabinet-runtime.js',import.meta.url),'utf8');
const template=fs.readFileSync(new URL('../bridge/probes/10-catalog-hinges.js',import.meta.url),'utf8');
const slot='const grant = null; // BAZIS_HARDWARE_GRANT';
check(template.split(slot).length===2,'Unexpected template.');
const script=path.join(dir,'hinges.js');
fs.writeFileSync(script,runtime+'\n'+template.replace(slot,()=> 'const grant = '+JSON.stringify(grant)+'; // BAZIS_HARDWARE_GRANT'),{flag:'wx'});
console.log(JSON.stringify({ModelPath:filename,ScriptPath:script,ReportPath:path.join(dir,'hardware-result.json'),
 FailurePath:path.join(dir,'hardware-failure.json'),ExpectedMounts:4,ExpiresInMinutes:15,SavesAuthorized:0}));
