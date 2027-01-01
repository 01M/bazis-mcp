import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerProject} from '../fixtures/corner.mjs';
import {runnerBinding,runnerProject} from '../fixtures/measured-runner-binding.mjs';
import {donorAccess,donorJoinery} from '../fixtures/measured-donors.mjs';
import {compileMeasuredInput} from '../scripts/Prepare-MeasuredDraft.mjs';
import {modernKitchen} from '../fixtures/modern-kitchen.mjs';
import {property} from '../fixtures/property.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {requireCarcassContacts} from '../scripts/carcass-contacts.mjs';

const mismatch = /different planned geometry/;
function corner(turn, frontFacing, bottom = 300, gap = 1.25) {
  const input = cornerProject(turn);
  input.orderScope = 'diagnostic';
  input.corner.runs[0].levels[0].cabinet.clearHeights = [bottom, 672 - bottom];
  input.shelfDetails = [{
    identity: 'b/base/shelf-1', source: 'project', sideGapMm: gap, totalDeductionMm: gap * 2,
    edgesMm: {left: .4, right: .4, front: 2, rear: .8}
  }];
  return planMeasured(input, {frontFacing});
}

for (const turn of ['left', 'right']) for (const front of ['+Z', '-Z']) {
  test(`return shelf ${turn} ${front} keeps its gap and four tapes when rotated`, () => {
    const plan = corner(turn, front);
    const {recipe} = compileMeasuredDraftRecipe(plan);
    const wing = recipe.assemblies.find(a => a.id === 'b/base');
    const shelf = wing.panels.find(p => p.panelId === 'shelf-1');
    const x = turn === 'left' ? 0 : 660;
    const z = front === '+Z' ? 620 : 0;
    assert.equal(wing.frontFacing, turn === 'left' ? '+X' : '-X');
    assert.deepEqual(shelf.worldMinMm, [x, 316, z + 17.25]);
    assert.deepEqual(shelf.worldMaxMm, [x + 560, 332, z + 582.75]);
    assert.deepEqual(shelf.faceSizeMm, [565.5, 560, 16]);
    assert.equal(shelf.bands.length, 4);
    const edge = front === '+Z' ? 'bottom' : 'top';
    assert.equal(shelf.bands.find(b => b.edge === edge).thicknessMm, 2);
    requireCarcassContacts(recipe, plan);
    // A different opening chain changes only this shelf's elevation.
    const moved = corner(turn, front, 332);
    assert.deepEqual(moved.transfer[1].spec, plan.transfer[1].spec);
    requireCarcassContacts(compileMeasuredDraftRecipe(moved).recipe, moved);
    assert.throws(() => requireCarcassContacts(recipe, moved), mismatch);
  });
}

test('local preview extents remain bound to the transfer even when placements are unchanged', () => {
  property('return shelf local extent', 12, ({int, pick}) => {
    const plan = corner(pick(['left', 'right']), pick(['+Z', '-Z']), int(240, 400), pick([.5, 1, 1.25]));
    const {recipe} = compileMeasuredDraftRecipe(plan);
    const entry = plan.transfer.find(a => a.id === 'b/base');
    entry.layout.placements.reverse();
    requireCarcassContacts(recipe, plan);
    for (const key of ['minMm', 'maxMm']) {
      const changed = structuredClone(plan);
      const shelf = changed.transfer.find(a => a.id === entry.id).panels.find(p => p.id === 'shelf-1');
      shelf[key][int(0, 2)] += .001;
      assert.throws(() => requireCarcassContacts(recipe, changed), mismatch);
    }
  });
});

test('the return shelf clearance and tape gauges belong to the selected plan', () => {
  const plan = corner('right', '-Z');
  const {recipe} = compileMeasuredDraftRecipe(plan);
  const retaped = structuredClone(plan);
  retaped.shelfDetails[0].edgesMm.front = 1;
  for (const changed of [corner('right', '-Z', 300, .5), retaped]) {
    requireCarcassContacts(compileMeasuredDraftRecipe(changed).recipe, changed);
    assert.throws(() => requireCarcassContacts(recipe, changed), mismatch);
  }
});

test('a rotated worktop spanning the dishwasher keeps its local overhang and owners', () => {
  for (const frontFacing of ['+Z', '-Z']) {
    const input = modernKitchen(450);
    input.orderScope = 'diagnostic';
    [input.runs, input.corner.runs] = [input.corner.runs, input.runs];
    [input.width, input.corner.width] = [input.corner.width, input.width];
    input.corner.turn = 'right';
    const plan = planMeasured(input, {frontFacing});
    const {recipe} = compileMeasuredDraftRecipe(plan);
    const owner = plan.transfer.find(a => a.id === 'sink/base');
    const top = owner.layout.placements.find(p => p.panelId === 'countertop');
    assert.equal(top.ownerOriginMm[0], -40);
    assert.deepEqual(top.sharedAssemblyIds, ['sink/base', 'wash/base', 'drawers/base']);
    requireCarcassContacts(recipe, plan);
    top.sharedAssemblyIds.splice(1, 1);
    assert.throws(() => requireCarcassContacts(recipe, plan), mismatch);
  }
});

test('the panel preview cannot move a shelf while the transfer stays fixed',()=>{
  for (const front of ['+Z','-Z']) for (const turn of ['left','right']) {
    const plan=corner(turn,front);
    const {recipe}=compileMeasuredDraftRecipe(plan);
    requireCarcassContacts(recipe,plan);
    for (const edit of [b=>b.originMm.y+=32,b=>b.originMm.x+=50,b=>b.originMm.z+=50,
      b=>b.sizeMm.z+=1,b=>b.role='opening']) {
      const changed=structuredClone(plan);
      edit(changed.boxes.find(b=>b.id==='b/base/shelf-1'));
      assert.throws(()=>requireCarcassContacts(recipe,changed),mismatch);
    }
  }
});

test('a manual MOVENTO box mirrors depth and handedness together in a straight run',()=>{
  for (const length of [350,400]) {
    const input={...runnerProject(length),orderScope:'diagnostic',hardwareBindings:[runnerBinding(length)]};
    const plan=planMeasured(input,{frontFacing:'-Z'});
    const [site]=compileMeasuredDraftRecipe(plan).recipe.fittings;
    delete plan.hardwareBindings;
    plan.fittings=[site];
    for (const frontFacing of ['+Z','-Z']) {
      const {recipe}=compileMeasuredDraftRecipe(plan,{frontFacing});
      assert.equal(recipe.fittings[0].rotate180Y,frontFacing==='-Z');
      requireCarcassContacts(recipe,plan);
      const bad=structuredClone(plan);
      delete bad.fittings;
      assert.throws(()=>requireCarcassContacts(recipe,bad),mismatch);
      bad.fittings=[{...site,rotate180Y:false}];
      assert.throws(()=>requireCarcassContacts(recipe,bad),mismatch);
    }
  }
});

test('straight previews keep the installed door datum and the open carcass setback',()=>{
  for (const frontFacing of ['+Z','-Z']) for (const doors of [undefined,'overlay-double16']) {
    const cabinet={depthMm:380,panelThicknessMm:16,shelfCount:1,doors};
    const input={source:'Synthetic',orderScope:'diagnostic',width:600,height:800,depth:doors?398:430,
      runs:[{id:'r',width:600,levels:[{id:'a',height:800,cabinet}]}]};
    const plan=planMeasured(input,{frontFacing});
    const {recipe}=compileMeasuredDraftRecipe(plan);
    requireCarcassContacts(recipe,plan);
    const shifted=structuredClone(plan);
    for (const p of shifted.boxes) p.originMm.z+=doors?18:32;
    assert.throws(()=>requireCarcassContacts(recipe,shifted),mismatch);
  }
});

test('separately supplied joinery remains in the effective preparation plan',()=>{
  const input={source:'Synthetic',orderScope:'diagnostic',width:600,height:800,depth:187,
    runs:[{id:'a',width:600,levels:[{id:'b',height:800,cabinet:{depthMm:187,panelThicknessMm:16,shelfCount:0}}]}]};
  const joint=donorJoinery()[1];
  delete joint.donor;
  const {plan,recipe}=compileMeasuredInput(input,{joinery:[joint]});
  assert.deepEqual(plan.joinery,[joint]);
  requireCarcassContacts(recipe,plan);
});

test('an external joint grid can change ordinary sites without replacing pinned donors',()=>{
  const joint=donorJoinery('c/b')[1];
  delete joint.donor;
  joint.idPrefix='raw';
  joint.catalogId='other';
  const input={source:'Synthetic',orderScope:'diagnostic',width:1200,height:800,depth:187,
    assemblyAccess:donorAccess(),joinery:[...donorJoinery(),joint],
    runs:['a','c'].map(id=>({id,width:600,levels:[
      {id:'b',height:800,cabinet:{depthMm:187,panelThicknessMm:16,shelfCount:0}}
    ]}))};
  const joinery=structuredClone(input.joinery);
  joinery[2].zOffsetsFromFrontMm=[37,101];
  for (const frontFacing of ['+Z','-Z']) {
    const options={frontFacing,frontEdgeBand:null,materialName:'MDF 16',joinery};
    const {plan,recipe}=compileMeasuredInput(input,options);
    assert.deepEqual(input.joinery[2].zOffsetsFromFrontMm,[69,101]);
    assert.equal(recipe.fittings.find(f=>f.id==='raw_s1_1').position[2],frontFacing==='+Z'?150:37);
    requireCarcassContacts(recipe,plan);
    const other=structuredClone(joinery);
    for (const group of other.slice(0,2)) group.sha256='e'.repeat(64);
    for (const replacement of [other,[joint]])
      assert.throws(()=>compileMeasuredInput(input,{...options,joinery:replacement}),/donor/);
  }
});
