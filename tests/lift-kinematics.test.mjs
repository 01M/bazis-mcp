import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {analyzeOpeningKinematics as analyze, doorPolygonXZ} from '../scripts/opening-kinematics.mjs';

const lift = {id:'lift',hingeSide:'top',frontFacing:'+Z',minMm:[0,600,-18],maxMm:[600,1000,0]};
const frames = ['+Z','-Z','+X','-X'];
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, a + ' differs from ' + b);

// Independent side elevation. The front tip, rear tip and pull follow
// circles of radii h, hypot(h,t) and hypot(h,p) about the same edge.
function elevation(h,t,p,stop) {
  const end = stop * Math.PI/180;
  const high = Math.min(end, Math.PI - Math.atan2(p,h));
  const low = Math.min(end, Math.atan2(t,h));
  const outer = Math.min(end, Math.atan2(h,p));
  const inner = Math.min(end, Math.PI - Math.atan2(h,t));
  return {
    up:p*Math.sin(high) - h*Math.min(0,Math.cos(high)),
    down:h*Math.cos(low) + t*Math.sin(low),
    forward:Math.max(h*Math.sin(outer) + p*Math.cos(outer), h*Math.sin(inner) - t*Math.cos(inner)),
    back:Math.max(t,-p*Math.cos(end))
  };
}

test('property: all lift frames match independent vertical and outward arc extrema', () => {
  property('lift-arc-extrema',40,({int,pick}) => {
    const h = int(200,900), t = int(12,25), p = int(0,80);
    const stop = pick([int(1,179)+0.75,90,180,110]);
    const front = int(-500,500), y = int(1200,2300);
    const expected = elevation(h,t,p,stop);
    for (const frontFacing of frames) {
      const i = frontFacing.endsWith('X') ? 0 : 2;
      const sign = frontFacing.startsWith('+') ? 1 : -1;
      const minMm = [100,y-h,100], maxMm = [650,y,650];
      minMm[i] = Math.min(front,front-sign*t);
      maxMm[i] = Math.max(front,front-sign*t);
      const door = {...lift,frontFacing,minMm,maxMm,handleProjectionMm:p,maxAngleDeg:stop};
      const result = analyze({doors:[door],ceilingYMm:y+100,stepDeg:15});
      const [s] = result.liftSweeps;
      assert.equal(result.checkedDoors,1);
      assert.equal(s.doorId,door.id);
      near(s.minMm[1],y-expected.down);
      near(s.maxMm[1],y+expected.up);
      near(s.ceilingClearanceMm,100-expected.up);
      near((sign > 0 ? s.maxMm : s.minMm)[i],front+sign*expected.forward);
      near((sign > 0 ? s.minMm : s.maxMm)[i],front-sign*expected.back);
      near(s.minMm[2-i],100);
      near(s.maxMm[2-i],650);
      const footprint = doorPolygonXZ(door,90).map(pt => sign*(pt[i/2]-front));
      near(Math.min(...footprint),0);
      near(Math.max(...footprint),h);
    }
  });
});

test('ceiling limit includes the pull and its off-grid peak even at 180 degrees', () => {
  const bare = analyze({doors:[lift],ceilingYMm:1100});
  assert.equal(bare.conflicts[0].maxSafeDoorLimiterDeg,104);
  const door = {...lift,handleProjectionMm:32,maxAngleDeg:180};
  const run = (ceilingYMm,limit=180) => analyze({doors:[door],ceilingYMm,doorLimiters:{lift:limit},stepDeg:15});
  const [hit] = run(1100).independentConflicts;
  assert.equal(hit.kind,'door-vs-ceiling');
  assert.equal(hit.doorId,'lift');
  assert.equal(hit.maxSafeDoorLimiterDeg,99);
  assert.equal(run(1100,99).ok,true);
  assert.equal(run(1100,100).ok,false);
  assert.equal(run(1401).ok,false);
  assert.equal(run(1000+Math.hypot(400,32)).ok,true);
  assert.equal(run(1000).conflicts[0].maxSafeDoorLimiterDeg,0);
  assert.equal(run(1032,90).ok,true);
  assert.equal(run(1031.998,90).ok,false);
  for (const ceiling of [null,NaN,Infinity,'1100']) assert.throws(() => run(ceiling), /ceilingYMm/);
  assert.throws(() => analyze({doors:[{...door,pivotOffsetMm:[0,1]}]}), /pivotOffsetMm/);
});

test('property: the first ceiling contact agrees with an inverse circular solve', () => {
  property('lift-ceiling',30,({int,pick}) => {
    const p = int(8,70), gap = pick([int(1,p-1),int(p+1,380)]);
    const theta = gap < p ? Math.asin((gap+0.001)/p)
      : Math.PI/2 + Math.asin((gap+0.001)/Math.hypot(400,p)) - Math.atan2(p,400);
    const degrees = theta*180/Math.PI;
    for (const frontFacing of frames) {
      const d = {...lift,frontFacing,maxAngleDeg:180,handleProjectionMm:p};
      const run = stop => analyze({doors:[d],ceilingYMm:1000+gap,doorLimiters:{lift:stop}});
      const [hit] = run(180).conflicts;
      assert.ok(Math.abs(hit.firstConflictAngleDeg-degrees) <= 0.001);
      assert.equal(hit.maxSafeDoorLimiterDeg,Math.floor(degrees));
      if (hit.maxSafeDoorLimiterDeg) assert.equal(run(hit.maxSafeDoorLimiterDeg).ok,true);
      assert.equal(run(hit.maxSafeDoorLimiterDeg+1).ok,false);
    }
  });
});

test('an off-grid lamp catches only the moving handle and the cornice stays outside the arc', () => {
  // Both the closed and the 90 degree projections stop short of the lamp.
  const lamp = {id:'lamp',minMm:[120,998,400.45],maxMm:[240,1002,401]};
  const cornice = {id:'cornice',minMm:[0,1110,50],maxMm:[600,1130,80]};
  const run = (handleProjectionMm,limit=110) => analyze({doors:[{...lift,handleProjectionMm}],
    doorLimiters:{lift:limit},obstacles:[lamp,cornice],stepDeg:15});
  assert.equal(run(0).ok,true);
  const result = run(20);
  assert.equal(result.independentConflicts.length,1);
  const [hit] = result.independentConflicts;
  assert.equal(hit.obstacleId,'lamp');
  assert.equal(hit.maxSafeDoorLimiterDeg,86);
  assert.ok(hit.firstConflictAngleDeg > 86.8 && hit.firstConflictAngleDeg < 87);
  assert.equal(run(20,86).ok,true);
  assert.equal(run(20,87).ok,false);
  const ledge = {...cornice,minMm:[0,1060,200],maxMm:[600,1080,220]};
  assert.equal(analyze({doors:[lift],obstacles:[ledge]}).conflicts[0].maxSafeDoorLimiterDeg,105);
});

test('the upper lift, hinged return and extended drawer each constrain the lower lift', () => {
  const upper = {...lift,id:'upper',minMm:[0,1004,-18],maxMm:[600,1300,0]};
  const side = {id:'side',hingeSide:'left',frontFacing:'+X',minMm:[-98,1005,50],maxMm:[-80,1300,450]};
  for (const [other,limit] of [[upper,98],[side,90]]) {
    assert.equal(analyze({doors:[lift],obstacles:[other]}).ok,true);
    const doors = other === upper ? [lift,other] : [other,lift];
    const [hit] = analyze({doors}).simultaneousConflicts;
    assert.equal(hit.firstDoorId,doors[0].id);
    assert.equal(hit.secondDoorId,doors[1].id);
    assert.equal(hit.liftDoorId,lift.id);
    assert.equal(hit.maxSafeDoorLimiterDeg,limit);
    assert.equal(hit.maxSafeSymmetricLimiterDeg,limit);
    assert.equal(analyze({doors,doorLimiters:{lift:limit}}).ok,true);
    assert.equal(analyze({doors,doorLimiters:{lift:limit+1}}).ok,false);
  }
  const drawer = {id:'drawer',minMm:[40,1020,-40],maxMm:[580,1200,-22],travelMm:300,frontFacing:'+Z'};
  const doors = [lift];
  assert.equal(analyze({doors,obstacles:[drawer]}).ok,true);
  const drawers = [drawer];
  const [hit] = analyze({doors,drawers,travelStepMm:50}).simultaneousConflicts;
  assert.equal(hit.kind,'door-vs-drawer');
  assert.equal(hit.maxSafeDoorLimiterDeg,94);
  assert.ok(hit.firstConflictPullMm > 299 && hit.firstConflictPullMm <= 300);
  assert.equal(analyze({doors,drawers,doorLimiters:{lift:94}}).ok,true);
  const blocked = analyze({doors:[{...lift,handleProjectionMm:32}],drawers});
  assert.equal(blocked.conflicts[0].maxSafeDoorLimiterDeg,38);
});
