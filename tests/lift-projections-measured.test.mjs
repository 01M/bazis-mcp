import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerProject} from '../fixtures/corner.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';

// Independent stock list for two 600 bases, two 840 wall units and two
// matching overheads. Quantities group identical parts across both wings.
function parsedRows() {
  const panels = [];
  function add(name,length,width,quantity = 1) {
    const upright = /^(side|partition)-/.test(name), door = name.startsWith('door-');
    const edges = door ? [width,width,length,length] : name === 'corner-filler' ? [] : [upright ? width : length];
    panels.push({name,quantity,material:'MDF',rectangular:'Y',materialThicknessMm:16,thicknessMm:16,finishedLengthMm:length,finishedWidthMm:width,
      cutLengthMm:length-(door ? 2 : Number(upright)),cutWidthMm:width-(door ? 2 : Number(!upright && edges.length > 0)),
      bands:edges.map(lengthMm=>({material:'PVC',widthMm:16,thicknessMm:1,lengthMm,clipPanel:true}))});
  }
  for (const side of ['left','right']) {
    add('side-'+side,560,720,2);
    add('side-'+side,320,720,2);
    add('side-'+side,320,480,2);
    add('door-'+side,297,716,2);
    add('door-'+side+'-mug',235,716);
  }
  for (const name of ['bottom','top','shelf-1']) {
    add(name,568,560,2);
    add(name,808,320,name === 'shelf-1' ? 1 : 4);
  }
  for (const width of [60,76]) {
    add('corner-filler',width,720,2);
    add('corner-filler',width,480);
  }
  add('partition-1',320,688);
  add('section-tea-shelf-1',340,320);
  add('section-mug-shelf-1',452,320);
  add('door-top-tea',360,716);
  add('door-top',836,716);
  add('door-top',836,476,2);
  return {panels,hardware:[]};
}

test('three tiers with a backsplash and a mixed return project to grouped XML and both paper sizes', () => {
  for (const turn of ['left','right']) for (const frontFacing of ['+Z','-Z']) {
    const input = cornerProject(turn);
    const doors = {mode:'overlay-lift',thicknessMm:16};
    const body = {depthMm:320,panelThicknessMm:16};
    input.height = 2520;
    input.kinematics = {nativeAnimation:true,ceilingYMm:2600,doorMaxAngleDeg:88,
      doorLimiters:{'a/upper/door-top':78.5,'b/upper/door-top-tea':75}};
    for (const row of [input,input.corner]) row.runs[0].levels.push(
      {id:'gap',height:600,reserve:true},
      {id:'upper',height:720,depth:338,cornerFillerMm:60,cabinet:row === input ?
        {...body,shelfCount:1,doors} : {...body,sections:[
          {id:'tea',openingWidthMm:340,shelfCount:1,doors},
          {id:'mug',openingWidthMm:452,shelfCount:1,doors:{mode:'overlay-double',thicknessMm:16}}
        ]}},
      {id:'attic',height:480,depth:338,cornerFillerMm:60,cabinet:{...body,shelfCount:0,doors}});
    const {recipe} = compileMeasuredDraftRecipe(planMeasured(input,{frontFacing}),
      {materialName:'MDF',frontEdgeBand:{material:'PVC',thicknessMm:1}});
    const xml = parsedRows();
    assert.deepEqual(verifyMeasuredXmlAgainstRecipe(recipe,xml).issues,[]);
    xml.panels.at(-1).finishedWidthMm = 716;
    assert.equal(verifyMeasuredXmlAgainstRecipe(recipe,xml).ok,false);
    for (const paperFormat of ['A3','A4']) {
      const pack = buildMeasuredDrawingPack(recipe,{paperFormat});
      assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
      const lift = pack.bom.panels.filter(p=>p.hingeSide === 'top');
      assert.deepEqual(lift.map(p=>p.openingAngleDeg),[78.5,88,75,88]);
      const overview = pack.sheets.find(s => s.kind === 'overview');
      assert.equal(overview.primitives.arcs.some(a=>lift.some(p=>p.identity===a.doorId)),false);
      assert.equal(overview.primitives.lines.filter(l=>lift.some(p=>p.identity===l.doorId)).length,4);
    }
  }
});
