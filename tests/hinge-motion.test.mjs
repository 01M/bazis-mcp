import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {analyzeOpeningKinematics as opening,doorPolygonXZ} from '../scripts/opening-kinematics.mjs';
import {roomMotionInputs,assessRoomEnvelope,validateRoomEnvelope} from '../scripts/room-envelope.mjs';
import {verifyLedClearance} from '../scripts/led-channels.mjs';

const room={commonDatum:true,toleranceMm:0,scribeReserveMm:1,leftAngleDeg:90,rightAngleDeg:90,
  sections:[-500,500,1300].map(yMm=>({leftMm:0,widthMm:600,yMm})),
  levels:[0,600].map(xMm=>({xMm,zMm:0,floorYMm:0,ceilingYMm:800})),zones:[]};
const hardware={table:'clip-110',tbMm:4,edgeRadiusMm:1};
const leaf={id:'a',minMm:[1,50,0],maxMm:[599,750,18],hingeSide:'left',hingeKinematics:hardware,maxAngleDeg:110};
const run=(door,revealDepthMm={left:600},options={})=>opening({doors:[door],
  ...roomMotionInputs({...room,revealDepthMm},600,'-Z',false),...options});
const hits=(r,id)=>r.conflicts.some(c=>c.obstacleId===id);
const syntheticPins={fixedMm:[[10,-17],[22,-10]],doorMm:[[1,1],[8,2]]};

test('H1 factory F binds thickness, family, cup distance and finished edge without interpolation',()=>{
  const models=[
    ['clip-110',16,3,.5],['clip-110',18,7,.8],['clip-110',19,4,1],['clip-110',19,5,.9],
    ['clip-110',22,3,1.8],['clip-110',22,4,1.7],['clip-110',22,6,1.6],
    ['sensys-110',16,4.5,.3],['sensys-110',18,7,.5],['sensys-110',19,5,.8],
    ['sensys-110',22,3,2.2],['sensys-110',22,4.5,1.7],['sensys-110',22,7,1.5]];
  const check=([table,t,tbMm,expected],side,excess)=>{
    const g=expected+excess, left=side==='left';
    const d={...leaf,maxAngleDeg:20,hingeSide:side,minMm:[left?g:2,50,0],maxMm:[left?598:600-g,750,t],
      hingeKinematics:{...hardware,table,tbMm}};
    const r=run(d,{[side]:600});
    const [report]=r.hingeClearances;
    assert.equal(report.minGapMm,expected);
    assert.equal(report.clearanceMm,excess);
    assert.equal(report.unverified,true);
    assert.equal(r.nativeKinematicsVerified,false);
    assert.equal(r.conflicts.some(c=>c.kind==='hinge-gap-insufficient'),excess<0);
    assert.equal(r.ok,excess>=0);
  };
  for (const row of models) check(row,'left',0);
  property('one micron around F in either hand',45,({pick})=>check(pick(models),pick(['left','right']),pick([-.001,0,.001])));
  for (const [thickness,override] of [[23,{}],[15,{}],[18,{edgeRadiusMm:0}],[18,{tbMm:4.5}],[18,{tbMm:8}]]) {
    const d={...leaf,maxMm:[599,750,thickness],hingeKinematics:{...hardware,...override}};
    const [report]=run(d).hingeClearances;
    assert.deepEqual([report.minGapMm,report.clearanceMm,report.trajectory,report.unverified],[null,null,'pivot',true]);
  }
  for (const h of [{tbMm:NaN},{edgeRadiusMm:null},{table:'other'},{wrong:1},{linkage:{}}])
    assert.throws(()=>run({...leaf,hingeKinematics:{...hardware,...h}}),/hingeKinematics|four-bar/);
  assert.throws(()=>run({...leaf,maxAngleDeg:111}),/110/);
  assert.throws(()=>run({...leaf,pivotOffsetMm:[1,0]}),/hingeKinematics/);
  const post={id:'post',minMm:[0,50,3],maxMm:[.25,500,20]};
  const postHit=run(leaf,{left:580},{obstacles:[post]});
  assert.equal(postHit.hingeClearances[0].gapMm,.75);
  assert.equal(postHit.hingeClearances[0].obstacleId,'post');
  assert.equal(run(leaf,{left:580}).hingeClearances[0].gapMm,null);
});

test('H2 a flush jamb clears the front and a deeper reveal or projecting pull blocks it',()=>{
  const prior=run({...leaf,hingeKinematics:undefined});
  assert.equal(prior.ok,false);
  assert.ok(prior.conflicts[0].firstConflictAngleDeg<=8);
  assert.equal(run(leaf).ok,true);
  assert.equal(run({...leaf,handleProjectionMm:25}).ok,false);
  const hit=run(leaf,{left:603});
  assert.equal(hit.ok,false);
  const stop=hit.conflicts[0].maxSafeDoorLimiterDeg;
  assert.equal(run(leaf,{left:603},{doorLimiters:{a:stop}}).ok,true);
  assert.equal(run(leaf,{left:603},{doorLimiters:{a:stop+1}}).ok,false);
  // The far end crosses x=0, but only beyond the jamb. Clipping the
  // world AABB without the moving edge would report a false obstruction.
  assert.equal(run({...leaf,minMm:[2,50,0]},{left:601}).ok,true);
  assert.equal(run(leaf,{left:603},{doorLimiters:{a:86}}).ok,true);
  assert.equal(run(leaf,undefined,{stepDeg:15}).hingeClearances[0].trajectory,'catalog-envelope');
  property('finite jamb depth and handedness',30,({pick,int})=>{
    const hand=pick(['left','right']),door={...leaf,hingeSide:hand};
    const short=run(door,{[hand]:int(585,600)});
    const long=run(door,{[hand]:int(605,760)},{stepDeg:pick([1,4,15])});
    assert.equal(short.ok,true);
    assert.ok(hits(long,'wall/'+hand));
    const grip=run({...door,handleProjectionMm:int(10,55),maxAngleDeg:86},{[hand]:int(610,640)});
    assert.ok(hits(grip,'wall/'+hand));
  });
});

test('H3 four-bar motion closes both link equations in both hands and rejects internal toggles',()=>{
  const door={...leaf,hingeKinematics:{...hardware,linkage:syntheticPins}};
  const r=run({...door,maxAngleDeg:86},undefined,{obstacles:[{id:'body',minMm:[0,0,20],maxMm:[600,800,400]}]});
  assert.equal(r.ok,true);
  assert.equal(r.simplifiedPivotModel,false);
  assert.equal(r.nativeKinematicsVerified,false);
  assert.equal(r.hingeClearances[0].trajectory,'four-bar');
  assert.deepEqual(doorPolygonXZ(door,90)[3],[21,18]);
  assert.equal(run(door).ok,false);
  const service={kitchenMotion:{handleProjectionMm:0},frontFacing:'-Z',projectBoundsMm:{depth:600},
    assemblies:[{id:'door',spec:{},panels:[{identity:'a',role:'door',hingeSide:'left',worldMinMm:door.minMm,
      worldMaxMm:door.maxMm,openingAngleDeg:90}]}],
    ledObstacles:[{assemblyId:'door',id:'door/service/light',minMm:[5,60,-200],maxMm:[10,70,-190]}]};
  assert.doesNotThrow(()=>verifyLedClearance(service));
  service.kitchenMotion.hingeKinematics=[{identity:'a',...door.hingeKinematics}];
  assert.throws(()=>verifyLedClearance(service),/service path/);
  const singular={fixedMm:[[1,0],[-3,-4]],doorMm:[[0,0],[4,1]]};
  assert.throws(()=>doorPolygonXZ({...door,hingeKinematics:{...hardware,linkage:singular}},90),/four-bar sweep/);
  assert.throws(()=>run({...door,maxAngleDeg:90,hingeKinematics:{...hardware,linkage:singular}}),/four-bar/);
  property('rigid lengths in every signed frame',64,({pick,int})=>{
    const side=pick(['left','right']),frontFacing=pick(['-Z','+Z','+X','-X']),deg=int(0,110000)/1000;
    const flip=frontFacing[1]==='X',sign=frontFacing[0]==='+'?1:-1,hand=side==='left'?1:-1;
    const p=(u,v)=>flip?[v,50,u]:[u,50,v];
    const d={...door,frontFacing,hingeSide:side,minMm:p(1,0),maxMm:p(599,18)};
    d.maxMm[1]=750;
    const points=doorPolygonXZ(d,deg);
    const rearX=hand>0?1:599,rearZ=sign>0?0:18;
    const x=flip?rearZ:rearX,z=flip?rearX:rearZ;
    const index=(z===d.minMm[2]?[0,1]:[3,2])[Number(x===d.maxMm[0])];
    const coord=points[index];
    const du=(coord[flip?1:0]-rearX)*hand,dv=(coord[flip?0:1]-rearZ)*sign;
    const co=Math.cos(deg*Math.PI/180),si=Math.sin(deg*Math.PI/180);
    syntheticPins.fixedMm.forEach(([a,b],j)=>{
      const [u,v]=syntheticPins.doorMm[j];
      assert.ok(Math.abs(Math.hypot(u*co-v*si+du-a,u*si+v*co+dv-b)-Math.hypot(u-a,v-b))<1e-8);
    });
  });
});

test('H4 finite lintel and sill clip the rotating leaf without overriding an external ceiling',()=>{
  const top={id:'t',minMm:[1,50,0],maxMm:[599,799,18],hingeSide:'top',maxAngleDeg:110};
  const bottom={id:'b',hingeSide:'bottom',pivotYMm:1,pivotDepthMm:0,minMm:[1,1,0],maxMm:[599,750,18],maxAngleDeg:110};
  for (const [id,d] of [['top',top],['bottom',bottom]]) {
    assert.equal(run(d,{[id]:600}).ok,true);
    const r=run(d,{[id]:603});
    assert.ok(hits(r,'wall/'+id));
    assert.equal(r.conflicts[0].maxSafeDoorLimiterDeg,108);
  }
  assert.equal(run(top,{top:590},{siteCeilingYMm:810}).conflicts[0].kind,'door-vs-ceiling');
  property('finite ends in the lift plane',30,({pick,int})=>{
    const id=pick(['top','bottom']),d=id==='top'?top:bottom;
    const depth=int(590,625);
    const hitsCorner=(depth-600)*Math.tan(20*Math.PI/180)>1;
    assert.equal(run(d,{[id]:depth}).ok,!hitsCorner);
  });
});

test('H5 finite survey clips stationary parts, moving depth and tolerance in signed coordinates',()=>{
  for (const invalid of [{},{left:NaN},{right:0},{top:-1},{bottom:1.0001},{wall:9},null])
    assert.throws(()=>validateRoomEnvelope({...room,revealDepthMm:invalid}),/revealDepthMm/);
  const model=(frontFacing,z)=>({frontFacing,projectBoundsMm:{depth:600},assemblies:[{id:'a',panels:[
    {identity:'a/test',panelId:'test',role:'side',worldMinMm:[-1,-1,frontFacing==='+Z'?z:600-z-18],
      worldMaxMm:[601,801,frontFacing==='+Z'?z+18:600-z]}]}]});
  const check=(face,t,z)=>{
    const r={...room,toleranceMm:t,revealDepthMm:{left:580,right:580,top:580,bottom:580}};
    const report=assessRoomEnvelope(r,model(face,z));
    assert.equal(report.ok,z>=580+t);
    if (!report.ok) assert.deepEqual(report.issues.map(i=>i.code),['ROOM_FLOOR','ROOM_CEILING','ROOM_WALL','ROOM_WALL']);
    const {sideWalls}=roomMotionInputs(r,600,face,true);
    assert.deepEqual(sideWalls[0].stop,face==='+Z'?{sign:1,zMm:580+t}:{sign:-1,zMm:t-20});
  };
  check('-Z',2,582);
  check('+Z',2,581.999);
  property('signed stationary return and survey uncertainty',32,({int,pick})=>
    check(pick(['+Z','-Z']),int(0,4),int(577,585)));
  const taper={...room,leftAngleDeg:89,revealDepthMm:{left:600}};
  const slide={id:'drawer',minMm:[11,50,0],maxMm:[500,500,18],travelMm:400};
  const stroke=()=>opening({drawers:[slide],...roomMotionInputs(taper,600,'-Z',false)});
  assert.equal(stroke().ok,true);
  taper.revealDepthMm.left=700;
  assert.ok(hits(stroke(),'wall/left'));
});

test('S02 terminal faces of finite reveals bound F on either X-facing wing',()=>{
  function exercise(plus,frontFacing,side,toleranceMm,gapMm,tbMm,thickness) {
    const depth=1200,stop=200+toleranceMm;
    const edge=plus?stop+gapMm:depth-stop-gapMm;
    const r={...room,toleranceMm,revealDepthMm:{[side]:200}};
    const x=side==='left'?-thickness:600;
    const d={id:'return',hingeSide:plus?'left':'right',frontFacing,
      minMm:[x,50,plus?edge:edge-300],maxMm:[x+thickness,750,plus?edge+300:edge],
      maxAngleDeg:1,hingeKinematics:{...hardware,tbMm}};
    const run=()=>opening({doors:[d],...roomMotionInputs(r,depth,plus?'+Z':'-Z',true)});
    const result=run(),[clearance]=result.hingeClearances;
    assert.equal(clearance.gapMm,gapMm);
    assert.equal(clearance.obstacleId,'wall/'+side);
    assert.equal(result.conflicts.some(c=>c.kind==='hinge-gap-insufficient'),gapMm<clearance.minGapMm);
    d.hingeSide=plus?'right':'left';
    assert.equal(run().hingeClearances[0].gapMm,null);
    d.hingeSide=plus?'left':'right';
    // Neither overlap solely at a Y outside the door nor a protruding
    // handle should create an adjacent physical edge along its thickness.
    d.minMm[0]=side==='left'?toleranceMm:600-thickness-toleranceMm;
    d.maxMm[0]=d.minMm[0]+thickness;
    d.handleProjectionMm=25;
    assert.equal(run().hingeClearances[0].gapMm,null);
    r.sections=[{yMm:-500,leftMm:50,widthMm:500},{yMm:50,leftMm:0,widthMm:600},
      {yMm:1300,leftMm:0,widthMm:600}];
    assert.equal(run().hingeClearances[0].gapMm,null);
  }
  for (const front of ['+X','-X']) for (const side of ['left','right']) for (const plus of [true,false]) {
    exercise(plus,front,side,0,.799,4,18);
    exercise(plus,front,side,1,.8,4,18);
  }
  property('reveal end, signed X hinge and measured uncertainty',36,({pick,int})=>
    exercise(pick([true,false]),pick(['+X','-X']),pick(['left','right']),int(0,3),
      int(300,2200)/1000,int(3,7),pick([16,18,19,20,21,22])));
  // An outward 45 degree return ends at Z=202, but the X range occupied
  // by this door only overlaps the wall below Z=200.
  const sloped={...room,leftAngleDeg:135,revealDepthMm:{left:202}};
  const d={...leaf,frontFacing:'+X',maxAngleDeg:1,minMm:[-200,50,200.8],maxMm:[-182,750,500.8]};
  const result=opening({doors:[d],...roomMotionInputs(sloped,1200,'+Z',true)});
  assert.equal(result.hingeClearances[0].gapMm,.8);
});

test('M10 every factory F cell binds plate family, thickness and cup distance to the micron',()=>{
  // Independent column transcription, in tenths of a millimetre.
  const columns=[
    ['clip-110',[16,18,19,20,21,22],[
      [3,5,8,10,12,15,18],[4,5,8,10,12,14,17],[5,5,8,9,12,14,17],
      [6,5,8,9,12,13,16],[7,5,8,9,11,13,16]]],
    ['sensys-110',[16,17,18,19,20,21,22],[
      [3,3,4,6,8,11,14,22],[4,3,4,6,8,10,13,18],[4.5,3,4,6,8,10,13,17],
      [5,3,4,6,8,10,13,16],[6,3,4,6,7,10,12,16],[7,3,4,5,7,9,12,15]]]
  ];
  const cells=columns.flatMap(([table,sizes,rows])=>rows.flatMap(([tbMm,...gaps])=>
    sizes.map((t,i)=>({table,tbMm,t,minimum:gaps[i]/10}))));
  assert.equal(cells.length,72);
  const check=({table,tbMm,t,minimum},delta,frontFacing,hingeSide)=>{
    const left=hingeSide==='left',x=frontFacing[1]==='X',gap=minimum+delta;
    const point=(u,y,v)=>x?[v,y,u]:[u,y,v];
    const d={...leaf,frontFacing,hingeSide,maxAngleDeg:1,hingeKinematics:{...hardware,table,tbMm},
      minMm:point(left?gap:0,50,0),maxMm:point(left?600:600-gap,750,t)};
    const obstacle={id:'neighbour',minMm:point(left?-16:600,0,0),maxMm:point(left?0:616,800,t)};
    const result=opening({doors:[d],obstacles:[obstacle]}),[c]=result.hingeClearances;
    assert.deepEqual([c.minGapMm,c.clearanceMm,c.obstacleId],[minimum,delta,obstacle.id],
      JSON.stringify({table,tbMm,t,delta,frontFacing,hingeSide}));
    assert.equal(result.conflicts.some(i=>i.kind==='hinge-gap-insufficient'),delta<0);
  };
  for (const cell of cells) for (const delta of [-.001,0,.001]) check(cell,delta,'+Z','left');
  property('complete hinge charts at signed micron boundaries',72,({pick})=>
    check(pick(cells),pick([-.001,0,.001]),pick(['+Z','-Z','+X','-X']),pick(['left','right'])));
});
