import test from 'node:test';
import assert from 'node:assert/strict';
import {rail} from '../fixtures/wardrobe-rail.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {editMeasuredProject} from '../scripts/measured-edit.mjs';

function project() {
  const cabinet={panelThicknessMm:18,depthMm:650,shelfCount:0,doors:{mode:'overlay-double',thicknessMm:16},
    back:{mode:'grooved',thicknessMm:6,rearOffsetMm:15,grooveDepthMm:5},
    wardrobeRails:[rail('lift','pantograph','short-clothing')]};
  return {source:'synthetic wardrobe',width:800,height:2350,depth:668,kinematics:{doorMaxAngleDeg:90},
    runs:[{id:'x',width:800,levels:[{id:'a',height:2350,cabinet}]}]};
}
const compile=(m,frontFacing)=>compileMeasuredDraftRecipe(planMeasured(m,{frontFacing}));

test('world room obstructions survive motion replay in reflected wardrobes without fictitious fittings',()=>{
  for (const face of ['-Z','+Z']) {
    const m=project();
    const room=m.roomEnvelope={commonDatum:true,toleranceMm:1,scribeReserveMm:2,leftAngleDeg:90,rightAngleDeg:90,
      sections:[0,1200,2500].map(yMm=>({leftMm:-300,widthMm:1400,yMm})),
      levels:[{xMm:0,zMm:0,floorYMm:-1,ceilingYMm:2510},{xMm:800,zMm:650,floorYMm:-7,ceilingYMm:2508}],
      zones:[]};
    const result=compile(m,face);
    assert.equal(result.ok,true);
    const {recipe,compliance}=result;
    assert.equal(compliance.wardrobeMeasurements[0].railHeightFromFloorMm,2120);
    assert.ok(compliance.unverified.includes('WARDROBE_HARDWARE_NOT_VERIFIED'));
    assert.equal(recipe.wardrobeRails[0].status,'calculated-unverified');
    assert.equal(recipe.fittings,undefined);
    for (const key of ['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified'])
      assert.equal(recipe[key],false);
    const z=face==='+Z'?1160:-500;
    room.zones.push({id:'access',kind:'service',minMm:[300,480,z],maxMm:[330,490,z+10]});
    const blocked=compile(m,face);
    assert.equal(blocked.recipe.roomEnvelope.ok,true);
    assert.equal(blocked.ok,false);
    const ids=['x/a/wardrobe/lift/clothing','zone/access'];
    assert.ok(blocked.verdict.issues.some(i=>i.code==='rail-vs-obstacle' && i.ids.every((n,j)=>n===ids[j])));
    blocked.recipe.verdict.issues=[];
    assert.throws(()=>validateMeasuredDraftRecipe(blocked.recipe),/conflict/);
  }
});

test('rotated wardrobe wings retain signed paths and detect moving cross-wing conflicts',()=>{
  for (const turn of ['left','right']) for (const face of ['+Z','-Z']) {
    const m=project();
    m.width=1650;
    m.corner={turn,width:m.width,depth:m.depth,fillerMm:{A:200,B:200},handleMm:{A:0,B:0},clearanceMm:2,
      runs:[{...structuredClone(m.runs[0]),id:'b'}]};
    const result=compile(m,face);
    const [a,b]=result.recipe.wardrobeRails;
    assert.deepEqual([a.frontFacing,b.frontFacing],[face,turn==='left'?'+X':'-X']);
    assert.equal(a.depthMm,631);
    assert.equal(b.depthMm,631);
    for (const [r,k] of [[a,2],[b,0]]) {
      const delta=r.motion.loweredAxisMm[k]-r.axisMm[k];
      assert.equal(Math.sign(delta),r.frontFacing[0]==='+'?1:-1);
      assert.ok(Math.abs(Math.abs(delta)-680*Math.sin(100*Math.PI/180))<1e-8);
      assert.ok(result.kinematics.conflicts.some(c=>c.railId===r.identity+'/rail' && c.obstacleId.includes('/door-')));
    }
    assert.ok(result.kinematics.conflicts.some(c=>c.railId===b.identity+'/clothing' && c.obstacleId===a.identity+'/clothing'));
    assert.equal(result.verdict.status,'blocked');
  }
});

test('section split and collapse resolve trimmed shelf anchors and preserve both rail scopes',()=>{
  const m=project(),cfg={removableShelfSideGapMm:1.25},moduleId='x/a';
  const c=m.runs[0].levels[0].cabinet;
  c.shelfCount=1;
  c.clearHeights=[959,1337];
  const short=id=>rail(id,'fixed','short-clothing');
  const bottom={...short('lower'),axisYmm:912,upperPanelId:'shelf-1'};
  for (const support of bottom.supportRefs) support.heightMm=120;
  c.wardrobeRails=[bottom];
  const added=editMeasuredProject(m,[{op:'addSection',moduleId,section:{id:'other',openingWidthMm:190,shelfCount:0}}],cfg);
  assert.equal(added.ok,true);
  const [row]=added.recipe.wardrobeRails;
  assert.equal(row.upperPanelId,'section-main-shelf-1');
  assert.equal(row.sectionId,'main');
  assert.equal(row.upperYmm,977);
  assert.equal(row.openingWidthMm,556);
  assert.equal(row.cutLengthMm,486);
  assert.equal(added.recipe.assemblies[0].panels.find(p=>p.panelId===row.upperPanelId).faceSizeMm[0],553.5);
  const top={...short('upper'),axisYmm:1888,lowerPanelId:'section-main-shelf-1'};
  const both=editMeasuredProject(added.measured,[{op:'setWardrobeRails',moduleId,wardrobeRails:[top]}],cfg);
  assert.equal(both.ok,true);
  assert.deepEqual(both.recipe.wardrobeRails.map(r=>[r.sectionId,r.lowerYmm]),[['main',995],['main',18]]);
  const collapsed=editMeasuredProject(both.measured,[{op:'removeSection',moduleId,sectionId:'other'}],cfg);
  assert.equal(collapsed.ok,true);
  assert.deepEqual(collapsed.recipe.wardrobeRails.map(r=>[r.id,r.lowerPanelId,r.upperPanelId,r.cutLengthMm]),
    [['upper','shelf-1','top',694],['lower','bottom','shelf-1',694]]);
  assert.equal(c.wardrobeRails[0].upperPanelId,'shelf-1');
  const stale=structuredClone(added.measured);
  stale.runs[0].levels[0].cabinet.sections[0].wardrobeRails[0].upperPanelId='top';
  assert.throws(()=>compile(stale,'+Z'),/adjacent/);
});
