// Pure zero-dependency simultaneous swing, lift and drawer clash analyzer.
// Shared Cartesian mm frame, +Y up. Each front opens along its own signed X or Z.
// Side hinges support a measured four-bar linkage or an explicitly
// provisional catalogue edge envelope. Legacy pivots stay unchanged.

const OVERLAP_EPS = 0.001;
export const OPENING_STEP_LIMITS = Object.freeze({ min: 0.001, maxDeg: 15, maxMm: 50 });
const MAX_SAMPLES = 50000;
const MAX_PAIRS = 100000;
const MAX_COMPARISONS = 5000000;

function check(ok, message) {
  if (!ok) throw new Error('Opening kinematics: ' + message);
}

function triple(v) {
  return Array.isArray(v) && v.length === 3 && [0, 1, 2].every(i => Number.isFinite(v[i]));
}

function validateBox(item, label) {
  check(item && typeof item.id === 'string' && item.id.trim().length > 0, `invalid ${label} id`);
  check(triple(item.minMm) && triple(item.maxMm) &&
    [0, 1, 2].every(i => item.maxMm[i] > item.minMm[i]), `invalid ${label} bounds: ${item.id}`);
}

function yOverlaps(a, b) {
  return Math.min(a.maxMm[1], b.maxMm[1]) - Math.max(a.minMm[1], b.minMm[1]) > OVERLAP_EPS;
}

export function resolveDoorAngleDeg(d, doorLimiters = {}) {
  const maxAngleDeg = d.maxAngleDeg === undefined ? 110 : d.maxAngleDeg;
  check(Number.isFinite(maxAngleDeg) && maxAngleDeg >= 1 && maxAngleDeg <= 180, `invalid maxAngleDeg on ${d.id}`);
  const local = d.limiterAngleDeg ?? null;
  const configured = Object.hasOwn(doorLimiters, d.id);
  const limiter = configured ? doorLimiters[d.id] : local;
  if (!configured && local === null) return maxAngleDeg;
  check(Number.isFinite(limiter) && limiter >= 1 && limiter <= maxAngleDeg, `invalid limiterAngleDeg on ${d.id}`);
  check(local === null || local === limiter, `conflicting doorLimiters on ${d.id}`);
  return limiter;
}

// The original -Z frame remains the default. A projection reserves the whole
// front face, including the pull. The projection follows the same motion as
// its owner, so no moving handle is also counted as a fixed obstacle.
export function movingEnvelope(item, facing = '-Z') {
  check(['-Z', '+Z', '-X', '+X'].includes(facing), `invalid frontFacing on ${item.id}`);
  const axis = facing[1] === 'X' ? 0 : 2;
  const sign = facing[0] === '+' ? 1 : -1;
  const {handleProjectionMm: projection = 0} = item;
  check(Number.isFinite(projection) && projection >= 0, `invalid handleProjectionMm on ${item.id}`);
  const minMm = [...item.minMm], maxMm = [...item.maxMm];
  if (projection) {
    const front = sign > 0 ? maxMm : minMm;
    const extended = front[axis] + sign * projection;
    check(Number.isFinite(extended) && extended !== front[axis], `invalid projected bounds on ${item.id}`);
    front[axis] = extended;
  }
  return {minMm, maxMm, axis, sign, dx: axis === 0 ? sign : 0, dz: axis === 2 ? sign : 0};
}

// Factory settings, R1. CLIP top 110° planning table, standard application,
// and Sensys 8645(i)/8675 110° minimum reveal per door. No interpolation.
const hingeGapTables={
  'clip-110':{tb:[3,4,5,6,7],rows:{
    16:[.5,.5,.5,.5,.5],18:[.8,.8,.8,.8,.8],19:[1,1,.9,.9,.9],
    20:[1.2,1.2,1.2,1.2,1.1],21:[1.5,1.4,1.4,1.3,1.3],22:[1.8,1.7,1.7,1.6,1.6]}},
  'sensys-110':{tb:[3,4,4.5,5,6,7],rows:{
    16:[.3,.3,.3,.3,.3,.3],17:[.4,.4,.4,.4,.4,.4],18:[.6,.6,.6,.6,.6,.5],
    19:[.8,.8,.8,.8,.7,.7],20:[1.1,1,1,1,1,.9],21:[1.4,1.3,1.3,1.3,1.2,1.2],
    22:[2.2,1.8,1.7,1.6,1.6,1.5]}}
};

function hingeMotion(door,axis,sign,left) {
  const h=door.hingeKinematics;
  check(h && typeof h==='object' && !Array.isArray(h) &&
    Object.keys(h).every(k=>['identity','table','tbMm','edgeRadiusMm','linkage'].includes(k)) &&
    (h.identity===undefined || h.identity===door.id) && door.pivotOffsetMm===undefined &&
    typeof h.table==='string' && Object.hasOwn(hingeGapTables,h.table) &&
    Number.isFinite(h.tbMm) && h.tbMm>0 && Number.isFinite(h.edgeRadiusMm) && h.edgeRadiusMm>=0,
    'invalid hingeKinematics on '+door.id);
  const thicknessMm=Math.round(1e9*(door.maxMm[axis]-door.minMm[axis]))/1e9;
  const {tb,rows}=hingeGapTables[h.table];
  const minGapMm=h.edgeRadiusMm===1 ? rows[thicknessMm]?.[tb.indexOf(h.tbMm)]??null : null;
  const spec={table:h.table,tbMm:h.tbMm,edgeRadiusMm:h.edgeRadiusMm,thicknessMm,minGapMm,
    trajectory:h.linkage!==undefined?'four-bar':minGapMm===null?'pivot':'catalog-envelope',unverified:true};
  if (h.linkage===undefined) {
    if (minGapMm===null) return {spec};
    // The F chart does not identify pin locations. Rotate about the
    // outer front edge and reserve F laterally at 90 degrees, keeping
    // the front outside the closed face. The pull follows the leaf.
    const shift=deg=>{
      const width=(left?-1:1)*minGapMm*Math.sin(deg*Math.PI/180);
      return axis===2?[width,0]:[0,width];
    };
    return {spec,shift,speed:()=>minGapMm,reach:minGapMm};
  }

  // Two rigid links from fixed pivots to pins on the moving cup. In
  // closed door coordinates u points towards the handle, v out of the
  // cabinet, origin at the hinged REAR edge. At angle a, the unknown
  // translation T lies on two circles |T - (fixed - R(a) pin)| = length.
  const l=h.linkage;
  const pair=v=>Array.isArray(v) && v.length===2 && [0,1].every(i=>
    Array.isArray(v[i]) && v[i].length===2 && [0,1].every(j=>Number.isFinite(v[i][j]) && Math.abs(v[i][j])<=500));
  check(l && Object.keys(l).length===2 && pair(l.fixedMm) && pair(l.doorMm),'invalid four-bar pivots');
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
  const norm=a=>Math.hypot(...a);
  const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
  const [a,b]=l.fixedMm,[c,d]=l.doorMm,ground=sub(b,a),cup=sub(d,c);
  const r=norm(sub(a,c)),s=norm(sub(b,d));
  const branch=Math.sign(cross(sub(a,c),sub(b,d)));
  check(branch && norm(ground)>0 && norm(cup)>0 && r>0 && s>0,'singular four-bar linkage');
  function shift(deg) {
    if (!deg) return [0,0];
    const theta=deg*Math.PI/180,co=Math.cos(theta),si=Math.sin(theta);
    const centre=([x,y],[u,v])=>[x-u*co+v*si,y-u*si-v*co];
    const first=centre(a,c),delta=sub(centre(b,d),first),D=norm(delta);
    const foot=(D*D+r*r-s*s)/(2*D),height=branch*Math.sqrt(r*r-foot*foot);
    const u=first[0]+(foot*delta[0]-height*delta[1])/D;
    const v=first[1]+(foot*delta[1]+height*delta[0])/D;
    check(Number.isFinite(u) && Number.isFinite(v),'unreachable four-bar pose');
    const w=left?u:-u;
    return axis===2?[w,sign*v]:[sign*v,w];
  }
  // Certify a continuous branch over the whole requested sweep. The
  // squared centre distance is A+B cos(a)+C sin(a). Differentiating both
  // circle constraints bounds |T'| by (|c|+|d|)/|sin(link angle)|.
  function speed(stop) {
    const x=ground[0]*cup[0]+ground[1]*cup[1],y=cross(cup,ground);
    const end=stop*Math.PI/180,ext=Math.atan2(y,x);
    const angles=[0,end,...[ext,ext+Math.PI].filter(v=>v>0 && v<end)];
    const cosMax=Math.max(...angles.map(t=>{
      const D2=norm(ground)**2+norm(cup)**2-2*(x*Math.cos(t)+y*Math.sin(t));
      return Math.abs((r*r+s*s-D2)/(2*r*s));
    }));
    check(cosMax<1-1e-10,'singular or unreachable four-bar sweep');
    return (norm(c)+norm(d))/Math.sqrt(1-cosMax**2);
  }
  return {spec,shift,speed,reach:2*(r+norm(c))};
}

// Hinge side is relative to increasing world width (X on Z fronts, Z on X
// fronts). Legacy offsets are world [dX,dZ] from the rear edge. An explicit
// animation edge belongs to the leaf itself, excluding any projecting pull.
function doorMotion(door) {
  const envelope = movingEnvelope(door, door.frontFacing);
  const {minMm, maxMm, axis, sign} = envelope;
  check(door.pivotEdge===undefined || (['front','rear'].includes(door.pivotEdge) &&
    ['left','right'].includes(door.hingeSide) && door.pivotOffsetMm===undefined),
    'invalid pivotEdge on '+door.id);
  check(door.hingeKinematics===undefined || ['left','right'].includes(door.hingeSide),'side hinge required');
  if (door.hingeSide === 'bottom') {
    check(Number.isFinite(door.pivotYMm) && Number.isFinite(door.pivotDepthMm) &&
      door.pivotOffsetMm === undefined, 'missing lower pivot on '+door.id);
    return {...envelope,lift:true,front:door.pivotDepthMm,pivotY:door.pivotYMm,s:sign,
      dishwasher:door.dishwasher===true};
  }
  if (door.hingeSide === 'top') {
    check(door.pivotOffsetMm === undefined, 'horizontal pivotOffsetMm is invalid for a lift');
    // The fixed axis runs along the top OUTER physical edge. The pull
    // projects beyond that edge, but must never displace the pivot.
    const front = (sign > 0 ? door.maxMm : door.minMm)[axis];
    return {...envelope, lift:true, front, s:-sign};
  }
  const left = door.hingeSide === 'left';
  check(left || door.hingeSide === 'right', `invalid hingeSide on ${door.id}`);
  const offset = door.pivotOffsetMm === undefined ? [0, 0] : door.pivotOffsetMm;
  check(Array.isArray(offset) && offset.length === 2 &&
    Number.isFinite(offset[0]) && Number.isFinite(offset[1]), `invalid pivotOffsetMm on ${door.id}`);
  const widthEnd = (left ? minMm : maxMm)[2 - axis];
  const hinge=door.hingeKinematics===undefined?undefined:hingeMotion(door,axis,sign,left);
  // Measured linkages and catalogue envelopes have their own reference
  // edges. Only a simple pivot follows the rigid animation exactly.
  const trajectory=hinge?.spec.trajectory??'pivot';
  const face=trajectory==='pivot' && door.pivotEdge==='front';
  const advance=hinge?.spec.trajectory==='catalog-envelope'?hinge.spec.thicknessMm:0;
  const depth=face ? (sign>0 ? door.maxMm : door.minMm)[axis] :
    (sign>0 ? minMm : maxMm)[axis]+sign*advance;
  const px = (axis === 0 ? depth : widthEnd) + offset[0];
  const pz = (axis === 2 ? depth : widthEnd) + offset[1];
  const s = (left ? 1 : -1) * (axis === 0 ? sign : -sign);
  return {...envelope, px, pz, s,hinge,left,trajectory,
    pivotEdge:face || trajectory==='catalog-envelope'?'front':'rear'};
}

function swing(door, angleDeg) {
  const [x0, , z0] = door.minMm;
  const [x1, , z1] = door.maxMm;
  const {px, pz, s} = door;
  const rad = angleDeg * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const [tx,tz]=door.hinge?.shift?.(angleDeg)??[0,0];
  const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  return corners.map(([x, z]) => {
    const dx = x - px;
    const dz = z - pz;
    return [
      px + dx * cos + s * dz * sin + tx,
      pz - s * dx * sin + dz * cos + tz
    ];
  });
}

export function doorPolygonXZ(door, angleDeg) {
  check(Number.isFinite(angleDeg) && angleDeg >= 0 && angleDeg <= 180, 'invalid door angle');
  const motion = doorMotion(door);
  check(!motion.hinge || angleDeg<=110,'hingeKinematics maximum 110 degrees');
  motion.hinge?.speed?.(angleDeg);
  if (!motion.lift) return swing(motion, angleDeg);
  const {minMm:[x0,,z0],maxMm:[x1,,z1]} = arcBounds(arc(motion, angleDeg, angleDeg));
  return [[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
}

export function drawerPolygonXZ(drawer, pullMm) {
  check(Number.isFinite(pullMm) && pullMm >= 0, 'invalid drawer pull');
  const {minMm, maxMm, dx, dz} = movingEnvelope(drawer, drawer.frontFacing);
  const x0 = minMm[0] + dx * pullMm, x1 = maxMm[0] + dx * pullMm;
  const z0 = minMm[2] + dz * pullMm, z1 = maxMm[2] + dz * pullMm;
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
}

// A disk centred on the actual pivot encloses all four arcs, including
// off-grid limiter endpoints. Round outwards, independently of contact EPS.
function doorSweepBounds(d) {
  const {px:x, pz:z} = d;
  const radius = Math.hypot(Math.max(Math.abs(x - d.minMm[0]), Math.abs(x - d.maxMm[0])),
    Math.max(Math.abs(z - d.minMm[2]), Math.abs(z - d.maxMm[2])));
  check(Number.isFinite(radius), 'invalid door sweep');
  const r = radius + (d.hinge?.reach??0) + 16 * Number.EPSILON * Math.max(1, Math.abs(x), Math.abs(z), radius);
  return { x0: x - r, x1: x + r, z0: z - r, z1: z + r };
}

function boxSweepBounds(box, travel = 0) {
  const x = travel && box.dx * travel, z = travel && box.dz * travel;
  return { x0: box.minMm[0] + Math.min(0,x), x1: box.maxMm[0] + Math.max(0,x),
    z0: box.minMm[2] + Math.min(0,z), z1: box.maxMm[2] + Math.max(0,z) };
}

function xzOverlaps(a, b) {
  return a.x0 <= b.x1 && a.x1 >= b.x0 && a.z0 <= b.z1 && a.z1 >= b.z0;
}

function reachable(a, b) {
  return yOverlaps(a, b) && xzOverlaps(a.sweep, b.sweep);
}

// Strict 2D convex polygon intersection via Separating Axis Theorem (SAT).
export function polygonsOverlapStrictly(polyA, polyB, eps = OVERLAP_EPS) {
  for (const poly of [polyA, polyB]) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const nx = -(b[1] - a[1]);
      const nz = b[0] - a[0];
      const len = Math.hypot(nx, nz);
      if (len === 0) continue;
      const ux = nx / len;
      const uz = nz / len;
      let minA = Infinity, maxA = -Infinity;
      for (const p of polyA) {
        const proj = p[0] * ux + p[1] * uz;
        if (proj < minA) minA = proj;
        if (proj > maxA) maxA = proj;
      }
      let minB = Infinity, maxB = -Infinity;
      for (const p of polyB) {
        const proj = p[0] * ux + p[1] * uz;
        if (proj < minB) minB = proj;
        if (proj > maxB) maxB = proj;
      }
      if (Math.min(maxA, maxB) - Math.max(minA, minB) <= eps) return false;
    }
  }
  return true;
}

// Precompute each OBB's two axes using the original transformed vertices.
// Keep a rounded opposite edge too if its normal is not exactly redundant:
// at the strict threshold even one ulp can change a limiter recommendation.
function doorObb(door, angle) {
  const vertices = swing(door, angle);
  const [[ax, az], [bx, bz], [cx, cz], [dx, dz]] = vertices;
  const axes = [];
  for (let i = 0; i < 4; i++) {
    const a = vertices[i], b = vertices[(i + 1) % 4];
    const nx = a[1] - b[1], nz = b[0] - a[0];
    const len = Math.hypot(nx, nz);
    check(Number.isFinite(len) && len > 0, 'invalid projected door edge');
    const x = nx / len, z = nz / len;
    if (i >= 2 && x === -axes[i - 2].x && z === -axes[i - 2].z) continue;
    const p = ax*x + az*z, q = bx*x + bz*z, r = cx*x + cz*z, s = dx*x + dz*z;
    axes.push({ x, z, min: Math.min(p, q, r, s), max: Math.max(p, q, r, s) });
  }
  return { ax, az, bx, bz, cx, cz, dx, dz, axes,
    x0: Math.min(ax, bx, cx, dx), x1: Math.max(ax, bx, cx, dx),
    z0: Math.min(az, bz, cz, dz), z1: Math.max(az, bz, cz, dz) };
}

function overlapsAxes(axes, b) {
  for (const {x, z, min, max} of axes) {
    const p = b.ax*x + b.az*z, q = b.bx*x + b.bz*z;
    const r = b.cx*x + b.cz*z, s = b.dx*x + b.dz*z;
    if (Math.min(max, Math.max(p, q, r, s)) - Math.max(min, Math.min(p, q, r, s)) <= OVERLAP_EPS) return false;
  }
  return true;
}

function obbOverlap(a, b) {
  return xzOverlaps(a, b) && overlapsAxes(a.axes, b) && overlapsAxes(b.axes, a);
}

function overlapsBox(a, b, pull = 0) {
  const u = pull && b.dx * pull, v = pull && b.dz * pull;
  const x0 = b.minMm[0] + u, x1 = b.maxMm[0] + u, z0 = b.minMm[2] + v, z1 = b.maxMm[2] + v;
  if (Math.min(a.x1, x1) - Math.max(a.x0, x0) <= OVERLAP_EPS ||
      Math.min(a.z1, z1) - Math.max(a.z0, z0) <= OVERLAP_EPS) return false;
  for (const {x, z, min, max} of a.axes) {
    const lo = (x < 0 ? x1 : x0)*x + (z < 0 ? z1 : z0)*z;
    const hi = (x < 0 ? x0 : x1)*x + (z < 0 ? z0 : z1)*z;
    if (Math.min(max, hi) - Math.max(min, lo) <= OVERLAP_EPS) return false;
  }
  return true;
}

function wholeAt(door, deg) {
  return door.whole[deg] ??= doorObb(door, deg);
}

// Always include closed and the exact requested endpoint. Indexing the grid
// avoids both cumulative drift and rounding a fractional limiter to a grid point.
function sampleCount(max, step) {
  return Math.max(1, Math.ceil(max / step)) + 1;
}

function sampleAt(i, count, max, step) {
  return i === count - 1 ? max : Math.min(i * step, max);
}

function firstDoorPull(poly, dr, step) {
  if (!xzOverlaps(poly, dr.sweep)) return null;
  for (let i = 0; i < dr.count; i++) {
    const pull = sampleAt(i, dr.count, dr.travelMm, step);
    if (overlapsBox(poly, dr, pull)) return pull;
  }
  return null;
}

function firstObstaclePull(dr, o, step) {
  const axis = dr.axis, width = 2 - axis;
  if (Math.min(dr.maxMm[width], o.maxMm[width]) - Math.max(dr.minMm[width], o.minMm[width]) <= OVERLAP_EPS) return null;
  // Project both signed world intervals into the negative pull direction.
  const lo = dr.sign < 0 ? dr.minMm[axis] : -dr.maxMm[axis];
  const hi = dr.sign < 0 ? dr.maxMm[axis] : -dr.minMm[axis];
  const begin = dr.sign < 0 ? o.minMm[axis] : -o.maxMm[axis];
  const end = dr.sign < 0 ? o.maxMm[axis] : -o.minMm[axis];
  // The leading face enters at pull > lo - end + EPS. Check both sides
  // of that grid boundary and the clamped final sample with the original
  // subtraction order. For numerical edge cases the reserved grid remains
  // available (a translated depth within rounding error of EPS can flicker).
  const roundoff = 16 * Number.EPSILON * Math.max(Math.abs(lo), Math.abs(hi), Math.abs(end), dr.travelMm, 1);
  const uncertain = roundoff >= step || Math.abs(hi - lo - OVERLAP_EPS) <= roundoff;
  const index = Math.min(dr.count - 1, Math.max(0, Math.floor((lo - end + OVERLAP_EPS) / step)));
  const last = uncertain ? dr.count - 1 : Math.min(dr.count - 1, index + 2);
  for (let i = uncertain ? 0 : Math.max(0, index - 1); i <= last; i++) {
    const pull = sampleAt(i, dr.count, dr.travelMm, step);
    if (Math.min(hi - pull, end) - Math.max(lo - pull, begin) > OVERLAP_EPS) return pull;
  }
  return null;
}

// A lift changes Y, so a test of the closed heights followed by XZ SAT
// cannot decide its contacts. Bound each *continuous* arc by projecting
// all corners onto separating axes. In the rotating plane (i,j) a corner
// relative to the pivot maps to (u cos + s v sin, v cos - s u sin).
const WORLD_AXES = [[1,0,0],[0,1,0],[0,0,1]];
const ARC_RESOLUTION_DEG = 0.001;

export function doorBlocksService(door,angleDeg,service) {
  check(Number.isFinite(angleDeg) && angleDeg>0 && angleDeg<=180,'invalid service angle');
  const motion=doorMotion(door);
  check(!motion.hinge || angleDeg<=110,'hingeKinematics maximum 110 degrees');
  motion.hinge?.speed?.(angleDeg);
  return possibleContact(arc(motion,angleDeg,angleDeg),service,()=>{});
}

function arc(door, lo, hi) {
  const i = door.lift ? door.axis : 0, j = door.lift ? 1 : 2;
  const p = door.lift ? door.front : door.px, q = door.lift ? (door.pivotY ?? door.maxMm[1]) : door.pz;
  const a = lo * Math.PI/180, b = hi * Math.PI/180;
  const t=door.hinge?.shift?.((lo+hi)/2);
  const allowance=t && hi>lo ? (door.speed??door.hinge.speed(hi))*(b-a)/2 : 0;
  return {door, i, j, k:3-i-j, p, q, lo, hi,t,allowance,
    ca:Math.cos(a), sa:Math.sin(a), cb:Math.cos(b), sb:Math.sin(b)};
}

function projection(span, n) {
  if (!span.door) {
    let low = 0, high = 0;
    for (let k = 0; k < 3; k++) {
      low += n[k] * (n[k] < 0 ? span.maxMm : span.minMm)[k];
      high += n[k] * (n[k] < 0 ? span.minMm : span.maxMm)[k];
    }
    return [low, high];
  }
  const {door:{minMm, maxMm, s}, i,j,k,p,q,ca,sa,cb,sb} = span;
  // A gravity-hung load keeps its world orientation. Project the fixed
  // box plus the displacement of the lever tip, never a rotating hem.
  const radius=span.door.translateRadius;
  const pivot = radius ? -radius*n[j] : p*n[i] + q*n[j];
  const us=radius?[0]:[minMm[i]-p, maxMm[i]-p];
  const vs=radius?[radius]:[minMm[j]-q, maxMm[j]-q];
  let low = Infinity, high = -Infinity;
  for (const u of us) for (const v of vs) {
    const x = u*n[i] + v*n[j], y = s*(v*n[i] - u*n[j]);
    const start = x*ca + y*sa, end = x*cb + y*sb;
    low = Math.min(low, start, end);
    high = Math.max(high, start, end);
    // On at most half a turn, a derivative sign change identifies the
    // only interior extremum of x cos + y sin, even between grid points.
    const before = y*ca - x*sa, after = y*cb - x*sb;
    if (before > 0 && after < 0) high = Math.max(high, Math.hypot(x,y));
    if (before < 0 && after > 0) low = Math.min(low, -Math.hypot(x,y));
  }
  if (radius) {
    const [a,b]=projection({minMm,maxMm},n);
    return [a+pivot+low,b+pivot+high];
  }
  const centre=span.t ? pivot+n[0]*span.t[0]+n[2]*span.t[1] : pivot;
  const error=span.allowance?span.allowance*Math.hypot(n[0],n[2]):0;
  return [centre + low + n[k]*(n[k] < 0 ? maxMm : minMm)[k]-error,
    centre + high + n[k]*(n[k] < 0 ? minMm : maxMm)[k]+error];
}

function arcBounds(span) {
  const ranges = WORLD_AXES.map(n => projection(span,n));
  check(ranges.every(([a,b]) => Number.isFinite(a) && Number.isFinite(b)), 'invalid arc bounds');
  return {minMm:ranges.map(r => r[0]), maxMm:ranges.map(r => r[1])};
}

function planeAxes(span) {
  const {i,j,door,lo,hi} = span;
  if (door.translateRadius) return [WORLD_AXES[i],WORLD_AXES[j]];
  const angle = (lo + hi) * Math.PI/360;
  const cos = Math.cos(angle), sin = door.s * Math.sin(angle);
  const a = [0,0,0], b = [0,0,0];
  a[i] = b[j] = cos;
  a[j] = -sin;
  b[i] = sin;
  return [a,b];
}

// Every separating projection certifies the entire interval. Otherwise
// split the wider angle first. Ambiguity at the resolution limit blocks
// clearance, never silently admits a contact between two samples.
function possibleContact(a, b, reserve) {
  reserve(1);
  function separated(n) {
    const [al,ah] = projection(a,n), [bl,bh] = projection(b,n);
    return Math.min(ah,bh) - Math.max(al,bl) <= OVERLAP_EPS;
  }
  if (WORLD_AXES.some(separated)) return false;
  const axes = planeAxes(a);
  if (axes.some(separated)) return false;
  if (b.door) {
    const other = planeAxes(b);
    if (other.some(separated)) return false;
    if (a.k !== b.k) for (const u of axes) for (const v of other) {
      const normal = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
      const len = Math.hypot(...normal);
      if (len > 0 && separated(normal.map(x => x/len))) return false;
    }
  }
  const da = a.hi - a.lo, db = b.door ? b.hi - b.lo : 0;
  if (Math.max(da,db) <= ARC_RESOLUTION_DEG) return true;
  const [split, fixed] = da >= db ? [a,b] : [b,a];
  const mid = (split.lo + split.hi) / 2;
  return possibleContact(arc(split.door, split.lo, mid), fixed, reserve) ||
    possibleContact(arc(split.door, mid, split.hi), fixed, reserve);
}

// Each probe covers the entire prefix, not just the requested endpoint.
// Keep an independently cleared whole-degree setting even for a transient
// collision that disappears before the next degree.
function firstBlocked(stop, blocked) {
  if (!blocked(stop)) return null;
  if (blocked(0)) return {first:0, limit:0};
  let low = 0, high = stop;
  while (Math.ceil(high) - low > 1) {
    const mid = Math.floor((low + Math.ceil(high))/2);
    if (blocked(mid)) high = mid;
    else low = mid;
  }
  const limit = low;
  while (high - low > 0.001) {
    const mid = (low + high)/2;
    if (blocked(mid)) high = mid;
    else low = mid;
  }
  return {first:high, limit};
}

// A finite reveal stops on a signed world Z plane. Intersect the actual
// swept rectangle (bounded by world and moving axes over each subarc)
// with the depth stop and the relevant height band. A whole-box test at
// the jamb would confuse the far end of an open door with its near edge.
function clippedCorners(span,stop,from=-Infinity,to=Infinity) {
  const {minMm:lo,maxMm:hi}=span.door?arcBounds(span):
    {minMm:[...span.minMm],maxMm:[...span.maxMm]};
  if (stop.sign>0) hi[2]=Math.min(hi[2],stop.zMm);
  else lo[2]=Math.max(lo[2],-stop.zMm);
  if (hi[2]-lo[2]<=OVERLAP_EPS) return [];
  lo[1]=Math.max(lo[1],from);
  hi[1]=Math.min(hi[1],to);
  if (hi[1]<lo[1]) return [];
  const {i=0,j=2,k=1}=span;
  const point=(u,v)=>{const a=[...lo]; a[i]=u; a[j]=v; return a;};
  let poly=[point(lo[i],lo[j]),point(hi[i],lo[j]),point(hi[i],hi[j]),point(lo[i],hi[j])];
  if (span.door) for (const n of planeAxes(span)) {
    const limits=projection(span,n);
    for (const s of [1,-1]) {
      const gap=p=>s*(n[i]*p[i]+n[j]*p[j]-limits[s>0?0:1]);
      const result=[];
      for (let b=0;b<poly.length;b++) {
        const p=poly[b],q=poly[(b+1)%poly.length],a=gap(p),c=gap(q);
        if (a>=0) result.push(p);
        if ((a>=0)!==(c>=0)) result.push(p.map((v,m)=>v+(q[m]-v)*a/(a-c)));
      }
      poly=result;
    }
  }
  return poly.flatMap(p=>[p,p.map((v,m)=>m===k?hi[m]:v)]);
}

function reachesReveal(span,reveal,reserve) {
  reserve(1);
  const points=clippedCorners(span,reveal.stop);
  const s=reveal.id==='wall/top'?1:-1;
  if (!points.some(p=>s*(p[1]-reveal.yMm)>OVERLAP_EPS)) return false;
  if (!span.door || span.hi-span.lo<=ARC_RESOLUTION_DEG) return true;
  const mid=(span.lo+span.hi)/2;
  return reachesReveal(arc(span.door,span.lo,mid),reveal,reserve) ||
    reachesReveal(arc(span.door,mid,span.hi),reveal,reserve);
}

function outsideSurvey(span,walls,reserve) {
  if (!walls.length) return false;
  const {rows}=walls[0];
  const [lo,hi]=projection(span,WORLD_AXES[1]);
  const top=rows[rows.length-1].y;
  if (lo>=rows[0].y-1e-7 && hi<=top+1e-7) return false;
  return walls.some(({stop})=>!stop ||
    reachesReveal(span,{id:'wall/top',stop,yMm:top},reserve) ||
    reachesReveal(span,{id:'wall/bottom',stop,yMm:rows[0].y},reserve));
}

// A measured wall is a half-space per height interval. In the room,
// normal·point >= limit(Y). For slides and side hinges the Y range is
// constant and independent of XZ, so projecting the sweep is exact.
function wallContact(span,{normal,rows,stop},reserve) {
  const [low,high]=projection(span,WORLD_AXES[1]);
  const nearest=projection(span,normal)[0];
  reserve(rows.length);
  for (let j=1;j<rows.length;j++) {
    const a=rows[j-1],b=rows[j];
    const from=Math.max(low,a.y),to=Math.min(high,b.y);
    if (to<from) continue;
    const gradient=(b.limit-a.limit)/(b.y-a.y);
    const edge=y=>a.limit+(y-a.y)*gradient-OVERLAP_EPS;
    if (nearest>=Math.max(edge(from),edge(to))) continue;
    if (stop) {
      if (!clippedCorners(span,stop,from,to).some(([x,y,z])=>normal[0]*x+normal[2]*z<edge(y))) continue;
    } else if (!span.door?.lift && !span.door?.hinge?.shift) return true;
    if (!span.door) return true;
    // The lift's height changes with depth. Separate against the sloping
    // wall itself and both rotating edges, clipping each to this Y band.
    const direction=[normal[0],-gradient,normal[2]];
    if (projection(span,direction)[0]>=edge(a.y)-gradient*a.y) continue;
    const {i,k,door}=span;
    const fixed=normal[k]*(normal[k]<0?door.maxMm:door.minMm)[k];
    if (door.lift && planeAxes(span).some(axis=>{
      if (!axis[i]) return false;
      const ratio=normal[i]/axis[i];
      const bound=projection(span,axis)[ratio<0?1:0];
      const outside=y=>fixed+ratio*(bound-y*axis[1])>=edge(y);
      return outside(from) && outside(to);
    })) continue;
    if (span.hi-span.lo<=ARC_RESOLUTION_DEG) return true;
    const mid=(span.lo+span.hi)/2;
    const wall={normal,rows,stop};
    return wallContact(arc(door,span.lo,mid),wall,reserve) ||
      wallContact(arc(door,mid,span.hi),wall,reserve);
  }
  return false;
}

function checkSideWalls(walls,doors,drawers,budget,conflicts,step,reveals) {
  if (!walls.length) return;
  for (const d of doors) {
    if (outsideSurvey(arc(d,0,d.effectiveMaxDeg),walls,budget.reserve)) {
      conflicts.push({kind:'door-vs-obstacle',doorId:d.id,obstacleId:'wall/sections'});
    }
    for (const reveal of reveals) {
      budget.fixedPair();
      const hit=firstBlocked(d.effectiveMaxDeg,deg=>reachesReveal(arc(d,0,deg),reveal,budget.reserve));
      if (hit) conflicts.push({kind:'door-vs-obstacle',doorId:d.id,obstacleId:reveal.id,
        firstConflictAngleDeg:hit.first,maxSafeDoorLimiterDeg:hit.limit});
    }
    for (const wall of walls) {
      budget.fixedPair();
      const hit=firstBlocked(d.effectiveMaxDeg,deg=>wallContact(arc(d,0,deg),wall,budget.reserve));
      if (!hit) continue;
      const witness=d.samples?.find(s=>wallContact(arc(d,s.value,s.value),wall,budget.reserve));
      conflicts.push({kind:'door-vs-obstacle',doorId:d.id,obstacleId:wall.id,
        firstConflictAngleDeg:witness?.value??hit.first,
        ...(d.lift || d.limitAgainstFixed?{maxSafeDoorLimiterDeg:hit.limit}:{})});
    }
  }
  for (const dr of drawers) {
    const {x0,x1,z0,z1}=boxSweepBounds(dr,dr.travelMm);
    if (outsideSurvey({minMm:[x0,dr.minMm[1],z0],maxMm:[x1,dr.maxMm[1],z1]},walls,budget.reserve)) {
      conflicts.push({kind:'drawer-vs-obstacle',drawerId:dr.id,obstacleId:'wall/sections',firstConflictPullMm:0});
    }
    for (const wall of [...walls,...reveals]) {
      budget.fixedPair();
      // Linear travel reaches its worst wall projection at one endpoint.
      const blocked=pull=>{
        const {x0,x1,z0,z1}=boxSweepBounds(dr,pull);
        const box={minMm:[x0,dr.minMm[1],z0],maxMm:[x1,dr.maxMm[1],z1]};
        return wall.rows?wallContact(box,wall,budget.reserve):reachesReveal(box,wall,budget.reserve);
      };
      if (!blocked(dr.travelMm)) continue;
      let lo=0,hi=dr.count-1;
      while (lo<hi) {
        const mid=Math.floor((lo+hi)/2);
        if (blocked(sampleAt(mid,dr.count,dr.travelMm,step))) hi=mid;
        else lo=mid+1;
      }
      conflicts.push({kind:'drawer-vs-obstacle',drawerId:dr.id,obstacleId:wall.id,
        firstConflictPullMm:sampleAt(lo,dr.count,dr.travelMm,step)});
    }
  }
}

function checkLifts(doors, drawers, obstacles, ceiling, budget, independent, simultaneous) {
  const sweeps = [];
  for (const lift of doors.filter(d => d.lift)) {
    const stop = lift.effectiveMaxDeg;
    const bounds = arcBounds(arc(lift,0,stop));
    const report = {doorId:lift.id, ...bounds,
      ...(lift.pivotY===undefined?{}:{hingeSide:'bottom',dishwasher:lift.dishwasher})};
    sweeps.push(report);
    if (ceiling !== undefined) {
      report.ceilingClearanceMm = ceiling - bounds.maxMm[1];
      check(Number.isFinite(report.ceilingClearanceMm), 'invalid ceiling clearance');
      const hit = firstBlocked(stop, deg => projection(arc(lift,0,deg), WORLD_AXES[1])[1] - ceiling > OVERLAP_EPS);
      if (hit) independent.push({kind:'door-vs-ceiling', doorId:lift.id,
        firstConflictAngleDeg:hit.first, maxSafeDoorLimiterDeg:hit.limit});
    }
    const hits = (deg,target) => possibleContact(arc(lift,0,deg), target, budget.reserve);
    for (const o of obstacles) {
      if (!yOverlaps(bounds,o) || !xzOverlaps(boxSweepBounds(bounds), o.sweep)) continue;
      budget.fixedPair();
      const hit = firstBlocked(stop, deg => hits(deg,o));
      if (hit) independent.push({kind:'door-vs-obstacle',doorId:lift.id,obstacleId:o.id,
        firstConflictAngleDeg:hit.first, maxSafeDoorLimiterDeg:hit.limit});
    }
    for (const other of doors) {
      if (other.lift && other.index <= lift.index) continue;
      const end = other.effectiveMaxDeg;
      const pair = (a,b) => hits(a,arc(other,0,b));
      const hit = firstBlocked(stop, deg => pair(deg,end));
      if (!hit) continue;
      const angle = firstBlocked(end, deg => pair(hit.first,deg)).first;
      const cap = Math.floor(Math.min(stop,end));
      const common = firstBlocked(cap, deg => pair(deg,deg));
      const [firstDoorId,secondDoorId,angleADeg,angleBDeg] = lift.index < other.index
        ? [lift.id,other.id,hit.first,angle] : [other.id,lift.id,angle,hit.first];
      simultaneous.push({kind:'door-vs-door',firstDoorId,secondDoorId,angleADeg,angleBDeg,
        liftDoorId:lift.id,maxSafeDoorLimiterDeg:hit.limit,maxSafeSymmetricLimiterDeg:common?.limit ?? cap});
    }
    for (const dr of drawers) {
      // Cardinal translation of an AABB fills its swept box exactly.
      const stroke = mm => {
        const {x0,x1,z0,z1} = boxSweepBounds(dr,mm);
        return {minMm:[x0,dr.minMm[1],z0], maxMm:[x1,dr.maxMm[1],z1]};
      };
      const full = stroke(dr.travelMm);
      const hit = firstBlocked(stop, deg => hits(deg,full));
      if (!hit) continue;
      const pull = firstBlocked(dr.travelMm, mm => hits(hit.first,stroke(mm)));
      const atMax = firstBlocked(dr.travelMm, mm => possibleContact(arc(lift,stop,stop),stroke(mm),budget.reserve));
      simultaneous.push({kind:'door-vs-drawer',doorId:lift.id,drawerId:dr.id,
        firstConflictAngleDeg:hit.first,firstConflictPullMm:pull.first,
        ...(atMax ? {conflictAtMaxAnglePullMm:atMax.first} : {}),maxSafeDoorLimiterDeg:hit.limit});
    }
  }
  return sweeps;
}

// Reserve the legacy grids before allocating polygons. Adaptive lift queries
// charge each interval against the same remaining comparison budget.
function checkComparisonBudget(doors, drawers, obstacles, activePairs) {
  let total = 0;
  function reserve(count) {
    total += count;
    check(total <= MAX_COMPARISONS, 'SAT comparison budget exceeded');
  }
  for (const front of [...doors, ...drawers]) {
    for (const o of obstacles) {
      if (!reachable(front, o)) continue;
      check(++activePairs <= MAX_PAIRS, 'pair budget exceeded');
      reserve(front.count);
      if (front.limitAgainstFixed) reserve(front.wholeCount);
    }
  }
  for (const [i, a] of doors.entries()) {
    for (let j = i + 1; j < doors.length; j++) {
      const b = doors[j];
      if (reachable(a, b)) {
        const prefix = Math.min(a.count, b.count) - 1;
        const limits = Math.min(a.wholeCount, b.wholeCount);
        reserve(a.count * b.count + prefix * prefix + limits * (2 * prefix + 1));
      }
    }
    for (const dr of drawers) {
      // Full sweep, integer-degree search and a separate exact-maximum check.
      if (reachable(a, dr)) reserve((a.count + a.wholeCount + 1) * dr.count);
    }
  }
  return {reserve, fixedPair() {
    activePairs++;
    check(activePairs <= MAX_PAIRS, 'pair budget exceeded');
  }};
}

function safeSymmetricLimiter(a, b, stepDeg) {
  const cap = Math.min(a.wholeCount, b.wholeCount) - 1;
  let covered = 0;
  for (let lim = 0; lim <= cap; lim++) {
    // Both grids start at zero. The previous safe square remains safe.
    // Check each new row/column and both exact endpoints, even off-grid.
    const count = Math.ceil(lim / stepDeg);
    const lastA = wholeAt(a, lim), lastB = wholeAt(b, lim);
    if (obbOverlap(lastA, lastB)) return Math.max(0, lim - 1);
    for (let i = 0; i < count; i++) {
      if (obbOverlap(lastA, b.samples[i].poly) ||
          obbOverlap(a.samples[i].poly, lastB)) return Math.max(0, lim - 1);
      for (let j = i < covered ? covered : 0; j < count; j++) {
        if (obbOverlap(a.samples[i].poly, b.samples[j].poly)) return Math.max(0, lim - 1);
      }
    }
    covered = count;
  }
  return cap;
}

// Closed lateral reveal is measured to an actual adjacent edge over the
// thickness and height of this front. A carcass perimeter allowance alone
// is not evidence that an obstacle exists in the same depth band.
function hingeClearance(door,others,walls,conflicts) {
  const {axis,left,sign,id,hinge:{spec}}=door;
  const w=2-axis,edge=(left?door.minMm:door.maxMm)[w];
  const rear=(sign>0?door.minMm:door.maxMm)[axis],outer=rear+sign*spec.thicknessMm;
  let gap=Infinity,obstacleId=null;
  const consider=(v,key)=>{if (v<gap) {gap=v;obstacleId=key;}};
  for (const other of others) {
    if (other===door || !yOverlaps(door,other) ||
      Math.min(Math.max(rear,outer),other.maxMm[axis])-Math.max(Math.min(rear,outer),other.minMm[axis])<=0) continue;
    const g=left?edge-other.maxMm[w]:other.minMm[w]-edge;
    if (g>=0) consider(g,other.id);
  }
  for (const wall of walls) {
    const {rows,normal,stop}=wall;
    const hand=left?1:-1;
    // On the return wing, width runs along world Z. Either side wall
    // can end next to that hinge, but only on the matching signed end.
    if (axis===2 ? wall!==walls[left?0:1] : stop?.sign!==hand) continue;
    const band=[Math.min(rear,outer),Math.max(rear,outer)];
    if (axis===2 && stop?.sign===1) band[1]=Math.min(band[1],stop.zMm);
    if (axis===2 && stop?.sign===-1) band[0]=Math.max(band[0],-stop.zMm);
    if (band[1]<=band[0]) continue;
    const near=Math.min(...band.map(v=>v*normal[axis]));
    for (let j=1;j<rows.length;j++) {
      const a=rows[j-1],b=rows[j];
      const lo=Math.max(a.y,door.minMm[1]),hi=Math.min(b.y,door.maxMm[1]);
      if (hi<=lo) continue;
      const y=b.limit>a.limit?hi:lo;
      const limit=a.limit+(b.limit-a.limit)*(y-a.y)/(b.y-a.y);
      if (axis===2) consider(edge*normal[0]+near-limit,wall.id);
      else {
        // In u = hand * Z, wall stock ends at u <= stop.zMm.
        // Intersect that ray with the sloping wall over the actual
        // thickness (excluding the handle), not the full project width.
        const slope=hand*normal[2],span=limit-near;
        if (slope<=0 && slope*stop.zMm>=span) continue;
        const end=slope>0?Math.min(stop.zMm,span/slope):stop.zMm;
        consider(hand*edge-end,wall.id);
      }
    }
  }
  const round=x=>Math.round(x*1e9)/1e9;
  const gapMm=Number.isFinite(gap)?round(gap):null;
  const clearanceMm=gapMm===null || spec.minGapMm===null?null:round(gapMm-spec.minGapMm);
  if (clearanceMm<0) conflicts.push({kind:'hinge-gap-insufficient',doorId:id,obstacleId,gapMm,minGapMm:spec.minGapMm});
  return {doorId:id,...spec,gapMm,clearanceMm,obstacleId};
}

export function analyzeOpeningKinematics({
  doors = [],
  drawers = [],
  obstacles = [],
  sideWalls = [],
  reveals = [],
  siteCeilingYMm,
  ceilingYMm,
  doorLimiters = {},
  stepDeg = 2,
  travelStepMm = 5
} = {}) {
  check(Array.isArray(doors) && Array.isArray(drawers) && Array.isArray(obstacles), 'expected arrays');
  check(ceilingYMm === undefined || Number.isFinite(ceilingYMm), 'invalid ceilingYMm');
  check(siteCeilingYMm===undefined || Number.isFinite(siteCeilingYMm),'invalid site ceiling');
  const { min, maxDeg, maxMm } = OPENING_STEP_LIMITS;
  check(Number.isFinite(stepDeg) && stepDeg >= min && stepDeg <= maxDeg, 'invalid stepDeg');
  check(Number.isFinite(travelStepMm) && travelStepMm >= min && travelStepMm <= maxMm, 'invalid travelStepMm');
  check(doorLimiters && typeof doorLimiters === 'object' && !Array.isArray(doorLimiters), 'invalid doorLimiters');

  // Bound input lengths first, so all subsequent products are safe integers.
  const dCount = doors.length;
  let rCount = drawers.length;
  let sampleTotal = obstacles.length;
  check(4 * dCount + 2 * rCount + sampleTotal <= MAX_SAMPLES, 'sample budget exceeded');
  for (const dr of drawers) {
    if (dr?.additionalParts === undefined) continue;
    check(Array.isArray(dr.additionalParts), 'invalid additional drawer parts');
    rCount += dr.additionalParts.length;
  }
  check(4 * dCount + 2 * rCount + sampleTotal <= MAX_SAMPLES, 'sample budget exceeded');
  const movers = dCount + rCount;
  // Bound both scans before accessing any geometry. The cumulative pair
  // budget includes every moving pair and every reachable fixed obstacle.
  const pairs = movers * (movers - 1) / 2;
  check(pairs <= MAX_PAIRS, 'pair budget exceeded');
  check(movers * obstacles.length <= MAX_PAIRS, 'pair budget exceeded');

  const seen = new Set();
  const allDoors = Array.from(doors, (d,index) => {
    validateBox(d, 'door');
    check(!seen.has(d.id), `duplicate id: ${d.id}`);
    seen.add(d.id);
    const motion = doorMotion(d);
    const effectiveMaxDeg = resolveDoorAngleDeg(d, doorLimiters);
    if (motion.hinge) {
      check(effectiveMaxDeg<=110,'hingeKinematics maximum 110 degrees');
      if (motion.hinge.speed) motion.speed=motion.hinge.speed(effectiveMaxDeg);
    }
    if (motion.dishwasher) check(effectiveMaxDeg===90, 'dishwasher must open fully');
    const count = sampleCount(effectiveMaxDeg, stepDeg);
    const wholeCount = Math.floor(effectiveMaxDeg) + 1;
    sampleTotal += count + wholeCount;
    check(sampleTotal <= MAX_SAMPLES, 'sample budget exceeded');
    if (motion.lift) return {id:d.id, index, ...motion, effectiveMaxDeg};
    // Preserve the legacy -Z report and comparison budget when no frame is supplied.
    return { id:d.id, index, ...motion, effectiveMaxDeg, count, wholeCount, sweep: doorSweepBounds(motion),
      whole: [], limitAgainstFixed: d.frontFacing !== undefined || !!motion.hinge };
  });
  const normDoors = allDoors.filter(d => !d.lift);
  for (const id of Object.keys(doorLimiters)) check(seen.has(id), `doorLimiters references unknown door: ${id}`);

  const normDrawers = [];
  for (const dr of drawers) {
    validateBox(dr, 'drawer');
    check(Number.isFinite(dr.travelMm) && dr.travelMm > 0 && dr.travelMm <= 1500, `invalid travelMm on ${dr.id}`);
    const count = sampleCount(dr.travelMm, travelStepMm);
    for (const part of [dr, ...(dr.additionalParts ?? [])]) {
      validateBox(part, 'drawer part');
      check(!seen.has(part.id), `duplicate id: ${part.id}`);
      seen.add(part.id);
      sampleTotal += count;
      check(sampleTotal <= MAX_SAMPLES, 'sample budget exceeded');
      check(part.frontFacing === undefined || part.frontFacing === (dr.frontFacing ?? '-Z'),
        `conflicting frontFacing on ${part.id}`);
      const motion = movingEnvelope(part, dr.frontFacing);
      normDrawers.push({ id:part.id, ...motion, motionId: dr.id, travelMm: dr.travelMm, count,
        sweep: boxSweepBounds(motion, dr.travelMm) });
    }
  }

  const normObstacles = Array.from(obstacles, o => {
    validateBox(o, 'obstacle');
    check(!seen.has(o.id), `duplicate id: ${o.id}`);
    seen.add(o.id);
    const envelope = o.handleProjectionMm === undefined ? o : movingEnvelope(o, o.frontFacing);
    return { id:o.id, minMm:envelope.minMm, maxMm:envelope.maxMm, sweep: boxSweepBounds(envelope) };
  });
  check(Array.isArray(sideWalls) && (sideWalls.length===0 || sideWalls.length===2),'invalid side walls');
  const validStop=v=>v && [1,-1].includes(v.sign) && Number.isFinite(v.zMm);
  for (const {id,normal,rows,stop} of sideWalls) {
    check(!seen.has(id) && (stop===undefined || validStop(stop)) &&
      triple(normal) && normal[1]===0 && Array.isArray(rows) &&
      rows.length>=3 && rows.length<=64 && rows.every(({y,limit},j)=>Number.isFinite(limit) &&
        Number.isFinite(y) && (!j || y>rows[j-1].y) && y===sideWalls[0].rows[j]?.y),'invalid side wall');
    seen.add(id);
  }
  check(Array.isArray(reveals) && reveals.length<=2 && (!reveals.length || sideWalls.length),'invalid reveals');
  for (const {id,stop,yMm} of reveals) {
    check(!seen.has(id) && ['wall/top','wall/bottom'].includes(id) && validStop(stop) &&
      Number.isFinite(yMm) && (id!=='wall/top' || (siteCeilingYMm===undefined?yMm:Math.min(yMm,siteCeilingYMm))===ceilingYMm),
      'invalid reveal');
    seen.add(id);
  }
  const budget = checkComparisonBudget(normDoors, normDrawers, normObstacles, pairs);
  const independentConflicts = [];
  const simultaneousConflicts = [];
  const globalCeiling=reveals.some(r=>r.id==='wall/top')?siteCeilingYMm:ceilingYMm;
  const liftSweeps = checkLifts(allDoors, normDrawers, normObstacles, globalCeiling, budget,
    independentConflicts, simultaneousConflicts);
  for (const d of normDoors) {
    d.samples = Array.from({ length: d.count }, (_, i) => {
      const value = sampleAt(i, d.count, d.effectiveMaxDeg, stepDeg);
      return { value, poly: doorObb(d, value) };
    });
  }
  checkSideWalls(sideWalls,allDoors,normDrawers,budget,independentConflicts,travelStepMm,reveals);
  const hingeClearances=normDoors.filter(d=>d.hinge).map(d=>
    hingeClearance(d,[...allDoors,...normDrawers,...normObstacles],sideWalls,independentConflicts));

  // 1. Independent door swing vs static obstacles (and closed other fronts).
  for (const d of normDoors) {
    for (const o of normObstacles) {
      if (!reachable(d, o)) continue;
      // A sampled hit already proves obstruction when no limiter is reported.
      // A clear grid never proves clearance. Check the full arc in that case
      // and for every limiter, including contacts between samples.
      const witness = d.samples.find(a => overlapsBox(a.poly, o));
      const blocked = witness && !d.limitAgainstFixed ? {first:witness.value} :
        firstBlocked(d.effectiveMaxDeg, deg => possibleContact(arc(d,0,deg), o, budget.reserve));
      if (!blocked) continue;
      independentConflicts.push({kind:'door-vs-obstacle',doorId:d.id,obstacleId:o.id,
        firstConflictAngleDeg:witness?.value ?? blocked.first,
        ...(d.limitAgainstFixed ? {maxSafeDoorLimiterDeg:blocked.limit} : {})});
    }
  }

  // 2. Independent drawer pull vs static obstacles.
  for (const dr of normDrawers) {
    for (const o of normObstacles) {
      if (!reachable(dr, o)) continue;
      const firstConflictPullMm = firstObstaclePull(dr, o, travelStepMm);
      if (firstConflictPullMm !== null) {
        independentConflicts.push({ kind: 'drawer-vs-obstacle', drawerId: dr.id, obstacleId: o.id, firstConflictPullMm });
      }
    }
  }

  // 3. Simultaneous door-vs-door collisions.
  for (let i = 0; i < normDoors.length; i++) {
    for (let j = i + 1; j < normDoors.length; j++) {
      const a = normDoors[i];
      const b = normDoors[j];
      if (!reachable(a, b)) continue;
      if (a.hinge || b.hinge) {
        const blocked=(x,y)=>possibleContact(arc(a,0,x),arc(b,0,y),budget.reserve);
        const hit=firstBlocked(a.effectiveMaxDeg,x=>blocked(x,b.effectiveMaxDeg));
        if (hit) {
          const end=firstBlocked(b.effectiveMaxDeg,y=>blocked(hit.first,y));
          const cap=Math.floor(Math.min(a.effectiveMaxDeg,b.effectiveMaxDeg));
          const limit=firstBlocked(cap,t=>blocked(t,t))?.limit??cap;
          simultaneousConflicts.push({kind:'door-vs-door',firstDoorId:a.id,secondDoorId:b.id,
            angleADeg:hit.first,angleBDeg:end.first,maxSafeSymmetricLimiterDeg:limit});
        }
        continue;
      }
      let first = null;
      for (const pa of a.samples) {
        for (const pb of b.samples) {
          if (obbOverlap(pa.poly, pb.poly)) {
            first = { angleADeg: pa.value, angleBDeg: pb.value };
            break;
          }
        }
        if (first) break;
      }
      if (first) {
        simultaneousConflicts.push({
          kind: 'door-vs-door',
          firstDoorId: a.id,
          secondDoorId: b.id,
          ...first,
          maxSafeSymmetricLimiterDeg: safeSymmetricLimiter(a, b, stepDeg)
        });
      }
    }
  }

  // 4. Simultaneous door-vs-drawer collisions (e.g. door at 110 deg blocking drawer pull).
  for (const d of normDoors) {
    const doorPolys = d.samples;
    for (const dr of normDrawers) {
      if (!reachable(d, dr)) continue;
      if (d.hinge) {
        const sweep=t=>{
          const {x0,x1,z0,z1}=boxSweepBounds(dr,t);
          return {minMm:[x0,dr.minMm[1],z0],maxMm:[x1,dr.maxMm[1],z1]};
        };
        const blocked=(angle,pull)=>possibleContact(arc(d,0,angle),sweep(pull),budget.reserve);
        const hit=firstBlocked(d.effectiveMaxDeg,angle=>blocked(angle,dr.travelMm));
        if (hit) {
          const pull=firstBlocked(dr.travelMm,t=>blocked(hit.first,t));
          const end=firstBlocked(dr.travelMm,t=>possibleContact(arc(d,d.effectiveMaxDeg,d.effectiveMaxDeg),sweep(t),budget.reserve));
          simultaneousConflicts.push({kind:'door-vs-drawer',doorId:d.id,drawerId:dr.id,
            firstConflictAngleDeg:hit.first,firstConflictPullMm:pull.first,maxSafeDoorLimiterDeg:hit.limit,
            ...(end?{conflictAtMaxAnglePullMm:end.first}:{})});
        }
        continue;
      }
      let first = null;
      const maxPoly = doorPolys[doorPolys.length - 1].poly;
      for (const ap of doorPolys) {
        const pull = firstDoorPull(ap.poly, dr, travelStepMm);
        if (pull !== null) {
          first = { firstConflictAngleDeg: ap.value, firstConflictPullMm: pull };
          break;
        }
      }
      if (first) {
        const firstAtMaxAnglePullMm = firstDoorPull(maxPoly, dr, travelStepMm);
        let maxSafeDoorAngleDeg = 0;
        // A clash between integer angles can disappear again by the next degree.
        // Never suggest a limiter that crosses that observed grid point.
        for (let deg = 0; deg < first.firstConflictAngleDeg; deg++) {
          const dpDoor = wholeAt(d, deg);
          const collides = firstDoorPull(dpDoor, dr, travelStepMm) !== null;
          if (!collides) maxSafeDoorAngleDeg = deg;
          else break;
        }
        simultaneousConflicts.push({
          kind: 'door-vs-drawer',
          doorId: d.id,
          drawerId: dr.id,
          ...first,
          ...(firstAtMaxAnglePullMm !== null ? { conflictAtMaxAnglePullMm: firstAtMaxAnglePullMm } : {}),
          maxSafeDoorLimiterDeg: maxSafeDoorAngleDeg
        });
      }
    }
  }

  // 5. Independent cardinal slides sweep rectangles, even for perpendicular
  // pairs. The overlap must fit inside each body as well as both sweeps.
  // Parts of a single drawer always share the same pull.
  for (const [i, a] of normDrawers.entries()) {
    for (let j = i + 1; j < normDrawers.length; j++) {
      const b = normDrawers[j];
      if (a.motionId === b.motionId || !yOverlaps(a, b)) continue;
      if (Math.min(a.sweep.x1, b.sweep.x1) - Math.max(a.sweep.x0, b.sweep.x0) <= OVERLAP_EPS) continue;
      if (a.maxMm[a.axis] - a.minMm[a.axis] <= OVERLAP_EPS ||
          b.maxMm[b.axis] - b.minMm[b.axis] <= OVERLAP_EPS) continue;
      const start = Math.max(a.sweep.z0, b.sweep.z0);
      if (Math.min(a.sweep.z1, b.sweep.z1) - start > OVERLAP_EPS) {
        simultaneousConflicts.push({kind:'drawer-vs-drawer', firstDrawerId:a.id, secondDrawerId:b.id});
      }
    }
  }

  // Keep moving-pair diagnostics (including their limiter candidates) visible
  // before the additional fixed-panel envelope conflicts.
  const conflicts = [...simultaneousConflicts, ...independentConflicts];
  const sidePivots=normDoors.filter(d=>doors[d.index].pivotEdge!==undefined).map(d=>({
    doorId:d.id,angleDeg:d.effectiveMaxDeg,trajectory:d.trajectory,pivotEdge:d.pivotEdge,
    pivotXZMm:[d.px,d.pz]
  }));
  return {
    ok: conflicts.length === 0,
    checkedDoors: allDoors.length,
    ...(liftSweeps.length ? {liftSweeps} : {}),
    ...(sidePivots.length ? {sidePivots} : {}),
    checkedDrawers: drawers.length,
    checkedObstacles: normObstacles.length+sideWalls.length+reveals.length,
    ...(hingeClearances.length?{hingeClearances}:{}),
    independentConflicts,
    simultaneousConflicts,
    conflicts,
    simplifiedPivotModel: !normDoors.length || normDoors.some(d=>d.hinge?.spec.trajectory!=='four-bar'),
    nativeKinematicsVerified: false
  };
}

// Opening sequence: the owner leaves swing with the rail raised, then
// remain at their resolved stops during pull-down. Other leaves, drawers
// and lifts can move independently. All comparisons use continuous spans.
export function analyzeWardrobeMotion({rails,mirrorDepthMm,doors=[],drawers=[],obstacles=[],doorLimiters={},
  sideWalls=[],reveals=[],siteCeilingYMm,ceilingYMm,floorYMm=0}) {
  const conflicts=[],sweeps=[],actors=[];
  let cost=0;
  const reserve=n=>check((cost+=n)<=MAX_COMPARISONS,'wardrobe comparison budget exceeded');
  const mirror=mirrorDepthMm!==undefined;
  const reflect=({minMm:a,maxMm:b})=>mirror
    ? {minMm:[a[0],a[1],mirrorDepthMm-b[2]],maxMm:[b[0],b[1],mirrorDepthMm-a[2]]}
    : {minMm:a,maxMm:b};
  for (const rail of rails) {
    const axis=rail.frontFacing[1]==='X'?0:2;
    const s=(rail.frontFacing[0]==='+'?1:-1)*(mirror?-1:1);
    const pivot=rail.motion?.pivotMm??rail.axisMm;
    const front=mirror?mirrorDepthMm-pivot[axis]:pivot[axis];
    for (const part of rail.parts) {
      const profile=part.kind.startsWith('support-')?undefined:rail.motion;
      const deg=profile?.sweepDeg??0;
      const radius=part.kind.startsWith('arm-')?undefined:profile?.armLengthMm;
      const body={...reflect(part),axis,s,front,pivotY:pivot[1],lift:true,translateRadius:radius};
      const span=arc(body,0,deg),bounds=arcBounds(span);
      actors.push({id:part.id,rail,span,body,deg,bounds});
      sweeps.push({id:part.id,kind:part.kind,...reflect(bounds)});
    }
  }
  const fixed=obstacles.map(o=>o.handleProjectionMm===undefined?o:{id:o.id,...movingEnvelope(o,o.frontFacing)});
  for (const dr of drawers) for (const panel of [dr,...(dr.additionalParts??[])]) {
    const box=movingEnvelope(panel,dr.frontFacing);
    const {x0,x1,z0,z1}=boxSweepBounds(box,dr.travelMm);
    fixed.push({id:panel.id,minMm:[x0,box.minMm[1],z0],maxMm:[x1,box.maxMm[1],z1]});
  }
  const moving=doors.map(d=>{
    const end=resolveDoorAngleDeg(d,doorLimiters),door=doorMotion(d);
    return {id:d.id,open:arc(door,end,end),full:arc(door,0,end)};
  });
  check(actors.length*(fixed.length+moving.length+actors.length)<=MAX_COMPARISONS,'wardrobe pair budget exceeded');
  if (reveals.some(r=>r.id==='wall/top')) ceilingYMm=siteCeilingYMm;
  for (const [index,{id,rail,span,body,deg,bounds}] of actors.entries()) {
    const clash=obstacleId=>conflicts.push({kind:'rail-vs-obstacle',railId:id,obstacleId});
    if (!reveals.some(r=>r.id==='wall/bottom') && bounds.minMm[1]<floorYMm-1e-7) clash('floor');
    if (ceilingYMm!==undefined && bounds.maxMm[1]>ceilingYMm+1e-7) clash('ceiling');
    for (const r of reveals) if (reachesReveal(span,r,reserve)) clash(r.id);
    if (sideWalls.length) {
      if (outsideSurvey(span,sideWalls,reserve)) clash('wall/sections');
      for (const wall of sideWalls) if (wallContact(span,wall,reserve)) clash(wall.id);
    }
    for (const o of fixed) if (possibleContact(span,o,reserve)) clash(o.id);
    for (const d of moving) {
      const own=deg && rail.doorIds.includes(d.id);
      if (possibleContact(span,own?d.open:d.full,reserve) ||
          (own && possibleContact(arc(body,0,0),d.full,reserve))) clash(d.id);
    }
    for (let i=0;i<index;i++) {
      const other=actors[i];
      if (other.rail!==rail && possibleContact(span,other.span,reserve)) clash(other.id);
    }
  }
  return {sweeps,conflicts};
}
