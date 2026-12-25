// Shared local preparation only. No native runtime imports or remote paths.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {prepareWorkerBundle,bundleResidentHost,currentCleanRevision} from './product-worker-bundle.mjs';
import {loadMeasuredDraftSources,bundleMeasuredDraftLibrary} from './measured-draft-bundle.mjs';

export const check=(ok,message)=>{if(!ok)throw Error(message);};
export const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
export const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
export const fileEvidence=b=>({bytes:b.length,sha256:hash(b)});
export const write=(f,o)=>fs.writeFileSync(f,JSON.stringify(o,null,2),{flag:'wx'});
export function canonical(f){
  check(path.isAbsolute(f)&&same(path.resolve(f),f),'Noncanonical path.');
  for(let p=f;;p=path.dirname(p)){
    check(!fs.lstatSync(p).isSymbolicLink(),'Link in path.');
    if(path.dirname(p)===p)break;
  }
  check(same(fs.realpathSync(f),f),'Noncanonical path.');
}
export function read(f,limit,{singleLink=false}={}){
  canonical(f);const st=fs.statSync(f);
  check(st.isFile()&&(!singleLink||st.nlink===1)&&st.size>0&&st.size<=limit,'Wrong input file.');
  const data=fs.readFileSync(f);check(data.length===st.size,'Input changed.');return data;
}
export function newRun(lab,prefix){
  const dir=path.join(lab,prefix+crypto.randomUUID().replaceAll('-',''));
  fs.mkdirSync(dir);canonical(dir);return dir;
}
const source=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
// Preserve each original bundle's optional adapter set and grant/session fields.
export function prepareSession(dir,data,grant,metadata,extras={},revision){
  const initialModel=path.join(dir,'model.b3d'),script=path.join(dir,'worker.js');
  const bundled=prepareWorkerBundle({...workerSources(grant),grant:{...grant,directory:dir,initialModel}},revision);
  const grantText=JSON.stringify(bundled.grant);
  fs.writeFileSync(initialModel,data,{flag:'wx'});fs.mkdirSync(path.join(dir,'jobs'));
  for(const [name,value] of Object.entries(extras))write(path.join(dir,name),value);
  fs.writeFileSync(script,bundled.script,{flag:'wx'});
  fs.writeFileSync(path.join(dir,'grant.json'),grantText,{flag:'wx'});
  const session={...bundled.session,GrantSha256:hash(grantText),...metadata,RunDirectory:dir,ModelPath:initialModel,ScriptPath:script};
  write(path.join(dir,'session.json'),session);return session;
}

export function workerSources(grant){
  return {runtime:source('../bridge/build-reference-movento.js'),
    planner:source('./reference-plan.mjs'),worker:source('../bridge/product-worker.js'),
    bridge:source('../bridge/bazis-bridge.js'),
    ...(grant.family==='hinged'||grant.all?{hingedRuntime:source('../bridge/hinged-product.js')}:{}),
    ...(grant.mode==='project'||grant.all?{compositionRuntime:source('../bridge/project-composition.js'),cabinetRuntime:source('../bridge/cabinet-runtime.js'),dowelRuntime:source('../bridge/dowel-calibration-probe.js'),sectionHingeRuntime:source('../bridge/section-hinges.js')}:{})};
}
// The BAZIS editor can rewrite generated JS on open. Enumerate exact
// UTF-8 byte representations from trusted generated source, never from a
// changed file. No whitespace trimming, decoding substitutions or re-signing.
export function hostScriptVariants(script){
  check(typeof script==='string'&&!script.startsWith('\uFEFF')&&!script.includes('\r'),'Expected generated LF source.');
  const crlf=script.replace(/\n/g,'\r\n');
  return [...new Set([script,crlf,'\uFEFF'+script,'\uFEFF'+crlf].map(hash))];
}
export function residentHostSource(dir,file,revision,allowEmptyStartup=false){
  const model=path.join(dir,'anchor.b3d');
  const measured=bundleMeasuredDraftLibrary(loadMeasuredDraftSources());
  const fingerprints={
    ...Object.fromEntries([['movento',{}],['hinged',{family:'hinged'}],['project',{mode:'project'}]]
      .map(([family,grant])=>[family,prepareWorkerBundle({...workerSources(grant),grant:{}},revision).session.ImplementationSha256])),
    measured:measured.implementationSha256
  };
  const config={directory:dir,anchor:model,file,revision,fingerprints,allowEmptyStartup:allowEmptyStartup===true};
  return bundleResidentHost({...workerSources({all:true}),extensionRuntime:source('../bridge/section-extension.js'),measuredRuntime:measured.code},source('../bridge/resident-host.js'),config);
}
export function prepareResidentHost(dir,data,revision=currentCleanRevision(),allowEmptyStartup=false){
  const model=path.join(dir,'anchor.b3d'),scriptPath=path.join(dir,'host.js'),file=fileEvidence(data);
  const script=residentHostSource(dir,file,revision,allowEmptyStartup);
  fs.writeFileSync(model,data,{flag:'wx'});fs.writeFileSync(scriptPath,script,{flag:'wx'});
  const session={RunDirectory:dir,ModelPath:model,ScriptPath:scriptPath,Revision:revision,ScriptSha256:hash(script),EditorScriptSha256:hostScriptVariants(script),AnchorFile:file,LaunchEmptyAuthorized:allowEmptyStartup===true};
  write(path.join(dir,'host.json'),session);return session;
}
