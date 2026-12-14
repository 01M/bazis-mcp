import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {compileMoventoUnit,summarizeReference,resizeMoventoWidth,planTemplateBatch,compileProductionProfile} from '../scripts/reference-plan.mjs';

function reference(){
  const rows=[],calculatedDrilling=[];
  let id=0;
  const pose=([x,y,z])=>[[x,y,z],[x+1,y,z],[x,y+1,z],[x,y,z+1]];
  function row(kind,name,parentUid,position,localSize,extra={}){
    const r={uid:String(++id),parentUid,kind,name,list:kind==='block',
      position,localSize,worldPose:pose(position),
      bounds:{min:position,max:position.map((n,i)=>n+localSize[i])},
      productionFlags:{IsAssemblyUnit:false},...extra};
    rows.push(r);return r;
  }
  const cabinet=row('block','Synthetic carcass',null,[20,0,0],[500,600,400],{productionFlags:{IsAssemblyUnit:true}});
  const drawer=row('block','Ящик, (фальш., дно-ДВП)_350 мм.',null,[36,80,370],[468,250,350],{datumMode:6});
  const runner=row('block','Направляющая_MOVENTO, L=350, TIP-ON_BLUMOTION, 40 кг.\r760H3500M',null,[36,90,369],[468,200,10],{datumMode:6});
  row('frame','Frame',drawer.uid,drawer.position,[468,250,18]);
  row('frame','Frame',runner.uid,runner.position,[468,200,10]);
  function panel(name,owner,pos,w,h){
    const corners=[[10,20],[10+w,20],[10+w,20+h],[10,20+h]];
    const p=row('panel',name,owner.uid,pos,[w,h,16],{thickness:16,material:'Synthetic MDF',
      textureOrientation:1,frontFace:2,bent:false,contour:corners.map((start,i)=>({type:'line',start,end:corners[(i+1)%4]})),
      bands:[],bandCount:0,plasticCount:0,plastics:[],cutCount:0,cuts:[]});
    calculatedDrilling.push({panelUid:p.uid,holes:[]});return p;
  }
  const p=Array.from({length:7},(_,i)=>panel('Wall '+i,cabinet,[20,i*20,0],400,100));
  for(let i=0;i<6;i++)panel(i<2?'Боковина ящика':i===5?'Фасад ящика':'Drawer '+i,drawer,[36,80+i*20,0],340,100);
  const bore={position:[36,90,0],direction:[-1,0,0],diameterMm:2,depthMm:10,drillMode:2};
  const joint=row('fastener','Synthetic joint',cabinet.uid,[20,0,0],[10,2,2],{holeDefinitions:[bore]});
  const rail=row('fastener','Synthetic runner drilling',runner.uid,[36,90,0],[10,2,2],{holeDefinitions:[bore]});
  calculatedDrilling[0].holes.push({...bore,fastenerUid:joint.uid},{...bore,fastenerUid:rail.uid});
  return {schemaVersion:1,purpose:'read-only-order-reference',apiVersion:9,sourceUnchanged:true,
    source:{bytes:100,sha256:'a'.repeat(64)},rows,calculatedDrilling,readIssues:[],
    catalogCandidates:['MOVENTO\\Synthetic\\'+runner.name.split('\r')[0]+'.fr3d','TANDEM\\Other\\'+runner.name.split('\r')[0]+'.fr3d'],
    summary:{objects:rows.length,panels:13,fasteners:2,purchasedAssemblies:0,bands:0,cuts:0,calculatedHoles:2,readIssues:0}};
}

test('reference compiler matches local MOVENTO catalog, transforms actual panels and attributes bores',()=>{
  const ref=reference(),p=compileMoventoUnit(ref);
  assert.equal(summarizeReference(ref).summary.panels,13);
  assert.equal(p.walls.length,7);
  assert.equal(p.drawer.panels.length,6);
  assert.equal(p.joinery.length,1);
  assert.equal(p.expectedJoineryHoles.length,1);
  assert.equal(p.expectedRunnerHoles.length,1);
  assert.deepEqual(p.walls[0].position,[1010,20,0]);
  assert.deepEqual(p.expectedRunnerHoles[0].position,[1016,90,0]);
  assert.ok(p.runner.relativeCatalogFile.startsWith('MOVENTO\\'));
});

test('reference compiler rejects missing data, cross-unit holes and ambiguous MOVENTO catalogs',()=>{
  let r=reference();
  r.calculatedDrilling.pop();
  assert.throws(()=>compileMoventoUnit(r),/Incomplete panel inventory/);
  r=reference();
  r.catalogCandidates.push(r.catalogCandidates[0].replace('Synthetic','Duplicate'));
  assert.throws(()=>compileMoventoUnit(r),/ambiguous/);
  r=reference();
  r.rows.push({...r.rows.find(x=>x.kind==='fastener'),uid:'external',parentUid:null});
  r.calculatedDrilling[0].holes[0].fastenerUid='external';
  assert.throws(()=>compileMoventoUnit(r),/crossing its boundaries/);
  r=reference();
  r.readIssues.push({field:'contour'});
  assert.throws(()=>compileMoventoUnit(r),/complete native reference/);
});

test('native reference builder is syntactically valid and refuses an unprepared execution',()=>{
  const source=fs.readFileSync(new URL('../bridge/build-reference-movento.js',import.meta.url),'utf8');
  assert.throws(()=>vm.runInNewContext(source,{require:createRequire(import.meta.url),process}),/Prepare module first/);
});


function widthRecipe(){
  const p=(id,x,w,side=false)=>({id,position:[x,0,0],width:side?300:w,height:300,
    localY:[0,1,0],localZ:side?[-1,0,0]:[0,0,1],
    expectedSize:[side?300:w,300,16],expectedBounds:{min:[x,0,0],max:[x+w,300,16]},
    bands:side?[]:[{Material:'Synthetic edge',start:[0,0],end:[w,0]}],plastics:[{Material:'Synthetic veneer'}]});
  const wall=[p('L',1000,16,true),p('R',1984,16,true),...Array.from({length:5},(_,i)=>p('W'+i,1016,968))];
  const drawer=[p('DL',1021,16,true),p('DR',1963,16,true),...Array.from({length:4},(_,i)=>p('D'+i,1037,926))];
  const joinery=[1100,1500,1900].map((x,i)=>({id:'J'+i,position:[x,0,0],
    expectedBounds:{min:[x-1,0,0],max:[x+1,1,1]},sourcePose:[[x,0,0]],sourceBounds:{min:[x-1,0,0],max:[x+1,1,1]},
    holeDefinitions:[{position:[0,0,0],diameterMm:2,depthMm:10}]}));
  const bore=(x,panelId)=>({panelId,position:[x,0,0],direction:[0,0,1],diameterMm:2,depthMm:10,drillMode:2});
  return {carcassSizeMm:[1000,700,400],openingWidthMm:968,walls:wall,drawer:{panels:drawer,boxSize:[968,200,18]},
    runner:{boxSize:[968,200,10],expectedFrameSize:[968,200,10]},
    joinery,expectedJoineryHoles:joinery.map((f,i)=>({...bore(f.position[0],'W0'),fittingId:f.id})),
    expectedRunnerHoles:[bore(1016,'L'),bore(1984,'R')],exclusions:['parametric adaptation to other dimensions']};
}
test('width draft preserves fixed dimensions, finish and local fitting geometry',()=>{
  const base=widthRecipe(),before=JSON.stringify(base);
  assert.deepEqual(resizeMoventoWidth(base,1000),base);
  for(const w of [900,800]){
    const d=resizeMoventoWidth(base,w),delta=w-1000;
    assert.equal(d.carcassSizeMm[0],w);
    assert.deepEqual(d.widthAdaptation.roles,{left:2,right:2,span:9});
    assert.deepEqual(d.widthAdaptation.anchorCounts,[1,1,1]);
    assert.deepEqual(d.walls[1].position,[1984+delta,0,0]);
    assert.equal(d.walls[2].width,968+delta);
    assert.equal(d.walls[2].bands[0].end[0],968+delta);
    assert.deepEqual(d.walls[2].plastics,base.walls[2].plastics);
    assert.deepEqual(d.walls[2].expectedSize,[968+delta,300,16]);
    assert.deepEqual(d.joinery.map(f=>f.position[0]),[1100,1500+delta/2,1900+delta]);
    assert.deepEqual(d.joinery.map(f=>f.sourcePose),base.joinery.map(f=>f.sourcePose));
    assert.deepEqual(d.joinery.map(f=>f.holeDefinitions),base.joinery.map(f=>f.holeDefinitions));
    assert.equal(d.expectedRunnerHoles[1].position[0],1984+delta);
    assert.equal(d.runner.boxSize[0],968+delta);
  }
  assert.equal(JSON.stringify(base),before);
});
test('width draft fails closed on unsupported dimensions and rigid geometry',()=>{
  for(const w of [NaN,799,1001,900.01])assert.throws(()=>resizeMoventoWidth(widthRecipe(),w),/Width/);
  const p=widthRecipe();p.joinery[0].expectedBounds.max[0]=1300;
  assert.throws(()=>resizeMoventoWidth(p,900),/crosses an elastic plane/);
  const q=widthRecipe();q.expectedJoineryHoles[0].position[0]=1000;
  assert.throws(()=>resizeMoventoWidth(q,900),/leaves panel/);
});


test('batch plans are independent absolute oracles with equivalent incremental template transforms',()=>{
  const base=widthRecipe();
  // Near a quarter-plane in the original, but safely outside it.
  // Naively recomputing quartiles on the narrower template would cross it.
  base.joinery[0].position[0]=1225;base.joinery[0].expectedBounds={min:[1223,0,0],max:[1227,1,1]};
  base.expectedJoineryHoles[0].position[0]=1225;
  const seed=resizeMoventoWidth(base,900),before=JSON.stringify(seed);
  assert.throws(()=>resizeMoventoWidth(seed,850),/crosses/);
  const jobs=planTemplateBatch(base,seed,[850,800]);
  assert.deepEqual(jobs.map(j=>j.plan.carcassSizeMm[0]),[850,800]);
  assert.deepEqual(jobs.map(j=>j.transition.deltaMm),[-50,-100]);
  assert.deepEqual(jobs[0].transition.planesWorldX,[1250,1650]);
  assert.deepEqual(jobs[1].plan,resizeMoventoWidth(base,800));
  assert.equal(JSON.stringify(seed),before);
  for(const widths of [[850],[850,850],[850,900],[850,799]])
    assert.throws(()=>planTemplateBatch(base,seed,widths));
  const corrupted=JSON.parse(before);corrupted.walls[0].position[0]+=1;
  assert.throws(()=>planTemplateBatch(base,corrupted,[850,800]),/differs from reference/);
});
test('batch dispatcher loads next document only after verified preceding job, stops without retry',()=>{
  const source=fs.readFileSync(new URL('../bridge/build-reference-movento.js',import.meta.url),'utf8');
  const sandbox={require:createRequire(import.meta.url),process};
  assert.throws(()=>vm.runInNewContext(source,sandbox),/Prepare module first/);
  const events=[];
  const jobs=[{id:1},{id:2},{id:3}];
  const ops={load:(j,p)=>events.push('load:'+j.id+':'+p.id),
    run:j=>{events.push('run:'+j.id);return j.id!==2;},result:j=>{events.push('result:'+j.id);return {id:j.id};}};
  const r=sandbox.dispatchMoventoBatch(jobs,ops);
  assert.equal(r.status,'stopped');assert.equal(r.failedIndex,1);assert.equal(r.completed.length,1);
  assert.deepEqual(events,['run:1','result:1','load:2:1','run:2']);
  events.length=0;ops.run=j=>{events.push('run:'+j.id);return true;};
  const ok=sandbox.dispatchMoventoBatch(jobs,ops);
  assert.equal(ok.status,'reopened-batch');assert.equal(ok.completed.length,3);
  assert.deepEqual(events,['run:1','result:1','load:2:1','run:2','result:2','load:3:2','run:3','result:3']);
});


test('reference production profile is independent of geometry plan and preserves source flags',()=>{
  const ref=reference();
  for(const r of ref.rows)Object.assign(r.productionFlags,{UseInDocs:true,UseInCutting:true,UseInCNC:false,UseInEstimate:true});
  const base=compileMoventoUnit(ref),before=JSON.stringify(base);
  const production=compileProductionProfile(ref,base);
  assert.equal(production.groups.carcass.IsAssemblyUnit,true);
  assert.equal(production.groups.drawer.IsAssemblyUnit,false);
  assert.equal(Object.keys(production.panels).length,13);
  assert.equal(Object.keys(production.joinery).length,1);
  assert.equal(production.panels[base.walls[0].id].UseInCNC,false);
  assert.equal(JSON.stringify(base),before);
  delete ref.rows.find(r=>r.uid===base.walls[0].id).productionFlags.UseInDocs;
  assert.throws(()=>compileProductionProfile(ref,base),/Missing reference production flags/);
});
