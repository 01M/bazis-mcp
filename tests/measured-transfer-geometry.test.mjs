import test from 'node:test';
import assert from 'node:assert/strict';
import {geometryPair} from '../fixtures/measured-geometry.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {property} from '../fixtures/property.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {requireCarcassContacts} from '../scripts/carcass-contacts.mjs';

test('a complete donor recipe cannot move a shelf bore or a whole module',()=>{
  for (const kind of ['shelf','origin']) for (const front of ['+Z','-Z']) {
    const pairs=[0,1].map(i=>geometryPair(kind,i,front));
    for (const [i,{recipe,plan}] of pairs.entries()) {
      assert.equal(validateMeasuredDraftRecipe(recipe,{native:true}),true);
      const shelf=kind==='shelf';
      const fitting=recipe.fittings.find(f=>f.kind===(shelf?'shelfSupport':'connector'));
      assert.deepEqual(fitting.bores[0].at,[shelf?16:i*50,shelf?323+i*32:8,front==='+Z'?150:37]);
      requireCarcassContacts(recipe,plan);
      const mismatch=shelf?/different planned geometry.*a\/b\/shelf-1.*worldMinMm.*(316.*348|348.*316)/:
        /different planned geometry.*a\/b.*blockOriginMm.*(50.*0|0.*50)/;
      assert.throws(()=>requireCarcassContacts(recipe,pairs[1-i].plan),mismatch);
    }
  }
});

test('the transfer binds each local frame and finished dimension by identity',()=>{
  const {plan,recipe}=geometryPair('shelf',0,'+Z');
  const entry=plan.transfer[0],rows=entry.layout.placements;
  entry.panels=rows.map(p=>({id:p.panelId,minMm:[...p.worldMinMm],maxMm:[...p.worldMaxMm]}));
  plan.boxes=rows.map(p=>{
    const [x,y]=p.worldMinMm;
    const [dx,dy,dz]=p.worldMaxMm.map((v,i)=>v-p.worldMinMm[i]);
    return {id:'a/b/'+p.panelId,role:'panel',originMm:{x,y,z:187-p.worldMaxMm[2]},sizeMm:{x:dx,y:dy,z:dz}};
  });
  rows.reverse();
  requireCarcassContacts(recipe,plan);
  const reject=(change,pattern=/different planned geometry/)=>{
    const altered=structuredClone(plan),r=structuredClone(recipe);
    const e=altered.transfer[0];
    change(e.layout.placements[0],e,r.assemblies[0].panels.at(-1),altered);
    assert.throws(()=>requireCarcassContacts(r,altered),pattern);
  };
  for (const key of ['worldMinMm','worldMaxMm','faceSizeMm','localX','localY','localZ','ownerOriginMm']) {
    reject(row=>row[key][1]+=0.001);
  }
  for (const x of [null,undefined,NaN,Infinity,'16',16.0001]) reject(row=>row.worldMinMm[0]=x);
  reject(row=>row.frontPlaneZ+=0.001);
  reject((_,e)=>e.layout.blockOriginMm[0]++,/different planned geometry.*blockOriginMm/);
  reject((_,e)=>e.panels.at(-1).maxMm[2]++);
  reject((_,e)=>e.panels.at(-1).minMm[1]++);
  reject((_,e)=>e.layout.placements[0].sharedAssemblyIds=['alien']);
  reject((_,e,p)=>p.panelOriginMm[1]++);
  reject((_,e,p)=>p.worldMinMm[1]++);
  reject((_,e,p)=>p.worldMaxMm[1]++);
  reject((_,e,p)=>p.appliedSideGapMm=-1);
  reject((_,e,p,a)=>a.boxes.at(-1).originMm.y+=32);
  reject((_,e,p,a)=>a.boxes.at(-1).sizeMm.x++);
  reject((_,e,p,a)=>a.boxes.pop());
  reject((_,e,p,a)=>a.boxes.push(a.boxes[0]));
  reject((_,e,p,a)=>a.width++);
  reject((_,e,p,a)=>a.depth++,/different planned geometry.*project depth/);
  reject((_,e,p,a)=>a.height++);
});

test('one panel cannot slide inside an otherwise unchanged assembly',()=>{
  function exercise(frontFacing,gap,shift,y) {
    const entry=makeAssemblyTransfer({id:'u',originMm:[15.5,20,22.125],depthMm:310,
      clearHeights:[y,752-y]});
    const plan={source:'Synthetic',orderScope:'diagnostic',width:650,height:850,depth:400,
      transfer:[entry],shelfDetails:[{identity:'u/shelf-1',sideGapMm:gap,totalDeductionMm:2*gap,
        source:'project',edgesMm:{left:.4,right:.8,front:2,rear:1}}]};
    const {recipe}=compileMeasuredDraftRecipe(plan,{frontFacing,veneer:{frontMm:.5,backMm:.5}});
    const shelf=recipe.assemblies[0].panels.at(-1);
    assert.equal(shelf.bands.length,4);
    assert.equal(shelf.coreThicknessMm,15);
    assert.equal(shelf.faceSizeMm[0],568-2*gap);
    requireCarcassContacts(recipe,plan);
    const changed=structuredClone(plan);
    const row=changed.transfer[0].layout.placements.at(-1);
    for (const key of ['worldMinMm','worldMaxMm','ownerOriginMm'])
      row[key][1]=Math.round((row[key][1]+shift)*1000)/1000;
    assert.throws(()=>requireCarcassContacts(recipe,changed),/different planned geometry.*u\/shelf-1/);
    const edge=structuredClone(plan);
    edge.shelfDetails[0].edgesMm.front=.8;
    assert.throws(()=>requireCarcassContacts(recipe,edge),/different planned geometry/);
  }
  exercise('-Z',1,32,300);
  exercise('+Z',.5,-.001,332);
  property('isolated shelf displacement with banding and veneer',24,({int,pick})=>
    exercise(pick(['+Z','-Z']),int(0,8)/4,pick([-1,1])*int(1,32000)/1000,int(245,410)));
});

test('manual support coordinates and every bore stay bound to the selected plan',()=>{
  const {plan}=geometryPair('shelf',0,'-Z');
  const [binding]=plan.hardwareBindings;
  delete binding.diagnosticStud;
  const options={frontFacing:'-Z',frontEdgeBand:null,materialName:'МДФ 16'};
  const support=compileMeasuredDraftRecipe(plan,options).recipe.fittings.find(f=>f.kind==='shelfSupport');
  binding.manualSites=[support.id];
  const trial=(frontFacing,z)=>{
    const chosen=structuredClone(plan),site=structuredClone(support);
    site.position[2]=z;
    for (const bore of site.bores) bore.at[2]=z;
    chosen.fittings=[site];
    const {recipe}=compileMeasuredDraftRecipe(chosen,{...options,frontFacing});
    assert.equal(validateMeasuredDraftRecipe(recipe,{native:true}),true);
    assert.equal(recipe.fittings.find(f=>f.id===site.id).bores[0].at[2],frontFacing==='+Z'?187-z:z);
    requireCarcassContacts(recipe,chosen);
    for (const change of [p=>delete p.fittings,p=>p.fittings[0].position[2]++,
      p=>p.fittings[0].bores[0].at[2]++,p=>p.fittings[0].bores.at(-1).axis=p.fittings[0].bores.at(-1).axis.map(n=>-n),
      p=>p.fittings[0].bores[0].d++,p=>p.fittings[0].sha256='d'.repeat(64)]) {
      const altered=structuredClone(chosen);
      change(altered);
      assert.throws(()=>requireCarcassContacts(recipe,altered),/different planned geometry.*manual/);
    }
    return {recipe,chosen};
  };
  function check(frontFacing,z) {
    const a=trial(frontFacing,z),b=trial(frontFacing,z+32);
    assert.throws(()=>requireCarcassContacts(a.recipe,b.chosen),/different planned geometry.*manual/);
    assert.throws(()=>requireCarcassContacts(b.recipe,a.chosen),/different planned geometry.*manual/);
  }
  for (const front of ['+Z','-Z']) check(front,37);
  property('manual support in transfer depth',6,({int,pick})=>check(pick(['+Z','-Z']),int(37,50)));
});

test('a declared joint cannot move its drill grid or disappear from the plan',()=>{
  const {plan}=geometryPair('origin',0,'-Z');
  plan.orderScope='diagnostic';
  plan.joinery=plan.joinery.slice(1);
  delete plan.joinery[0].donor;
  for (const frontFacing of ['+Z','-Z']) {
    const {recipe}=compileMeasuredDraftRecipe(plan,{frontFacing});
    requireCarcassContacts(recipe,plan);
    const moved=structuredClone(plan);
    moved.joinery[0].zOffsetsFromFrontMm=[37,101];
    const other=compileMeasuredDraftRecipe(moved,{frontFacing}).recipe;
    requireCarcassContacts(other,moved);
    assert.equal(Math.abs(other.fittings[0].position[2]-recipe.fittings[0].position[2]),32);
    assert.throws(()=>requireCarcassContacts(recipe,moved),/different planned geometry.*joint/);
    delete moved.joinery;
    assert.throws(()=>requireCarcassContacts(recipe,moved),/different planned geometry.*unplanned/);
  }
});
