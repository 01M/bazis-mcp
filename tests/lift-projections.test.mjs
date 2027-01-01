import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';
import {renderDrawingSheetSvg} from '../scripts/measured-drawings-render.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';

// Two upper leaves in world coordinates. The return section spans Z.
// Neither the cabinet compiler nor its rotation utilities generate this oracle.
function example(frontFacing = '+Z', facingB = '-X', height = 428, angle = 83.5) {
  const plus = frontFacing === '+Z', east = facingB === '+X', q = plus === east ? 1 : -1;
  const stock = {role:'door', hingeSide:'top', material:'MDF', coreThicknessMm:16, finishedThicknessMm:16,
    localY:[0,1,0], openingAngleDeg:angle};
  const edges = width => ['left','right','top','bottom'].map((edge,i) => ({
    edge, material:'PVC', clipPanel:true, lengthMm:i < 2 ? height : width, thicknessMm:1, widthMm:16
  }));
  const x = east ? 322 : 1262, z = plus ? 362 : 1122;
  const a = {...stock, panelId:'door-top', name:'door-top', identity:'a/upper/door-top',
    worldMinMm:[445,1432,z], worldMaxMm:[1091,1432+height,z+16], faceSizeMm:[646,height,16],
    localX:[1,0,0], localZ:[0,0,1], panelOriginMm:[2,2,z], bands:edges(646)};
  const b = {...stock, panelId:'door-top-tea', name:'door-top-tea', identity:'b/upper/door-top-tea',
    sectionId:'tea', frontAxis:0, worldMinMm:[x,1432,535], worldMaxMm:[x+16,1432+height,939],
    faceSizeMm:[404,height,16], localX:[0,0,-q], localZ:[q,0,0], panelOriginMm:[q>0?x:x+16,2,-2*q],
    bands:edges(404)};
  const doors = {mode:'overlay-lift',thicknessMm:16};
  const recipe = {projectId:'lift',frontFacing,corner:{turn:east?'left':'right'},
    liftMotion:{animated:false,doorMaxAngleDeg:180,doorLimiters:{[a.identity]:angle,[b.identity]:angle}},
    projectBoundsMm:{width:1600,depth:1500,height:2600},assemblies:[
      {id:'a/upper',wing:'A',frontFacing,blockOriginMm:[443,1430,0],spec:{widthMm:650,doors},panels:[a]},
      {id:'b/upper',wing:'B',frontFacing:facingB,quarterTurn:q,blockOriginMm:[0,1430,q>0?941:533],
        spec:{widthMm:408,sections:[{id:'tea',doors}]},panels:[b]}
    ]};
  const row = (name,length) => ({name,quantity:1,material:'MDF',rectangular:'Y',materialThicknessMm:16,thicknessMm:16,finishedLengthMm:length,
    finishedWidthMm:height,cutLengthMm:length-2,cutWidthMm:height-2,
    bands:[length,height,height,length].map(lengthMm => ({
      material:'PVC',thicknessMm:1,widthMm:16,lengthMm,clipPanel:true
    }))});
  const xml = {panels:[row('door-top-tea',404),row('door-top',646)],hardware:[]};
  return {recipe,xml};
}

const overview = pack => pack.sheets.find(s => s.kind === 'overview');
const ret = pack => pack.sheets.find(s => s.kind === 'module' && s.sourceCoverage.assemblyId === 'b/upper');
const symbol = sheet => sheet.primitives.lines.filter(l => l.layer === 'KINEMATICS').sort((a,b) => a.x1-b.x1);

test('lift triangles point to the top of each front and never create plan arcs', () => {
  for (const front of ['+Z','-Z']) for (const side of ['+X','-X']) {
    const {recipe} = example(front,side);
    const pack = buildMeasuredDrawingPack(recipe);
    assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
    for (const sheet of [overview(pack),...pack.sheets.filter(s => s.kind === 'module')]) {
      const lines = symbol(sheet), returning = sheet === ret(pack);
      assert.equal(lines.length,2);
      assert.deepEqual(sheet.primitives.arcs,[]);
      const svg = renderDrawingSheetSvg(sheet);
      for (const l of lines) {
        assert.equal(l.doorId,returning?'b/upper/door-top-tea':'a/upper/door-top');
        assert.ok(svg.includes(`<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}"`));
        assert.ok(Math.abs(l.y1-l.y2-428*sheet.scaleRatio) <= 0.010001);
        assert.ok(Math.abs(l.x2-(lines[0].x1+lines[1].x1)/2) <= 0.005001);
      }
      assert.ok(Math.abs(lines[1].x1-lines[0].x1-(returning?404:646)*sheet.scaleRatio) <= 0.010001);
    }
    const reject = (code,change) => {
      const bad = structuredClone(pack);
      change(bad);
      assert.ok(verifyMeasuredDrawingPack(recipe,bad).issues.some(i => i.code === code),code);
    };
    reject('MODULE_LIFT_SYMBOL',p => {symbol(ret(p))[0].x2++;});
    reject('LIFT_FRONT_PROJECTION',p => {for (const l of symbol(overview(p))) [l.y1,l.y2] = [l.y2,l.y1];});
    reject('LIFT_FRONT_PROJECTION',p => {overview(p).primitives.rects.find(r => r.fill === 'facade').w++;});
    reject('BOM_LIFT_MISMATCH',p => {p.bom.panels[1].openingAngleDeg++;});
    reject('DOOR_SYMBOL_COUNT',p => overview(p).primitives.arcs.push({layer:'KINEMATICS',
      doorId:'a/upper/door-top',cx:80,cy:80,r:5,startDeg:0,endDeg:90}));
    recipe.liftMotion.doorLimiters['b/upper/door-top-tea'] -= 0.1;
    assert.ok(verifyMeasuredDrawingPack(recipe,pack).issues.some(i => i.code === 'LIFT_ANGLE_MISMATCH'));
  }
});

test('lift XML checks stock dimensions and four distinct edges against the world envelope', () => {
  const {recipe,xml} = example();
  const verify = (r,x) => verifyMeasuredXmlAgainstRecipe(r,x);
  const result = verify(recipe,xml);
  assert.deepEqual(result.issues,[]);
  assert.equal(result.totals.expectedBands,8);
  assert.equal(result.edgeSideStatus,'unmapped');
  for (const change of [p=>{p.cutLengthMm++;},p=>p.bands.pop(),p=>{p.bands[1].lengthMm=404;},
    p=>{p.holes=[{d:5,t:8}];}]) {
    const bad = structuredClone(xml);
    change(bad.panels[0]);
    assert.equal(verify(recipe,bad).ok,false);
  }
  for (const change of [p=>{p.worldMaxMm[2]++;},p=>{p.bands[0].edge='right';}]) {
    const bad = structuredClone(recipe);
    change(bad.assemblies[1].panels[0]);
    assert.ok(verify(bad,xml).issues.some(i => i.code === 'LIFT_STOCK_PROJECTION'));
  }
  // A wrong local face and its matching XML row cannot agree away the
  // independent world span. Leave the physical edge stock unchanged.
  recipe.assemblies[1].panels[0].faceSizeMm[0]++;
  xml.panels[0].finishedLengthMm++;
  xml.panels[0].cutLengthMm++;
  assert.ok(verify(recipe,xml).issues.some(i => i.code === 'LIFT_STOCK_PROJECTION'));
});

test('property: lift symbols, angle limits and stock survive four orientations and different heights', () => {
  property('lift projections',24,({pick,int})=>{
    const {recipe,xml} = example(pick(['+Z','-Z']),pick(['+X','-X']),int(2400,6550)/10,int(10,1800)/10);
    const pack = buildMeasuredDrawingPack(recipe,{paperFormat:pick(['A3','A4'])});
    assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
    assert.deepEqual(verifyMeasuredXmlAgainstRecipe(recipe,xml).issues,[]);
    const mark = pick(symbol(pick([overview(pack),ret(pack)])));
    mark[pick(['x1','x2','y1','y2'])] += 0.25;
    assert.equal(verifyMeasuredDrawingPack(recipe,pack).ok,false);
    pick(xml.panels).cutWidthMm += 0.1;
    assert.equal(verifyMeasuredXmlAgainstRecipe(recipe,xml).ok,false);
  });
});
