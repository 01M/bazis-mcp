import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';

// The section at X=420 intersects both rails bordering the sink. The side
// and two-sided projection make a mirrored Z datum observable independently.
function sink(width=840,depth=620,frontFacing='+Z',back=80) {
  const top={identity:'a/countertop',panelId:'countertop',material:'HPL',
    coreThicknessMm:38,finishedThicknessMm:38,faceSizeMm:[width,depth,38],
    panelOriginMm:[0,762,depth],localX:[1,0,0],localY:[0,0,-1],localZ:[0,1,0],
    worldMinMm:[0,762,0],worldMaxMm:[width,800,depth],
    grooves:[{axis:0,through:true,sign:'sink',startMm:100,endMm:width-100,
      centerMm:depth-back-175,widthMm:350,depthMm:38,
      worldMinMm:[100,762,back],worldMaxMm:[width-100,800,back+350]}]};
  const side={identity:'a/side-left',panelId:'side-left',material:'board',
    coreThicknessMm:16,finishedThicknessMm:16,faceSizeMm:[depth-20,762,16],
    panelOriginMm:[16,0,0],localX:[0,0,1],localY:[0,1,0],localZ:[-1,0,0],
    worldMinMm:[0,0,0],worldMaxMm:[16,762,depth-20]};
  return {projectId:'synthetic',frontFacing,projectBoundsMm:{width,height:800,depth},
    assemblies:[{id:'a',panels:[top,side],blockOriginMm:[0,0,0],
      spec:{widthMm:width,heightMm:800,depthMm:depth,panelThicknessMm:16}}]};
}
const sheet=(pack,kind)=>pack.sheets.find(s=>s.kind===kind);
const issues=(recipe,pack)=>verifyMeasuredDrawingPack(recipe,pack).issues;

test('workshop views independently reject forged faces, stations, stock, hatching and position marks',()=>{
  const recipe=sink(), pack=buildMeasuredDrawingPack(recipe);
  assert.deepEqual(issues(recipe,pack),[]);
  function reject(kind,code,tamper) {
    const bad=structuredClone(pack);
    const s=sheet(bad,kind);
    tamper(s.primitives,s);
    const result=issues(recipe,bad);
    assert.ok(result.some(i=>i.code===code),JSON.stringify({kind,code,result}));
  }
  reject('overview','ELEVATION_PANEL',p=>{p.rects.find(r=>r.view==='elevation').x++;});
  reject('overview','CORNER_PLAN_PROJECTION',p=>{p.rects.find(r=>r.view==='plan').y++;});
  reject('overview','SECTION_STATION',p=>{p.lines.find(l=>l.cut).x1++;});
  reject('overview','SECTION_ARROW',p=>{p.lines.find(l=>l.arrow).x2++;});
  reject('overview','OVERVIEW_MODULE_SIZE',(_,s)=>{s.tables.find(t=>t.id==='ov-modules').rows[0][1]='100';});
  reject('sections','SECTION_MATERIAL',p=>{p.rects.find(r=>r.cut).w++;});
  reject('sections','SECTION_HATCH',p=>{p.lines.find(l=>l.layer==='HATCH').x1++;});
  reject('sections','SECTION_CHAIN',(_,s)=>{s.dimensions[0].text='750';});
  reject('sections','POSITION_LEADER',(_,s)=>{s.labels.find(l=>l.kind==='callout').text='99';});
  reject('module','POSITION_LEADER',p=>{p.lines.find(l=>l.labelId).y2++;});
  reject('module','POSITION_TARGET',p=>{
    const dot=p.circles.find(c=>c.labelId);
    p.lines.find(l=>l.labelId===dot.labelId).x1=dot.cx=26;
  });
  reject('module','AXON_FACE',p=>{p.polygons.find(f=>f.cutoutSign).points[0][1]++;});
  reject('title','AXON_FACE',p=>{p.polygons[0].fill='none';});
  reject('views','AXON_FACE',p=>{p.polygons[0].points[1][0]++;});
  reject('views','AXON_FACE_COUNT',p=>{p.polygons.length=0;});
  reject('views','AXON_SCALES',(_,s)=>{s.labels.find(l=>l.kind==='view-scale').text='М 1:1';});
});

test('property: local hinge triangle and printed angle belong to the installed door',()=>{
  property('workshop opening schedule',12,({pick,int})=>{
    const recipe=sink(840,620,pick(['+Z','-Z']));
    const z=recipe.frontFacing==='+Z'?604:0;
    const hinge=pick(['left','right']), angle=int(100,1700)/10;
    const id='door-'+hinge;
    recipe.assemblies[0].panels.push({identity:'a/'+id,panelId:id,material:'board',
      coreThicknessMm:16,finishedThicknessMm:16,faceSizeMm:[818,758,16],
      panelOriginMm:[18,2,z],localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],
      worldMinMm:[18,2,z],worldMaxMm:[836,760,z+16],openingAngleDeg:angle});
    const pack=buildMeasuredDrawingPack(recipe,{paperFormat:pick(['A3','A4'])});
    assert.deepEqual(issues(recipe,pack),[]);
    const s=sheet(pack,'module');
    const schedule=s.tables.find(t=>t.id==='opening-0');
    assert.deepEqual(schedule.rows,[['3',hinge==='left'?'Слева':'Справа',String(angle).replace('.',',')+'°']]);
    schedule.rows[0][2]='180°';
    s.primitives.lines.find(l=>l.doorId).x2+=0.1;
    const bad=issues(recipe,pack);
    assert.ok(bad.some(i=>i.code==='MODULE_HINGE_SYMBOL'));
    assert.ok(bad.some(i=>i.code==='MODULE_OPENING_SCHEDULE'));
  });
});

test('property: section voids, position rails and solid axonometric faces keep their signed datums',()=>{
  property('workshop isometric and section',28,({pick,int})=>{
    const facing=pick(['+Z','-Z']), depth=int(555,720), back=int(58,108);
    const recipe=sink(int(590,1150),depth,facing,back);
    const pack=buildMeasuredDrawingPack(recipe,{paperFormat:pick(['A3','A4'])});
    assert.deepEqual(issues(recipe,pack),[]);
    const s=sheet(pack,'sections');
    const strips=s.primitives.rects.filter(r=>r.fill==='section').sort((a,b)=>a.x-b.x);
    assert.equal(strips.length,2);
    assert.ok(Math.abs(strips[0].w-(facing==='+Z'?back:depth-back-350)*s.scaleRatio)<0.005001);
    assert.ok(Math.abs(strips[1].x-strips[0].x-strips[0].w-350*s.scaleRatio)<0.010001);
    pick(strips).x+=0.03;
    const shape=pick(sheet(pack,pick(['title','views','module'])).primitives.polygons);
    pick(shape.points)[pick([0,1])]+=0.01;
    const bad=issues(recipe,pack);
    assert.ok(bad.some(i=>i.code==='SECTION_MATERIAL'));
    assert.ok(bad.some(i=>i.code==='AXON_FACE'));
  });
});
