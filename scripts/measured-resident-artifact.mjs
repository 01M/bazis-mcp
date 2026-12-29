// External, read-only package verification for the controller and batch review.
import fs from 'node:fs';
import path from 'node:path';
import {isDeepStrictEqual as equal} from 'node:util';
import ts from 'typescript';
import {check,canonical,read,same,hash,fileEvidence} from './local-preparation.mjs';
import {localLabPath,privateDirectory,readSingleLinkFile} from './local-files.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {verifyFormatting} from './resident-source-evidence.mjs';
import {requireCarcassContacts} from './carcass-contacts.mjs';
import {PINNED_SYNTHETIC_FIXTURE,validateMeasuredDraftRecipe,
  verifyMeasuredDraftReadback} from './measured-draft-plan.mjs';
import {bundleMeasuredDraftScript,exactMeasuredDraftScript,loadMeasuredDraftSources,pinMeasuredCatalog} from './measured-draft-bundle.mjs';
import {draftOnly,noApproval,parseMeasuredGrant,verifyPackagePolicy,verifyUnusedPackage,isResidentMarker,
  verifyDraftReceipt,verifyResidentChain} from './measured-package-evidence.mjs';

const MiB=1024*1024;
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

// Only the JSON initializer is data. Never evaluate an editor-produced script.
// The full source including this declaration is checked against the trusted
// reconstruction before following any catalog path from the initializer.
function standaloneGrant(bytes){
  const tree=ts.createSourceFile('Build-MeasuredDraft.js',decode(bytes),ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  check(!tree.parseDiagnostics.length,'Malformed measured draft source.');
  const matches=[];
  function visit(node){
    if(ts.isVariableDeclaration(node)&&ts.isIdentifier(node.name)&&node.name.text==='measuredDraftGrant')
      matches.push(node);
    ts.forEachChild(node,visit);
  }
  visit(tree);
  const decl=matches[0];
  check(matches.length===1&&ts.isVariableDeclarationList(decl.parent)&&(decl.parent.flags&ts.NodeFlags.Const)&&
    decl.initializer&&ts.isObjectLiteralExpression(decl.initializer),'Missing or ambiguous measured draft grant.');
  return decl.initializer.getText(tree);
}

function verifyScript(actual,grantBytes,m,recipe,sources){
  if(!grantBytes){
    // This untrusted JSON slice is only a hint for rebuilding the complete
    // standalone script. Never open catalog files or run source here.
    const marker='const measuredDraftGrant = ';
    const offset=actual.indexOf(marker);
    const end=actual.lastIndexOf('; // BAZIS_MEASURED_DRAFT_GRANT');
    if(offset>=0&&offset===actual.lastIndexOf(marker)&&end>offset+marker.length){
      let grant;
      try{
        grant=parseMeasuredGrant(decode(actual.subarray(offset+marker.length,end)),m,recipe);
      }catch{
        // Editor changes or malformed data require the authoritative AST path.
      }
      if(grant){
        const rebuilt=bundleMeasuredDraftScript({...sources,grant});
        if(exactMeasuredDraftScript(actual,rebuilt))return {grant,rebuilt};
      }
    }
  }
  const grant=parseMeasuredGrant(grantBytes?decode(grantBytes):standaloneGrant(actual),m,recipe);
  const rebuilt=bundleMeasuredDraftScript({...sources,grant});
  if(!grantBytes||!exactMeasuredDraftScript(actual,rebuilt))verifyFormatting(Buffer.from(rebuilt.script),actual);
  return {grant,rebuilt};
}

export function readMeasuredPackage(dir,{expectedFixture=PINNED_SYNTHETIC_FIXTURE,expectedRevision,
  readRevision=currentCleanRevision,sources=loadMeasuredDraftSources(),entries,stage=()=>{}}={}){
  canonical(dir);
  entries??=fs.readdirSync(dir);
  const names=entries.map(name=>name.toLowerCase());
  const evidence=new Map();
  const readFile=(name,limit)=>name==='Start-MeasuredDraft.b3d'
    ? readSingleLinkFile(path.join(dir,name),limit,{nativeSpelling:empty}) : read(path.join(dir,name),limit,{singleLink:true});
  const bytes=(name,limit=16*MiB)=>{
    const data=readFile(name,limit);
    evidence.set(name,{limit,data});
    return data;
  };
  const text=(name,limit)=>decode(bytes(name,limit));
  const json=(name,limit)=>JSON.parse(text(name,limit));
  const stable=()=>{
    for(const [name,{limit,data}] of evidence)
      check(readFile(name,limit).equals(data),
        'Measured draft evidence changed during verification.');
    if(evidence.has('receipt.json'))check(equal(fs.readdirSync(path.join(dir,'export')),
      [path.basename(m.outputPath)]),'Changed output inventory.');
    check(equal(entries,fs.readdirSync(dir)),'Changed inventory during review.');
  };
  stage('manifest');
  const m=json('manifest.json'),recipe=json('recipe.json');
  const empty=Object.hasOwn(m,'emptySeed');
  check(empty!==Object.hasOwn(m,'fixture'),'Expected one start pin.');
  const resident=m.resident===true;
  if(expectedRevision!==undefined)check(resident&&m.revision===expectedRevision,'Wrong resident mode or revision.');
  validateMeasuredDraftRecipe(recipe);
  if(empty){
    check(dir===path.join(localLabPath(),recipe.projectId)&&typeof m.revision==='string'&&
      /^[a-f0-9]{40}$/.test(m.revision)&&m.revision===(expectedRevision??readRevision({includeUntracked:true})),
      'Wrong empty seed location or checkout.');
    privateDirectory(dir);
  }
  const startModelPath=path.join(dir,'Start-MeasuredDraft.b3d');
  const outputPath=path.join(dir,'export',recipe.projectId+'.b3d');
  check(m.schemaVersion===1&&draftOnly(m)&&m.projectId===recipe.projectId&&m.runDirectory===dir&&
    m.startModelPath===startModelPath&&m.scriptPath===path.join(dir,'Build-MeasuredDraft.js')&&
    m.outputPath===outputPath&&Number.isSafeInteger(m.expiresAt),'Wrong measured draft manifest.');
  if(resident){
    check(path.basename(dir)===m.projectId&&/^measured-[a-f0-9]{32}$/.test(m.projectId)&&
      /^[a-f0-9]{40}$/.test(m.revision),'Wrong resident identity.');
  }else{
    check(!Object.hasOwn(m,'resident')&&!names.includes('measured-grant.json')&&!names.some(isResidentMarker),
      'Resident evidence in a standalone package.');
  }
  const optional=name=>names.includes(name)?json(name):undefined;
  const plan=json('plan.json',128*MiB);
  requireCarcassContacts(recipe,plan);
  verifyPackagePolicy(m,recipe,plan,json('compliance-report.json'),
    optional('kinematics-report.json'),optional('material-catalog-report.json'));
  stage(empty?'empty-seed':'fixture');
  const model=bytes('Start-MeasuredDraft.b3d',empty?64*MiB:16*MiB);
  if(empty){
    check(model.length>4&&model.toString('latin1',0,4)==='BZ85'&&
      m.emptySeed?.sha256!==PINNED_SYNTHETIC_FIXTURE.sha256&&equal(fileEvidence(model),m.emptySeed),
      'Empty seed header or pin differs.');
  }else check(equal(m.fixture,expectedFixture)&&equal(fileEvidence(model),expectedFixture)&&
    (!resident||model.toString('latin1',0,4)==='BZ85'),'Pinned synthetic fixture bytes differ.');
  stage('source');
  const actual=bytes('Build-MeasuredDraft.js');
  const grantBytes=resident?bytes('measured-grant.json',128*MiB):null;
  const grantSha256=resident?hash(grantBytes):undefined;
  if(resident)check(m.grantSha256===grantSha256,'Measured draft grant digest differs.');
  const {grant,rebuilt}=verifyScript(actual,grantBytes,m,recipe,sources);
  if(empty)check(m.grantSha256===hash(JSON.stringify(grant)),'Empty seed grant digest differs.');
  check(m.implementationSha256===rebuilt.implementationSha256&&m.scriptSha256===rebuilt.scriptSha256,
    'Trusted measured draft reconstruction differs.');
  stage('catalog');
  const catalog=grant.catalog??[];
  check(equal(pinMeasuredCatalog(recipe.fittings??[],catalog),catalog),'Measured draft catalog differs.');
  stage('inventory');
  return {manifest:m,grant,grantSha256,names,bytes,text,json,stable,stage};
}

function residentPackage(lab,dir,revision,expectedFixture){
  check(typeof revision==='string'&&same(path.dirname(dir),lab)&&/^measured-[a-f0-9]{32}$/.test(path.basename(dir)),
    'Wrong resident measured draft directory.');
  canonical(lab);
  return readMeasuredPackage(dir,{expectedFixture,expectedRevision:revision});
}

export function verifyPreparedMeasuredDraft(lab,dir,revision,{unconsumed=false,expectedFixture}={}){
  const pkg=residentPackage(lab,dir,revision,expectedFixture);
  const {manifest,grant,grantSha256}=pkg;
  pkg.stable();
  if(unconsumed)check(verifyUnusedPackage(pkg.names,grant.expiresAt,true,Date.now())>0,
    'Measured draft expired or consumed.');
  return {manifest,grant,grantSha256};
}

export function verifyPackagePublication(pkg){
  const {manifest,grant,grantSha256,text,bytes,stage}=pkg;
  const {recipe}=grant;
  stage('receipt');
  check(text('draft-attempted',1)==='1','Missing exclusive measured draft attempt marker.');
  const receiptBytes=bytes('receipt.json',256*MiB);
  const receipt=JSON.parse(decode(receiptBytes));
  verifyDraftReceipt(receipt,grant);
  stage('publication');
  const folder=path.dirname(grant.outputPath),basename=path.basename(grant.outputPath);
  canonical(folder);
  const limit=(manifest.resident||manifest.emptySeed?64:512)*MiB;
  const candidate=bytes('candidate.b3d',limit),output=bytes(path.join('export',basename),limit);
  const candidateFile=fileEvidence(candidate),outputFile=fileEvidence(output);
  check(equal(fs.readdirSync(folder),[basename]),'Unexpected output inventory.');
  check((!(manifest.resident||manifest.emptySeed)||candidate.length>4&&candidate.toString('latin1',0,4)==='BZ85')&&
    candidate.equals(output)&&equal(candidateFile,receipt.file)&&equal(outputFile,receipt.file),
    'Measured draft candidate or published B3D bytes differ from receipt.');
  stage('readback');
  const verdict=verifyMeasuredDraftReadback(recipe,receipt.inspection);
  if(!verdict.ok){
    const error=Error('Independent measured draft readback failed: '+JSON.stringify(verdict.issues.slice(0,5)));
    error.issueCount=verdict.issues.length;
    throw error;
  }
  return {receipt,evidence:{measuredId:recipe.projectId,revision:manifest.revision,grantSha256,
    receiptSha256:hash(receiptBytes),candidateFile,outputFile}};
}

export function verifyMeasuredDraftArtifact(lab,dir,revision,{expectedFixture}={}){
  const pkg=residentPackage(lab,dir,revision,expectedFixture);
  const {evidence}=verifyPackagePublication(pkg);
  verifyResidentChain(pkg.names,pkg.text,evidence,'native');
  pkg.stable();
  const {measuredId,grantSha256,receiptSha256,candidateFile,outputFile}=evidence;
  const {panels,bands,fittings=0}=pkg.grant.recipe.totals;
  return {evidence,measuredId,revision,grantSha256,receiptSha256,candidateSha256:candidateFile.sha256,
    outputSha256:outputFile.sha256,panels,bands,fittings,independentReadbackVerified:true,...noApproval};
}
