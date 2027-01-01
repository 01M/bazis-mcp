import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {compileMeasuredDraftRecipe as compile} from '../scripts/measured-draft-plan.mjs';
import {buildMeasuredDrawingPack as build} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack as verify} from '../scripts/measured-drawings-verify.mjs';
import {renderDrawingSheetSvg as svg} from '../scripts/measured-drawings-render.mjs';

// Source-only transfer. Two identical stacks share X, but only the upper
// one carries the actuator. Its axis should survive section deduplication.
function example(frontFacing='+Z',{air=4,driftMm=.25,min=4,position='13'}={}) {
  const width=900,depth=620,height=1960;
  const tier=(id,gapMm)=>makeAssemblyTransfer({id,originMm:[0,id==='lower'?0:980,18+gapMm],
    widthMm:width,heightMm:980,depthMm:depth-gapMm-18,panelThicknessMm:18,
    clearHeights:id==='lower'?[856,70]:null,
    doors:{mode:'overlay-double',thicknessMm:18,gapMm,perimeterGapMm:2,centerGapMm:3}});
  const centerMm=[370,989,frontFacing==='+Z'?602:18];
  const plan={source:'Проверка',width,height,depth,transfer:[tier('lower',2),tier('upper',air)],
    doorHardware:[{identity:'upper/door-left',hingeCount:3,tbMm:5,mdMm:0,
      hingeArticle:'70T3550.TL',plateArticle:'173L6100',endOffsetMm:98,
      ejector:{type:'magnet-adhesive',centerMm,widthMm:18,heightMm:13,article:'K-PUSH TECH',depthMm:70}}],
    kinematics:{doorMaxAngleDeg:86,hingeKinematics:['left','right'].map(side=>({
      identity:'upper/door-'+side,table:'clip-110',tbMm:5,edgeRadiusMm:1}))},
    roomEnvelope:{commonDatum:true,toleranceMm:1,scribeReserveMm:1,leftAngleDeg:90,rightAngleDeg:90,
      revealDepthMm:{left:depth,right:depth},
      sections:[0,980,height].map(yMm=>({leftMm:-19,widthMm:width+39,yMm})),
      levels:[0,width].map(xMm=>({xMm,zMm:0,floorYMm:-4,ceilingYMm:height+10})),zones:[]}};
  plan.transfer[0].spec.niche={widthMm:width,heightMm:980,depthMm:depth,leftGapMm:0,rightGapMm:0,
    topGapMm:0,bottomGapMm:0,frontGapMm:0,rearGapMm:0};
  const opts={layout:'compact-rd',frontFacing,shopProfile:{
    machiningPolicy:{minWallMm:{particleboard:min,mdf:3},driftMm,tipMm:.5}}};
  const {recipe}=compile(plan,opts);
  let number=0;
  opts.receipt={projectId:recipe.projectId,inspection:{assemblies:recipe.assemblies.map(a=>({
    panels:a.panels.map(({identity})=>({identity,
      articlePosition:identity.startsWith('upper/door-')?position:String(++number)}))}))}};
  return {recipe,opts};
}

function exercise({recipe,opts}) {
  const pack=build(recipe,opts);
  assert.deepEqual(verify(recipe,pack,opts).issues,[]);
  function reject(code,edit) {
    const copy=structuredClone(pack);
    edit(copy.sheets[2],copy.sheets);
    const {issues}=verify(recipe,copy,opts);
    assert.ok(issues.some(i=>i.code===code),JSON.stringify({code,issues}));
  }
  return {pack,assembly:pack.sheets[2],reject};
}

test('H09 horizontal sections subtract each through aperture in both depth frames',()=>{
  function check(front,left,width,depth,offset) {
    const input=example(front);
    // Independent stock observation. The installed test also compiles actual
    // paired openings in the top and countertop from a measured design.
    const shelf=input.recipe.assemblies[0].panels.find(p=>p.role==='shelf');
    const z=front==='+Z'?offset:620-offset-depth;
    shelf.grooves=[{role:'countertop',opId:'countertop-sink',name:'Cutout sink',sign:'RECT-sink',through:true,
      axis:0,startMm:left-18,endMm:left-18+width,centerMm:600-offset-depth/2,widthMm:depth,depthMm:18,
      highFace:true,stopped:true,worldMinMm:[left,874,z],worldMaxMm:[left+width,892,z+depth]}];
    input.recipe.totals.grooves=1;
    const {assembly:s,reject}=exercise(input);
    const {horizontal,plan,Y}=s.sourceCoverage,sc=s.scaleRatio;
    assert.equal(Y,882);
    const cells=s.primitives.rects.filter(r=>r.view==='horizontal' && r.identity===shelf.identity);
    const gap={x:horizontal+left*sc,y:plan+offset*sc,w:width*sc,h:depth*sc};
    assert.equal(cells.length,4);
    assert.ok(cells.every(r=>r.x+r.w<=gap.x+.001 || r.x>=gap.x+gap.w-.001 ||
      r.y+r.h<=gap.y+.001 || r.y>=gap.y+gap.h-.001));
    const area=cells.reduce((sum,r)=>sum+r.w*r.h,0);
    assert.ok(Math.abs(area-(864*600-width*depth)*sc**2)<.15);
    assert.deepEqual(cells.map(r=>r.segments.length),[4,2,2,4]);
    reject('RD_SECTION_OUTLINE',s=>{
      s.primitives.rects.find(r=>r.view==='horizontal' && r.identity===shelf.identity)
        .segments.push([gap.x,plan,gap.x,gap.y]);
    });
    reject('RD_GEOMETRY',s=>s.primitives.rects.push({...cells[0],...gap}));
    reject('RD_HATCH',s=>s.primitives.lines.push({layer:'HATCH',identity:shelf.identity,
      x1:gap.x+1,y1:gap.y+2,x2:gap.x+2,y2:gap.y+1}));
  }
  for(const sign of ['+Z','-Z']) check(sign,168,400,350,140);
  property('compact apertures',8,({int,pick})=>
    check(pick(['+Z','-Z']),int(40,220),int(120,500),int(170,380),int(22,180)));
});

test('H10 blocked walls propagate coordinates residuals and minimums to the diagnostic ink',()=>{
  function check(front,driftMm,min) {
    const input=example(front,{driftMm,min}),remaining=4-driftMm;
    const {pack,reject}=exercise(input);
    const [cover,,,body]=pack.sheets;
    const issue=input.recipe.verdict.issues.find(q=>q.site==='upper/door-left/ejector');
    assert.deepEqual(issue.atMm,[370,989,front==='+Z'?598:22]);
    assert.equal(issue.code,remaining<=0?'BORE_BREAKTHROUGH':'BORE_WALL_BELOW_MIN');
    assert.equal(issue.remainingMm,remaining);
    assert.equal(issue.minWallMm,min);
    assert.ok(svg(cover).includes('ЗАБЛОКИРОВАНО'));
    const lines=body.primitives.lines.filter(l=>l.view==='conflict' && l.identity==='upper/bottom');
    assert.equal(lines.length,2);
    assert.ok(lines.every(l=>l.layer==='CALLOUT' && l.style==='tick' &&
      l.x1===body.sourceCoverage.x+370*body.scaleRatio-2));
    const wall=String(remaining).replace('.',',')+' / '+String(min).replace('.',',');
    const row=body.tables.find(t=>t.id==='rd-conflicts-1').rows.find(r=>r[1].includes('K-PUSH TECH'));
    assert.deepEqual(row.slice(2),['370 / 989 / 598',wall]);
    reject('RD_STATUS',(_,sheets)=>{sheets[0].labels.find(l=>l.kind==='status').text='НЕ В ПРОИЗВОДСТВО';});
    reject('RD_CONFLICT',(_,sheets)=>{sheets[3].primitives.lines.find(l=>l.view==='conflict').y1++;});
    reject('RD_DATA',(_,sheets)=>{sheets[3].tables.find(t=>t.id==='rd-conflicts-1').rows[0][3]='—';});
    const missing=structuredClone(input.recipe);
    delete missing.verdict.issues.find(q=>q.site===issue.site).atMm;
    assert.ok(verify(missing,build(missing,input.opts),input.opts).issues.some(i=>i.code==='RD_CONFLICT'));
  }
  check('+Z',.25,4);
  check('-Z',4,4);
  property('compact wall margins',5,({int,pick})=>check(pick(['+Z','-Z']),int(1,4)/4,4));
});

test('S04 L03 one actuator selects the correct tier and repeated door numbers keep both hands',()=>{
  function check(front,air,position) {
    const {assembly:s,reject}=exercise(example(front,{air,position}));
    assert.equal(s.sourceCoverage.X,370);
    assert.equal(s.primitives.circles.find(c=>c.view==='vertical').identity,'upper/door-left');
    const airLabel=s=>s.labels.find(l=>l.text.includes('Зазор за фасадом'));
    assert.equal(airLabel(s).text,'А–А    Зазор за фасадом по Z    '+air);
    const rows=s=>s.labels.filter(l=>l.text.startsWith('Поз. '));
    assert.deepEqual(rows(s).map(l=>l.text),[
      'Поз. '+position+' (Л)    20 / 0,8 / 19,2',
      'Поз. '+position+' (П)    21 / 0,8 / 20,2']);
    reject('RD_NICHE',s=>{airLabel(s).text='А–А    Зазор за фасадом по Z    2';});
    reject('RD_CLEARANCE',s=>{rows(s)[1].text=rows(s)[1].text.replace('(П)','(Л)');});
  }
  check('+Z',4,'13');
  check('-Z',3,'13');
  property('compact tier ownership',6,({int,pick})=>check(pick(['+Z','-Z']),int(3,5),String(int(20,99))));
});

test('S06 compact assembly checks every opening hatch witness section and niche stroke',()=>{
  function check(front) {
    const {pack,assembly:s,reject}=exercise(example(front));
    assert.ok(pack.sheets.slice(1).every(p=>p.tables.every(t=>t.headerH===8)));
    assert.equal(s.primitives.lines.filter(l=>l.layer==='KINEMATICS').length,8);
    assert.ok(s.primitives.lines.some(l=>l.layer==='HATCH'));
    const line=(s,layer,style)=>s.primitives.lines.find(l=>l.layer===layer && l.style===style);
    const erase=(s,l)=>{s.primitives.lines.splice(s.primitives.lines.indexOf(l),1);};
    reject('RD_READABILITY',(_,sheets)=>{sheets[1].tables[0].headerH=4;});
    reject('RD_KINEMATICS',s=>erase(s,line(s,'KINEMATICS','dashed')));
    reject('RD_KINEMATICS',s=>{line(s,'KINEMATICS','dashed').x2++;});
    reject('RD_HATCH',s=>erase(s,line(s,'HATCH')));
    reject('RD_HATCH',s=>{line(s,'HATCH').x1++;});
    for(const style of [undefined,'thin','tick'])
      reject('RD_DIMENSION_INK',s=>erase(s,line(s,'DIMENSION',style)));
    reject('RD_NICHE',s=>{s.primitives.rects=s.primitives.rects.filter(r=>r.view!=='niche');});
    reject('RD_NICHE',s=>{s.primitives.rects.find(r=>r.view==='niche').h++;});
    for(const coord of ['x1','x2']) reject('RD_REVEAL',s=>{s.primitives.lines.find(l=>l.view==='reveal')[coord]++;});
    for(const coord of ['x1','x2','y1','y2'])
      reject('RD_STATION',s=>{s.primitives.lines.find(l=>l.cut==='А')[coord]++;});
    reject('RD_STATION',s=>{
      const a=s.primitives.lines.find(l=>l.cut==='А');
      a.x1++;
      a.x2++;
    });
    reject('RD_STATION',s=>{s.sourceCoverage.Y++;});
    for(const [coord,key] of [['cx','x1'],['cy','y1']]) reject('RD_EJECTOR',s=>{
      s.primitives.circles.find(c=>c.view==='vertical')[coord]++;
      s.primitives.lines.find(l=>l.view==='ejector')[key]++;
    });
  }
  check('+Z');
  check('-Z');
});
