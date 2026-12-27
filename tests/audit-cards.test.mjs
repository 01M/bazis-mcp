import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { buildMeasuredDrawingPack as build } from '../scripts/measured-drawings-model.mjs';
import { verifyMeasuredDrawingPack as verify } from '../scripts/measured-drawings-verify.mjs';
import { renderDrawingSheetSvg } from '../scripts/measured-drawings-render.mjs';
import { workshopSchedule } from '../scripts/drawing-workshop.mjs';

// Two translated, parallel side panels. Local X runs along world Z, local Z along -X.
function sample(depth = 370, frontFacing = '+Z') {
  const origin = [0,10,30];
  const panels = [0,584].map((x,i) => ({
    identity: 'a/b/' + i, panelId: i ? 'side-right' : 'side-left', designation: 'p'+i,
    material:'MDF\rB1', textureOrientation:0, frontFace:0, coreThicknessMm:16,
    finishedThicknessMm:16, faceSizeMm:[depth,900,16],
    panelOriginMm:[x+16,0,0], localX:[0,0,1], localY:[0,1,0], localZ:[-1,0,0],
    worldMinMm:[x,10,30], worldMaxMm:[16+x,910,30+depth],
    frontPlaneZ:frontFacing === '+Z' ? 30+depth : 30,
    bands:[{edge:'front',material:'PVC\rE1',thicknessMm:1,widthMm:16,lengthMm:900,clipPanel:true}]
  }));
  return {projectId:'synthetic', frontFacing, projectBoundsMm:{width:600,height:910,depth:depth+30},
    assemblies:[{id:'a/b',blockOriginMm:origin,spec:{widthMm:600,heightMm:900,depthMm:depth,panelThicknessMm:16},panels}]};
}

const cards = p => p.sheets.filter(s => s.kind === 'panel');
const info = card => card.tables.find(t => t.id.endsWith('-info')).rows;
const check = (recipe,pack) => assert.deepEqual(verify(recipe,pack).issues, []);
const reject = (recipe,pack,code) => assert.ok(verify(recipe,pack).issues.some(i => i.code === code),code);

test('drawing receipts and printed positions identify exactly the requested panels', () => {
  function exercise(pos) {
    const recipe = sample();
    const panels = recipe.assemblies[0].panels.map(p=>({identity:p.identity,articlePosition:pos}));
    const receipt = {projectId:recipe.projectId,inspection:{assemblies:[{panels}]}};
    const pack = build(recipe,{receipt});
    const issues = () => verify(recipe,pack,{receipt}).issues;
    assert.deepEqual(issues(),[]);
    panels.unshift({...panels[0],articlePosition:'stale'});
    assert.ok(issues().some(i=>i.code==='INVALID_RECEIPT_PANEL_IDENTITY'));
    panels.shift();
    info(cards(pack)[0])[0][1] = '99  (p0)';
    assert.ok(issues().some(i=>i.code==='CARD_POSITION_MISMATCH'));
  }
  exercise('7');
  property('drawing receipt identity',8,r=>exercise(String(r.int(100,999))));
});

test('a card cannot shorten its dimension and the BOM cannot omit a cut size', () => {
  function exercise(depth) {
    const recipe = sample(depth);
    const pack = build(recipe);
    check(recipe,pack);
    const d = cards(pack)[0].dimensions.find(d=>d.chainId.endsWith('-L'));
    d.endMm -= 5;
    d.valueMm = d.endMm;
    d.text = String(d.endMm);
    reject(recipe,pack,'CARD_SIZE_MISMATCH');
    delete pack.bom.panels[0].cutLengthMm;
    reject(recipe,pack,'BOM_CUT_SIZE_MISMATCH');
  }
  exercise(370);
  property('nominal dimensions bound to physical extents',10,r=>exercise(r.int(270,540)));
});

test('both workshop blank dimensions remain positive even within the drawing tolerance',()=>{
  function exercise(axis,excess,depth) {
    const recipe=sample(depth),panel=recipe.assemblies[0].panels[0];
    const size=panel.faceSizeMm[axis];
    Object.assign(panel.bands[0],{edge:axis?'top':'front',lengthMm:panel.faceSizeMm[1-axis],
      thicknessMm:size-0.001});
    const pack=build(recipe);
    const field=axis?'cutWidthMm':'cutLengthMm';
    assert.equal(pack.bom.panels[0][field],0.001);
    pack.bom.panels[0][field]=-excess;
    assert.throws(()=>workshopSchedule(pack.bom,null,recipe),/Invalid workshop blank/);
    reject(recipe,pack,'BOM_CUT_SIZE_MISMATCH');
    panel.bands[0].thicknessMm=size+excess;
    reject(recipe,pack,'NONPOSITIVE_BLANK');
    assert.throws(()=>build(recipe),/Non-positive blank/);
  }
  for (const axis of [0,1]) exercise(axis,0,370);
  property('both trimmed dimensions',8,({pick,int})=>exercise(pick([0,1]),int(1,20)/1000,int(270,540)));
});

test('article, face and grain changes cannot share a machining profile', () => {
  const cases = [
    p => p.material = 'MDF\rB2',
    p => p.bands[0].material = 'PVC\rE2',
    p => p.plastics[0].material = 'Oak\rV2',
    p => p.plastics[0].textureOrientation = 2,
    p => p.frontFace = 1
  ];
  function exercise(depth, change) {
    const recipe = sample(depth);
    const [a,b] = recipe.assemblies[0].panels;
    for (const p of [a,b]) {
      p.coreThicknessMm = 15;
      p.plastics = [{side:0,material:'Oak\rV1',thicknessMm:1,textureOrientation:1}];
    }
    const stale = build(recipe);
    assert.equal(cards(stale).length, 1);
    check(recipe,stale);
    change(b);
    const fresh = build(recipe);
    assert.equal(cards(fresh).length, 2);
    check(recipe,fresh);
    if (b.plastics[0].material.endsWith('V2')) assert.match(renderDrawingSheetSvg(cards(fresh)[1]), /V2/);
    reject(recipe,stale,'BOM_PROFILE_MISMATCH');
    fresh.bom.uniquePanelProfiles[0].qty++;
    reject(recipe,fresh,'BOM_PROFILE_MISMATCH');
    fresh.bom.uniquePanelProfiles[0].identities.push(b.identity);
    reject(recipe,fresh,'BOM_PROFILE_MISMATCH');
  }
  for (const change of cases) exercise(370,change);
  property('finish profile distinctions', 10, r => exercise(r.int(280,500),r.pick(cases)));
});

test('equal mitre signs do not erase separate operation names', () => {
  function exercise(name) {
    const recipe = sample();
    for (const [i,p] of recipe.assemblies[0].panels.entries()) {
      p.bands = [];
      p.mitreCuts = [{axis:0,max:true,high:false,sign:'M45L',name:name+i}];
    }
    const pack = build(recipe);
    assert.equal(cards(pack).length,2);
    check(recipe,pack);
  }
  exercise('M45-');
  property('mitre operation names',8,r=>exercise('cut'+r.int(1,999)));
});

test('local curve identifiers do not prevent grouping equal geometry', () => {
  function exercise(radiusMm) {
    const recipe = sample();
    for (const p of recipe.assemblies[0].panels) {
      p.bands = [];
      p.curve = {id:p.panelId,kind:'round',radiusMm,widthMm:370,heightMm:900,thicknessMm:16};
    }
    const pack = build(recipe);
    assert.equal(cards(pack).length,1);
    check(recipe,pack);
    recipe.assemblies[0].panels[1].curve.radiusMm++;
    assert.equal(cards(build(recipe)).length,2);
    reject(recipe,pack,'BOM_PROFILE_MISMATCH');
  }
  exercise(60);
  property('curve profile equality',8,r=>exercise(r.int(20,100)));
});

test('the edge code on a rotated card follows its drawn side', () => {
  function exercise(depth,front) {
    const recipe = sample(depth,front);
    const pack = build(recipe), [card] = cards(pack);
    check(recipe,pack);
    const positive = front === '+Z';
    const edge = depth < 405 ? (positive?'L1':'L2') : (positive?'W2':'W1');
    assert.equal(info(card)[3][1],edge+'(1)');
    const line = card.primitives.lines.find(l => l.layer === 'GROOVE');
    assert.equal(line.y1 === line.y2, depth < 405);
    info(card)[3][1] = '—';
    reject(recipe,pack,'CARD_BAND_MISMATCH');
  }
  exercise(370,'+Z');
  property('edge orientation after rotation', 12, r => exercise(r.int(250,540),r.pick(['+Z','-Z'])));
});

test('drilling tables and drawn holes cannot hide behind unchanged coverage', () => {
  function exercise(depth,z) {
    const recipe = sample(depth);
    const panelId = 'a/b/0';
    recipe.fittings = [{id:'A',catalogId:'test',kind:'connector',bores:[
      {panelId, at:[16,110,30+z], axis:[-1,0,0], d:8,t:10,drillMode:2},
      {panelId, at:[8,10,130], axis:[0,1,0], d:6,t:24,drillMode:2}
    ]}];
    const pack = build(recipe);
    check(recipe,pack);
    const [card] = cards(pack);
    const rows = card.tables.find(t=>t.id.endsWith('-bores')).rows;
    const row = rows.find(r=>r[1]==='8');
    assert.deepEqual(row.slice(3,5), (depth<405?[100,depth-z]:[z,100]).map(String));
    const orig = row[3];
    row[3] = String(Number(orig)+1);
    reject(recipe,pack,'CARD_BORE_TABLE');
    row[3] = orig;
    const circle = card.primitives.circles.find(c=>c.layer==='BORE_FACE');
    circle.cx += 1;
    reject(recipe,pack,'CARD_BORE_GEOMETRY');
    circle.cx -= 1;
    card.primitives.lines.find(l=>l.layer==='BORE_EDGE').x2 += 3;
    reject(recipe,pack,'CARD_BORE_GEOMETRY');
  }
  exercise(370,64);
  property('drilling axes in both card orientations', 12, r => exercise(r.int(260,560),r.int(40,80)));
});

test('blind groove side, stopped span and drawn rectangle must agree', () => {
  function exercise(depth,highFace) {
    const recipe = sample(depth);
    recipe.assemblies[0].panels[0].grooves = [{sign:'slot',axis:1,startMm:16,endMm:884,
      centerMm:14,widthMm:4,depthMm:8,highFace,stopped:true}];
    const pack = build(recipe);
    check(recipe,pack);
    const [card] = cards(pack);
    const slot = card.sourceCoverage.grooves[0];
    slot.highFace = !highFace;
    reject(recipe,pack,'PANEL_SHEET_GROOVES_MISMATCH');
    slot.highFace = highFace;
    slot.endMm -= 10;
    reject(recipe,pack,'PANEL_SHEET_GROOVES_MISMATCH');
    slot.endMm += 10;
    card.primitives.rects.find(r=>r.layer==='GROOVE').x += 2;
    reject(recipe,pack,'CARD_GROOVE_GEOMETRY');
  }
  exercise(370,true);
  property('blind groove projections', 10, r=>exercise(r.int(240,550),r.pick([true,false])));
});
