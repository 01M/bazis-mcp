import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {exactSnapshotFromRecipe,stockFaces} from '../fixtures/measured-snapshot.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe,verifyMeasuredDraftReadback} from '../scripts/measured-draft-plan.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';
import {verifyGrooveMesh,verifyRectangularFaces} from '../scripts/panel-finish-geometry.mjs';

// A hand-dimensioned rear panel centred in a 4 mm slot. No compiled planner.
function grooved(frontFacing,offset) {
  const entry=makeAssemblyTransfer({id:'r/a',originMm:[7,3,10]});
  entry.spec.back={mode:'grooved',thicknessMm:4,grooveDepthMm:8,rearOffsetMm:offset,sign:'HDF'};
  const ps=entry.layout.placements,z=370-offset-4;
  for (const [i,[l,b,r,t]] of [[15,11,23,795],[591,11,599,795],[23,11,591,19],[23,787,591,795]].entries())
    ps[i].grooves=[{name:'Rear',sign:'HDF',widthMm:4,depthMm:8,stopped:i<2,
      worldMinMm:[l,b,z],worldMaxMm:[r,t,z+4]}];
  ps.push({panelId:'back',faceSizeMm:[584,784,4],ownerOriginMm:[8,8,z-10],
    vertical:true,localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],frontPlaneZ:z,
    worldMinMm:[15,11,z],worldMaxMm:[599,795,z+4]});
  return compileMeasuredDraftRecipe({source:'rear coordinates',width:607,height:803,depth:380,transfer:[entry]},
    {frontFacing,frontEdgeBand:null}).recipe;
}

test('rear cutter admission binds each local datum independently of mark and world volume',()=>{
  function run(front,offset,shift) {
    const recipe=grooved(front,offset);
    for (const p of recipe.assemblies[0].panels.slice(0,4)) {
      const [g]=p.grooves, original=structuredClone(g);
      for (const patch of [{axis:1-g.axis},{centerMm:g.centerMm+shift},{startMm:g.startMm+shift},
          {endMm:g.endMm-shift},{highFace:!g.highFace}]) {
        Object.assign(g,patch);
        g.sign=['HDF','R'+g.axis,g.centerMm,g.startMm,g.endMm,g.highFace?'H':'L'].join('-');
        assert.throws(()=>validateMeasuredDraftRecipe(recipe),/groove datum/);
        Object.assign(g,original);
      }
      g.worldMinMm[2]-=shift;
      assert.throws(()=>validateMeasuredDraftRecipe(recipe),/groove volume/);
      g.worldMinMm[2]+=shift;
    }
  }
  run('+Z',16,5);
  property('rear local and world disagreement',12,r=>run(r.pick(['+Z','-Z']),r.int(10,30),r.pick([0.001,1,3])));
});

test('strict rear XML separates displaced cuts and preserves legacy marks',()=>{
  function run(front,offset) {
    const recipe=grooved(front,offset), side=front==='+Z'?offset+2:358-offset;
    const signs=['HDF-R1-'+side+'-8-792-L','HDF-R1-'+side+'-8-792-H',
      'HDF-R0-'+(360-side)+'-0-568-H','HDF-R0-'+(360-side)+'-0-568-L'];
    const panels=recipe.assemblies[0].panels.map((p,i)=>{
      const [w,h,t]=p.faceSizeMm;
      return {name:p.name,material:p.material,quantity:1,finishedLengthMm:w,finishedWidthMm:h,
        cutLengthMm:w,cutWidthMm:h,rectangular:'Y',materialThicknessMm:t,thicknessMm:t,grooves:i<4?[{type:0,name:'Rear',sign:signs[i],
          lengthMm:i<2?784:568,widthMm:0,depthMm:0}]:[]};
    });
    const check=r=>verifyMeasuredXmlAgainstRecipe(r,{panels,hardware:[]},{failOnZeroWidthProfiles:true});
    assert.equal(check(recipe).ok,true,JSON.stringify(check(recipe).issues));
    assert.equal(check(grooved(front,offset+1)).ok,false);
    const g=recipe.assemblies[0].panels[0].grooves[0];
    g.centerMm++;
    assert.equal(check(recipe).ok,false);
    g.centerMm--;
    for (const p of [...panels,...recipe.assemblies[0].panels]) if (p.grooves?.length) p.grooves[0].sign='HDF';
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),/groove identity/);
    assert.equal(check(recipe).ok,false);
    delete recipe.rearGrooveIdentity;
    assert.equal(check(recipe).ok,true);
  }
  run('-Z',16);
  property('rear XML offset and face',10,r=>run(r.pick(['+Z','-Z']),r.int(8,32)));
});

test('blind cavities reject spanning triangles and lids with every vertex on the rim',()=>{
  function run(axis,highFace,widthMm,depthMm) {
    const g={axis,centerMm:22,startMm:10,endMm:190,widthMm,depthMm,highFace};
    const floor=highFace?16-depthMm:depthMm, entry=highFace?16:0;
    const pt=(s,c,z)=>axis===0?[s,c,z]:[c,s,z];
    const low=22-widthMm/2, high=22+widthMm/2;
    const vs=[pt(10,low,floor),pt(190,low,floor),pt(190,high,floor),
      pt(10,low,floor),pt(190,high,floor),pt(10,high,floor)];
    const verify=more=>verifyGrooveMesh([...vs,...more],{sizeMm:[200,200,16],grooves:[g]});
    assert.equal(verify([]).ok,true);
    for (const inset of [0,0.5,1,5]) {
      const z=entry+(highFace?-inset:inset);
      const cap=[pt(10,low,z),pt(190,low,z),pt(190,high,z)];
      assert.ok(verify(cap).issues.some(i=>i.code==='UNCUT_GROOVE_CAVITY'));
    }
    assert.equal(verify([pt(10,low,entry),pt(190,low,floor),pt(10,high,floor)]).ok,false);
  }
  run(1,true,4,8);
  property('rim-only obstruction',18,r=>run(r.pick([0,1]),r.pick([true,false]),r.int(4,8),r.int(6,11)));
});

test('both stock faces exclude only declared pockets and the actual drilled section',()=>{
  function run(front,x,y,d) {
    const entry=makeAssemblyTransfer({id:'r/a'});
    const {recipe}=compileMeasuredDraftRecipe({source:'plain side',width:600,height:800,depth:360,transfer:[entry]},
      {frontFacing:front});
    const snap=exactSnapshotFromRecipe(recipe), panel=snap.assemblies[0].panels[0];
    const verify=()=>verifyMeasuredDraftReadback(recipe,snap);
    assert.equal(verify().ok,true);
    for (const z of [0,16,undefined]) {
      panel.faceVertices=stockFaces(360,800,0,16,[[x,y,x+d,y+d,z]]);
      assert.ok(verify().issues.some(i=>i.code==='PANEL_FACE_MESH_INVALID'));
    }
    // Identical total surface area, two coincident triangles and a missing one.
    panel.faceVertices=stockFaces(360,800,0,16);
    panel.faceVertices.copyWithin(0,3,6);
    assert.equal(verify().ok,false);
    panel.faceVertices=stockFaces(360,800,0,16);
    panel.faceVertices.push(...panel.faceVertices.slice(0,3));
    assert.equal(verify().ok,false);
    const side=recipe.assemblies[0].panels[0], bore={at:[16,y,x],axis:[-1,0,0],d:10,t:8};
    const check=(z,dx)=>verifyRectangularFaces(stockFaces(360,800,0,16,[[x-3,y-4,x+dx,y+4,z]]),side,[0,0,0],[bore]);
    assert.doesNotThrow(()=>check(0,3));
    assert.throws(()=>check(0,4),/Unexplained/);
    assert.throws(()=>check(16,3),/Unexplained/);
    bore.t=16;
    assert.doesNotThrow(()=>check(undefined,3));
  }
  run('+Z',110,300,20);
  property('extra face cut',12,r=>run(r.pick(['+Z','-Z']),r.int(15,280),r.int(25,700),r.pick([0.1,1,20])));
});
