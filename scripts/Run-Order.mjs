// Trusted local, offline steps on either side of the existing resident workflow.
// No grant, launch, dispatch, inferred survey values or automatic retry.
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {privateDirectory,requireLocal} from './local-files.mjs';
import {reserveOrderDirectory} from './measured-xml-reports.mjs';
import {check} from './local-preparation.mjs';
import {noApproval} from './measured-package-evidence.mjs';
import {validateMeasuredDraftRecipe} from './measured-draft-plan.mjs';
import {requireMeasuredMaterials,pinMeasuredCatalog} from './measured-draft-bundle.mjs';
import {requireCarcassContacts} from './carcass-contacts.mjs';
import {compactMeasuredResult} from './measured-compact.mjs';
import {renderMeasured} from './render-measured.mjs';
import {buildMeasuredDrawingPack} from './measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from './measured-drawings-verify.mjs';
import {renderDrawingAlbumHtml} from './measured-drawings-render.mjs';
import {generateMeasuredDrawingsDirectory} from './Generate-MeasuredDrawings.mjs';
import {runOrderRevision} from './OrderRevision.mjs';

function local(name) {
  check(name.trim()&&!name.startsWith('--'),'Missing local path.');
  const file=path.resolve(name);
  requireLocal(file);
  privateDirectory(path.dirname(file));
  return file;
}

// Report independent problems together. A passing design verdict alone can
// coexist with missing materials, unbound fittings or unresolved contacts.
export function orderBlockers(compiled,drawings,fittings) {
  const {plan,recipe,options,materialCatalogReport:catalog}=compiled;
  const blockers=[];
  function inspect(code,fn) {
    try { fn(); }
    catch(error) { blockers.push({code,reason:error.code??error.message}); }
  }
  if (recipe.orderScope!=='full-order') blockers.push({code:'SCOPE'});
  if (!compiled.verdict.ok || !compiled.compliance.ok || !compiled.kinematics.ok) blockers.push({code:'DESIGN'});
  const codes=new Set();
  for (const issue of compiled.compliance.craftEngineering?.issues??[]) codes.add(issue.code);
  for (const c of recipe.carcass?.contacts??[]) {
    for (const code of c.blockers) if (code!=='MISSING_CONNECTOR') codes.add(code);
    if (c.blockers.length && c.choice.catalogCalibrationRequired) codes.add('catalogCalibrationRequired');
  }
  if (recipe.unverified?.includes('catalogCalibrationRequired')) codes.add('catalogCalibrationRequired');
  for (const code of codes) blockers.push({code});
  if (!catalog?.materialCatalogVerified) blockers.push({code:'MATERIAL_CATALOG'});
  inspect('MATERIALS',()=>requireMeasuredMaterials(options));
  inspect('CONTACTS',()=>requireCarcassContacts(recipe,plan));
  inspect('NATIVE_RECIPE',()=>validateMeasuredDraftRecipe(recipe,{native:true}));
  inspect('FITTING_FILES',()=>pinMeasuredCatalog(recipe.fittings??[],fittings));
  if (!drawings.verification.ok) blockers.push({code:'DRAWINGS'});
  if (drawings.siteFit?.status==='blocked') blockers.push({code:'SITE'});
  return blockers;
}

function save(dir,name,value) {
  const data=typeof value==='string'?value:JSON.stringify(value,null,2)+'\n';
  fs.writeFileSync(path.join(dir,name),data,{flag:'wx',mode:0o600});
}

async function preview({order,profile,catalog,fittings,layout,out},lap) {
  const {compileOrderInput,readOrderJson:read}=await import('./Prepare-MeasuredDraft.mjs');
  const input=read(order),shopProfile=read(profile);
  const compiled=compileOrderInput(input,shopProfile,undefined,{materialCatalog:read(catalog,512)});
  const {plan,recipe,compliance,kinematics,materialCatalogReport}=compiled;
  lap('compile');
  // One interactive HTML preview. Produce DXF, PDF and the workshop schedule
  // only from the actual checked package in finish.
  const settings={shopProfile,layout,kinematics,siteSurvey:input.measurements.siteSurvey};
  const pack=buildMeasuredDrawingPack(recipe,settings);
  const verification=verifyMeasuredDrawingPack(recipe,pack,settings);
  const drawings={verification,siteFit:pack.siteFit,paperFormat:pack.paperFormat,cutting:pack.cutting};
  const blockers=orderBlockers(compiled,drawings,fittings?read(fittings):[]);
  lap('checks');
  const ok=blockers.length===0;
  const summary=compactMeasuredResult({...compiled,...drawings,ok});
  const result={...summary,blockers:blockers.map(b=>b.code),declaredQuestions:input.openQuestions.length,
    siteStatus:pack.siteFit?.status??'not-supplied',siteFitVerified:false,nativeBuildReady:false,
    reviewRequired:true};
  save(out,'plan.json',plan);
  save(out,'recipe.json',recipe);
  save(out,'review.html',renderMeasured(plan));
  save(out,'preview.html',renderDrawingAlbumHtml(pack));
  save(out,'checks.json',{...drawings,compliance,kinematics,materialCatalogReport,blockers,
    declaredQuestions:input.openQuestions,...noApproval});
  lap('preview');
  return result;
}

async function finish({order,profile,catalog,fittings,layout,out,dir},fixture,lap) {
  const album=path.join(out,'album'),passport=path.join(out,'revision');
  const args=[order,dir,catalog,profile,album],pins=fittings?['--fittings',fittings]:[];
  let drawings;
  const issued=await runOrderRevision(['issue',...args,passport,...pins],{
    fixture,strictXml:true,xmlReports:path.join(out,'xml'),
    generateAlbum(sources) {
      lap('review');
      const {recipe}=sources;
      check(recipe.orderScope==='full-order'&&recipe.verdict?.ok,'Expected a complete full order.');
      validateMeasuredDraftRecipe(recipe,{native:true});
      drawings=generateMeasuredDrawingsDirectory({...sources,outDir:album,layout,includePdf:true});
      check(drawings.ok&&drawings.siteFit?.status!=='blocked','Review drawing or site issues before issue.');
      lap('drawings');
    }
  });
  check(issued.issued&&issued.album&&issued.xml&&drawings,'Incomplete issue.');
  lap('issue');
  const current=await runOrderRevision(['check',...args,path.join(passport,'order-revision.json'),...pins,'--compact']);
  lap('freshness');
  return {ok:current.ok&&current.changes.length===0,issued:true,strictXml:true,
    sheets:drawings.sheetFiles.length,siteStatus:drawings.siteFit?.status??'not-supplied',
    siteFitVerified:false,reviewRequired:true,freshness:current};
}

export async function runOrder(argv,{fixture}={}) {
  const start=performance.now(),startedAt=new Date().toISOString(),durationMs={};
  let last=start;
  function lap(key) {
    const now=performance.now();
    durationMs[key]=Math.round(now-last);
    last=now;
  }
  const string={type:'string'};
  const {positionals,values,tokens}=parseArgs({args:argv,allowPositionals:true,tokens:true,
    options:{package:string,fittings:string,layout:string}});
  const options=tokens.filter(t=>t.kind==='option');
  const [mode,...paths]=positionals;
  check(paths.length===4&&['plan','finish'].includes(mode)&&(mode==='finish')===(values.package!==undefined)&&
    options.length===new Set(options.map(t=>t.name)).size,
    'Usage: Run-Order.mjs plan|finish ORDER.json PROFILE.json CATALOG.json NEW_DIR [--package DIR (finish only)] [--fittings JSON] [--layout detailed|compact-rd]');
  const layout=values.layout??'detailed';
  check(['detailed','compact-rd'].includes(layout),'Invalid layout.');
  const [order,profile,catalog,destination]=paths.map(local);
  const dir=mode==='finish'?privateDirectory(local(values.package)):null;
  const fittings=values.fittings===undefined?null:local(values.fittings);
  const out=reserveOrderDirectory(dir?[dir]:[],destination);
  const inputs={order,profile,catalog,layout,out,dir,fittings};
  const result=mode==='plan'?await preview(inputs,lap):await finish(inputs,fixture,lap);
  const report={mode,...result,startedAt,durationMs,elapsedMs:Math.round(performance.now()-start),
    nativeLaunches:0,...noApproval};
  save(out,'result.json',report);
  return report;
}

if (process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) {
  try {
    const report=await runOrder(process.argv.slice(2));
    console.log(JSON.stringify(report,null,2));
    if (!report.ok) process.exitCode=2;
  } catch(error) {
    console.error(error.code?'Order processing failed: '+error.code:error.message);
    process.exitCode=1;
  }
}
