import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {bundleProductWorker,prepareWorkerBundle} from '../scripts/product-worker-bundle.mjs';
import {bundleEmptyHost,hash} from '../scripts/local-preparation.mjs';
import {loadMeasuredDraftSources,bundleMeasuredDraftLibrary} from '../scripts/measured-draft-bundle.mjs';
const read=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const sources={
  runtime:read('../bridge/build-reference-movento.js'),
  planner:read('../scripts/reference-plan.mjs'),
  worker:read('../bridge/product-worker.js'),
  hingedRuntime:read('../bridge/hinged-product.js'),
  compositionRuntime:read('../bridge/project-composition.js'),
  cabinetRuntime:read('../bridge/cabinet-runtime.js'),
  dowelRuntime:read('../bridge/dowel-calibration-probe.js'),
  sectionHingeRuntime:read('../bridge/section-hinges.js'),
  bridge:read('../bridge/bazis-bridge.js')
};
test('worker bundler accepts real LF and Windows CRLF files, removes standalone invocation',()=>{
  let original;
  for(const newline of ['\n','\r\n']){
    const input=Object.fromEntries(Object.entries(sources).map(([k,v])=>[k,v.replace(/\r?\n/g,newline)]));
    const bundled=bundleProductWorker({...input,grant:{test:true}});
    if(original!==undefined)assert.equal(bundled,original);
    original=bundled;
    assert.doesNotThrow(()=>new vm.Script(bundled));
    assert.ok(!bundled.includes('const grant=null; // BAZIS_MOVENTO_GRANT'));
    assert.ok(bundled.includes('const productGrant = {"test":true};'));
    const required=[];
    assert.throws(()=>vm.runInNewContext(bundled,{require(name){required.push(name);throw Error('bridge-start');}}),/bridge-start/);
    // The bridge must start directly; standalone MOVENTO execution would require fs first.
    assert.deepEqual(required,['http']);
  }
});
test('worker bundler rejects missing or duplicate entry and grant markers',()=>{
  assert.throws(()=>bundleProductWorker({...sources,runtime:'invalid',grant:{}}),/standalone runtime entry/);
  assert.throws(()=>bundleProductWorker({...sources,runtime:sources.runtime+'\n'+sources.runtime,grant:{}}),/standalone runtime entry/);
  assert.throws(()=>bundleProductWorker({...sources,bridge:'invalid',grant:{}}),/worker grant marker/);
});

test('prepared worker binds normalized implementation, revision and complete generated script',()=>{
  const revision='a'.repeat(40),grant={test:true},a=prepareWorkerBundle({...sources,grant},revision);
  assert.equal(a.session.Revision,revision);
  assert.equal(a.session.ScriptSha256,createHash('sha256').update(a.script).digest('hex'));
  assert.ok(a.script.includes(a.session.ImplementationSha256));assert.ok(a.script.includes(revision));
  const b=prepareWorkerBundle({...sources,grant:{test:false}},revision);
  assert.equal(b.session.ImplementationSha256,a.session.ImplementationSha256);
  assert.notEqual(b.session.ScriptSha256,a.session.ScriptSha256);
  const c=prepareWorkerBundle({...sources,compositionRuntime:sources.compositionRuntime+'\n// changed',grant},revision);
  assert.notEqual(c.session.ImplementationSha256,a.session.ImplementationSha256);
  assert.throws(()=>prepareWorkerBundle({...sources,grant},'unknown'));
});

test('resident bundle embeds fixed adapters without automatically starting ordinary bridge',async()=>{
 const {bundleResidentHost}=await import('../scripts/product-worker-bundle.mjs');
 const script=bundleResidentHost({...sources,extensionRuntime:read('../bridge/section-extension.js')},read('../bridge/resident-host.js'),{test:true});
 assert.doesNotThrow(()=>new vm.Script(script));assert.ok(!script.includes('\nstartBazisBridge();'));
 assert.ok(script.includes('startResidentHost({"test":true});'));
 assert.ok(script.includes('function runHingedProduct')&&script.includes('function runNativeComposition')&&script.includes('function runCleanSectionedCabinet')&&script.includes('function createNativeDowelMount')&&script.includes('function createNativeSectionHinges')&&script.includes('function runNativeSectionExtension'));
});

test('compact empty host keeps the readable builder and pins the complete grant-free plan without legacy adapters',()=>{
  const directory='C:\\Lab\\BazisMcpLab\\host-'+'0'.repeat(32),anchor=directory+'\\anchor.b3d';
  const input={directory,anchor,revision:'a'.repeat(40),file:{bytes:32,sha256:'0'.repeat(64)}};
  const host=read('../bridge/resident-host.js'),raw=loadMeasuredDraftSources();
  const library=bundleMeasuredDraftLibrary(raw);
  const {script,plan}=bundleEmptyHost(input,library,host,sources.worker);
  assert.ok(script.includes(library.runtime));
  assert.ok(script.includes('function nativeWorkerIO('));
  assert.ok(script.includes('sourceVerificationRequired:true'));
  assert.ok(plan.includes(library.planBundle));
  assert.doesNotMatch(plan.toString(),/runMeasuredDraftBuild|BAZIS_MEASURED_DRAFT_GRANT|require\(|\beval\(/);
  assert.doesNotMatch(script,/startBazisBridge|runNativeSectionExtension|runMovento|runHingedProduct|runNativeComposition|runCleanSectionedCabinet|runDowelCalibrationProbe|nativeWorkerSession|function compileMeasuredDraftRecipe|BAZIS_MEASURED_DRAFT_GRANT/);
  const config=JSON.parse(script.match(/\nstartResidentHost\((.+)\);\n$/)[1]);
  assert.deepEqual(config.fingerprints,{measured:library.implementationSha256});
  assert.deepEqual(config.plan,{bytes:plan.length,sha256:hash(plan)});
  const full=Buffer.byteLength(library.code);
  assert.ok(Buffer.byteLength(script)<full/5);
  assert.ok(script.split('\n').length<library.code.split('\n').length/5);
  for(const invalid of [host.replace('// BAZIS_LEGACY_END',''),host+'\n// BAZIS_LEGACY_BEGIN\n'])
    assert.throws(()=>bundleEmptyHost(input,library,invalid,sources.worker),/legacy host boundaries/);
  for(const invalid of ['',sources.worker+'\n'+sources.worker])
    assert.throws(()=>bundleEmptyHost(input,library,host,invalid),/native worker IO/);
  property('empty-host-bundle-eol',8,r=>{
    const normalize=s=>s.replace(/\r?\n/g,r.pick(['\n','\r\n']));
    const mixed=Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,normalize(v)]));
    const actual=bundleEmptyHost(input,bundleMeasuredDraftLibrary(mixed),normalize(host),normalize(sources.worker));
    assert.equal(hash(actual.script),hash(script));
    assert.equal(hash(actual.plan),hash(plan));
  });
});

test('property: independent LF/CRLF source variants produce identical trusted implementation',()=>{
  property('bundle-eol',16,r=>{
    const grant={test:r.int(1,1000)},revision='a'.repeat(40);
    const expected=prepareWorkerBundle({...sources,grant},revision);
    const mixed=Object.fromEntries(Object.entries(sources).map(([k,v])=>[k,v.replace(/\r?\n/g,r.pick(['\n','\r\n']))]));
    const actual=prepareWorkerBundle({...mixed,grant},revision);
    assert.equal(actual.script,expected.script);assert.deepEqual(actual.session,expected.session);
    assert.doesNotThrow(()=>new vm.Script(actual.script));
    const key=r.pick(Object.keys(sources)),changed={...sources,[key]:sources[key]+'\n// revision '+r.int(1,1000)};
    assert.notEqual(prepareWorkerBundle({...changed,grant},revision).session.ImplementationSha256,expected.session.ImplementationSha256);
  });
});
