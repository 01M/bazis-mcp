// Prepare the existing typed worker for one local reference-derived hinged family.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {compileHingedUnit,resizeHingedWidth} from './reference-plan.mjs';
import {prepareWorkerBundle} from './product-worker-bundle.mjs';
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
function canonical(f){
  check(path.isAbsolute(f)&&same(path.resolve(f),f),'Noncanonical path.');
  for(let p=f;;p=path.dirname(p)){
    check(!fs.lstatSync(p).isSymbolicLink(),'Link in path.');if(path.dirname(p)===p)break;
  }
  check(same(fs.realpathSync(f),f),'Noncanonical path.');
}
function read(f,limit){canonical(f);const st=fs.statSync(f);check(st.isFile()&&st.size>0&&st.size<=limit,'Wrong input file.');
  const data=fs.readFileSync(f);check(data.length===st.size,'Input changed.');return data;}
const [report,source,a,s,csv,index='0']=process.argv.slice(2);
check(process.platform==='win32'&&report&&source&&a==='--authorize'&&s==='--authorize-save'&&
  typeof csv==='string'&&/^\d+$/.test(index),'Usage: reference.json source.b3d --authorize --authorize-save widthsCSV [unitIndex]');
const ref=JSON.parse(read(path.resolve(report),128*1024*1024).toString('utf8')),base=compileHingedUnit(ref,Number(index));
const templatePath=path.resolve(source),data=read(templatePath,64*1024*1024);
const file={bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')};
check(file.bytes===ref.source.bytes&&file.sha256===ref.source.sha256,'Reference source hash mismatch.');
const widths=csv.split(',').map(x=>{check(/^\d+(?:\.\d)?$/.test(x),'Invalid width.');return Number(x);});
check(widths.length===2&&new Set(widths).size===2&&Math.max(...widths)<base.carcassSizeMm[0],'Choose two distinct narrower widths.');
widths.forEach(w=>resizeHingedWidth(base,w));resizeHingedWidth(base,base.carcassSizeMm[0]);
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const dir=path.join(lab,'movento-worker-'+crypto.randomUUID().replaceAll('-',''));fs.mkdirSync(dir);canonical(dir);
const initialModel=path.join(dir,'model.b3d'),script=path.join(dir,'worker.js');
fs.writeFileSync(initialModel,data,{flag:'wx'});fs.mkdirSync(path.join(dir,'jobs'));
const grant={family:'hinged',directory:dir,initialModel,templatePath,file,seed:{carcassSizeMm:base.carcassSizeMm},base,
  minWidthMm:Math.min(...widths),maxWidthMm:Math.max(...widths),maxJobs:8,expiresAt:Date.now()+3600000};
const readSource=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const bundled=prepareWorkerBundle({runtime:readSource('../bridge/build-reference-movento.js'),
  hingedRuntime:readSource('../bridge/hinged-product.js'),planner:readSource('./reference-plan.mjs'),
  worker:readSource('../bridge/product-worker.js'),bridge:readSource('../bridge/bazis-bridge.js'),grant});
fs.writeFileSync(script,bundled.script,{flag:'wx'});
const session={...bundled.session,Family:'hinged',RunDirectory:dir,ModelPath:initialModel,ScriptPath:script,
  TemplateWidthMm:base.carcassSizeMm[0],WidthsMm:widths,Expected:base.summary,ExpiresInMinutes:60,MaxJobs:8};
fs.writeFileSync(path.join(dir,'session.json'),JSON.stringify(session,null,2),{flag:'wx'});
console.log(JSON.stringify(session));
