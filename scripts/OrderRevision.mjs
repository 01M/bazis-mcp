// Trusted local CLI only. File arguments come from the operator, never from
// the passport. Checking an edited copy does not change the original package.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as equal} from 'node:util';
import {canonicalEvidence,readSingleLinkFile,requireLocal} from './local-files.mjs';
import {check,fileEvidence} from './local-preparation.mjs';
import {validateMeasuredDraftRecipe} from './measured-draft-plan.mjs';
import {pinMeasuredCatalog,requireMeasuredMaterials} from './measured-draft-bundle.mjs';
import {validateOrderInput} from './measured-draft-args.mjs';
import {MAX_FITTING_PINS,checkOrderRevision,issueOrderRevision,validateObservation} from './order-revision.mjs';
import {drawingSources,readOrderAlbum} from './order-album.mjs';
import {validateRecipeMaterialsAgainstCatalog} from './workshop-catalog.mjs';
import {writeOrderPassport} from './measured-xml-reports.mjs';
import {noApproval} from './measured-package-evidence.mjs';

const MiB=1024*1024;
function local(name) {
  const file=path.resolve(name);
  requireLocal(file);
  return file;
}
function json(file,expected,max=16) {
  const data=readSingleLinkFile(file,max*MiB);
  if (expected) check(equal(fileEvidence(data),{bytes:expected.bytes,sha256:expected.sha256}),'Source changed during issue.');
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
}
// Only the operator-selected local hardware manifest can name catalog files.
// Store their semantic names and content hashes, never their locations.
function observeFittings(manifest,dir,recipePin) {
  const entries=json(manifest);
  check(Array.isArray(entries)&&entries.length>0&&entries.length<=MAX_FITTING_PINS,'Expected a fitting manifest.');
  const pins=new Map();
  let donors;
  for (const {catalogId,filename} of entries) {
    requireLocal(filename);
    const donor=/\.b3d$/i.test(filename);
    check(typeof catalogId==='string'&&catalogId.trim()&&!pins.has(catalogId)&&
      (donor||/\.(?:f3d|fr3d)$/i.test(filename)),'Invalid fitting entry.');
    if (donor) {
      if (!recipePin) return null;
      if (!donors) {
        const recipe=json(path.join(dir,'recipe.json'),recipePin);
        validateMeasuredDraftRecipe(recipe);
        donors=new Set(recipe.fittings?.filter(f=>f.donor).map(f=>f.catalogId));
      }
      check(donors.has(catalogId),'Expected a pinned donor fitting.');
    }
    if (!fs.lstatSync(filename,{throwIfNoEntry:false})) return null;
    pins.set(catalogId,fileEvidence(readSingleLinkFile(filename,64*MiB)).sha256);
  }
  return Object.fromEntries(pins);
}
function observe(paths,sources,order=json(paths.order)) {
  const {dir,catalog,profile,album,copy}=paths;
  const {catalogVersion,shopProfileVersion,...metadata}=order;
  canonicalEvidence(dir,'directory');
  const exists=f=>fs.lstatSync(f,{throwIfNoEntry:false})!==undefined;
  const pin=(file,mb)=>exists(file)?fileEvidence(readSingleLinkFile(file,mb*MiB)):null;
  function source(file,version) {
    const bytes=pin(file,512);
    return bytes&&{...bytes,version};
  }
  const xml=fs.readdirSync(dir).filter(f=>/\.xml$/i.test(f));
  check(xml.length<=1,'Ambiguous XML inventory.');
  let model=copy;
  const folder=path.join(dir,'export');
  if (!model&&exists(folder)) {
    canonicalEvidence(folder,'directory');
    const outputs=fs.readdirSync(folder);
    check(outputs.length<=1&&outputs.every(f=>/\.b3d$/i.test(f)),'Ambiguous B3D inventory.');
    if (outputs.length) model=path.join(folder,outputs[0]);
  }
  const state={...metadata,catalog:source(catalog,catalogVersion),shopProfile:source(profile,shopProfileVersion),
    recipe:pin(path.join(dir,'recipe.json'),16),receipt:pin(path.join(dir,'receipt.json'),256),
    b3d:model?pin(model,512):null,xml:xml.length?pin(path.join(dir,xml[0]),64):null,
    album:album&&exists(album)?readOrderAlbum(album,sources):null};
  if (state.catalog&&paths.fittings) {
    const pins=exists(paths.fittings)?observeFittings(paths.fittings,dir,state.recipe):null;
    if (pins) state.catalog.fittings=pins;
    else state.catalog=null;
  }
  validateObservation(state);
  return state;
}

// The full package gate runs only on issue. Subsequent drift must be visible
// even when a file is absent, malformed or no longer matches its receipt.
export async function runOrderRevision(argv,{fixture,strictXml=false,xmlReports,generateAlbum}={}) {
  const args=argv.slice();
  const compact=args.at(-1)==='--compact';
  if (compact) args.pop();
  const fittings=args.at(-2)==='--fittings'?local(args.splice(-2)[1]):null;
  const [mode,order,dir,catalog,profile,album,target,copy]=args;
  const issue=mode==='issue',inspect=mode==='observe';
  check((issue||inspect||mode==='check')&&args.length>=(inspect?6:7)&&args.length<=(issue?7:inspect?7:8)&&
    (!compact||mode==='check'),
    'Usage: OrderRevision.mjs issue|check|observe ORDER.json PACKAGE CATALOG PROFILE.json ALBUM|- [NEW_DIR|PASSPORT.json] [COPY.b3d] [--fittings MANIFEST] [--compact]');
  const model=inspect?target:copy;
  check(!model||/\.b3d$/i.test(model),'Invalid edited copy.');
  const paths={order:local(order),dir:local(dir),catalog:local(catalog),profile:local(profile),fittings,
    album:album==='-'?null:local(album),copy:model?local(model):null};
  check(!strictXml||(issue&&paths.album&&typeof xmlReports==='string'&&path.isAbsolute(xmlReports)),
    'Strict issue requires an album and a private XML report directory.');
  check(generateAlbum===undefined||(strictXml&&typeof generateAlbum==='function'),'Unexpected album generator.');
  const input=json(paths.order);
  const current=observe(paths,undefined,input);
  if (issue) {
    check(current.catalog&&current.shopProfile&&current.recipe&&current.receipt&&current.b3d&&
      (generateAlbum?!current.album:!paths.album||current.album),'Incomplete order release or existing album.');
    check(!strictXml||current.xml,'Strict issue requires a closed XML export.');
    const {intent,codeRevision}=current;
    const recipe=json(path.join(paths.dir,'recipe.json'),current.recipe);
    const expected=Object.fromEntries((recipe.fittings??[]).map(f=>[f.catalogId,f.sha256]));
    check(equal(expected,current.catalog.fittings??{}),'Supply the matching local --fittings manifest.');
    if (recipe.fittings?.some(f=>f.donor)) pinMeasuredCatalog(recipe.fittings,json(fittings));
    const manifest=json(path.join(paths.dir,'manifest.json'));
    check(!(manifest.resident||manifest.emptySeed)||manifest.revision===codeRevision,'Measured code revision differs.');
    const {measured,options={}}=intent;
    check(options&&typeof options==='object'&&!Array.isArray(options)&&
      Object.keys(intent).every(k=>k==='measured'||k==='options'),'Expected measured intent and compiler options.');
    const shopProfile=json(paths.profile,current.shopProfile);
    check(shopProfile&&typeof shopProfile==='object'&&!Array.isArray(shopProfile),'Expected shop profile.');
    check(!Object.hasOwn(options,'shopProfile')||equal(options.shopProfile,shopProfile),'Intent shop profile differs.');
    if (strictXml||manifest.materialCatalogOk||Object.hasOwn(options,'materialCatalog')) {
      const catalog=json(paths.catalog,current.catalog,512);
      if (strictXml) requireMeasuredMaterials(validateOrderInput(input,shopProfile,{materialCatalog:catalog}));
      check(!Object.hasOwn(options,'materialCatalog')||equal(options.materialCatalog,catalog),'Intent catalog differs.');
      const materials=validateRecipeMaterialsAgainstCatalog(recipe,catalog);
      check(materials.ok&&(!strictXml||materials.materialCatalogVerified===true)&&(!manifest.materialCatalogOk||
        equal(JSON.parse(JSON.stringify(materials)),json(path.join(paths.dir,'material-catalog-report.json')))),
        'Workshop catalog does not reproduce the material evidence.');
    }
    const {compileMeasuredInput}=await import('./Prepare-MeasuredDraft.mjs');
    const compiled=compileMeasuredInput(measured,{...options,projectId:recipe.projectId,shopProfile});
    check(equal(JSON.parse(JSON.stringify(compiled.recipe)),recipe),'Intent does not reproduce this recipe.');
    const {reviewMeasuredBatch}=await import('./Review-MeasuredBatch.mjs');
    const review=reviewMeasuredBatch([paths.dir],strictXml?{fixture,requireXml:true,strict:true,xmlReports}:{fixture});
    check(review.allReopened&&review.results[0].xmlChecked===!!current.xml,'Review the original measured package first.');
    const siteSurvey=current.measurements.siteSurvey??null;
    const receipt=paths.album?json(path.join(paths.dir,'receipt.json'),current.receipt,256):null;
    const sources=paths.album?drawingSources(recipe,receipt,shopProfile,siteSurvey):undefined;
    if (generateAlbum) {
      generateAlbum({recipe,receipt,shopProfile,siteSurvey,kinematics:compiled.kinematics});
      current.album=readOrderAlbum(paths.album,sources);
    }
    const passport=issueOrderRevision(current,recipe.projectId);
    check(equal(current,observe(paths,sources)),'Order sources changed during issue.');
    check(Buffer.byteLength(JSON.stringify(passport,null,2))+1<=16*MiB,'Order passport exceeds the read limit.');
    writeOrderPassport([paths.dir,...(paths.album?[paths.album]:[])],local(target),passport);
    return {issued:true,xml:!!current.xml,album:!!current.album,...noApproval};
  }
  const passport=inspect?null:json(local(target));
  check(equal(current,observe(paths)),'Order sources changed during review.');
  return inspect?current:checkOrderRevision({passport,current,compact});
}

if (process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url) {
  try {
    const result=await runOrderRevision(process.argv.slice(2));
    console.log(JSON.stringify(result,null,2));
    if (result.ok===false) process.exitCode=2;
  } catch (error) {
    console.error(error.code?'Order evidence unavailable: '+error.code:error.message);
    process.exitCode=1;
  }
}
