// Prepare the native module draft from a locally captured real order.
import fs from 'node:fs';
import path from 'node:path';
import {compileMoventoUnit,summarizeReference,resizeMoventoWidth} from './reference-plan.mjs';
import {check,same,canonical,read,hash,newRun,write} from './local-preparation.mjs';
const fixtureHash='fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b';
const [reference,referenceModel,fixture,catalogRoot,a,s,indexArg='0',widthArg='reference',elasticArg='native-first',reopenArg='manual']=process.argv.slice(2);
check(process.platform==='win32'&&reference&&referenceModel&&fixture&&catalogRoot&&a==='--authorize'&&s==='--authorize-save'&&
  /^\d+$/.test(indexArg)&&['native-first','explicit'].includes(elasticArg)&&['manual','auto'].includes(reopenArg),
  'Usage: reference.json reference.b3d fixture.b3d catalogRoot --authorize --authorize-save [unitIndex] [widthMm|reference] [native-first|explicit] [manual|auto]');
const ref=JSON.parse(read(path.resolve(reference),128*1024*1024).toString('utf8'));
const analysis=summarizeReference(ref),basePlan=compileMoventoUnit(ref,Number(indexArg));
const plan=widthArg==='reference'?basePlan:resizeMoventoWidth(basePlan,Number(widthArg));
const source=read(path.resolve(referenceModel),64*1024*1024);
check(source.length===plan.source.bytes&&hash(source)===plan.source.sha256,'Reference B3D does not match captured report.');
const original=read(path.resolve(fixture),31158);
check(original.length===31158&&hash(original)===fixtureHash,'Wrong synthetic fixture.');
const root=path.resolve(catalogRoot);canonical(root);
const catalog=[plan.runner].map(p=>{
  const relative=p.relativeCatalogFile;
  check(!path.isAbsolute(relative)&&relative.split(/[\\/]/).every(c=>c&&c!=='.'&&c!=='..')&&
    path.extname(relative).toLowerCase()==='.fr3d','Wrong catalog relative path.');
  const filename=path.join(root,relative);
  check(same(path.relative(root,filename),relative),'Invalid catalog path.');
  const data=read(filename,64*1024*1024);
  return {filename,bytes:data.length,sha256:hash(data)};
});
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const dir=newRun(lab,'movento-');
const filename=path.join(dir,'model.b3d');
fs.writeFileSync(filename,original,{flag:'wx'});
fs.writeFileSync(path.join(dir,'reference-source.b3d'),source,{flag:'wx'});
const template=fs.readFileSync(new URL('../bridge/build-reference-movento.js',import.meta.url),'utf8');
const slot='const grant=null; // BAZIS_MOVENTO_GRANT';
check(template.split(slot).length===2,'Invalid runtime template.');
function script(name,mode){
  const file=path.join(dir,name);
  const grant={mode,filename,plan,catalog,authorizeSave:mode==='build',expiresAt:Date.now()+900000,
    ...(mode==='build'?{autoReopen:reopenArg==='auto',nativeElastic:elasticArg==='native-first',...(plan.widthAdaptation?{basePlan}:{})}:{})};
  fs.writeFileSync(file,template.replace(slot,()=> 'const grant='+JSON.stringify(grant)+'; // BAZIS_MOVENTO_GRANT'),{flag:'wx'});
  return file;
}
const session={RunDirectory:dir,ModelPath:filename,ScriptPath:script('build-movento.js','build'),
  OutputPath:path.join(dir,'export','result.b3d'),VerifierPath:script('verify-movento.js','verify'),
  UnitCount:plan.unitCount,CarcassWidthMm:plan.carcassSizeMm[0],OpeningWidthMm:plan.openingWidthMm,NominalLengthMm:plan.nominalLengthMm,
  ElasticPreference:elasticArg,AutoReopen:reopenArg==='auto',
  ExpectedWallPanels:plan.walls.length,ExpectedDrawerPanels:plan.drawer.panels.length,
  ExpectedJoinery:plan.joinery.length,ExpectedJoineryHoles:plan.expectedJoineryHoles.length,
  ExpectedRunnerHoles:plan.expectedRunnerHoles.length,
  EngineeringApproved:false,ExpiresInMinutes:15};
write(path.join(dir,'analysis.json'),analysis);
write(path.join(dir,'plan.json'),plan);
write(path.join(dir,'session.json'),session);
console.log(JSON.stringify(session));
