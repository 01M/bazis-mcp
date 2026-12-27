import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { analyzeOpeningKinematics as analyze, doorPolygonXZ, drawerPolygonXZ, polygonsOverlapStrictly as sat }
  from '../scripts/opening-kinematics.mjs';

function kitchen(modules, width = 600) {
  const doors = [], drawers = [], obstacles = [];
  for (let i = 0; i < modules; i++) {
    const x = Math.floor(i / 2) * width, y = (i % 2) * 1400;
    const box = (id, x0, y0, z0, w, h, t) => ({
      id: i + '/' + id, minMm: [x+x0, y+y0, z0], maxMm: [x+x0+w, y+y0+h, z0+t]
    });
    obstacles.push(box('side-l', 0, 0, 0, 16, 750, 400), box('side-r', width-16, 0, 0, 16, 750, 400),
      box('top', 16, 734, 0, width-32, 16, 400), box('bottom', 16, 0, 0, width-32, 16, 400),
      box('back', 16, 16, 385, width-32, 718, 4));
    if (i % 6 !== 2) {
      doors.push({ ...box('left', 2, 2, -20, width/2-3, 746, 18), hingeSide: 'left' },
        { ...box('right', width/2+1, 2, -20, width/2-3, 746, 18), hingeSide: 'right' });
    } else {
      for (let j = 0; j < 3; j++) {
        const h = 250*j;
        drawers.push({ ...box('face'+j, 2, h+2, -20, width-4, 246, 18), travelMm: 350,
          additionalParts: [
            box('l'+j, 28, h+40, 0, 16, 140, 350), box('r'+j, width-44, h+40, 0, 16, 140, 350),
            box('b'+j, 44, h+40, 0, width-88, 16, 350), box('f'+j, 44, h+56, 0, width-88, 124, 16),
            box('rear'+j, 44, h+56, 334, width-88, 124, 16)
          ] });
      }
    }
  }
  return { doors, drawers, obstacles };
}

test('local sweep budgets admit 16 to 24 kitchen modules and reject a dense cluster', () => {
  const full = analyze(kitchen(24));
  assert.equal(full.checkedDoors, 40);
  assert.equal(full.checkedDrawers, 12);
  assert.equal(full.checkedObstacles, 120);
  // Verified against exhaustive SAT with only its reservation limit raised.
  assert.equal(full.conflicts.length, 218);
  assert.throws(() => analyze({ doors: Array.from({ length: 24 }, (_, i) =>
    ({ ...kitchen(1).doors[0], id: String(i) })) }), /SAT comparison budget/);
  property('kitchen-local-sweeps', 8, ({int}) => {
    const n = int(8, 12), width = int(500, 900);
    const row = kitchen(2*n, width);
    // No collisions across tiers. Each interior junction can be reproduced
    // using just the two adjacent columns and the same sample grids.
    const expected = new Map();
    for (let i = 0; i < n-1; i++) {
      const columns = Object.fromEntries(Object.entries(row).map(([key, items]) => [key,
        items.filter(item => [i, i+1].includes(Math.floor(Number(item.id.split('/')[0]) / 2)))]));
      for (const hit of analyze(columns).conflicts) expected.set(JSON.stringify(hit), hit);
    }
    assert.deepEqual(new Set(analyze(row).conflicts), new Set(expected.values()));
  });
});

const drawer = { id:'drawer', minMm:[0,0,0], maxMm:[200,300,16], travelMm:16.25 };

test('attached parts retain bounded obstacle scans and cumulative local pairs', () => {
  const drawers = Array.from({ length: 72 }, (_, i) => {
    const part = j => ({ id:i+'/'+j, minMm:[0, i*10, j], maxMm:[10, i*10+1, j+1] });
    return { ...part(0), travelMm:10, additionalParts:[1,2,3,4,5].map(part) };
  });
  const obstacles = Array.from({ length:120 }, (_, i) => ({
    id:'o'+i, minMm:[0,0,-2], maxMm:[10,1000,-1]
  }));
  assert.throws(() => analyze({ drawers, obstacles }), /pair budget/);
  const far = obstacles.map(o => ({ ...o, minMm:[20,0,-2], maxMm:[30,1000,-1] }));
  assert.equal(analyze({ drawers, obstacles:far }).ok, true);
  assert.throws(() => analyze({ drawers, obstacles:Array(232) }), /pair budget/);
});

test('drawer entry uses the first strict grid point and the exact stop', () => {
  const obstacles = [0.001, -16].map((z,i) => ({ id:'stop'+i, minMm:[20,10,-40], maxMm:[100,50,z] }));
  const result = analyze({ drawers:[drawer], obstacles });
  assert.deepEqual(result.conflicts.map(c => c.firstConflictPullMm), [5,16.25]);
  property('drawer-entry-threshold', 64, ({int,pick}) => {
    const travelStepMm = int(1,100) / 100, depth = pick([0.001, 0.0010000000000001, 16]);
    const part = { ...drawer, maxMm:[200,300,depth] };
    const end = -travelStepMm * int(0,20) + pick([0.001,0.00100000001,0.00099999999]);
    const wall = { ...obstacles[0], maxMm:[100,50,end] };
    const first = grid(part.travelMm, travelStepMm).find(p => sat(drawerPolygonXZ(part,p), drawerPolygonXZ(wall,0)));
    assert.equal(analyze({ drawers:[part], obstacles:[wall], travelStepMm }).conflicts[0]?.firstConflictPullMm, first);
  });
});

test('door sweeps include the offset hinge and the far corner', () => {
  const door = { id:'d', minMm:[0,0,0], maxMm:[100,700,16], hingeSide:'left', pivotOffsetMm:[300,0], maxAngleDeg:180 };
  const obstacle = { id:'stop', minMm:[570,0,16], maxMm:[590,100,30] };
  assert.equal(analyze({ doors:[door], obstacles:[obstacle], stepDeg:15 }).conflicts[0].firstConflictAngleDeg, 180);
});

function grid(max, step) {
  const values = [];
  for (let i = 0; i < Math.ceil(max/step); i++) values.push(Math.min(i*step, max));
  values.push(max);
  return values;
}

// For a static obstruction a short contact may fit wholly between samples.
// SAT changes sign where a corner crosses the other rectangle's supporting
// line, offset inward by the strict overlap tolerance. Solve in both frames.
function transientContact(door, wall) {
  const left=door.hingeSide==='left', sign=left?1:-1;
  const x=(left?door.minMm:door.maxMm)[0]+door.pivotOffsetMm[0];
  const z=door.maxMm[2]+door.pivotOffsetMm[1];
  const events=[0,door.maxAngleDeg];
  function roots(a,b,c) {
    const theta=Math.atan2(b,a), delta=Math.acos(c/Math.hypot(a,b));
    for (const rad of [theta+delta,theta-delta]) {
      const angle=(360+rad*180/Math.PI)%360;
      if (angle>0 && angle<door.maxAngleDeg) events.push(angle);
    }
  }
  function sweep(moving,fixed,s) {
    const [[x0,z0],,[x1,z1]]=fixed;
    for (const [a,b] of moving) {
      for (const u of [x0+0.001,x1-0.001]) roots(a-x,s*(b-z),u-x);
      for (const v of [z0+0.001,z1-0.001]) roots(b-z,-s*(a-x),v-z);
    }
  }
  const leaf=doorPolygonXZ(door,0);
  sweep(leaf,wall,sign);
  sweep(wall,leaf,-sign);
  events.sort((a,b)=>a-b);
  for (let i=1;i<events.length;i++) {
    if (sat(doorPolygonXZ(door,(events[i-1]+events[i])/2),wall)) return events[i-1];
  }
}

// Independent, exhaustive grid and polygon oracle for two doors, one drawer
// and one obstacle sharing the same vertical interval. Rebuild every limiter.
function exhaustive({doors:[a,b], drawers:[dr], obstacles:[o], stepDeg, travelStepMm}) {
  const simultaneousConflicts = [], independentConflicts = [];
  const sweep = (d, max = d.maxAngleDeg) => grid(max,stepDeg).map(v => [v,doorPolygonXZ(d,v)]);
  const pulls = grid(dr.travelMm,travelStepMm).map(v => [v,drawerPolygonXZ(dr,v)]);
  const wall = drawerPolygonXZ(o,0);
  function pair(left,right) {
    for (const [i,p] of left) for (const [j,q] of right) if (sat(p,q)) return [i,j];
  }
  const clash = pair(sweep(a),sweep(b));
  if (clash) {
    let safe = 0;
    for (let lim=0; lim<=Math.min(a.maxAngleDeg,b.maxAngleDeg); lim++) {
      if (pair(sweep(a,lim),sweep(b,lim))) break;
      safe = lim;
    }
    simultaneousConflicts.push({ kind:'door-vs-door', firstDoorId:a.id, secondDoorId:b.id,
      angleADeg:clash[0], angleBDeg:clash[1], maxSafeSymmetricLimiterDeg:safe });
  }
  for (const door of [a,b]) {
    const samples = sweep(door);
    const hit = samples.find(([,p]) => sat(p,wall));
    if (hit) independentConflicts.push({ kind:'door-vs-obstacle', doorId:door.id, obstacleId:o.id,
      firstConflictAngleDeg:hit[0] });
    else {
      const first=transientContact(door,wall);
      if (first!==undefined) independentConflicts.push({kind:'door-vs-obstacle',doorId:door.id,
        obstacleId:o.id,firstConflictAngleDeg:first});
    }
    const drawerHit = pair(samples,pulls);
    if (!drawerHit) continue;
    const last = pair([samples.at(-1)],pulls);
    let safe = 0;
    for (let lim=0; lim<drawerHit[0]; lim++) {
      if (pulls.some(([,q]) => sat(doorPolygonXZ(door,lim),q))) break;
      safe = lim;
    }
    simultaneousConflicts.push({ kind:'door-vs-drawer', doorId:door.id, drawerId:dr.id,
      firstConflictAngleDeg:drawerHit[0], firstConflictPullMm:drawerHit[1],
      ...(last ? { conflictAtMaxAnglePullMm:last[1] } : {}), maxSafeDoorLimiterDeg:safe });
  }
  const stop = pulls.find(([,p]) => sat(p,wall));
  if (stop) independentConflicts.push({ kind:'drawer-vs-obstacle', drawerId:dr.id, obstacleId:o.id,
    firstConflictPullMm:stop[0] });
  const conflicts = [...simultaneousConflicts, ...independentConflicts];
  return { ok:!conflicts.length, checkedDoors:2, checkedDrawers:1, checkedObstacles:1,
    independentConflicts, simultaneousConflicts, conflicts, simplifiedPivotModel:true, nativeKinematicsVerified:false };
}

test('property: bounded OBB sweep matches exhaustive polygon SAT and every limiter', () => {
  property('opening-obb-exhaustive', 64, ({int,pick}) => {
    const shift = int(-10000,10000) + 0.001;
    const box = (id,x,z,width) => ({ id, minMm:[x+shift,0,z], maxMm:[x+shift+width,700,z+int(12,24)] });
    const door = (id,x) => ({ ...box(id,x,int(-30,30),int(150,350)), hingeSide:pick(['left','right']),
      pivotOffsetMm:[int(-24,24),int(-12,12)], maxAngleDeg:int(50,179)+0.375 });
    const input = { doors:[door('a',0),door('b',int(200,600))],
      drawers:[{ ...box('dr',int(-200,600),int(-100,100),200), travelMm:int(150,400)+0.75 }],
      obstacles:[box('o',int(-100,900),int(-300,100),16)], stepDeg:pick([7.5,12.25,15]), travelStepMm:24.5 };
    const actual=analyze(input), expected=exhaustive(input);
    for (const door of input.doors) {
      const ref=expected.independentConflicts.find(c=>c.doorId===door.id);
      if (!ref || grid(door.maxAngleDeg,input.stepDeg).includes(ref.firstConflictAngleDeg)) continue;
      const transient=actual.independentConflicts.find(c=>c.doorId===door.id);
      assert.ok(Math.abs(transient?.firstConflictAngleDeg-ref.firstConflictAngleDeg)<=0.001);
      transient.firstConflictAngleDeg=ref.firstConflictAngleDeg;
    }
    assert.deepEqual(actual,expected);
  });
});
