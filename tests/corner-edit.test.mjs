import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerProject} from '../fixtures/corner.mjs';
import {compositePin} from '../fixtures/measured-fittings.mjs';
import {property} from '../fixtures/property.mjs';
import {editMeasuredProject as edit} from '../scripts/measured-edit.mjs';
import {editMeasuredProject as editTool} from '../dist/measured-tools.js';

const resize=(id,fields)=>({op:'resize',moduleId:id+'/base',...fields});
const filler=(wing,widthMm)=>({op:'setCornerFiller',wing,widthMm});
const sample=turn=>({...cornerProject(turn),kinematics:{doorMaxAngleDeg:5}});
const body=row=>row.runs[0].levels[0].cabinet;

test('corner edits close both walls and relocate both return hinge patterns',()=>{
  function check(turn,frontFacing,wa,wb,depth,fa,fb) {
    const original=sample(turn);
    original.hardwareBindings=['left','right'].map(hand=>({id:hand,article:'71B3550',
      catalogId:'hinge71b',sha256:compositePin,panelId:'b/base/door-'+hand}));
    const saved=structuredClone(original);
    const result=edit(original,[resize('a',{width:wa}),filler('A',fa),
      resize('b',{width:wb,depth,scope:'wing'}),filler('B',fb)],{frontFacing});
    assert.equal(result.ok,true);
    assert.deepEqual(original,saved);
    const {recipe,measured,diff}=result;
    const a=wa+fa+depth-18, b=wb+fb+560;
    assert.deepEqual([measured.width,measured.corner.width],[a,b]);
    assert.deepEqual([recipe.projectBoundsMm.width,recipe.projectBoundsMm.depth],[a,b]);
    assert.deepEqual([body(measured).depthMm,body(measured.corner).depthMm],[560,depth-18]);
    const left=turn==='left', outward=left?1:-1, x=left?depth-16:a-depth+16;
    // The outer 16 mm side is at the far end of B. The inner side starts
    // at the installed A carcass plane plus B's strip. Neither datum depends
    // on a recipe frame or on the order of returned fittings.
    for (const hand of ['left','right']) {
      const station=(hand==='left')===left?b-16:560+fb+16;
      const z=frontFacing==='+Z'?station:b-station;
      for (const [end,y] of [['bottom',100],['top',620]]) {
        const f=recipe.fittings.find(f=>f.id===hand+'-'+end);
        assert.deepEqual(f.position,[x,y,z]);
        assert.deepEqual(f.bores.find(h=>h.d===35).axis,[outward,0,0]);
        assert.deepEqual(f.bores.filter(h=>h.panelId===f.panelIds[0]).map(h=>h.at),
          [[x-outward*37,y-16,z],[x-outward*37,y+16,z]]);
      }
    }
    assert.equal(diff.hardware.changed.length,4);
    assert.equal(diff.holes.changed.length,20);
    assert.deepEqual(edit(measured,[resize('a',{width:600}),resize('b',{width:600,depth:578,scope:'wing'}),
      filler('A',60),filler('B',60)],result.options).measured,saved);
  }
  for (const turn of ['left','right']) for (const front of ['+Z','-Z']) check(turn,front,620,640,610,75,83);
  property('corner-edit-anchors',8,({int,pick})=>check(pick(['left','right']),pick(['+Z','-Z']),
    2*int(310,370),2*int(320,390),int(580,650),int(61,100),int(61,100)));
});

test('a nested return resize changes the whole wing depth but only the selected width',()=>{
  const project=sample('right'),level=project.corner.runs[0].levels[0];
  level.modules=['u','v'].map(id=>({id,width:300,cabinet:structuredClone(level.cabinet)}));
  delete level.cabinet;
  const op={op:'resize',moduleId:'b/base/unit/u',width:340,depth:628,scope:'wing'};
  const result=edit(project,[op]);
  const {corner}=result.measured;
  assert.equal(result.ok,true);
  assert.equal(result.recipe.corner.B.anchorId,'b/base/unit/u');
  assert.deepEqual(corner.runs[0].levels[0].modules.map(m=>[m.width,m.cabinet.depthMm]),[[340,610],[300,610]]);
  assert.deepEqual([result.measured.width,corner.width,result.measured.depth],[1270,1260,578]);
  assert.deepEqual(edit(result.measured,[op]).diff.panels.changed,[]);
});

test('MCP corner edits keep back allowances and a single worktop seam through the next revision',async()=>{
  const first=await editTool({measured:sample('right'),frontFacing:'-Z',operations:[
    {op:'setBack',moduleId:'a/base',back:'overlay6'},
    ...['a','b'].map(id=>({op:'setCountertop',moduleId:id+'/base',
      countertop:{frontMm:id==='a'?40:35,rearMm:12,thicknessMm:38}}))]});
  assert.equal(first.ok,true);
  assert.deepEqual([first.measured.width,first.measured.corner.width],[1203,1198]);
  assert.equal(body(first.measured).depthMm,526);
  const next=await editTool({draftHandle:first.draftHandle,revision:first.revision,
    operations:[filler('B',72),resize('a',{depth:600,scope:'wing'})]});
  assert.equal(next.ok,true);
  assert.equal(next.revision,first.revision+1);
  assert.deepEqual([next.measured.width,next.measured.corner.width],[1203,1232]);
  assert.equal(body(next.measured).depthMm,548);
  const tops=next.recipe.assemblies.map(a=>a.panels.find(p=>p.panelId==='countertop'));
  assert.deepEqual(tops.map(p=>[p.worldMinMm,p.worldMaxMm]),[
    [[0,682,632],[1203,720,1232]],[[625,682,0],[1203,720,632]]]);
  for (const key of ['engineeringApproved','productionApproved','attachmentVerified','manufacturingBlankSizesVerified'])
    assert.equal(next[key],false);
});

test('corner edits reject insufficient handle clearance, stale modules and ambiguous depth scopes',()=>{
  const project=sample('left');
  project.corner.handleMm.B=20;
  const saved=structuredClone(project);
  assert.throws(()=>edit(project,[filler('A',39)]),/clearance on A/);
  assert.throws(()=>edit(project,[resize('absent',{width:500})]),/Unknown module/);
  assert.throws(()=>edit(project,[resize('a',{scope:'project',depth:610})]),/scope wing/);
  assert.deepEqual(project,saved);
  const linear={...project,width:600};
  delete linear.corner;
  assert.throws(()=>edit(linear,[filler('A',40)]),/requires a corner/);
  assert.throws(()=>edit(linear,[resize('a',{scope:'wing',depth:610})]),/requires a corner/);
});
