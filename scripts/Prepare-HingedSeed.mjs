// Register and reuse a verified clean numbered hinged seed; no historical B3D import.
import path from 'node:path';
import {compileHingedUnit,resizeHingedWidth,resizeHingedDepth,planHingedSeedDimensions,equivalent} from './reference-plan.mjs';
import {check,same,canonical,read,fileEvidence,newRun,prepareSession} from './local-preparation.mjs';
import {localProjectLibrary} from './local-project-definition.mjs';
const [report,seedDir,a,s,csv,index='0',widthCsv]=process.argv.slice(2);
check(process.platform==='win32'&&report&&seedDir&&a==='--authorize'&&s==='--authorize-save'&&
  typeof csv==='string'&&/^\d+$/.test(index),'Usage: reference.json accepted-hinged-dir --authorize --authorize-save depthsCSV [unitIndex] [widthsCSV]');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const dirSeed=path.resolve(seedDir);canonical(dirSeed);
check(same(path.dirname(dirSeed),lab)&&/^hinged-[a-f0-9]{32}$/i.test(path.basename(dirSeed)),'Expected private accepted hinged run.');
const json=f=>JSON.parse(read(f,128*1024*1024).toString('utf8'));
const seed=json(path.join(dirSeed,'plan.json')),build=json(path.join(dirSeed,'build-result.json')),reopen=json(path.join(dirSeed,'reopen-result.json'));
check(build.status==='saved-draft'&&build.buildMethod==='native-elastic-hinged'&&reopen.status==='reopened-draft'&&
  reopen.method==='native-reload'&&equivalent(build.file,reopen.file)&&equivalent(build.inspection,reopen.inspection)&&
  reopen.inspection.fixtureFree===true&&reopen.inspection.positionsVerified===true&&
  equivalent(reopen.inspection.carcassSizeMm,seed.carcassSizeMm),'Expected accepted clean numbered seed.');
const templatePath=path.join(dirSeed,'export','result.b3d'),data=read(templatePath,64*1024*1024,{singleLink:true});
const file=fileEvidence(data);
check(equivalent(file,build.file),'Seed file hash differs.');
localProjectLibrary(lab).verifySeedEvidence(dirSeed,file);
const ref=json(path.resolve(report)),base=compileHingedUnit(ref,Number(index));
check(equivalent(seed,resizeHingedWidth(base,seed.carcassSizeMm[0])),'Seed plan differs from independent reference width oracle.');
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
const dir=newRun(lab,'movento-worker-');
const grant={family:'hinged',templatePath,file,seed,seedInspection:reopen.inspection,component,
  minWidthMm:Math.min(...widths),maxWidthMm:Math.max(...widths),...(widthCsv===undefined?{}:{base}),
  minDepthMm:Math.min(...depths),maxDepthMm:Math.max(...depths),maxJobs:8,expiresAt:Date.now()+3600000};
const session=prepareSession(dir,data,grant,{Family:'hinged',TemplateWidthMm:seed.carcassSizeMm[0],
  TemplateDepthMm:seed.carcassSizeMm[2],DepthsMm:depths,WidthsMm:widths,Expected:seed.summary,ExpiresInMinutes:60,MaxJobs:8},
  {'component.json':component});
console.log(JSON.stringify(session));
