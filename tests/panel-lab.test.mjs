import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePanelLab} from '../scripts/panel-lab.mjs';
import {validateMeasuredDraftRecipe,verifyMeasuredDraftReadback} from '../scripts/measured-draft-plan.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';
import {exactSnapshotFromRecipe} from '../fixtures/measured-snapshot.mjs';
import {property} from '../fixtures/property.mjs';

function syntheticReadback(recipe) {
  const snapshot=exactSnapshotFromRecipe(recipe);
  const [b,f]=snapshot.assemblies[0].panels;
  const lines=points=>points.map((start,i)=>({type:'line',start,end:points[(i+1)%points.length]}));
  const arc=(start,end,center)=>({type:'arc',start,end,center,ccw:true});
  b.bent=true;
  const end=[287.6553231625218,73.45046286577634];
  b.curveEvidence={bent:true,triangles:4,thicknessMm:16,
    contour:lines([[0,0],[300,0],[300,200],[0,200]]),
    bend:{direction:0,path:[arc([0,0],end,[0,600])]}};
  b.curveVertices=[0,200].flatMap(y=>[600,584].flatMap(r=>[0,0.25,0.5].map(a=>[r*Math.sin(a),y,600-r*Math.cos(a)])));
  b.boundsMaxMm=[end[0],200,600-584*Math.cos(0.5)];
  b.finishedSizeMm=b.boundsMaxMm.slice();
  f.contourSegments=5;
  const contour=lines([[0,0],[300,0],[300,140],[240,200],[0,200]]);
  contour[2]=arc([300,140],[240,200],[240,140]);
  f.curveEvidence={bent:false,triangles:4,bend:null,thicknessMm:16,contour};
  f.curveVertices=[0,16].flatMap(z=>[[0,0],[300,0],[300,140],[276,188],[240,200],[0,200]].map(([x,y])=>[x,y,z]));
  return snapshot;
}
test('panel diagnostics reject altered trajectory, layer order, size and clipped mesh',()=>{
  const {recipe}=compilePanelLab(),s=syntheticReadback(recipe);
  const verify=v=>verifyMeasuredDraftReadback(recipe,v);
  assert.deepEqual(verify(s).issues,[]);
  const wrongSize=structuredClone(s);
  wrongSize.assemblies[0].panels[0].finishedSizeMm[0]+=1;
  assert.equal(verify(wrongSize).ok,false);
  const wrongOrder=structuredClone(s);
  wrongOrder.assemblies[0].panels[2].veneers.reverse();
  assert.equal(verify(wrongOrder).ok,false);
  assert.throws(()=>verifyMeasuredXmlAgainstRecipe(recipe,{}),/lab/);
  const altered=structuredClone(recipe);
  altered.assemblies[0].panels[0].curve.radiusMm++;
  assert.throws(()=>validateMeasuredDraftRecipe(altered),/lab geometry/);
  property('lab-mesh-readback',32,r=>{
    const snapshot=structuredClone(s);
    const [bend,round,stack]=snapshot.assemblies[0].panels;
    switch(r.int(0,5)){
      case 0: bend.curveEvidence.bend.path[0].end[0]+=0.01;break;
      case 1: bend.curveVertices.pop();break;
      case 2: bend.finishedSizeMm[0]+=1;break;
      case 3: round.curveVertices[3][0]+=1;break;
      case 4: stack.veneers.reverse();break;
      case 5: round.curveEvidence.contour[2].ccw=false;break;
    }
    assert.equal(verify(snapshot).ok,false);
  });
});
