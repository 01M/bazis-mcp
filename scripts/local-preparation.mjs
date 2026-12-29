// Shared local preparation only. No native runtime imports or remote paths.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {canonical,privateDirectory,localLabPath,readSingleLinkFile} from './local-files.mjs';
import {emptySeedPin} from './empty-seed.mjs';
export {canonical};
import {prepareWorkerBundle,workerFingerprint,bundleResidentHost,currentCleanRevision} from './product-worker-bundle.mjs';
import {loadMeasuredDraftSources,bundleMeasuredDraftLibrary} from './measured-draft-bundle.mjs';
import {PINNED_SYNTHETIC_FIXTURE} from './measured-draft-plan.mjs';
import vm from 'node:vm';

export const check=(ok,message)=>{if(!ok)throw Error(message);};
export const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
export const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
export const fileEvidence=b=>({bytes:b.length,sha256:hash(b)});
export const write=(f,o)=>fs.writeFileSync(f,JSON.stringify(o,null,2),{flag:'wx'});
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
// A measured batch uses one physical seed, including the dedicated host.
// Legacy numbered anchors continue to admit the pinned-fixture route.
export function verifyAnchorBinding(host,draft){
  const empty=host.AnchorMode==='empty-seed';
  check((empty||!Object.hasOwn(host,'AnchorMode'))&&empty===Object.hasOwn(draft,'emptySeed')&&
    (!empty||(!Object.hasOwn(draft,'fixture')&&host.AnchorFile&&isDeepStrictEqual(host.AnchorFile,draft.emptySeed))),
    'Measured draft seed differs from the host anchor.');
}
// Same pure assembly for the synthetic API 9 harness and real preparation.
// Keep the full validator graph. Only the editor-facing entrypoint needs to
// stay small. The plan has no grants, paths, imports or startup call.
export function bundleEmptyHost({directory,anchor,file,revision,allowEmptyStartup=false},measured,host,worker){
  check(/^[a-f0-9]{40}$/.test(revision),'Invalid worker revision.');
  const plan=Buffer.from(`(geometry2d => {\n${measured.planBundle}\nreturn measuredDraftPlan;\n})\n`);
  new vm.Script(plan.toString('utf8'),{filename:'measured-plan.js'});
  const config={directory,anchor,file,anchorMode:'empty-seed',revision,fingerprints:{measured:measured.implementationSha256},
    allowEmptyStartup:allowEmptyStartup===true,plan:fileEvidence(plan)};
  const script=bundleResidentHost({worker,measuredRuntime:measured.runtime,fixture:PINNED_SYNTHETIC_FIXTURE},host,config);
  new vm.Script(script,{filename:'host.js'});
  return {script,plan};
}
export function residentHostBundle(dir,file,revision,allowEmptyStartup=false,anchorMode){
  if(anchorMode!==undefined){
    check(anchorMode==='empty-seed'&&/^host-[a-f0-9]{32}$/.test(path.basename(dir))&&
      same(path.dirname(dir),localLabPath()),'Invalid private empty host directory.');
    privateDirectory(dir);
  }
  const model=path.join(dir,'anchor.b3d');
  const measured=bundleMeasuredDraftLibrary(loadMeasuredDraftSources());
  const host=source('../bridge/resident-host.js');
  const common={directory:dir,anchor:model,file,anchorMode,revision};
  if(anchorMode==='empty-seed')
    return bundleEmptyHost({...common,allowEmptyStartup},measured,host,source('../bridge/product-worker.js'));
  const fingerprints={
    ...Object.fromEntries([['movento',{}],['hinged',{family:'hinged'}],['project',{mode:'project'}]]
      .map(([family,grant])=>[family,workerFingerprint(workerSources(grant),revision)])),
    measured:measured.implementationSha256
  };
  const config={...common,fingerprints,allowEmptyStartup:allowEmptyStartup===true};
  return {script:bundleResidentHost({...workerSources({all:true}),extensionRuntime:source('../bridge/section-extension.js'),measuredRuntime:measured.code},host,config)};
}
export function residentHostSource(...args){
  return residentHostBundle(...args).script;
}
export function prepareResidentHost(dir,data,revision=currentCleanRevision(),allowEmptyStartup=false,anchorMode){
  const model=path.join(dir,'anchor.b3d'),scriptPath=path.join(dir,'host.js');
  const file=anchorMode==='empty-seed'?emptySeedPin(data):fileEvidence(data);
  const {script,plan}=residentHostBundle(dir,file,revision,allowEmptyStartup,anchorMode);
  fs.writeFileSync(model,data,{flag:'wx'});
  if(anchorMode==='empty-seed')
    check(readSingleLinkFile(model,file.bytes,{exactSize:true}).equals(data),'Empty anchor copy differs.');
  if(plan)fs.writeFileSync(path.join(dir,'measured-plan.js'),plan,{flag:'wx'});
  fs.writeFileSync(scriptPath,script,{flag:'wx'});
  const session={RunDirectory:dir,ModelPath:model,ScriptPath:scriptPath,Revision:revision,ScriptSha256:hash(script),EditorScriptSha256:hostScriptVariants(script),AnchorFile:file,
    ...(anchorMode?{AnchorMode:anchorMode}:{}),LaunchEmptyAuthorized:allowEmptyStartup===true};
  write(path.join(dir,'host.json'),session);return session;
}
