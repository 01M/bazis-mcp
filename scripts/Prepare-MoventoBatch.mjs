// Local batch preparation from an already accepted saved elastic product.
// No historical B3D import during native jobs; the source report remains local.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {compileMoventoUnit,planTemplateBatch,equivalent} from './reference-plan.mjs';
const check=(ok,message)=>{if(!ok)throw Error(message);};
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function canonical(f){
  check(path.isAbsolute(f)&&same(path.resolve(f),f),'Noncanonical path.');
  for(let p=f;;p=path.dirname(p)){
    check(!fs.lstatSync(p).isSymbolicLink(),'Link in path.');
    if(path.dirname(p)===p)break;
  }
  check(same(fs.realpathSync(f),f),'Noncanonical path.');
}
function read(f,limit){
  canonical(f);const st=fs.statSync(f);
  check(st.isFile()&&st.size>0&&st.size<=limit,'Unexpected file.');
  const bytes=fs.readFileSync(f);check(bytes.length===st.size,'File changed.');return bytes;
}
const json=(f,limit=32*1024*1024)=>JSON.parse(read(f,limit).toString('utf8'));
const [reference,seedDir,catalogRoot,a,s,widthArg,indexArg='0']=process.argv.slice(2);
check(process.platform==='win32'&&reference&&seedDir&&catalogRoot&&a==='--authorize'&&s==='--authorize-save'&&
  typeof widthArg==='string'&&/^\d+$/.test(indexArg),'Usage: reference.json accepted-dir catalogRoot --authorize --authorize-save widthsCSV [unitIndex]');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const seedPath=path.resolve(seedDir);canonical(seedPath);
check(same(path.dirname(seedPath),lab)&&/^movento-[a-f0-9]{32}$/i.test(path.basename(seedPath)),'Wrong template session.');
const seedSession=json(path.join(seedPath,'session.json'));
const templatePath=path.join(seedPath,'export','result.b3d');
check(same(seedSession.RunDirectory,seedPath)&&same(seedSession.OutputPath,templatePath),'Wrong template paths.');
check(!fs.existsSync(path.join(seedPath,'build-failure.json'))&&!fs.existsSync(path.join(seedPath,'reopen-failure.json')),'Template session contains failure.');
const build=json(path.join(seedPath,'build-result.json')),reopen=json(path.join(seedPath,'reopen-result.json'));
check(build.status==='saved-draft'&&['native-elastic','native-elastic-template'].includes(build.buildMethod)&&
  reopen.status==='reopened-draft'&&reopen.method==='native-reload'&&isDeepStrictEqual(build.file,reopen.file)&&
  equivalent(build.inspection,reopen.inspection)&&build.inspection.elastic?.length===2&&
  build.inspection.elastic.every(Boolean)&&build.inspection.runnerHolesMatched===true&&
  build.inspection.joineryHolesMatched===true,'Template lacks accepted native elastic and reload evidence.');
const seed=json(path.join(seedPath,'plan.json'));
const source=read(templatePath,64*1024*1024);
check(source.length===build.file.bytes&&hash(source)===build.file.sha256,'Accepted template changed.');
const ref=json(path.resolve(reference),128*1024*1024);
const base=compileMoventoUnit(ref,Number(indexArg));
const workerMode=widthArg.startsWith('worker:');
const widths=(workerMode?widthArg.slice(7):widthArg).split(',').map(x=>{
  check(/^\d+(?:\.\d)?$/.test(x),'Invalid batch width.');return Number(x);
});
const plans=planTemplateBatch(base,seed,widths);
const root=path.resolve(catalogRoot);canonical(root);
const relative=base.runner.relativeCatalogFile;
check(!path.isAbsolute(relative)&&relative.split(/[\\/]/).every(c=>c&&c!=='.'&&c!=='..')&&
  path.extname(relative).toLowerCase()==='.fr3d','Wrong catalog relative path.');
const catalogFile=path.join(root,relative);
check(same(path.relative(root,catalogFile),relative),'Invalid catalog path.');
const data=read(catalogFile,64*1024*1024);
const catalog=[{filename:catalogFile,bytes:data.length,sha256:hash(data)}];
const runtime=fs.readFileSync(new URL('../bridge/build-reference-movento.js',import.meta.url),'utf8');
const slot='const grant=null; // BAZIS_MOVENTO_GRANT';
check(runtime.split(slot).length===2,'Invalid runtime template.');
const dir=path.join(lab,(workerMode?'movento-worker-':'movento-batch-')+crypto.randomUUID().replaceAll('-',''));
fs.mkdirSync(dir);canonical(dir);
if(workerMode){
  check(widths.length===2,'Worker requires exactly two authorized range endpoints.');
  const initialModel=path.join(dir,'model.b3d'),script=path.join(dir,'worker.js');
  fs.writeFileSync(initialModel,source,{flag:'wx'});fs.mkdirSync(path.join(dir,'jobs'));
  const grant={directory:dir,initialModel,templatePath,file:build.file,seed,base,inspection:reopen.inspection,catalog,
    minWidthMm:Math.min(...widths),maxWidthMm:Math.max(...widths),maxJobs:8,expiresAt:Date.now()+3600000};
  const planner=fs.readFileSync(new URL('./reference-plan.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
  const entry=runtime.lastIndexOf('(() => {\n  const grant=null; // BAZIS_MOVENTO_GRANT');
  check(entry>0,'Missing standalone runtime entry.');
  const core=runtime.slice(0,entry);
  const worker=fs.readFileSync(new URL('../bridge/product-worker.js',import.meta.url),'utf8');
  const bridge=fs.readFileSync(new URL('../bridge/bazis-bridge.js',import.meta.url),'utf8');
  const marker='const productGrant = null; // BAZIS_PRODUCT_WORKER';
  check(bridge.split(marker).length===2,'Missing worker grant marker.');
  fs.writeFileSync(script,'const productPlanner=(()=>{\n'+planner+'\nreturn {planTemplateBatch,equivalent};})();\n'+
    core+'\n'+worker+'\n'+bridge.replace(marker,()=> 'const productGrant = '+JSON.stringify(grant)+'; // BAZIS_PRODUCT_WORKER'),{flag:'wx'});
  const session={RunDirectory:dir,ModelPath:initialModel,ScriptPath:script,TemplateWidthMm:seed.carcassSizeMm[0],
    WidthsMm:widths,ExpiresInMinutes:60,MaxJobs:8};
  fs.writeFileSync(path.join(dir,'session.json'),JSON.stringify(session,null,2),{flag:'wx'});
  console.log(JSON.stringify(session));process.exit(0);
}
const script=path.join(dir,'build-batch.js'),expiresAt=Date.now()+900000;
function bundle(g){return runtime.replace(slot,()=> 'const grant='+JSON.stringify(g)+'; // BAZIS_MOVENTO_GRANT');}
function write(f,o){fs.writeFileSync(f,JSON.stringify(o,null,2),{flag:'wx'});}
const jobs=[],sessions=[];
for(const {plan,transition} of plans){
  const d=path.join(lab,'movento-'+crypto.randomUUID().replaceAll('-',''));
  fs.mkdirSync(d);canonical(d);
  const filename=path.join(d,'model.b3d'),verifier=path.join(d,'verify-movento.js');
  fs.writeFileSync(filename,source,{flag:'wx'});
  const template={originalPath:templatePath,file:build.file,plan:seed,inspection:reopen.inspection,transition};
  const g={mode:'build',filename,plan,catalog,template,expiresAt,authorizeSave:true,autoReopen:true,nativeElastic:true};
  jobs.push(g);
  fs.writeFileSync(verifier,bundle({...g,mode:'verify',authorizeSave:false}),{flag:'wx'});
  const session={RunDirectory:d,ModelPath:filename,ScriptPath:path.join(d,'build-movento.js'),
    OutputPath:path.join(d,'export','result.b3d'),VerifierPath:verifier,
    CarcassWidthMm:plan.carcassSizeMm[0],OpeningWidthMm:plan.openingWidthMm,NominalLengthMm:plan.nominalLengthMm,
    TemplateWidthMm:seed.carcassSizeMm[0],TemplatePath:templatePath,TemplateSha256:build.file.sha256,
    ExpectedWallPanels:plan.walls.length,ExpectedDrawerPanels:plan.drawer.panels.length,
    ExpectedJoinery:plan.joinery.length,ExpectedJoineryHoles:plan.expectedJoineryHoles.length,
    ExpectedRunnerHoles:plan.expectedRunnerHoles.length,AutoReopen:true,EngineeringApproved:false};
  // Keep the existing per-job summary/verifier contract; there is deliberately
  // no standalone build script for a consumed batch job.
  write(path.join(d,'plan.json'),plan);write(path.join(d,'session.json'),session);
  sessions.push(session);
}
fs.writeFileSync(script,bundle({mode:'batch',directory:dir,templatePath,expiresAt,jobs}),{flag:'wx'});
const session={RunDirectory:dir,ModelPath:jobs[0].filename,ScriptPath:script,TemplatePath:templatePath,
  TemplateWidthMm:seed.carcassSizeMm[0],WidthsMm:widths,Jobs:sessions,ExpiresInMinutes:15};
write(path.join(dir,'session.json'),session);
console.log(JSON.stringify(session));
