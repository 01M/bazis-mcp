import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {analyzeOpeningKinematics as analyze, doorPolygonXZ, drawerPolygonXZ}
  from '../scripts/opening-kinematics.mjs';

// Adjacent fronts leave 60 mm on either side of the meeting point. Both
// hinge corners are nearest the inside corner. The room is at +X, +Z.
const a = {id:'A', minMm:[60,0,-18], maxMm:[460,700,0], frontFacing:'+Z', hingeSide:'left'};
const b = {id:'B', minMm:[-18,0,60], maxMm:[0,700,460], frontFacing:'+X', hingeSide:'left'};
const drawer = front => ({...front, travelMm:350});

test('corner limiters clear the perpendicular pair and the adjacent fixed side', () => {
  const doors = [a,b];
  const [pair] = analyze({doors}).conflicts;
  assert.deepEqual(pair, {kind:'door-vs-door', firstDoorId:'A', secondDoorId:'B',
    angleADeg:0, angleBDeg:98, maxSafeSymmetricLimiterDeg:50});
  assert.equal(analyze({doors, doorLimiters:{A:50,B:50}}).ok, true);
  assert.equal(analyze({doors, doorLimiters:{A:51,B:51}}).ok, false);
  const fixed = {doors:[b], obstacles:[a]};
  const [hit] = analyze(fixed).conflicts;
  // 97 degrees is between samples and is already unsafe.
  assert.equal(hit.firstConflictAngleDeg, 98);
  assert.equal(hit.maxSafeDoorLimiterDeg, 96);
  assert.equal(analyze({...fixed, doorLimiters:{B:96}}).ok, true);
  assert.equal(analyze({...fixed, doorLimiters:{B:97}}).ok, false);
});

test('a corner handle can block a full stroke with its leaf still shut', () => {
  const drive = {doors:[a], drawers:[drawer(b)]};
  const [clash] = analyze(drive).conflicts;
  assert.equal(clash.firstConflictPullMm, 345);
  assert.equal(clash.maxSafeDoorLimiterDeg, 11);
  assert.equal(analyze({...drive, doorLimiters:{A:11}}).ok, true);
  const blocked = {...drive, doors:[{...a, handleProjectionMm:61}]};
  const [hit] = analyze(blocked).conflicts;
  assert.equal(hit.firstConflictAngleDeg, 0);
  assert.equal(hit.firstConflictPullMm, 65);
  assert.equal(hit.maxSafeDoorLimiterDeg, 0);
  assert.equal(analyze({...blocked, doorLimiters:{A:1}}).ok, false);
  assert.throws(() => analyze({...blocked, doorLimiters:{A:0}}), /invalid limiter/);
  const fixed = projection => analyze({drawers:[drawer(b)], obstacles:[{...a,handleProjectionMm:projection}]});
  assert.equal(fixed(60).ok, true);
  assert.equal(fixed(61).conflicts[0].firstConflictPullMm, 65);
});

test('perpendicular pulls intersect between grid points and carry their own sides', () => {
  const run = travelMm => analyze({drawers:[a,b].map(f=>({...f, travelMm})), travelStepMm:50});
  assert.equal(run(60).ok, true);
  assert.deepEqual(run(60.002).conflicts,
    [{kind:'drawer-vs-drawer', firstDrawerId:'A', secondDrawerId:'B'}]);
  const side = {id:'inner', minMm:[-320,710,80], maxMm:[-20,800,96]};
  const wall = {id:'opposite', minMm:[329,710,80], maxMm:[400,800,96]};
  const result = analyze({drawers:[{...drawer(b), additionalParts:[side]}], obstacles:[wall]});
  assert.deepEqual(result.conflicts,
    [{kind:'drawer-vs-obstacle', drawerId:'inner', obstacleId:'opposite', firstConflictPullMm:350}]);
  const stop = {id:'stop', minMm:[365,10,100], maxMm:[400,800,200]};
  assert.equal(analyze({drawers:[drawer(b)], obstacles:[stop]}).ok,true);
  const front = {...drawer(b), handleProjectionMm:16};
  assert.equal(analyze({drawers:[front], obstacles:[stop]}).conflicts[0].firstConflictPullMm,350);
});

function mirror(front, sx, sz) {
  const across = front.frontFacing === '+Z';
  const flip = (across ? sx : sz) < 0;
  const x = [front.minMm[0]*sx, front.maxMm[0]*sx];
  const z = [front.minMm[2]*sz, front.maxMm[2]*sz];
  return {...front,
    minMm:[Math.min(...x),front.minMm[1],Math.min(...z)],
    maxMm:[Math.max(...x),front.maxMm[1],Math.max(...z)],
    frontFacing:across ? (sz > 0 ? '+Z' : '-Z') : (sx > 0 ? '+X' : '-X'),
    hingeSide:flip ? (front.hingeSide === 'left' ? 'right' : 'left') : front.hingeSide,
    pivotOffsetMm:[front.pivotOffsetMm[0]*sx,front.pivotOffsetMm[1]*sz]};
}

test('property: corner conflicts and limiter replay survive both turns and both front signs', () => {
  property('four-way-corner', 24, ({int,pick}) => {
    const leaf = d => ({...d, hingeSide:pick(['left','right']),
      handleProjectionMm:int(0,35), pivotOffsetMm:[int(-5,5),int(-5,5)]});
    const A = leaf(a), B = leaf(b);
    const run = (left,right) => [
      analyze({doors:[left,right]}).conflicts,
      analyze({doors:[left], drawers:[drawer(right)]}).conflicts,
      analyze({doors:[right], drawers:[drawer(left)]}).conflicts,
      analyze({doors:[right], obstacles:[left]}).conflicts,
      analyze({drawers:[drawer(left),drawer(right)]}).conflicts
    ];
    const expected = run(A,B);
    for (const sx of [-1,1]) for (const sz of [-1,1]) {
      const left = mirror(A,sx,sz), right = mirror(B,sx,sz);
      const actual = run(left,right);
      assert.deepEqual(actual, expected);
      const lim = actual[0][0].maxSafeSymmetricLimiterDeg;
      assert.ok(lim > 0);
      assert.equal(analyze({doors:[left,right], doorLimiters:{A:lim,B:lim}}).ok,true);
      const high = {...right, minMm:[right.minMm[0],700,right.minMm[2]],
        maxMm:[right.maxMm[0],900,right.maxMm[2]]};
      assert.deepEqual(run(left,high), [[],[],[],[],[]]);
    }
  });
});

test('property: cardinal hinges and slides have the expected world coordinates', () => {
  property('cardinal-front-coordinates', 32, ({int,pick}) => {
    const projection = int(0,80), pull = int(1,350), t = 18 + projection;
    const side = pick(['left','right']);
    const hinge = side === 'left' ? 60 : 460;
    const opposite = hinge + (side === 'left' ? -t : t);
    for (const frontFacing of ['+X','-X','+Z','-Z']) {
      const alongX = frontFacing.endsWith('X');
      const sign = frontFacing.startsWith('+') ? 1 : -1;
      const toWorld = (w,d) => alongX ? [sign*d,w] : [w,sign*d];
      // Reflection of a point on the origin can produce JS -0.
      const bounds = points => [0,1].map(i=>[
        Math.round(Math.min(...points.map(p=>p[i])))+0, Math.round(Math.max(...points.map(p=>p[i])))+0]);
      const closed = bounds([toWorld(60,0),toWorld(460,-18)]);
      const item = {minMm:[closed[0][0],0,closed[1][0]],maxMm:[closed[0][1],700,closed[1][1]],
        frontFacing,hingeSide:side,handleProjectionMm:projection};
      assert.deepEqual(bounds(doorPolygonXZ(item,90)),bounds([toWorld(hinge,-18),toWorld(opposite,382)]));
      assert.deepEqual(bounds(drawerPolygonXZ(item,pull)),bounds([toWorld(60,pull-18),toWorld(460,pull+projection)]));
    }
  });
});

test('perpendicular mover declarations and fixed limiter work fail closed', () => {
  for (const bad of [null, 'Z', '+Y', [1,0,0]]) {
    assert.throws(()=>analyze({doors:[{...a, frontFacing:bad}]}), /frontFacing/);
    assert.throws(()=>analyze({drawers:[{...drawer(b), frontFacing:bad}]}), /frontFacing/);
  }
  for (const bad of [null, -1, NaN, Infinity]) {
    assert.throws(()=>analyze({doors:[{...a, handleProjectionMm:bad}]}), /handleProjection/);
  }
  assert.throws(()=>analyze({drawers:[{...drawer(a), additionalParts:[b]}]}), /frontFacing/);
  const doors = Array.from({length:10}, (_,i)=>({...b, id:'d'+i, maxAngleDeg:180}));
  const obstacles = Array.from({length:2600}, (_,i)=>({...a, id:'s'+i}));
  // The regular 13 samples fit. Reserving all 181 limiter probes for each
  // of 26,000 reachable static pairs exceeds the comparison limit.
  assert.throws(()=>analyze({doors, obstacles, stepDeg:15}), /SAT comparison budget/);
  // A clash at the closed pose short-circuits the adaptive search. This
  // must still be refused by the reservation before any comparisons run.
  const closed=obstacles.map(({id})=>({...b,id}));
  assert.throws(()=>analyze({doors,obstacles:closed,stepDeg:15}), /SAT comparison budget/);
});
