import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {compileMoventoUnit,summarizeReference} from '../scripts/reference-plan.mjs';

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
