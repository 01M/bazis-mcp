import {property} from '../fixtures/property.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validResult } from '../dist/response-contract.js';

const modelContext = 'a'.repeat(64);
const item = { uid: '3', parentUid: null, depth: 0, kind: 'panel', name: 'Test', isList: false };
const vector = { x: 0, y: 0, z: 0 };
const detailed = {
  ...item, designation: '', articlePosition: '', position: vector,
  geometrySemantics: { lengthUnit: 'mm', positionFrame: 'ownerLocal', sizeFrame: 'objectLocal', boundsFrame: 'global' }, readIssues: [],
  size: { x: 600, y: 400, z: 16 }, boundsMin: vector,
  boundsMax: { x: 600, y: 400, z: 16 }, isAssemblyUnit: false,
  panel: { material: 'MDF', thickness: 16, bent: false, textureOrientation: 1,
    contourElements: 4, edgeTreatments: 0, cuts: 0, plastics: 0 }
};
test('response contract validates object identity and detailed panel geometry', () => {
  assert.equal(validResult('object', { uid: '3', modelContext }, { ...detailed, modelContext }), true);
  assert.equal(validResult('object', { uid: '4', modelContext }, { ...detailed, modelContext }), false);
  assert.equal(validResult('object', { uid: '3', modelContext: 'b'.repeat(64) }, { ...detailed, modelContext }), false);
  for (const broken of [
    { ...detailed, size: { ...vector, z: -16 } },
    { ...detailed, position: { ...vector, x: NaN } },
    { ...detailed, boundsMax: { ...vector, x: -1 } },
    { ...detailed, panel: { ...detailed.panel, thickness: 0 } },
    { ...detailed, panel: { ...detailed.panel, cuts: -1 } },
    { ...detailed, panel: undefined },
    { ...detailed, parentUid: '3', depth: 1 },
    { ...detailed, unexpected: true }
  ]) assert.equal(validResult('object', { uid: '3', modelContext }, { ...broken, modelContext }), false);
});
test('partial fields require precise issues and correct coordinate semantics', () => {
  const partial = { ...detailed, modelContext, position: null,
    panel: { ...detailed.panel, cuts: null },
    readIssues: [{ field: 'position', code: 'UNAVAILABLE' }, { field: 'panel.cuts', code: 'READ_FAILED' }] };
  const args = { uid: '3', modelContext };
  assert.equal(validResult('object', args, partial), true);
  assert.equal(validResult('object', args, { ...partial, readIssues: [] }), false);
  assert.equal(validResult('object', args, { ...partial, readIssues: [partial.readIssues[0], partial.readIssues[0]] }), false);
  assert.equal(validResult('object', args, { ...partial, position: vector }), false);
  assert.equal(validResult('object', args, { ...partial, geometrySemantics: { ...detailed.geometrySemantics, positionFrame: 'global' } }), false);
});
test('response contract validates pagination and unique UIDs within a page', () => {
  const page = { modelContext, offset: 0, total: 2, nextOffset: 1, items: [item] };
  assert.equal(validResult('tree', { limit: 1, modelContext }, page), true);
  assert.equal(validResult('tree', { offset: 2, modelContext }, { modelContext, offset: 2, total: 2, nextOffset: null, items: [] }), true);
  for (const broken of [
    { ...page, modelContext: 'b'.repeat(64) },
    { ...page, nextOffset: null },
    { ...page, offset: 1 },
    { ...page, total: 0 },
    { ...page, items: [] }
  ]) assert.equal(validResult('tree', { limit: 1, modelContext }, broken), false);
  assert.equal(validResult('tree', { modelContext }, { ...page, nextOffset: null, items: [item, item] }), false);
  assert.equal(validResult('panels', { limit: 1, modelContext }, page), false);
  assert.equal(validResult('panels', { limit: 1, modelContext }, { ...page, items: [detailed] }), true);
  assert.equal(validResult('panels', { limit: 1, modelContext }, { ...page, items: [{ ...detailed, kind: 'other' }] }), false);
});
test('response contract rejects unexpected operation results', () => {
  assert.equal(validResult('model', {}, { modelContext, filename: 'x.b3d', rootObjects: 4 }), true);
  assert.equal(validResult('model', {}, { modelContext, filename: 'x.b3d', rootObjects: -1 }), false);
  assert.equal(validResult('ping', {}, { ready: false }), false);
  assert.equal(validResult('toString', {}, {}), false);
});

test('compound response requires fresh context, owner, expected dimensions and no save', () => {
  const args = { modelContext, blockName: 'Block', panelName: 'Test', width: 600, height: 400 };
  const result = {
    modelContext: 'b'.repeat(64), blockUid: '2', saved: false,
    panel: { ...detailed, parentUid: '2', depth: 1, designation: 'LAB.MUT.001',
      panel: { ...detailed.panel, material: 'МДФ тестовый 16 мм\rLAB-MDF16' } }
  };
  assert.equal(validResult('createPanelInBlock', args, result), true);
  for (const broken of [
    { ...result, modelContext },
    { ...result, saved: true },
    { ...result, blockUid: '5' },
    { ...result, panel: { ...result.panel, name: 'Other' } },
    { ...result, panel: { ...result.panel, size: { x: 601, y: 400, z: 16 } } }
  ]) assert.equal(validResult('createPanelInBlock', args, broken), false);
});

test('save response validates same context, bounded bytes and private relative path', () => {
  const args = { modelContext };
  const result = { modelContext, saved: true, relativePath: 'mcp-export-Ab12Cd/result.b3d',
    bytes: 31832, sha256: 'b'.repeat(64), reopenRequired: true };
  assert.equal(validResult('saveLabModel', args, result), true);
  for (const invalid of [{ ...result, relativePath: '../result.b3d' },
    { ...result, modelContext: 'c'.repeat(64) }, { ...result, bytes: 0 },
    { ...result, reopenRequired: false }, { ...result, sha256: 'bad' }]) {
    assert.equal(validResult('saveLabModel', args, invalid), false);
  }
});

test('prepared cabinet result checks fresh context, counts and fixed output path',()=>{
  const args={modelContext};
  const b={modelContext:'b'.repeat(64),blockUid:'108',objects:18,panelCount:7,bandsApplied:6,
    totalBandLengthMm:4512,nativeCalculatedHoles:16,saved:false};
  assert.equal(validResult('buildPreparedCabinet',args,b),true);
  for(const x of [{...b,modelContext},{...b,objects:17},{...b,bandsApplied:4},{...b,nativeCalculatedHoles:15}])
    assert.equal(validResult('buildPreparedCabinet',args,x),false);
  const s={modelContext,saved:true,relativePath:'export/result.b3d',bytes:40000,sha256:'c'.repeat(64),reopenRequired:true};
  assert.equal(validResult('savePreparedCabinet',args,s),true);
  assert.equal(validResult('savePreparedCabinet',args,{...s,relativePath:'../result.b3d'}),false);
});

test('extended cabinet result permits unbanded back and four edges per door',()=>{
 const b={modelContext:'b'.repeat(64),blockUid:'108',objects:21,panelCount:10,bandsApplied:14,
   totalBandLengthMm:8964,nativeCalculatedHoles:16,saved:false};
 assert.equal(validResult('buildPreparedCabinet',{modelContext},b),true);
 assert.equal(validResult('buildPreparedCabinet',{modelContext},{...b,bandsApplied:13}),false);
});

test('depth worker contract checks fixed width, dimension bounds and matching job intent',()=>{
  const worker={workerId:'movento-worker-'+'a'.repeat(32),family:'hinged',state:'idle',templateWidthMm:800,
    minWidthMm:800,maxWidthMm:800,templateDepthMm:400,minDepthMm:340,maxDepthMm:360,remainingJobs:8};
  assert.equal(validResult('productWorker',{},worker),true);
  assert.equal(validResult('productWorker',{}, {...worker,maxWidthMm:799}),false);
  assert.equal(validResult('productWorker',{}, {...worker,minWidthMm:760,maxWidthMm:780}),true);
  assert.equal(validResult('productWorker',{}, {...worker,minWidthMm:760,maxWidthMm:800}),false);
  assert.equal(validResult('productWorker',{}, {...worker,maxDepthMm:400}),false);
  const p={widthMm:800,depthMm:360,family:'hinged'};
  const plan={...p,templateWidthMm:800,templateDepthMm:400,openingWidthMm:768,panels:16,joinery:78,calculatedHoles:184,
    doors:2,shelves:6,hinges:12,engineeringApproved:false,manufacturingBlankSizesVerified:false};
  assert.equal(validResult('planProduct',p,plan),true);
  assert.equal(validResult('planProduct',{...p,depthMm:340},plan),false);
  const j={...p,jobId:'one',state:'queued',outputRelativePath:null,sha256:null,bytes:null,diagnostic:null};
  assert.equal(validResult('submitProduct',{...p,jobId:'one'},j),true);
  assert.equal(validResult('submitProduct',{...p,depthMm:340,jobId:'one'},j),false);
});

test('project response contracts require authorized identity and a verified relative result',()=>{
  const id='layout-'+'a'.repeat(32),other='layout-'+'b'.repeat(32);
  const w={workerId:'movento-worker-'+'c'.repeat(32),state:'idle',mode:'project',projectIds:[id,other],remainingJobs:2};
  assert.equal(validResult('productWorker',{},w),true);
  assert.equal(validResult('productWorker',{}, {...w,projectIds:[id,id]}),false);
  const plan={schemaVersion:1,projectId:id,gapMm:20,components:[
    {id:'hinged',family:'hinged',componentId:'a'.repeat(64)},{id:'movento',family:'movento',componentId:'b'.repeat(64)}],
    panels:29,calculatedHoles:358,interSectionJoinery:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
  assert.equal(validResult('planProject',{projectId:id},plan),true);
  assert.equal(validResult('planProject',{projectId:other},plan),false);
  const j={jobId:'one',projectId:id,state:'verified',outputRelativePath:'project-'+'c'.repeat(32)+'/export/result.b3d',
    sha256:'d'.repeat(64),bytes:1000,diagnostic:null,fixtureFree:true,positionsVerified:true};
  assert.equal(validResult('submitProject',{jobId:'one',projectId:id},j),true);
  assert.equal(validResult('productJob',{jobId:'one'},j),true);
  assert.equal(validResult('submitProject',{jobId:'one',projectId:other},j),false);
  assert.equal(validResult('productJob',{jobId:'one'},{...j,positionsVerified:undefined}),false);
});

test('verified product requires both evidence flags and matching family path',()=>{
  const j={jobId:'one',widthMm:850,family:'hinged',state:'verified',outputRelativePath:'hinged-'+'a'.repeat(32)+'/export/result.b3d',sha256:'b'.repeat(64),bytes:1000,diagnostic:null,fixtureFree:true,positionsVerified:true};
  assert.equal(validResult('productJob',{jobId:'one'},j),true);
  for(const patch of [{fixtureFree:undefined},{positionsVerified:undefined},{outputRelativePath:j.outputRelativePath.replace('hinged','movento')}])
    assert.equal(validResult('productJob',{jobId:'one'},{...j,...patch}),false);
});

test('worker provenance is a paired revision and implementation fingerprint',()=>{
 const w={workerId:'movento-worker-'+'a'.repeat(32),state:'idle',mode:'project',projectIds:['layout-'+'a'.repeat(32),'layout-'+'b'.repeat(32)],remainingJobs:2};
 assert.equal(validResult('productWorker',{}, {...w,revision:'a'.repeat(40),implementationSha256:'b'.repeat(64)}),true);
 assert.equal(validResult('productWorker',{}, {...w,revision:'a'.repeat(40)}),false);
});

test('version two project plans allow repeated assets but require ordered unique section identities',()=>{
 const id='layout-'+'a'.repeat(32);
 const components=['movento','hinged','movento'].map((family,i)=>({id:'section-'+(i+1),family,componentId:(family==='hinged'?'a':'b').repeat(64)}));
 const plan={schemaVersion:2,projectId:id,gapMm:35,components,panels:42,calculatedHoles:532,interSectionJoinery:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
 assert.equal(validResult('planProject',{projectId:id},plan),true);
 for(const c of [[components[0]], [...components,components[1]], components.map((c,i)=>i===1?{...c,id:'section-1'}:c)])
   assert.equal(validResult('planProject',{projectId:id},{...plan,components:c}),false);
 assert.equal(validResult('planProject',{projectId:id},{...plan,schemaVersion:1}),false);
});

test('calibrated project contracts expose conditional quality and reject invalid restoration claims',()=>{
  const projectId='layout-'+'a'.repeat(32);
  const j={jobId:'one',projectId,state:'verified',outputRelativePath:'project-'+'c'.repeat(32)+'/export/result.b3d',
    sha256:'b'.repeat(64),bytes:10,diagnostic:null,fixtureFree:true,positionsVerified:true};
  const geometryQuality={policy:'calibrated-fine-v1',originalAccuracy:0.02711263857781887,verificationAccuracy:0.00903754619260629,
    originalAccuracyRestored:true,originalAccuracyGeometryVerified:false};
  assert.equal(validResult('submitProject',{jobId:'one',projectId},{...j,geometryQuality}),true);
  assert.equal(validResult('submitProject',{jobId:'one',projectId},{...j,geometryQuality:{...geometryQuality,originalAccuracyGeometryVerified:true}}),false);
  assert.equal(validResult('submitProject',{jobId:'one',projectId},{...j,geometryQuality:{...geometryQuality,originalAccuracyRestored:false}}),false);
});

test('property: read contracts bind generated identities and reject malformed partial geometry',()=>{
  property('read-contract',96,r=>{
    const uid=String(r.int(10,100000)),d={...structuredClone(detailed),uid,modelContext};
    assert.equal(validResult('object',{uid,modelContext},d),true);
    assert.equal(validResult('object',{uid:String(Number(uid)+1),modelContext},d),false);
    const p={...d,position:null,readIssues:[{field:'position',code:'UNAVAILABLE'}]};
    assert.equal(validResult('object',{uid,modelContext},p),true);
    assert.equal(validResult('object',{uid,modelContext},{...p,readIssues:[]}),false);
    assert.equal(validResult('object',{uid,modelContext},{...d,size:{...d.size,z:-r.int(1,100)}}),false);
    const total=r.int(2,100),page={modelContext,offset:0,total,nextOffset:1,items:[{...item,uid}]};
    assert.equal(validResult('tree',{limit:1,modelContext},page),true);
    assert.equal(validResult('tree',{limit:1,modelContext},{...page,nextOffset:null}),false);
  });
});
test('property: verified job response cannot change generated intent, family, or evidence flags',()=>{
  property('job-contract',96,r=>{
    const family=r.pick(['movento','hinged']),widthMm=r.int(800,850),jobId='job-'+r.int(1,100000);
    const j={jobId,widthMm,family,state:'verified',outputRelativePath:family+'-'+'a'.repeat(32)+'/export/result.b3d',
      sha256:'b'.repeat(64),bytes:r.int(5,100000),diagnostic:null,fixtureFree:true,positionsVerified:true};
    const args={jobId,widthMm,family};
    assert.equal(validResult('submitProduct',args,j),true);
    for(const bad of [{...j,widthMm:widthMm+1},{...j,fixtureFree:undefined},{...j,positionsVerified:undefined},
      {...j,outputRelativePath:(family==='hinged'?'movento':'hinged')+'-'+'a'.repeat(32)+'/export/result.b3d'}])
      assert.equal(validResult('submitProduct',args,bad),false);
  });
});

test('section draft contract cannot claim joinery, nonzero bores or wrong panel inventory',()=>{
  const projectId='layout-'+'a'.repeat(32),spec={widthMm:800,heightMm:720,depthMm:400,panelThicknessMm:16,frontEdgeBandThicknessMm:1,
    sections:[{id:'a',openingWidthMm:320,shelfCount:1},{id:'b',openingWidthMm:432,shelfCount:2}]};
  const p={schemaVersion:3,projectId,construction:'shared-carcass-open-sections',spec,panels:8,calculatedHoles:0,
    attachmentVerified:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
  assert.equal(validResult('planProject',{projectId},p),true);
  for(const bad of [{...p,panels:9},{...p,attachmentVerified:true},{...p,calculatedHoles:16},
    {...p,spec:{...spec,carcassJoinery:'dowel8x30'}},{...p,spec:{...spec,widthMm:801}}])
    assert.equal(validResult('planProject',{projectId},bad),false);
  const j={jobId:'one',projectId,state:'verified',outputRelativePath:'project-'+'c'.repeat(32)+'/export/result.b3d',
    sha256:'b'.repeat(64),bytes:10,diagnostic:null,fixtureFree:true,positionsVerified:true,attachmentVerified:false};
  assert.equal(validResult('submitProject',{jobId:'one',projectId},j),true);
  assert.equal(validResult('submitProject',{jobId:'one',projectId},{...j,attachmentVerified:true}),false);
});

test('joined project plans and jobs distinguish planned attachments, actual native drilling and unverified physical solids',()=>{
 const projectId='layout-'+'a'.repeat(32),spec={widthMm:1000,heightMm:800,depthMm:400,panelThicknessMm:16,frontEdgeBandThicknessMm:1,
  sections:[{id:'left',openingWidthMm:400,shelfCount:2,shelfFrontInsetMm:20},{id:'right',openingWidthMm:552,shelfCount:1}]};
 const p={schemaVersion:4,projectId,construction:'shared-carcass-open-sections',spec,panels:8,contacts:12,fittings:24,calculatedHoles:48,
  jointPolicy:'calibrated-dowel8x30-v1',calibrationId:'a'.repeat(64),attachmentVerified:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
 assert.equal(validResult('planProject',{projectId},p),true);
 for(const bad of [{...p,contacts:11},{...p,fittings:23},{...p,calculatedHoles:47},{...p,attachmentVerified:true},{...p,calibrationId:'bad'}])
  assert.equal(validResult('planProject',{projectId},bad),false);
 const j={jobId:'one',projectId,state:'verified',outputRelativePath:'project-'+'c'.repeat(32)+'/export/result.b3d',sha256:'b'.repeat(64),bytes:10,
  diagnostic:null,fixtureFree:true,positionsVerified:true,attachmentVerified:true,physicalMeshVerified:false};
 assert.equal(validResult('submitProject',{jobId:'one',projectId},j),true);
 for(const bad of [{...j,physicalMeshVerified:true},{...j,attachmentVerified:false},{...j,physicalMeshVerified:undefined},{...j,state:'failed'}])
  assert.equal(validResult('submitProject',{jobId:'one',projectId},bad),false);
});

test('hinged section response binds total and carcass inventories without implying production approval',()=>{
 const projectId='layout-'+'a'.repeat(32),spec={widthMm:1000,heightMm:800,depthMm:400,panelThicknessMm:16,frontEdgeBandThicknessMm:1,
  sections:[{id:'left',openingWidthMm:400,shelfCount:2,shelfFrontInsetMm:20},{id:'right',openingWidthMm:552,shelfCount:1}]};
 const p={schemaVersion:5,projectId,construction:'shared-carcass-open-sections',spec,panels:10,contacts:12,fittings:24,calculatedHoles:68,
  jointPolicy:'calibrated-dowel8x30-v1',calibrationId:'a'.repeat(64),frontSides:['left','right'],hingeCatalogId:'b'.repeat(64),
  fronts:2,hinges:4,carcassPanels:8,carcassHoles:48,attachmentVerified:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
 assert.equal(validResult('planProject',{projectId},p),true);
 for(const bad of [{...p,frontSides:['left','left']},{...p,hinges:2},{...p,carcassHoles:46},{...p,panels:8},{...p,calculatedHoles:67},{...p,attachmentVerified:true}])
  assert.equal(validResult('planProject',{projectId},bad),false);
});

test('verified front status is paired, scoped to mounted joined projects and forbidden on incomplete jobs',()=>{
 const projectId='layout-'+'a'.repeat(32),j={jobId:'one',projectId,state:'verified',outputRelativePath:'project-'+'c'.repeat(32)+'/export/result.b3d',
  sha256:'b'.repeat(64),bytes:10,diagnostic:null,fixtureFree:true,positionsVerified:true,attachmentVerified:true,physicalMeshVerified:false,
  frontAttachmentVerified:true,motionClearanceVerified:false};
 for(const [method,args] of [['submitProject',{jobId:'one',projectId}],['productJob',{jobId:'one'}]]){
  assert.equal(validResult(method,args,j),true);
  for(const patch of [{frontAttachmentVerified:undefined},{motionClearanceVerified:undefined},{frontAttachmentVerified:false},
   {motionClearanceVerified:true},{attachmentVerified:false,physicalMeshVerified:undefined},{attachmentVerified:undefined,physicalMeshVerified:undefined}]){
   assert.equal(validResult(method,args,{...j,...patch}),false);
  }
  assert.equal(validResult(method,args,{jobId:'one',projectId,state:'queued',outputRelativePath:null,sha256:null,bytes:null,diagnostic:null,
   frontAttachmentVerified:true,motionClearanceVerified:false}),false);
 }
});
