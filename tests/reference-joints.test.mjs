import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {jointContact,boreFitsPanel,collectReferenceJoints,transferReferenceJoint,compileReferenceJointSet,verifyJointBores,summarizeReferenceJoints} from '../scripts/reference-joints.mjs';
const panel=(id,min,max,normal,thickness=16,veneerCount=0)=>({id,bounds:{min,max},normal,thickness,veneerCount});
const h=(panelId,position,direction,diameterMm=8,depthMm=10)=>({panelId,fittingId:'f',position,direction,diameterMm,depthMm,drillMode:2});
function source(z=40,t=16){
 const a=panel('a',[0,0,0],[t,200,300],[1,0,0],t),b=panel('b',[t,0,0],[200,t,300],[0,1,0],t);
 const point=[t,t/2,z],pose=[point,[t+1,t/2,z],[t,t/2+1,z],[t,t/2,z+1]];
 const bores=[h('a',point,[-1,0,0]),h('b',point,[1,0,0],8,20)];
 const f={id:'f',name:'Synthetic observed fitting',position:point,localY:[0,1,0],localZ:[0,0,1],
  expectedBounds:{min:[t-4,t/2-3,z-3],max:[t+4,t/2+3,z+3]},size:[8,6,6],
  holeDefinitions:[{position:[0,0,0],direction:[-1,0,0],diameterMm:8,depthMm:10,drillMode:2},
    {position:[0,0,0],direction:[1,0,0],diameterMm:8,depthMm:20,drillMode:2}]};
 const walls=[a,b].map(p=>({id:p.id,name:p.id,expectedBounds:p.bounds,localZ:p.normal,thickness:p.thickness,plastics:[],material:'Synthetic'}));
 // The real plan and inspection are separate serialized JSON files. Do not
 // let a synthetic shared coordinate array mutate both records implicitly.
 return JSON.parse(JSON.stringify({family:'movento',file:{sha256:'a'.repeat(64)},sourceEvidence:{plan:{walls,drawer:{panels:[]},joinery:[f],expectedJoineryHoles:bores},
  inspection:{fixtureFree:true,positionsVerified:true,joineryHoles:bores.map(x=>({...x,localEntry:[0,0,0]})),
    joinery:[{id:f.id,name:f.name,size:f.size,bounds:f.expectedBounds,pose,holes:f.holeDefinitions}]}}}));
}
test('real-reference joint evidence binds source bodies and transforms to opposite sides and partition ends without reflection',()=>{
 const asset=source(),r=collectReferenceJoints(asset);assert.equal(r.examined,1);assert.equal(r.candidates.length,1);
 const c=r.candidates[0];
 const right=panel('right',[184,0,0],[200,200,300],[1,0,0]),shelf=panel('shelf',[16,100,0],[184,116,300],[0,1,0]);
 const result=transferReferenceJoint(c,right,shelf,'right-shelf');
 assert.deepEqual(result.bores.map(x=>[x.panelId,x.position,x.direction]),[
   ['right',[184,108,40],[1,0,0]],['shelf',[184,108,40],[-1,0,0]]]);
 const top=panel('top',[0,184,0],[200,200,300],[0,1,0]),partition=panel('divider',[80,16,0],[96,184,300],[1,0,0]);
 const end=transferReferenceJoint(c,top,partition,'partition-top');
 assert.deepEqual(end.bores.map(x=>[x.panelId,x.position,x.direction]),[
   ['top',[88,184,40],[0,1,0]],['divider',[88,184,40],[0,-1,0]]]);
 assert.equal(result.nativeMountVerified,false);assert.equal(result.engineeringApproved,false);
 assert.equal(verifyJointBores(result.bores.slice().reverse(),result.bores),true);
 for(const patch of [{panelId:'other'},{fittingId:'wrong'},{depthMm:11},{direction:[-1,0,0]},{diameterMm:7},{drillMode:1}]){
   const bad=result.bores.map((x,i)=>i?x:{...x,...patch});
   assert.throws(()=>verifyJointBores(bad,result.bores));
 }
 assert.throws(()=>verifyJointBores([result.bores[0],result.bores[0]],result.bores));
 const report=summarizeReferenceJoints(asset);
 assert.equal(report.compatibleOccurrences,1);assert.equal(report.patterns[0].occurrences,1);
 assert.equal(report.nativeMountVerified,false);
});
test('joint discovery refuses unverified or inconsistent reference evidence and unsupported bore patterns',()=>{
 for(const patch of [
  a=>{a.sourceEvidence.inspection.positionsVerified=false;},
  a=>{a.sourceEvidence.inspection.joinery[0].pose[0][0]+=1;},
  a=>{a.sourceEvidence.plan.expectedJoineryHoles[0].depthMm=99;}
 ]){
  const a=structuredClone(source());patch(a);assert.throws(()=>collectReferenceJoints(a));
 }
 for(const change of [
  hs=>hs[0].drillMode=1,hs=>hs[0].diameterMm=30,hs=>hs[0].position[0]-=1,
  hs=>hs[0].depthMm=99,hs=>hs.push({...hs[0]}),hs=>hs.pop()
 ]){
  const a=structuredClone(source()),hs=a.sourceEvidence.plan.expectedJoineryHoles;change(hs);
  a.sourceEvidence.inspection.joineryHoles=structuredClone(hs);
  const r=collectReferenceJoints(a);assert.equal(r.candidates.length,0);assert.equal(Object.values(r.rejected).reduce((n,v)=>n+v,0),1);
 }
});
test('property: reference joint transport preserves blind bore geometry and rejects thickness, face and clearance changes',()=>{
 property('joint-transfer',128,r=>{
  const z=r.int(20,250),t=r.int(12,30),x=r.int(100,300),y=r.int(50,300),d=r.int(280,500);
  const c=collectReferenceJoints(source(z,t)).candidates[0];assert.ok(c);
  const receiver=panel('receiver',[x,0,0],[x+t,y+t+50,d],[1,0,0],t);
  const edge=panel('edge',[x-80,y,0],[x,y+t,d],[0,1,0],t);
  const q=transferReferenceJoint(c,receiver,edge,'new');
  assert.equal(q.bores.length,2);
  assert.deepEqual(q.bores[0].position,[x,y+t/2,z]);assert.deepEqual(q.bores[0].direction,[1,0,0]);
  assert.deepEqual(q.bores[1].position,[x,y+t/2,z]);assert.deepEqual(q.bores[1].direction,[-1,0,0]);
  for(const [i,p] of [receiver,edge].entries())assert.equal(boreFitsPanel(q.bores[i],p),true);
  assert.deepEqual(q.fitting.holeDefinitions,c.fitting.holeDefinitions);
  assert.throws(()=>transferReferenceJoint(c,{...receiver,thickness:t-1},edge,'bad'));
  assert.throws(()=>transferReferenceJoint(c,{...receiver,veneerCount:1},edge,'bad'));
  assert.throws(()=>transferReferenceJoint(c,receiver,{...edge,bounds:{...edge.bounds,max:[x-1,y+t,d]}},'gap'));
  assert.throws(()=>transferReferenceJoint(c,receiver,{...edge,bounds:{...edge.bounds,max:[x,y+t,z+1]}},'short'));
  const intruder=panel('intruder',[x-5,y+t/2-1,z-1],[x+5,y+t/2+1,z+1],[1,0,0],10);
  assert.throws(()=>transferReferenceJoint(c,receiver,edge,'cross',[intruder]));
 });
});
test('contact classification rejects edge-edge, corner-only and partially supported panel faces',()=>{
 const a=panel('a',[0,0,0],[16,200,300],[1,0,0]),b=panel('b',[16,0,0],[100,16,300],[0,1,0]);
 assert.equal(jointContact(a,b).receiver.id,'a');
 for(const bad of [
   {...b,normal:[1,0,0]}, {...b,bounds:{min:[16,200,0],max:[100,216,300]}},
   {...b,bounds:{min:[16,195,0],max:[100,211,300]}}, {...b,bounds:{min:[15,0,0],max:[100,16,300]}}
 ])assert.throws(()=>jointContact(a,bad));
});

test('joint set rejects opposing blind bores in a shared partition and permits independent nonintersecting sites',()=>{
 const partition=panel('p',[100,0,0],[116,200,300],[1,0,0]),left=panel('left',[16,100,0],[100,116,300],[0,1,0]),
   right=panel('right',[116,100,0],[200,116,300],[0,1,0]),panels=[partition,left,right];
 const a=collectReferenceJoints(source(40)).candidates[0],b=collectReferenceJoints(source(80)).candidates[0];
 const sites=[{a:'p',b:'left',candidate:a,fittingId:'left-joint'},{a:'p',b:'right',candidate:b,fittingId:'right-joint'}];
 const q=compileReferenceJointSet(panels,sites);assert.equal(q.recipes.length,2);assert.equal(q.bores.length,4);
 assert.throws(()=>compileReferenceJointSet(panels,[sites[0],{...sites[1],candidate:a}]),/Combined joints collide/);
 assert.throws(()=>compileReferenceJointSet(panels,[sites[0],{...sites[1],fittingId:'left-joint'}]),/Duplicate fitting/);
});
test('property: opposite-side joint sets on one partition fail closed when blind drilling volumes overlap',()=>{
 property('joint-set-conflict',96,r=>{
  const z=r.int(20,250),gap=r.int(0,20),t=r.int(12,19),y=r.int(50,150);
  const a=collectReferenceJoints(source(z,t)).candidates[0],b=collectReferenceJoints(source(z+gap,t)).candidates[0];
  const panels=[panel('p',[100,0,0],[100+t,200,300],[1,0,0],t),
   panel('left',[16,y,0],[100,y+t,300],[0,1,0],t),panel('right',[100+t,y,0],[200,y+t,300],[0,1,0],t)];
  const sites=[{a:'p',b:'left',candidate:a,fittingId:'l'},{a:'p',b:'right',candidate:b,fittingId:'r'}];
  // Two 10-mm deep bores overlap in a 12–19 mm partition when the
  // conservative 8-mm cross-section bounding boxes overlap along Z.
  if(gap<8)assert.throws(()=>compileReferenceJointSet(panels,sites),/Combined joints collide/);
  else assert.equal(compileReferenceJointSet(panels,sites).bores.length,4);
 });
});

test('blind bore rejects opposite-face breakthrough and near-zero residual in all cardinal directions',()=>{
 for(const t of [12,16,18,25])for(const axis of [0,1,2])for(const sign of [-1,1]){
  const min=[10,20,30],max=min.map((x,i)=>x+(i===axis?t:200)),entry=min.map((x,i)=>i===axis?(sign>0?x:max[i]):x+100);
  const direction=[0,0,0];direction[axis]=sign;
  const p={bounds:{min,max}},b=h('body',entry,direction,8,10);
  assert.equal(boreFitsPanel(b,p),true);
  for(const depthMm of [t,t-0.0005,t+0.001])assert.equal(boreFitsPanel({...b,depthMm},p),false);
  assert.equal(boreFitsPanel({...b,depthMm:t-0.01},p),true);
 }
 property('blind-residual',96,r=>{
  const t=r.int(12,40),length=r.int(60,300),p={bounds:{min:[0,0,0],max:[t,length,200]}};
  assert.equal(boreFitsPanel(h('p',[t/2,0,100],[0,1,0],8,length),p),false);
  assert.equal(boreFitsPanel(h('p',[t/2,0,100],[0,1,0],8,length-1),p),true);
 });
});
