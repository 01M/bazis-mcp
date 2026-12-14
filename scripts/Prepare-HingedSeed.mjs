// Register and reuse a verified clean numbered hinged seed; no historical B3D import.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {compileHingedUnit,resizeHingedWidth,resizeHingedDepth,planHingedSeedDimensions,equivalent} from './reference-plan.mjs';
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

const [report,seedDir,a,s,csv,index='0',widthCsv]=process.argv.slice(2);
check(process.platform==='win32'&&report&&seedDir&&a==='--authorize'&&s==='--authorize-save'&&
  typeof csv==='string'&&/^\d+$/.test(index),'Usage: reference.json accepted-hinged-dir --authorize --authorize-save depthsCSV [unitIndex] [widthsCSV]');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const dirSeed=path.resolve(seedDir);canonical(dirSeed);
check(same(path.dirname(dirSeed),lab)&&/^hinged-[a-f0-9]{32}$/i.test(path.basename(dirSeed)),'Expected private accepted hinged run.');
const json=f=>JSON.parse(read(f,128*1024*1024).toString('utf8'));
const ref=json(path.resolve(report)),base=compileHingedUnit(ref,Number(index));
const seed=json(path.join(dirSeed,'plan.json')),build=json(path.join(dirSeed,'build-result.json')),reopen=json(path.join(dirSeed,'reopen-result.json'));
check(equivalent(seed,resizeHingedWidth(base,seed.carcassSizeMm[0])),'Seed plan differs from independent reference width oracle.');
check(build.status==='saved-draft'&&build.buildMethod==='native-elastic-hinged'&&reopen.status==='reopened-draft'&&
  reopen.method==='native-reload'&&equivalent(build.file,reopen.file)&&equivalent(build.inspection,reopen.inspection)&&
  reopen.inspection.fixtureFree===true&&reopen.inspection.positionsVerified===true&&
  equivalent(reopen.inspection.carcassSizeMm,seed.carcassSizeMm),'Expected accepted clean numbered seed.');
const templatePath=path.join(dirSeed,'export','result.b3d'),data=read(templatePath,64*1024*1024);
const file={bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')};
check(equivalent(file,build.file),'Seed file hash differs.');
const depths=csv.split(',').map(x=>{check(/^\d+(?:\.\d)?$/.test(x),'Invalid depth.');return Number(x);});
check(depths.length===2&&new Set(depths).size===2&&Math.max(...depths)<seed.carcassSizeMm[2],'Choose two distinct narrower depths.');
const seedWidth=seed.carcassSizeMm[0];
const widths=widthCsv===undefined?[seedWidth,seedWidth]:widthCsv.split(',').map(x=>{
  check(/^\d+(?:\.\d)?$/.test(x),'Invalid width.');return Number(x);
});
check(widths.length===2&&(widthCsv===undefined||new Set(widths).size===2&&Math.max(...widths)<seedWidth),
  'Choose two distinct widths narrower than the seed.');
for(const w of new Set(widths))for(const d of depths){
  if(w===seedWidth)resizeHingedDepth(seed,d);
  else planHingedSeedDimensions(base,seed,w,d);
}
const component={schemaVersion:1,id:'hinged-'+file.sha256,family:'hinged',file,templatePath,source:seed.source,
  dimensionsMm:seed.carcassSizeMm,parameterDomain:{widthMm:[Math.min(...widths),Math.max(...widths)],
    depthMm:[Math.min(...depths),Math.max(...depths)]},rootId:seed.rootId,positionsVerified:true,engineeringApproved:false};
const dir=path.join(lab,'movento-worker-'+crypto.randomUUID().replaceAll('-',''));fs.mkdirSync(dir);canonical(dir);
const initialModel=path.join(dir,'model.b3d'),script=path.join(dir,'worker.js');
fs.writeFileSync(initialModel,data,{flag:'wx'});fs.mkdirSync(path.join(dir,'jobs'));
fs.writeFileSync(path.join(dir,'component.json'),JSON.stringify(component,null,2),{flag:'wx'});
const grant={family:'hinged',directory:dir,initialModel,templatePath,file,seed,seedInspection:reopen.inspection,component,
  minWidthMm:Math.min(...widths),maxWidthMm:Math.max(...widths),...(widthCsv===undefined?{}:{base}),
  minDepthMm:Math.min(...depths),maxDepthMm:Math.max(...depths),maxJobs:8,expiresAt:Date.now()+3600000};
const readSource=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const bundled=prepareWorkerBundle({runtime:readSource('../bridge/build-reference-movento.js'),
  hingedRuntime:readSource('../bridge/hinged-product.js'),planner:readSource('./reference-plan.mjs'),
  worker:readSource('../bridge/product-worker.js'),bridge:readSource('../bridge/bazis-bridge.js'),grant});
fs.writeFileSync(script,bundled.script,{flag:'wx'});
const session={...bundled.session,Family:'hinged',RunDirectory:dir,ModelPath:initialModel,ScriptPath:script,
  TemplateWidthMm:seed.carcassSizeMm[0],TemplateDepthMm:seed.carcassSizeMm[2],DepthsMm:depths,WidthsMm:widths,Expected:seed.summary,
  ExpiresInMinutes:60,MaxJobs:8};
fs.writeFileSync(path.join(dir,'session.json'),JSON.stringify(session,null,2),{flag:'wx'});
console.log(JSON.stringify(session));
