import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { parsedPiece } from '../fixtures/specification-xml.mjs';
import { buildMeasuredDrawingPack } from '../scripts/measured-drawings-model.mjs';
import { verifyMeasuredDrawingPack } from '../scripts/measured-drawings-verify.mjs';
import { verifyMeasuredXmlAgainstRecipe } from '../scripts/measured-xml-verify.mjs';

// A 1280 × 600 top meets a 950 × 610 return. These independent world
// coordinates deliberately bypass the measured compiler and rotation helpers.
function example(frontFacing = '+Z', facingB = '+X', hingeSide = 'left', angle = 110) {
  const plus = frontFacing === '+Z', east = facingB === '+X', q = plus === east ? 1 : -1;
  const x = east ? 0 : 670, z = plus ? 600 : 0;
  const x0 = q > 0 ? x : x+610, z0 = q > 0 ? z+950 : z;
  const axes = {localX:[0,0,-q],localY:[-q,0,0],localZ:[0,1,0]};
  const top = {panelId:'countertop',name:'countertop',material:'HPL',coreThicknessMm:38,finishedThicknessMm:38};
  const a = {...top,identity:'a/base/countertop',faceSizeMm:[1280,600,38],panelOriginMm:[0,862,600],
    worldMinMm:[0,862,plus ? 0 : 950],worldMaxMm:[1280,900,plus ? 600 : 1550],
    localX:[1,0,0],localY:[0,0,-1],localZ:[0,1,0]};
  const b = {...top,...axes,identity:'b/base/countertop',frontAxis:0,faceSizeMm:[950,610,38],
    panelOriginMm:[610*q,862,0],worldMinMm:[x,862,z],worldMaxMm:[x+610,900,z+950],
    grooves:[{sign:'sink',name:'sink',through:true,axis:0,startMm:100,endMm:300,widthMm:350,
      centerMm:275,depthMm:38,worldMinMm:[x+(q>0?160:100),862,z+(q>0?650:100)],
      worldMaxMm:[x+(q>0?510:450),900,z+(q>0?850:300)]}]};
  const edge = {material:'PVC',thicknessMm:1,widthMm:16,lengthMm:862,clipPanel:true};
  const sideX = x+(east?0:18), sideZ = q > 0 ? z0-16 : z0;
  const side = {panelId:'side-left',identity:'b/base/side-left',name:'side-left',material:'MDF',
    coreThicknessMm:16,finishedThicknessMm:16,faceSizeMm:[592,862,16],frontAxis:0,frontPlaneZ:east ? x+592 : x+18,
    localX:[q,0,0],localY:[0,1,0],localZ:[0,0,q],panelOriginMm:[(q>0?sideX:sideX+592)-x0,0,-16*q],
    worldMinMm:[sideX,0,sideZ],worldMaxMm:[sideX+592,862,sideZ+16],bands:[{...edge,edge:'front'}]};
  const doorX = east ? x+594 : x, name = 'door-'+hingeSide;
  const door = {identity:'b/base/'+name,name,panelId:name,material:'MDF',openingAngleDeg:angle,
    coreThicknessMm:16,finishedThicknessMm:16,faceSizeMm:[946,858,16],frontAxis:0,
    panelOriginMm:[(q>0?doorX:doorX+16)-x0,2,-2*q],localX:[0,0,-q],localY:[0,1,0],localZ:[q,0,0],
    worldMinMm:[doorX,2,z+2],worldMaxMm:[doorX+16,860,z+948]};
  const recipe = {projectId:'synthetic',frontFacing,corner:{turn:east?'left':'right'},
    projectBoundsMm:{width:1280,depth:1550,height:900},assemblies:[
      {id:'a/base',wing:'A',frontFacing,blockOriginMm:[0,0,plus?0:950],spec:{widthMm:1280},panels:[a]},
      {id:'b/base',wing:'B',frontFacing:facingB,quarterTurn:q,blockOriginMm:[x0,0,z0],spec:{widthMm:950},panels:[b,side,door]}
    ],fittings:[{id:'support',kind:'shelfSupport',assembly:'rigid',requiredMemberPatterns:['D5'],bores:[
      {panelId:side.identity,at:[x0+side.panelOriginMm[0]+q*35,100,z0-16*q],axis:[0,0,q],d:5,t:9,drillMode:2}
    ]}]};
  const xml = {hardware:[parsedPiece('Фурнитура','D5')],panels:[
    {name:'countertop',quantity:1,material:'HPL',finishedLengthMm:1280,finishedWidthMm:600,cutLengthMm:1280,cutWidthMm:600,rectangular:'Y',materialThicknessMm:38,thicknessMm:38},
    {name:'countertop',quantity:1,material:'HPL',finishedLengthMm:950,finishedWidthMm:610,cutLengthMm:950,cutWidthMm:610,rectangular:'Y',materialThicknessMm:38,thicknessMm:38,
      grooves:[{sign:'sink',name:'sink',type:'0',lengthMm:200,widthMm:350,depthMm:38}]},
    {name:'side-left',quantity:1,material:'MDF',finishedLengthMm:592,finishedWidthMm:862,cutLengthMm:591,cutWidthMm:862,
      rectangular:'Y',materialThicknessMm:16,thicknessMm:16,bands:[edge],holes:[{x:35,y:100,z:0,d:5,t:9,type:'Глухое',dx:0,dy:0,dz:1}]},
    {name,quantity:1,material:'MDF',finishedLengthMm:946,finishedWidthMm:858,cutLengthMm:946,cutWidthMm:858,rectangular:'Y',materialThicknessMm:16,thicknessMm:16}
  ]};
  return {recipe,xml};
}

const overview = pack => pack.sheets.find(s=>s.kind==='overview');
const unfolded = pack => pack.sheets.find(s=>s.kind==='return');

test('return elevation, sectional stock, opening datums and leader clearance survive independent review',()=>{
  const {recipe}=example();
  const pack=buildMeasuredDrawingPack(recipe,{paperFormat:'A4'});
  assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
  const b=unfolded(pack), plan=overview(pack);
  assert.deepEqual(plan.tables.find(t=>t.id==='plan-windows').rows,[['1','2','160','1250','350','200']]);
  assert.deepEqual(b.tables.find(t=>t.id==='section-levels').rows,[['Д','0 · 862 · 900','0 · 160 · 510 · 610']]);
  assert.equal(b.sourceCoverage.layouts[0].cutXMm,200);
  assert.equal(b.primitives.rects.filter(r=>r.cut==='Д'&&r.identity==='b/base/countertop').length,2);
  const views=pack.sheets.find(s=>s.kind==='views').sourceCoverage.views;
  assert.deepEqual(views.map(v=>v.scale),['1:20','1:40','1:25']);
  function reject(code,change){
    const bad=structuredClone(pack);
    change(unfolded(bad),overview(bad),bad);
    const issues=verifyMeasuredDrawingPack(recipe,bad).issues;
    assert.ok(issues.some(i=>i.code===code),JSON.stringify({code,issues}));
  }
  reject('RETURN_COUNT',(_,__,p)=>{p.sheets=p.sheets.filter(s=>s.kind!=='return');});
  reject('RETURN_ORIENTATION',(_,s)=>{s.title=s.title.replace('слева','справа');});
  reject('RETURN_PANEL',s=>{s.primitives.rects.find(r=>r.view==='elevation').x+=0.02;});
  reject('RETURN_CHAIN',s=>{s.dimensions.find(d=>d.chainId==='ov-bay-x').startMm++;});
  reject('RETURN_HINGE',s=>{s.primitives.lines.find(l=>l.doorId).x2++;});
  reject('SECTION_LEVELS',s=>{s.tables[0].rows[0][2]='0 · 100 · 450 · 610';});
  reject('SECTION_MATERIAL',s=>{s.primitives.rects.find(r=>r.cut==='Д').w++;});
  reject('PLAN_WINDOWS',(_,s)=>{s.tables.find(t=>t.id==='plan-windows').rows[0][3]='100';});
  reject('PLAN_WINDOW_TAG',(_,s)=>{s.labels.find(l=>l.kind==='window').x++;});
  reject('CORNER_PLAN_DIMENSION',(_,s)=>{s.dimensions=s.dimensions.filter(d=>d.chainId!=='ov-b-depth');});
  reject('SECTION_ARROW_CLEARANCE',s=>{
    const arrow=s.primitives.lines.find(l=>l.arrow);
    s.primitives.lines.push({x1:arrow.x1-1,x2:arrow.x1-1,y1:arrow.y1-1,y2:arrow.y1+1,layer:'DIMENSION'});
  });
  reject('SECTION_ARROW_CLEARANCE',s=>{
    const arrow=s.primitives.lines.find(l=>l.arrow);
    s.primitives.lines.push({x1:arrow.x1+0.2,x2:arrow.x1+0.2,y1:arrow.y1-1,y2:arrow.y1+1,layer:'DIMENSION'});
  });
  reject('POSITION_CROSSING',s=>{
    const [a,b]=s.primitives.lines.filter(l=>l.view==='elevation' && l.style==='thin');
    [a.y2,b.y2]=[b.y2,a.y2];
  });
});

test('property: return sections and plan stations preserve both installed axes on either paper size',()=>{
  property('unfolded wing and opening',24,({pick,int})=>{
    const plus=pick([true,false]),east=pick([true,false]);
    const {recipe}=example(plus?'+Z':'-Z',east?'+X':'-X',pick(['left','right']),int(1,180));
    const pack=buildMeasuredDrawingPack(recipe,{paperFormat:pick(['A3','A4'])});
    assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
    const b=unfolded(pack), plan=overview(pack);
    assert.equal(b.sourceCoverage.layouts[0].cutXMm,east?200:800);
    assert.deepEqual(plan.tables.find(t=>t.id==='plan-windows').rows[0].slice(2),[
      String((east?0:670)+(plus===east?160:100)),east?'1250':'700','350','200']);
    const right=plan.dimensions.find(d=>d.chainId==='ov-b-depth');
    assert.deepEqual([right.startMm,right.endMm],east?[0,610]:[670,1280]);
    assert.equal(plan.dimensions.find(d=>d.chainId==='ov-a-depth').valueMm,600);
    pick(b.primitives.rects.filter(r=>r.view==='elevation')).y+=0.02;
    b.primitives.lines.find(l=>l.cut==='Д').x2++;
    const codes=verifyMeasuredDrawingPack(recipe,pack).issues.map(i=>i.code);
    assert.ok(codes.includes('RETURN_PANEL') && codes.includes('SECTION_STATION'));
  });
});

test('corner plan checks the return footprint, cutout and split door sweep independently', () => {
  const {recipe} = example();
  const pack = buildMeasuredDrawingPack(recipe);
  assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
  const plan = overview(pack);
  assert.deepEqual(plan.primitives.arcs.map(a=>[a.startDeg,a.endDeg]).sort((a,b)=>a[0]-b[0]),[[0,20],[270,360]]);
  assert.equal(plan.primitives.arcs[0].r,Math.round(94600*plan.scaleRatio)/100);
  const ret = pack.sheets.find(s=>s.kind==='module' && s.sourceCoverage.assemblyId==='b/base');
  assert.deepEqual(ret.dimensions.map(d=>d.valueMm),[950,900,610]);
  const reject = (code,change) => {
    const bad = structuredClone(pack);
    change(overview(bad));
    assert.ok(verifyMeasuredDrawingPack(recipe,bad).issues.some(i=>i.code===code));
  };
  reject('CORNER_PLAN_PROJECTION',s=>{s.primitives.rects.find(r=>r.cutoutSign).x++;});
  reject('CORNER_PLAN_PROJECTION',s=>{s.primitives.rects = s.primitives.rects.filter(r=>r.y < s.sourceCoverage.planTopY);});
  reject('CORNER_PLAN_DIMENSION',s=>{s.dimensions.find(d=>d.chainId==='ov-depth').text='1500';});
  reject('DOOR_SWEEP_MISMATCH',s=>{s.primitives.arcs[0].cx++;});
});

test('corner XML preserves local clipping and signed bore direction', () => {
  for (const front of ['-Z','+Z']) for (const facingB of ['-X','+X']) {
    const {recipe,xml} = example(front,facingB);
    assert.deepEqual(verifyMeasuredXmlAgainstRecipe(recipe,xml).issues,[]);
    for (const change of [p=>{p.holes[0].dz=-1;},p=>{p.holes[0].x++;},p=>{p.cutLengthMm++; p.cutWidthMm--;}]) {
      const bad = structuredClone(xml);
      change(bad.panels[2]);
      assert.equal(verifyMeasuredXmlAgainstRecipe(recipe,bad).ok,false);
    }
  }
});

test('property: rotated views preserve both wall datums and either hinge at arbitrary angles', () => {
  property('corner projection',32,({int,pick})=>{
    const front = pick(['+Z','-Z']), facingB = pick(['+X','-X']);
    const angle = int(10,1800)/10;
    const {recipe} = example(front,facingB,pick(['left','right']),angle);
    const pack = buildMeasuredDrawingPack(recipe,{paperFormat:pick(['A3','A4'])});
    assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
    const side = pack.bom.panels.find(p=>p.panelId==='side-left');
    assert.equal(side.bandSummary,front==='+Z'?'W2(1)':'W1(1)');
    const arcs = overview(pack).primitives.arcs;
    assert.ok(Math.abs(arcs.reduce((n,a)=>n+a.endDeg-a.startDeg,0)-angle)<1e-10);
    pick(arcs).endDeg -= 0.1;
    assert.ok(verifyMeasuredDrawingPack(recipe,pack).issues.some(i=>i.code==='DOOR_SWEEP_MISMATCH'));
  });
});
