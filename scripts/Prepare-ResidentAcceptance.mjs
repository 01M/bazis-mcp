// Offline preparation only. The operator starts the dedicated host and the
// existing controller separately. This module never executes a generated file.
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual as equal} from 'node:util';
import vm from 'node:vm';
import ts from 'typescript';
import {pathToFileURL} from 'node:url';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {ensureLocalLab,readSingleLinkFile,readPinnedFixture,findPinnedFixture,localLabPath} from './local-files.mjs';
import {readEmptySeed} from './empty-seed.mjs';
import {check,fileEvidence,newRun,prepareResidentHost,write} from './local-preparation.mjs';
import {readResidentAnchor} from './Prepare-ResidentHost.mjs';
import {compileMeasuredInput} from './Prepare-MeasuredDraft.mjs';
import {PINNED_SYNTHETIC_FIXTURE,compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from './measured-draft-plan.mjs';
import {loadMeasuredDraftSources,pinMeasuredCatalog,prepareMeasuredDraftDirectory} from './measured-draft-bundle.mjs';
import {validateRecipeMaterialsAgainstCatalog} from './workshop-catalog.mjs';
import {verifyResidentSource} from './resident-source-evidence.mjs';
import {verifyPreparedMeasuredDraft} from './measured-resident-artifact.mjs';
import {reviewMeasuredArgs,reviewMeasuredBatch} from './Review-MeasuredBatch.mjs';
import {draftOnly,noApproval} from './measured-package-evidence.mjs';
import {modernKitchen} from '../fixtures/modern-kitchen.mjs';
import {buildResidentAcceptanceCases} from './resident-acceptance-recipes.mjs';
import {acceptanceArgs,privateDirectory,calibrationRows,checkBatchEvidence,operatorCommands} from './resident-acceptance.mjs';

const bytes=file=>readSingleLinkFile(file,16*1024*1024);
const decode=data=>new TextDecoder('utf-8',{fatal:true}).decode(data);
const json=(dir,name)=>JSON.parse(decode(bytes(path.join(dir,name))));
const newId=()=>'measured-'+randomUUID().replaceAll('-','');
const cleanHead=()=>currentCleanRevision({includeUntracked:true});

function localInputs({anchor,emptySeed,inputs,modern},stage) {
  stage('private JSON inputs');
  privateDirectory(inputs);
  const config=json(inputs,'acceptance.json');
  const {pins,cores,edge,fixture}=config;
  const catalog=modern?[]:json(inputs,'catalog.json'), materials=json(inputs,'materials.json');
  check(!['anchor','seed','emptySeed'].some(k=>Object.hasOwn(config,k)),'Select the start document on the command line only.');
  if (emptySeed!==undefined) {
    stage('empty seed and private lab');
    check(anchor===undefined && fixture===undefined,'Cannot combine start documents.');
    const anchorBytes=readEmptySeed(emptySeed);
    return {lab:ensureLocalLab(),anchorBytes,anchorMode:'empty-seed',modern,pins:modern?{}:pins,cores,edge,catalog,materials};
  }
  stage('lab and selected anchor');
  const lab=privateDirectory(localLabPath());
  privateDirectory(anchor);
  const anchorBytes=readResidentAnchor(lab,anchor);
  stage('pinned synthetic fixture');
  if (fixture!==undefined) privateDirectory(path.dirname(fixture));
  const fixtureBytes=fixture===undefined ? findPinnedFixture(lab,PINNED_SYNTHETIC_FIXTURE)
    : readPinnedFixture(fixture,PINNED_SYNTHETIC_FIXTURE);
  return {lab,anchorBytes,fixtureBytes,expectedFixture:PINNED_SYNTHETIC_FIXTURE,pins,cores,edge,catalog,materials};
}

async function syntheticInputs(inputs) {
  const {syntheticAcceptancePins,syntheticCatalogBytes}=await import('../fixtures/resident-acceptance.mjs');
  const pins=syntheticAcceptancePins();
  const catalog=[...new Set(Object.values(pins).map(p=>p.catalogId))].map(catalogId=>{
    const filename=path.join(inputs,catalogId+'.fr3d');
    fs.writeFileSync(filename,syntheticCatalogBytes(catalogId),{flag:'wx'});
    return {catalogId,filename};
  });
  const sheets=[6,16,18,19,22,38].map(thicknessMm=>({kind:'sheet',name:'Sample '+thicknessMm,
    article:'S'+thicknessMm,thicknessMm}));
  const band={kind:'edge',name:'Sample tape',article:'E1',thicknessMm:1,widthMm:43};
  const materials={schemaVersion:1,sourceMode:'manual',materials:[...sheets,band],engineeringApproved:false};
  const cores=Object.fromEntries(sheets.map(m=>[m.thicknessMm,m.name+'\r'+m.article]));
  const seed=path.join(inputs,'empty-seed.b3d');
  fs.writeFileSync(seed,Buffer.from('BZ85 offline rehearsal only'),{flag:'wx'});
  write(path.join(inputs,'acceptance.json'),{pins,cores,edge:band.name+'\r'+band.article});
  write(path.join(inputs,'catalog.json'),catalog);
  write(path.join(inputs,'materials.json'),materials);
  return acceptanceArgs(['--authorize','--empty-seed',seed,'--inputs',inputs]);
}

// Compare the JSON on the actual entrypoint with the externally verified
// grant/config. An identical SHA alone does not exercise the JS parser.
function inspectEntry(file,host,grant) {
  const source=decode(bytes(file));
  new vm.Script(source);
  const tree=ts.createSourceFile('generated.js',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  check(!tree.parseDiagnostics.length,'Malformed generated script');
  const calls=[],declarations=[];
  const name=grant?'runMeasuredDraftBuild':'startResidentHost';
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text===name)
      calls.push(node);
    if (ts.isVariableDeclaration(node) && node.name.getText(tree)==='measuredDraftGrant') declarations.push(node);
    ts.forEachChild(node,visit);
  }
  visit(tree);
  check(calls.length===1 && calls[0].arguments.length===1,'Ambiguous entrypoint');
  const arg=calls[0].arguments[0];
  if (grant) {
    check(declarations.length===1 && ts.isIdentifier(arg) && arg.text==='measuredDraftGrant' &&
      equal(JSON.parse(declarations[0].initializer.getText(tree)),grant),'Wrong embedded grant');
  } else {
    const config=JSON.parse(arg.getText(tree));
    check(tree.statements.at(-1).expression===calls[0] && config.directory===host.RunDirectory &&
      config.anchor===host.ModelPath && equal(config.file,host.AnchorFile) && config.revision===host.Revision &&
      config.anchorMode===host.AnchorMode && config.allowEmptyStartup===false,'Wrong host entrypoint');
    return config.fingerprints.measured;
  }
}

function compileCases({lab,cores,edge,materials,catalog,pins,modern},stage) {
  stage('pin profiles and resize');
  const {cases,omitted}=modern?{omitted:[],cases:[
    {id:'kitchen-600',measured:modernKitchen(),frontFacing:'+Z'},
    {id:'kitchen-450',measured:modernKitchen(450),frontFacing:'-Z'}
  ]}:buildResidentAcceptanceCases(pins);
  const pinned=new Map(Object.values(pins).map(p=>[p.catalogId,p]));
  stage('catalog files and roll dimensions');
  for (const {filename} of catalog) privateDirectory(path.dirname(filename));
  pinMeasuredCatalog([...pinned.values()],catalog);
  const tape=materials.materials.find(m=>m.kind==='edge' && m.name+'\r'+m.article===edge);
  check(tape?.thicknessMm===1 && Number.isFinite(tape.widthMm),'Missing 1 mm roll dimensions');
  const jobs=cases.map(({id,measured,frontFacing,resize})=>{
    stage('recipe and materials / '+id);
    const projectId=newId(),outDir=path.join(lab,projectId);
    const options={projectId,frontFacing,animateOpenings:true,frontEdgeBand:{thicknessMm:1,material:edge}};
    const {plan,recipe:geometry}=compileMeasuredInput({orderScope:'calibration',...measured},options);
    const materialByPanel=Object.fromEntries(geometry.assemblies.flatMap(a=>a.panels.map(p=>
      [p.identity,{coreMm:p.coreThicknessMm,material:cores[p.coreThicknessMm]}])));
    const {recipe,compliance,kinematics}=compileMeasuredDraftRecipe(plan,{...options,materialByPanel});
    validateMeasuredDraftRecipe(recipe);
    check(draftOnly(recipe) && recipe.nativeVerified===false && recipe.verdict.ok &&
      compliance.ok && kinematics.ok && recipe.assemblies.every(a=>a.panels.every(p=>
        p.bands.every(b=>b.widthMm<=tape.widthMm))),'Invalid acceptance recipe or narrow tape');
    const materialCatalogReport=validateRecipeMaterialsAgainstCatalog(recipe,materials);
    check(materialCatalogReport.materialCatalogVerified===true,'Exact workshop material pins required');
    const fittings=recipe.fittings??[];
    const catalogManifest=catalog.filter(c=>fittings.some(f=>f.catalogId===c.catalogId));
    pinMeasuredCatalog(fittings,catalogManifest);
    return {id,resize,outDir,plan,recipe,compliance,kinematics,materialCatalogReport,catalogManifest};
  });
  return {jobs,omitted};
}

function generate(input,revision,readRevision,dryRun,stage) {
  const {lab,fixtureBytes,expectedFixture,anchorBytes,anchorMode}=input;
  const {jobs,omitted}=compileCases(input,stage);
  stage('revision and host');
  check(readRevision()===revision,'Revision changed before preparation');
  const sources=loadMeasuredDraftSources();
  const dir=newRun(lab,'host-');
  prepareResidentHost(dir,anchorBytes,revision,false,anchorMode);
  const host=json(dir,'host.json');
  check(host.AnchorMode===anchorMode && equal(host.AnchorFile,fileEvidence(anchorBytes)) &&
    verifyResidentSource(dir,host,revision)===host.ScriptSha256,
    'Host source or anchor mismatch');
  const implementation=inspectEntry(host.ScriptPath,host);
  const rows=jobs.map(({id,resize,...job})=>{
    stage('resident package / '+id);
    prepareMeasuredDraftDirectory({...job,fixtureBytes,expectedFixture,
      emptySeedBytes:anchorMode==='empty-seed'?anchorBytes:undefined,resident:true,revision,sources});
    const {manifest,grant}=verifyPreparedMeasuredDraft(lab,job.outDir,revision,{unconsumed:true,expectedFixture});
    check(implementation===manifest.implementationSha256 && equal(grant.recipe,JSON.parse(JSON.stringify(job.recipe))),
      'Host fingerprint or prepared recipe differs');
    inspectEntry(manifest.scriptPath,host,grant);
    return {id,resize,manifest,calibration:calibrationRows(grant.recipe)};
  });
  stage('independent batch review');
  const dirs=rows.map(r=>r.manifest.runDirectory);
  const review=reviewMeasuredBatch(dirs,{fixture:expectedFixture,readRevision:()=>revision});
  const ids=checkBatchEvidence(revision,host,rows,review,input.modern);
  const strict=reviewMeasuredArgs([...dirs,'--require-xml','--strict-zero-width']);
  check(equal(strict.dirs,dirs) && strict.options.requireXml && strict.options.strict &&
    strict.options.xmlReports===true,'Missing strict review');
  check(readRevision()===revision,'Revision changed during verification');
  const commands=operatorCommands(dir,ids);
  const result={status:dryRun?'SyntheticPreflightOnly':'ResidentAcceptancePrepared',revision,
    ...(anchorMode?{startMode:anchorMode}:{}),
    scenarios:rows.map(({id,manifest:m,calibration})=>({id,projectId:m.projectId,panels:m.totals.panels,
      calibrationSides:[...new Set(calibration.map(c=>c.side))]})),omitted,
    preflightOnly:true,scriptChecks:rows.length+1,edgeSideStatus:'unmapped',nativeVerified:false,
    retryAllowed:false,...noApproval};
  if (dryRun) {
    // No live paths, pins or reusable host survive a rehearsal.
    const preview=s=>s.replaceAll(lab.replaceAll("'","''"),'<temporary-lab>');
    return {...result,preview:{run:preview(commands.run),review:preview(commands.review)}};
  }
  stage('private report');
  const report=path.join(dir,'acceptance-report.json');
  write(report,{...result,commands,review,rows});
  return {...result,anchor:host.ModelPath,script:host.ScriptPath,report,
    expiresAt:Math.min(...rows.map(r=>r.manifest.expiresAt)),commands,
    manualReview:'docs/operator-guide.md#one-saved-copy'};
}

export async function rehearseAcceptance(readRevision=cleanHead,stage=()=>{},modern=false) {
  const revision=readRevision();
  const root=privateDirectory(fs.realpathSync.native(tmpdir()));
  const sandbox=fs.mkdtempSync(path.join(root,'resident-rehearsal-'));
  const saved=process.env.LOCALAPPDATA;
  try {
    const args={...await syntheticInputs(sandbox),modern};
    process.env.LOCALAPPDATA=sandbox;
    return generate(localInputs(args,stage),revision,readRevision,true,stage);
  } finally {
    if (saved===undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA=saved;
    fs.rmSync(sandbox,{recursive:true,force:true,maxRetries:3});
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  let stage='arguments';
  const progress=value=>{stage=value;};
  try {
    const args=acceptanceArgs(process.argv.slice(2));
    check(args.dryRun||process.platform==='win32','Windows required');
    stage='clean checkout';
    const revision=cleanHead();
    const output=args.dryRun ? await rehearseAcceptance(cleanHead,progress,args.modern) :
      generate(localInputs(args,progress),revision,cleanHead,false,progress);
    console.log(JSON.stringify(output,null,2));
  } catch {
    // Never print a private path, catalog digest or embedded grant on failure.
    console.error(JSON.stringify({status:'PreparationBlocked',stage,retryAllowed:false,...noApproval}));
    process.exitCode=1;
  }
}
