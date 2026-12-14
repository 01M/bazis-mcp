// Shared local preparation only. No native runtime imports or remote paths.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {prepareWorkerBundle} from './product-worker-bundle.mjs';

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
  const bundled=prepareWorkerBundle({runtime:source('../bridge/build-reference-movento.js'),
    planner:source('./reference-plan.mjs'),worker:source('../bridge/product-worker.js'),
    bridge:source('../bridge/bazis-bridge.js'),
    ...(grant.family==='hinged'?{hingedRuntime:source('../bridge/hinged-product.js')}:{}),
    ...(grant.mode==='project'?{compositionRuntime:source('../bridge/project-composition.js')}:{}),
    grant:{...grant,directory:dir,initialModel}},revision);
  fs.writeFileSync(initialModel,data,{flag:'wx'});fs.mkdirSync(path.join(dir,'jobs'));
  for(const [name,value] of Object.entries(extras))write(path.join(dir,name),value);
  fs.writeFileSync(script,bundled.script,{flag:'wx'});
  const session={...bundled.session,...metadata,RunDirectory:dir,ModelPath:initialModel,ScriptPath:script};
  write(path.join(dir,'session.json'),session);return session;
}
