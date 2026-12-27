import test from 'node:test';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {property} from '../fixtures/property.mjs';
import {evaluateDelivery,validateDelivery,verifyDelivery} from '../scripts/delivery-erection.mjs';

const door=(widthMm,heightMm)=>({widthMm,heightMm});
const survey=(minCeilingMm=2450,clearanceMm=0)=>({minCeilingMm,clearanceMm,doors:[door(900,2100)]});
const part=(identity,role,worldMaxMm,worldMinMm=[0,0,0])=>({identity,role,worldMinMm,worldMaxMm});
function unit(w=600,h=2400,d=600,id='one') {
  return {id,spec:{widthMm:w,heightMm:h,depthMm:d},panels:[
    part(id+'/side-left','side',[16,h,d]),part(id+'/side-right','side',[w,h,d],[w-16,0,0]),
    part(id+'/bottom','bottom',[w-16,16,d],[16,0,0]),part(id+'/top','top',[w-16,h,d],[16,h-16,0])
  ]};
}
const recipe=(...args)=>({assemblies:[unit(...args)]});
const standing='assemble-upright-required', lift='lift-ok', split='split-or-replan-required';
const elevator=()=>({widthMm:800,heightMm:1600,depthMm:2000,door:door(500,1800)});
const turn=()=>({widthMm:505,heightMm:1605,depthMm:505,entryWidthMm:305,exitWidthMm:305});

test('delivery rejects unmeasured gates and invalid or submicron dimensions',()=>{
  const s={...survey(),elevator:elevator(),turns:[turn()]};
  assert.deepEqual(validateDelivery(s),s);
  for (const bad of [null,undefined,[],{...s,doors:[]},{...s,doors:[{}]},
    {...s,turns:null},{...s,turns:[{...turn(),exitWidthMm:undefined}]},
    {...s,doors:Array(65).fill(door(500,1000))},{...s,elevator:{...s.elevator,door:undefined}},
    {...s,elevator:{...s.elevator,depthMm:Infinity}},{...s,clearanceMm:-1},
    {...s,clearanceMm:undefined},{...s,minCeilingMm:0},{...s,minCeilingMm:2450.0001},
    {...s,doors:[door(0,2100)]},{...s,doors:[door(NaN,2100)]},{...s,clearance:50}])
    assert.throws(()=>validateDelivery(bad),/deliveryAndErection/);
  const r=recipe(), side=r.assemblies[0].panels[0];
  side.worldMinMm[0]=16;
  assert.throws(()=>evaluateDelivery(s,r),/panel extent/);
  side.worldMinMm[0]=0;
  side.curve={kind:'bend'};
  assert.throws(()=>evaluateDelivery(s,r),/bent panel/);
});

test('erection compares both exact peaks to the lowest site, room and assembly headroom',()=>{
  const r=recipe(), a=evaluateDelivery(survey(),r);
  assert.equal(a.ok,true);
  assert.equal(a.verdict,standing);
  assert.deepEqual(a.warnings,[{code:'ASSEMBLE_UPRIGHT_REQUIRED',id:'one'}]);
  assert.equal(a.modules[0].depthDiagonalMm,Math.sqrt(6120000));
  assert.equal(a.modules[0].widthDiagonalMm,Math.sqrt(6120000));
  // Integer 3-4-5 triangle in micrometres, then one µm less headroom.
  for (const [w,d] of [[1800,2000],[2000,1800]]) {
    const project=recipe(w,2400,d), s={...survey(3005,5),doors:[door(3000,3000)]};
    const result=()=>evaluateDelivery(s,project);
    const exact=result().modules[0];
    assert.equal(exact.widthLiftOk,w===1800);
    assert.equal(exact.depthLiftOk,d===1800);
    assert.equal(exact.verdict,lift);
    s.minCeilingMm=3004.999;
    assert.equal(result().verdict,standing);
    s.minCeilingMm=2405;
    assert.equal(result().verdict,standing);
    s.minCeilingMm=2404.999;
    assert.equal(result().verdict,split);
    assert.deepEqual(result().issues,[{code:'ERECTION_HEIGHT_EXCEEDED',id:'one'}]);
  }
  const room={...recipe(),roomEnvelope:{ceilingYMm:2480,floorYMm:10}};
  const d=evaluateDelivery(survey(3000),room);
  assert.equal(d.clearHeightMm,2470);
  assert.equal(d.verdict,standing);
  const low=evaluateDelivery(survey(3000),room,2409.999);
  assert.equal(low.clearHeightMm,2399.999);
  assert.equal(low.ok,false);
  for (const key of ['kitchenMotion','liftMotion','roomMotion']) {
    const fromMotion=evaluateDelivery(survey(3000),{...room,[key]:{ceilingYMm:2409.999}},2470);
    assert.equal(fromMotion.ceilingYMm,2409.999);
    assert.equal(fromMotion.clearHeightMm,2399.999);
    assert.equal(fromMotion.verdict,split);
  }
  room.roomEnvelope.floorYMm=-20;
  room.roomMotion={ceilingYMm:2480};
  assert.equal(evaluateDelivery(survey(2460),room).clearHeightMm,2460);
  assert.equal(evaluateDelivery(survey(3000),room,2455).clearHeightMm,2475);
  assert.equal(evaluateDelivery(survey(3000),room).clearHeightMm,2500);
  const negative=evaluateDelivery(survey(1,2500),r).modules[0];
  assert.equal(negative.widthLiftOk,false);
  assert.equal(negative.depthLiftOk,false);
});

test('one carry orientation must pass the whole door and elevator chain',()=>{
  const r=recipe(400,800,2000), s={...survey(),doors:[door(800,2100),door(400,800)],elevator:elevator()};
  const route=()=>evaluateDelivery(s,r).modules[0].route;
  assert.deepEqual(route(),{ok:true,orientation:[400,800,2000],blockers:[]});
  s.elevator.depthMm=1999.999;
  assert.deepEqual(route().blockers,['elevator']);
  s.elevator.depthMm=2000;
  s.elevator.door=door(399.999,2100);
  assert.deepEqual(route().blockers,['elevator-door']);
  s.elevator.door=door(800,2000);
  s.elevator.heightMm=400;
  assert.deepEqual(route(),{ok:false,orientation:null,blockers:['orientation']});
  s.doors[1]=door(800,400);
  assert.deepEqual(route().orientation,[800,400,2000]);
  s.doors[1].heightMm=399.999;
  assert.deepEqual(route().blockers,['door-2']);
  s.doors=[door(800,400)];
  s.clearanceMm=0.001;
  assert.deepEqual(route().blockers,['door-1','elevator']);
});

test('continuous corridor yaw checks the landing diagonal, both lanes and ceiling',()=>{
  const s={...survey(2450,5),turns:[turn(),turn()]};
  const r=recipe(300,1600,400), read=()=>evaluateDelivery(s,r).modules[0].route;
  assert.deepEqual(read().orientation,[300,1600,400]);
  for (const k of Object.keys(turn())) {
    s.turns[1]={...turn(),[k]:turn()[k]-0.001};
    assert.deepEqual(read().blockers,['turn-2'],k);
  }
  s.turns=[turn()];
  s.clearanceMm=5.001;
  assert.deepEqual(read().blockers,['turn-1']);
});

test('carcass uses finished faces in both corner axes while spanning stock travels once',()=>{
  const solo=recipe(680,800,500);
  solo.assemblies[0].panels.push(part('one/countertop','countertop',[740,838,550],[0,800,0]));
  const separateTop=evaluateDelivery(survey(),solo);
  assert.deepEqual(separateTop.modules[0].sizeMm,[680,800,500]);
  assert.deepEqual(separateTop.parts.at(-1).sizeMm,[740,38,550]);
  const first=unit(680,800,500), last=unit(680,800,500,'two');
  first.panels.push(part('one/back','back',[680,800,0],[0,0,-6]),
    part('one/door','door',[678,798,518],[2,2,502]),
    part('one/filler','filler',[800,800,500],[680,0,484]));
  const span=role=>({...part('two/'+role,role,[2400,38,600]),sharedAssemblyIds:['one','gap','two']});
  // Only the shared plinth reaches the floor, and it travels separately.
  for (const p of last.panels) {
    p.worldMinMm[1]+=100;
    p.worldMaxMm[1]+=100;
  }
  last.spec.heightMm=900;
  last.panels.push(span('countertop'),span('plinth'));
  const gap={id:'gap',spec:{dishwasher:{}},panels:[part('gap/dishwasher-facade','dishwasher-facade',[596,700,16])]};
  const r={assemblies:[first,gap,last]}, s={...survey(),elevator:elevator()};
  const a=evaluateDelivery(s,r);
  assert.equal(a.parts.length,14);
  assert.equal(a.modules.length,2);
  assert.deepEqual(a.modules.map(m=>m.sizeMm),[[680,800,524],[680,900,500]]);
  assert.deepEqual(a.modules.map(m=>m.verdict),[split,split]);
  assert.deepEqual(a.issues,['countertop','plinth'].map(role=>({code:'DELIVERY_PART_BLOCKED',id:'two/'+role})));
  assert.equal(a.verdict,split);
  assert.equal(a.ok,false);
  assert.deepEqual(a.modules.map(m=>m.route.ok),[false,true]);
  for (const q of [-1,1]) {
    const rotated=structuredClone(r);
    for (const asm of rotated.assemblies) {
      asm.quarterTurn=q;
      for (const p of asm.panels) {
        const [x0,y0,z0]=p.worldMinMm,[x1,y1,z1]=p.worldMaxMm;
        p.worldMinMm=[q===1?z0:-z1,y0,q===1?-x1:x0];
        p.worldMaxMm=[q===1?z1:-z0,y1,q===1?-x0:x1];
      }
    }
    assert.deepEqual(evaluateDelivery(s,rotated),a);
  }
});

test('knockdown remains conditional on every part and stale delivery evidence is rejected',()=>{
  const s={...survey(),doors:[door(300,800)]}, r=recipe(600,800,500);
  const a=evaluateDelivery(s,r);
  assert.equal(a.verdict,lift);
  assert.equal(a.modules[0].route.ok,false);
  assert.equal(a.parts.every(p=>p.route.ok),true);
  assert.deepEqual(a.warnings,[{code:'DELIVERY_KNOCKDOWN_REQUIRED',id:'one'}]);
  r.deliveryAndErection=a;
  verifyDelivery(r,isDeepStrictEqual);
  for (const change of [
    d=>d.parts.pop(),d=>d.verdict=split,d=>d.modules[0].widthDiagonalMm--,
    d=>d.modules[0].depthLiftOk=false,d=>d.warnings.pop(),d=>d.parts[0].route.orientation.reverse(),
    d=>d.survey.doors[0].widthMm=15.999
  ]) {
    const copy=structuredClone(r);
    change(copy.deliveryAndErection);
    assert.throws(()=>verifyDelivery(copy,isDeepStrictEqual),/evidence mismatch/);
  }
  const b=evaluateDelivery({...s,doors:[door(15.999,800)]},r);
  assert.equal(b.parts.every(p=>!p.route.ok),true);
  assert.equal(b.issues.length,4);
  assert.deepEqual(b.warnings,[]);
  assert.equal(b.verdict,split);
});

test('assembled pulls follow the signed front of each wing without enlarging loose boards',()=>{
  for (const frontFacing of ['+Z','-Z']) {
    const asm=unit(750,1200,400);
    const z=frontFacing==='+Z'?402:-18;
    asm.panels.push(part('one/front','door',[748,1198,z+16],[2,2,z]));
    const r={frontFacing,assemblies:[asm]};
    assert.deepEqual(evaluateDelivery(survey(),r,undefined,35).modules[0].sizeMm,[750,1200,453]);
  }
  for (const role of ['drawer-facade','door']) for (const q of [-1,1]) {
    const asm=unit(750,1200,400);
    asm.quarterTurn=q;
    asm.wing='B';
    asm.frontFacing=q>0?'+X':'-X';
    asm.panels.push(part('one/front',role,[748,1198,418],[2,2,402]));
    for (const p of asm.panels) {
      const [x0,y0,z0]=p.worldMinMm,[x1,y1,z1]=p.worldMaxMm;
      p.worldMinMm=[q>0?z0:-z1,y0,q>0?-x1:x0];
      p.worldMaxMm=[q>0?z1:-z0,y1,q>0?-x0:x1];
    }
    const r={assemblies:[asm],corner:{handleMm:{A:90,B:35}},kitchenMotion:{handleProjectionMm:30}};
    const read=pull=>evaluateDelivery(survey(1280),r,undefined,pull);
    const result=read(20);
    assert.deepEqual(result.parts.at(-1).sizeMm,[746,1196,16]);
    assert.deepEqual(result.modules[0].sizeMm,[750,1200,453]);
    assert.equal(result.verdict,standing);
    assert.equal(read(50).modules[0].sizeMm[2],468);
    r.kitchenMotion.handleProjectionMm=45;
    assert.equal(read(20).modules[0].sizeMm[2],463);
  }
});

test('property: both erection planes agree with independent angle extrema to one micrometre',()=>{
  property('erection sweep',96,({int,pick})=>{
    const w=int(350,1400),h=int(900,2700),d=int(300,1000), reserve=int(0,30);
    const peak=n=>{
      const angle=Math.atan2(n,h);
      return n*Math.sin(angle)+h*Math.cos(angle);
    };
    const limit=Math.floor(peak(pick([w,d]))*1000+1e-7)+pick([-1,0,1]);
    const s={...survey((limit+reserve*1000)/1000,reserve),doors:[door(3500,3500)]};
    const m=evaluateDelivery(s,recipe(w,h,d)).modules[0];
    for (const [key,n] of [['depth',d],['width',w]]) {
      assert.ok(Math.abs(m[key+'DiagonalMm']-peak(n))<1e-9);
      const exact=BigInt(h*1000)**2n+BigInt(n*1000)**2n<=BigInt(limit)**2n;
      assert.equal(m[key+'LiftOk'],exact);
    }
  });
});

test('property: feasible orientations survive all entered bottlenecks and the full turn',()=>{
  property('continuous carry and ceiling',64,({int})=>{
    const [w,h,d]=[int(250,600),int(550,950),int(1000,1700)], reserve=int(1,30);
    const span=Math.ceil(Math.hypot(w,d)*1000)/1000;
    const s={...survey(2500,reserve),doors:[door(w+reserve,h+reserve)],
      turns:[{entryWidthMm:w+reserve,exitWidthMm:w+reserve,heightMm:h+reserve,
        widthMm:(Math.round(span*1000)+reserve*1000)/1000,depthMm:2000}],
      elevator:{widthMm:w+reserve,heightMm:h+reserve,depthMm:d+reserve,door:door(w+reserve,h+reserve)}};
    const route=()=>evaluateDelivery(s,recipe(w,h,d)).modules[0].route;
    assert.deepEqual(route().orientation,[w,h,d]);
    for (let k=0;k<=90;k++) {
      const a=k*Math.PI/180;
      assert.ok(w*Math.cos(a)+d*Math.sin(a)<=span);
      assert.ok(w*Math.sin(a)+d*Math.cos(a)<=span);
    }
    s.turns[0].widthMm=(Math.round(span*1000)+reserve*1000-1)/1000;
    assert.equal(route().ok,false);
    s.turns=[];
    s.elevator.depthMm=(1000*(d+reserve)-1)/1000;
    assert.equal(route().ok,false);
  });
});
