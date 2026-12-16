import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {projectSectionProduction} from '../scripts/section-production-projection.mjs';

const fixture=()=>({
 plan:{schemaVersion:4,calibrationId:'a'.repeat(64),panels:2,calculatedHoles:2,fittings:1},
 layout:{placements:[
  {panelId:'side',localX:[0,0,1],localY:[0,1,0],localZ:[-1,0,0],ownerOriginMm:[16,0,0],faceSizeMm:[400,800,16]},
  {panelId:'bottom',localX:[1,0,0],localY:[0,0,-1],localZ:[0,1,0],ownerOriginMm:[16,0,400],faceSizeMm:[968,400,16]}
 ]},
 inspection:{attachmentVerified:true,fixtureFree:true,positionsVerified:true,physicalMeshVerified:false,
  calibrationId:'a'.repeat(64),panels:2,calculatedHoles:2,panelEvidence:[],bores:[
  {panelId:'side',fittingId:'joint-1',position:[16,8.25,72],direction:[-1,0,0],diameterMm:8,depthMm:10,drillMode:2},
  {panelId:'bottom',fittingId:'joint-1',position:[16,8.25,72],direction:[1,0,0],diameterMm:8,depthMm:22,drillMode:2}
 ]}
});
function complete(f){
 for(const [i,p] of f.layout.placements.entries()){
  const [w,h]=p.faceSizeMm,pts=[[0,0],[w,0],[w,h],[0,h]];
  const world=([x,y])=>p.ownerOriginMm.map((v,k)=>v+x*p.localX[k]+y*p.localY[k]);
  f.inspection.panelEvidence.push({panelId:p.panelId,position:p.ownerOriginMm.slice(),size:p.faceSizeMm.slice(),
   material:'MDF\rLAB',thickness:16,designation:'',articlePosition:String(i+1),edge:{},segments:pts.map((a,j)=>({a,b:pts[(j+1)%4],globalA:world(a),globalB:world(pts[(j+1)%4])}))});
 }
 return f;
}
const run=f=>projectSectionProduction(f.plan,f.layout,f.inspection);
test('joined production projection preserves measured global bores in two different panel frames',()=>{
 const f=complete(fixture()),r=run(f);
 assert.deepEqual(r.joineryHoles.map(h=>[h.localEntry,h.localDirection,h.depthMm]),[
  [[72,8.25,0],[0,0,1],10],[[0,328,8.25],[1,0,0],22]]);
 assert.equal(r.panels[0].bands,1);assert.equal(r.panels[0].veneers,0);
 assert.equal(r.productionDocumentsVerified,false);assert.equal(r.manufacturingBlankSizesVerified,false);
});
test('section production projection rejects reflected bases, unknown bodies, displaced contours and out-of-body bores',()=>{
 for(const patch of [
  f=>{f.layout.placements[0].localZ=[1,0,0];},f=>{f.inspection.bores[0].panelId='missing';},
  f=>{f.inspection.panelEvidence[0].segments[0].globalA[0]+=1;},
  f=>{f.inspection.bores[0].position[0]-=1;},f=>{f.inspection.bores[0].depthMm=17;},
  f=>{f.inspection.bores[0].position[1]=1;},f=>{f.inspection.bores[0].direction=[1,0,0];},
  f=>{f.inspection.attachmentVerified=false;}
 ]){
  const f=complete(fixture());patch(f);assert.throws(()=>run(f));
 }
});
test('property: section production local projection retains seam coordinates and blind drilling independently of panel orientation',()=>{
 property('section-production-coordinates',96,r=>{
  const f=complete(fixture()),z=r.int(10,390),y=r.int(5,11);
  for(const b of f.inspection.bores)b.position=[16,y,z];
  const result=run(f);
  assert.deepEqual(result.joineryHoles.map(h=>h.localEntry),[[z,y,0],[0,400-z,y]]);
  assert.equal(result.joineryHoles[0].depthMm,10);assert.equal(result.joineryHoles[1].depthMm,22);
  const bad=structuredClone(f);bad.inspection.bores[0].position[2]=2;
  assert.throws(()=>run(bad));
 });
});

test('section projection rejects full-depth blind drilling and unlike parts sharing an article position',()=>{
 const f=complete(fixture());
 f.inspection.bores[0].depthMm=16;assert.throws(()=>run(f),/blind bore/);
 f.inspection.bores[0].depthMm=10;f.inspection.panelEvidence[1].articlePosition=f.inspection.panelEvidence[0].articlePosition;
 assert.throws(()=>run(f),/share article position/);
});
