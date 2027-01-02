// A planned front band follows a world plane. The local depth can run
// along either stock axis and in either direction, including on returns.
export function resolvePanelBandSide(panel, blockOriginMm, edge) {
  if (edge !== 'front') return edge;
  const axis = panel.frontAxis ?? 2;
  const origin = blockOriginMm[axis] + panel.panelOriginMm[axis];
  const offset = panel.frontPlaneZ - origin;
  const x = panel.localX[axis];
  const span = x ? panel.faceSizeMm[0] * x : panel.faceSizeMm[1] * panel.localY[axis];
  const high = Math.abs(span - offset) < Math.abs(offset);
  return x ? (high ? 'right' : 'left') : (high ? 'top' : 'bottom');
}

// Resolve a panel's exact cut size (clipped by edge bands with clipPanel=true).
export function computePanelCutSizeMm(panel) {
  let cutLen = panel.faceSizeMm[0];
  let cutWid = panel.faceSizeMm[1];
  for (const band of panel.bands ?? []) {
    if (!band.clipPanel) continue;
    if (band.edge === 'left' || band.edge === 'right') cutLen -= band.thicknessMm;
    else if (band.edge === 'bottom' || band.edge === 'top') cutWid -= band.thicknessMm;
    else if (band.edge === 'front') {
      if (panel.localX[panel.frontAxis??2] !== 0) cutLen -= band.thicknessMm;
      else cutWid -= band.thicknessMm;
    }
  }
  const size = [Math.round(cutLen*1000)/1000, Math.round(cutWid*1000)/1000];
  if (!size.every(n=>Number.isFinite(n) && n>0))
    throw new RangeError('Non-positive blank after edge deductions on ' + panel.identity);
  return size;
}

// FreeForm XML may contain no profile dimensions or coordinates. Keep the
// owner's mark as a prefix and bind the actual local cutter to its suffix.
export function rearGrooveSign(mark, axis, center, start, end, high) {
  return [mark, 'R'+axis, center, start, end, high?'H':'L'].join('-');
}

// Only the four historical cutters can lack an explicit role. Their
// individual volumes and marks are still verified against the source spec.
export function grooveRole(g) {
  return g.role!==undefined ? g.role : !g.through ? 'rear' :
    g.sign?.startsWith('GOLA-') ? 'gola' : g.sign?.startsWith('DW-') ? 'dishwasher' : 'countertop';
}

export function operationSign(g) {
  // Keep the Gola section prefix for historical fabrication cards.
  const prefix=g.role==='gola'?(g.opId==='gola-L'?'GOLA-L-':'GOLA-C-'):'';
  return prefix+[g.role,g.axis,g.highFace?'H':'L',g.centerMm,g.startMm,g.endMm,
    g.widthMm,g.depthMm,g.opId].join(':');
}

export function usesOperationSigns(grooves) {
  return grooves?.some(g=>g.role==='led' || g.role==='cable-entry' ||
    grooves.length>1 && g.role!==undefined) ?? false;
}

function grooveBounds(g) {
  const box=[[g.startMm,g.endMm],[g.centerMm-g.widthMm/2,g.centerMm+g.widthMm/2]];
  return g.axis===1 ? box.reverse() : box;
}

// Compare projected rectangles, never the sum of all depths on a panel.
// Use a rounding allowance below the smallest input increment even when
// the native mesh tolerance is larger than a planned ligament.
export function verifyGrooveLayout(grooves,sizeMm,minWebMm=4) {
  const eps=1e-7, t=vector(sizeMm)[2];
  if (sizeMm.some(x=>x<=0) || !Number.isFinite(minWebMm) || minWebMm<0 || !Array.isArray(grooves))
    throw Error('Invalid groove stock or minimum web');
  const web=Math.max(4,minWebMm), boxes=[], ids=new Set(), signs=new Set();
  const tagged=grooves.some(g=>g?.role!==undefined || g?.opId!==undefined);
  for (const g of grooves) {
    if (!g || ![0,1].includes(g.axis) || typeof g.highFace!=='boolean' ||
        ![g.centerMm,g.startMm,g.endMm,g.widthMm,g.depthMm].every(Number.isFinite) ||
        g.widthMm<=0 || g.depthMm<=0 || g.endMm<=g.startMm ||
        (g.through!==undefined && g.through!==true)) throw Error('Invalid groove dimensions');
    if (tagged) {
      if (!['rear','led','gola','countertop','dishwasher','cable-entry'].includes(g.role) ||
          typeof g.opId!=='string' || !g.opId.trim() || ids.has(g.opId) ||
          (g.sign!==undefined && signs.has(g.sign)) ||
          (g.role!=='cable-entry' && Boolean(g.through)!==['gola','countertop','dishwasher'].includes(g.role)))
        throw Error('Invalid or duplicate groove identity or role');
      ids.add(g.opId);
      signs.add(g.sign);
    }
    const box=grooveBounds(g);
    if (box.some(([a,b],k)=>a< -eps || b>sizeMm[k]+eps) ||
        (!g.through && (box[1-g.axis][0]<=eps || box[1-g.axis][1]>=sizeMm[1-g.axis]-eps)))
      throw Error('Groove outside stock or missing side ligament');
    if (g.endMode!==undefined) {
      const left=g.startMm<=eps,right=g.endMm>=sizeMm[g.axis]-eps;
      if (g.endMode!==(left?(right?'open-both':'open-start'):(right?'open-end':'stopped')))
        throw Error('Groove end mode contradicts cutter limits');
    }
    if (g.through ? g.depthMm!==t : t-g.depthMm<web-eps)
      throw Error('Insufficient groove wall or invalid through depth');
    for (const {other,ranges} of boxes) {
      if (!box.every(([a,b],k)=>Math.min(b,ranges[k][1])-Math.max(a,ranges[k][0])>eps)) continue;
      if (g.through || other.through || g.highFace===other.highFace)
        throw Error('Overlapping grooves on same face or through opening');
      if (t-g.depthMm-other.depthMm<web-eps)
        throw Error('Insufficient web between opposing grooves');
    }
    boxes.push({other:g,ranges:box});
  }
}

// Pure offline checks for veneered panel substrate thicknesses, 45-degree mitre bevel
// triangle meshes and mirrored bevel ArtPos separation (zero external dependencies).

function toUm(n, allowZero = false) {
  if (!Number.isFinite(n) || (allowZero ? n < 0 : n <= 0) || n > 100000) {
    throw new RangeError('Expected finite mm dimension');
  }
  const u = Math.round(n * 1000);
  if (Math.abs(n * 1000 - u) > 1e-6) {
    throw new RangeError('Expected at most three decimal places in mm');
  }
  return u;
}

function vector(v) {
  if (!Array.isArray(v) || v.length !== 3 || ![0, 1, 2].every(i => Number.isFinite(v[i]))) {
    throw new TypeError('Expected three finite coordinates');
  }
  return v;
}

// Compute exact finished thickness from core + face veneers in integer micrometres.
// When allowedCoreThicknessesMm is provided, non-standard core substrates (such as
// 15 mm or 23 mm calibrated cores) are explicitly flagged rather than silently accepted.
export function resolveVeneeredThickness({
  coreMm,
  frontVeneerMm = 0,
  backVeneerMm = 0,
  allowedCoreThicknessesMm = null
}) {
  const coreUm = toUm(coreMm, false);
  const frontUm = toUm(frontVeneerMm, true);
  const backUm = toUm(backVeneerMm, true);

  let standardCore = null;
  if (allowedCoreThicknessesMm !== null) {
    if (!Array.isArray(allowedCoreThicknessesMm) || !allowedCoreThicknessesMm.length) {
      throw new RangeError('Expected nonempty allowed core thickness list');
    }
    const allowed = new Set(allowedCoreThicknessesMm.map(n => toUm(n, false)));
    standardCore = allowed.has(coreUm);
  }

  return {
    coreMm: coreUm / 1000,
    frontVeneerMm: frontUm / 1000,
    backVeneerMm: backUm / 1000,
    finishedMm: (coreUm + frontUm + backUm) / 1000,
    coreOffsetZMm: backUm / 1000,
    standardCore
  };
}

// Verify 45-degree mitre bevel geometry on a panel's local triangle mesh.
// Checks projected bevel area, all four bevel endpoints, AND every mesh vertex
// against the cut plane so uncut back-veneer corners cannot hide behind valid area.
export function verifyMitreBevelMesh(vertices, {
  sizeMm,
  cuts,
  coreOffsetZMm = 0,
  toleranceMm = 0.001
}) {
  if (!Array.isArray(vertices) || !vertices.length || vertices.length % 3) {
    throw new RangeError('Expected nonempty triangle vertex list');
  }
  const size = vector(sizeMm);
  if (size.some(x => x <= 0)) throw new RangeError('Expected positive panel dimensions');
  if (!Array.isArray(cuts) || !cuts.length) throw new RangeError('Expected nonempty bevel cut list');
  if (!Number.isFinite(coreOffsetZMm) || coreOffsetZMm < 0) {
    throw new RangeError('Expected non-negative core Z offset');
  }
  if (!Number.isFinite(toleranceMm) || toleranceMm <= 0) {
    throw new RangeError('Expected positive tolerance');
  }

  const pts = vertices.map(raw => {
    const p = vector(raw);
    return [p[0], p[1], p[2] + coreOffsetZMm];
  });
  const t = size[2];
  const issues = [];
  const checks = [];

  for (const [cutIndex, cut] of cuts.entries()) {
    if (!cut || (cut.axis !== 0 && cut.axis !== 1) ||
        typeof cut.max !== 'boolean' || typeof cut.high !== 'boolean') {
      throw new TypeError('Invalid bevel cut specification');
    }
    const { axis, max, high } = cut;
    const spanAxis = 1 - axis;
    const span = size[spanAxis];
    const dist = pt => (max ? size[axis] - pt[axis] : pt[axis]) + (high ? t - pt[2] : pt[2]);

    let minDist = Infinity;
    const onPlane = [];
    for (const pt of pts) {
      const d = dist(pt);
      if (d < minDist) minDist = d;
      if (Math.abs(d - t) <= toleranceMm) onPlane.push(pt);
    }

    if (minDist < t - toleranceMm) {
      issues.push({
        code: 'UNCUT_BEVEL_CORNER',
        cutIndex,
        minDistMm: minDist,
        expectedMinMm: t
      });
    }

    let projectedAreaMm2 = 0;
    for (let i = 0; i < pts.length; i += 3) {
      const a = pts[i], b = pts[i + 1], c = pts[i + 2];
      if ([a, b, c].every(pt => Math.abs(dist(pt) - t) <= toleranceMm)) {
        projectedAreaMm2 += Math.abs(
          (b[spanAxis] - a[spanAxis]) * (c[2] - a[2]) -
          (c[spanAxis] - a[spanAxis]) * (b[2] - a[2])
        ) / 2;
      }
    }
    const expectedAreaMm2 = span * t;
    const areaTol = Math.max(toleranceMm * span, 0.05);
    if (Math.abs(projectedAreaMm2 - expectedAreaMm2) > areaTol) {
      issues.push({
        code: 'INCOMPLETE_BEVEL_AREA',
        cutIndex,
        projectedAreaMm2,
        expectedAreaMm2
      });
    }

    let missingEndpoint = false;
    for (const z of [0, t]) {
      for (const s of [0, span]) {
        const found = onPlane.some(pt =>
          Math.abs(pt[2] - z) <= toleranceMm && Math.abs(pt[spanAxis] - s) <= toleranceMm
        );
        if (!found) missingEndpoint = true;
      }
    }
    if (missingEndpoint) {
      issues.push({ code: 'MISSING_BEVEL_ENDPOINT', cutIndex });
    }

    checks.push({ cutIndex, minDistMm: minDist, projectedAreaMm2, expectedAreaMm2 });
  }

  return { ok: issues.length === 0, checks, issues };
}

// A through pocket has no floor. Every interior wall must have full
// disjoint coverage. At an exact stock boundary a notch must instead be
// open. A tiny remaining lip is still a wall, even below mesh tolerance.
function verifyThroughWalls(pts,g,size,eps) {
  const t=size[2];
  const box=[[g.startMm,g.endMm],[g.centerMm-g.widthMm/2,g.centerMm+g.widthMm/2],[0,t]];
  const walls=[0,1].flatMap(axis=>box[axis].map((value,j)=>({
    axis,value,area:0,triangles:[],open:Math.abs(value-(j?size[axis]:0))<1e-7
  })));
  if ([0,1].some(k=>box[k][0]<-1e-7 || box[k][1]>size[k]+1e-7 ||
      box[k][1]-box[k][0]>=size[k]-1e-7)) return 'INVALID_CUTOUT_BOUNDS';
  for (let i=0;i<pts.length;i+=3) {
    const tri=pts.slice(i,i+3);
    const axes=[[1,0],[0,1]];
    for (let j=0;j<3;j++) {
      const a=tri[j], b=tri[(j+1)%3];
      const dx=b[0]-a[0], dy=b[1]-a[1], n=Math.hypot(dx,dy);
      if (n>1e-8) axes.push([-dy/n,dx/n]);
    }
    const separated=axes.some(([x,y])=>{
      const v=tri.map(p=>x*p[0]+y*p[1]);
      const low=x*box[0][x<0?1:0]+y*box[1][y<0?1:0];
      const high=x*box[0][x<0?0:1]+y*box[1][y<0?0:1];
      return Math.max(...v)<=low+eps || Math.min(...v)>=high-eps;
    });
    if (!separated) return 'BLOCKED_CUTOUT';
    for (const wall of walls) {
      const k=1-wall.axis;
      if (!tri.every(p=>Math.abs(p[wall.axis]-wall.value)<=eps)) continue;
      const [a,b,c]=tri;
      const area=Math.abs((b[k]-a[k])*(c[2]-a[2])-(c[k]-a[k])*(b[2]-a[2]))/2;
      if (area<1e-9) continue;
      if (wall.open) {
        // A sealed lip can be a single long face spanning the entire edge.
        // It need not have any vertex strictly inside the opening.
        if (Math.max(a[k],b[k],c[k])>box[k][0]+eps && Math.min(a[k],b[k],c[k])<box[k][1]-eps)
          return 'SEALED_NOTCH';
        continue;
      }
      if (!tri.every(p=>p[k]>=box[k][0]-eps && p[k]<=box[k][1]+eps && p[2]>=-eps && p[2]<=t+eps)) continue;
      const face=tri.map(p=>[p[k],p[2]]);
      for (const prev of wall.triangles) {
        const apart=[prev,face].some(poly=>poly.some(([u,v],j)=>{
          const [x,y]=poly[(j+1)%3];
          const project=([a,b])=>a*(y-v)-b*(x-u);
          const A=prev.map(project), B=face.map(project);
          return Math.min(Math.max(...A),Math.max(...B))-Math.max(Math.min(...A),Math.min(...B))<=1e-7;
        }));
        if (!apart) return 'DUPLICATE_CUTOUT_WALL';
      }
      wall.triangles.push(face);
      wall.area+=area;
    }
  }
  for (const {area,axis,open} of walls) {
    if (open) continue;
    const span=box[1-axis][1]-box[1-axis][0];
    if (Math.abs(area-span*t)>eps*(span+t)) return 'INCOMPLETE_CUTOUT_WALL';
  }
  return null;
}

// Clip the triangle itself against the cavity. Shrink away from the walls
// and floor only. A lid on the entry plane is an obstruction too.
function intersectsCavity(triangle, planes) {
  let polygon=triangle;
  for (const [axis,bound,sign] of planes) {
    const next=[];
    for (let i=0;i<polygon.length;i++) {
      const a=polygon[i], b=polygon[(i+1)%polygon.length];
      const da=(a[axis]-bound)*sign, db=(b[axis]-bound)*sign;
      if (da>=0) next.push(a);
      if ((da>=0)!==(db>=0)) next.push(a.map((x,k)=>x+(b[k]-x)*da/(da-db)));
    }
    if (!next.length) return false;
    polygon=next;
  }
  return true;
}

// Every internal triangle must belong to one declared floor, wall or
// calculated bore. A wall on the rim is forbidden, including a large
// triangle spanning the entire mouth with all vertices outside it.
function verifyPocketSurfaces(pts,size,grooves,panel,origin,bores,eps) {
  const faces=[], mouths=[];
  for (const [i,g] of grooves.entries()) {
    const t=size[2], entry=g.highFace?t:0, floor=g.highFace?t-g.depthMm:g.depthMm;
    const box=[...grooveBounds(g),[Math.min(entry,floor),Math.max(entry,floor)]];
    const patch=(axis,at,kind,open=false)=>{
      const uv=[0,1,2].filter(k=>k!==axis);
      const lo=uv.map(k=>box[k][0]), hi=uv.map(k=>box[k][1]);
      (open?mouths:faces).push({axis,at,uv,lo,hi,label:kind+' '+(g.opId??i),vs:[]});
    };
    if (!g.through) patch(2,floor,'floor');
    for (const axis of [0,1]) for (const [side,at] of box[axis].entries()) {
      const open=Math.abs(at-(side?size[axis]:0))<1e-7;
      patch(axis,at,axis===g.axis?'end wall':'long wall',open);
    }
  }
  const onPlane=(tri,k,at)=>tri.every(p=>Math.abs(p[k]-at)<=eps);
  for (let i=0;i<pts.length;i+=3) {
    const tri=pts.slice(i,i+3);
    if (tri.some(p=>p.some((v,k)=>v< -eps || v>size[k]+eps))) throw Error('Mesh exceeds stock');
    if (onPlane(tri,2,0) || onPlane(tri,2,size[2])) continue;
    for (const {axis,at,uv,lo,hi} of mouths) {
      if (onPlane(tri,axis,at) && intersectsCavity(tri,uv.flatMap((k,j)=>
        [[k,lo[j]+eps,1],[k,hi[j]-eps,-1]]))) throw Error('Sealed groove end');
    }
    const wall=faces.find(({axis,at,uv,lo,hi})=>onPlane(tri,axis,at) &&
      tri.every(p=>uv.every((k,j)=>p[k]>=lo[j]-eps && p[k]<=hi[j]+eps)));
    if (wall) {
      for (const p of tri) wall.vs.push(wall.uv.map(k=>p[k]));
      continue;
    }
    if ([0,1].some(k=>onPlane(tri,k,0) || onPlane(tri,k,size[k]))) continue;
    if (bores.some(b=>tri.every(([x,y,z])=>
      boreSection(panel,origin,b,z-panel.coreOffsetZMm,eps)?.(x,y)))) continue;
    throw Error('Undeclared internal machining surface');
  }
  for (const {vs,lo,hi,label} of faces) verifyPatch(vs,undefined,lo,hi,[],[],eps,label);
}

// Verify straight rectangular face grooves, including the full cutter path.
export function verifyGrooveMesh(vertices, {
  sizeMm,
  grooves,
  coreOffsetZMm = 0,
  minWebMm = 4,
  panel,
  blockOriginMm = [0,0,0],
  bores = [],
  toleranceMm = 0.01
}) {
  if (!Array.isArray(vertices) || !vertices.length || vertices.length % 3) {
    throw new RangeError('Expected nonempty triangle vertex list');
  }
  const size = vector(sizeMm);
  if (size.some(x => x <= 0)) throw new RangeError('Expected positive panel dimensions');
  if (!Array.isArray(grooves) || !grooves.length) throw new RangeError('Expected nonempty groove list');
  if (!Number.isFinite(coreOffsetZMm) || coreOffsetZMm < 0) {
    throw new RangeError('Expected non-negative core Z offset');
  }
  if (!Number.isFinite(toleranceMm) || toleranceMm <= 0) {
    throw new RangeError('Expected positive tolerance');
  }

  const pts = vertices.map(raw => {
    const p = vector(raw);
    return [p[0], p[1], p[2] + coreOffsetZMm];
  });
  const t = size[2];
  const issues = [];
  const checks = [];

  // Historical single-cut probes include just a floor or through walls.
  // A combination and every new LED operation require the complete mesh.
  const complete=grooves.length>1 || grooves.some(g=>g?.role==='led' || g?.role==='cable-entry');
  if (complete) {
    try {
      verifyGrooveLayout(grooves,size,minWebMm);
      const stock={...panel,panelOriginMm:panel?.panelOriginMm??[0,0,0],faceSizeMm:size,grooves,coreOffsetZMm};
      const origin=stock.panelOriginMm.map((v,i)=>v+blockOriginMm[i]);
      verifyRectangularFaces(vertices,stock,blockOriginMm,bores);
      verifyPocketSurfaces(pts,size,grooves,stock,origin,bores,Math.min(0.001,toleranceMm));
    } catch (err) {
      issues.push({code:'INVALID_GROOVE_TOPOLOGY',message:err.message});
    }
  }
  for (const [grooveIndex, g] of grooves.entries()) {
    if (!g || (g.axis !== 0 && g.axis !== 1) || typeof g.highFace !== 'boolean' ||
        !Number.isFinite(g.centerMm) || !Number.isFinite(g.startMm) || !Number.isFinite(g.endMm) ||
        !Number.isFinite(g.widthMm) || !Number.isFinite(g.depthMm) ||
        g.widthMm <= 0 || g.depthMm <= 0 || g.endMm <= g.startMm) {
      throw new TypeError('Invalid groove specification');
    }
    if (g.through===true) {
      if (g.depthMm!==t || coreOffsetZMm!==0) throw Error('Invalid cutout depth or axis');
      const code=g.axis===0 ? verifyThroughWalls(pts,g,size,toleranceMm) :
        verifyThroughWalls(pts.map(([x,y,z])=>[y,x,z]),g,[size[1],size[0],t],toleranceMm);
      if (code) issues.push({code,grooveIndex});
      checks.push({grooveIndex,through:true});
      continue;
    }
    const lenAxis = g.axis;
    const crossAxis = 1 - g.axis;
    const minCross = g.centerMm - g.widthMm / 2;
    const maxCross = g.centerMm + g.widthMm / 2;
    const minLen = g.startMm;
    const maxLen = g.endMm;
    const floorZ = g.highFace ? t - g.depthMm : g.depthMm;
    const openZ = g.highFace ? t : 0;
    const direction=g.highFace?1:-1;
    const planes=[
      [crossAxis,minCross+toleranceMm,1],[crossAxis,maxCross-toleranceMm,-1],
      [lenAxis,minLen+toleranceMm,1],[lenAxis,maxLen-toleranceMm,-1],
      [2,floorZ+direction*toleranceMm,direction],[2,openZ+direction*toleranceMm,-direction]
    ];
    let intrusionCount = 0;
    let floorAreaMm2 = 0;
    const floorPts = [];
    for (let i = 0; i < pts.length; i += 3) {
      const tri = [pts[i], pts[i + 1], pts[i + 2]];
      if (intersectsCavity(tri,planes)) intrusionCount++;
      if (tri.every(pt =>
        Math.abs(pt[2] - floorZ) <= toleranceMm &&
        pt[crossAxis] >= minCross - toleranceMm && pt[crossAxis] <= maxCross + toleranceMm &&
        pt[lenAxis] >= minLen - toleranceMm && pt[lenAxis] <= maxLen + toleranceMm
      )) {
        const [a, b, c] = tri;
        floorAreaMm2 += Math.abs(
          (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        ) / 2;
        for (const pt of tri) floorPts.push(pt);
      }
    }
    if (intrusionCount > 0) {
      issues.push({ code: 'UNCUT_GROOVE_CAVITY', grooveIndex, intrusionCount });
    }
    const expectedAreaMm2 = (maxLen - minLen) * g.widthMm;
    const areaTol = Math.max(toleranceMm * (maxLen - minLen), 0.1);
    if (Math.abs(floorAreaMm2 - expectedAreaMm2) > areaTol) {
      issues.push({
        code: 'INCOMPLETE_GROOVE_FLOOR_AREA',
        grooveIndex,
        floorAreaMm2,
        expectedAreaMm2
      });
    }

    let missingCorner = false;
    for (const cPos of [minCross, maxCross]) {
      for (const lPos of [minLen, maxLen]) {
        if (!floorPts.some(pt =>
          Math.abs(pt[crossAxis] - cPos) <= toleranceMm && Math.abs(pt[lenAxis] - lPos) <= toleranceMm
        )) {
          missingCorner = true;
        }
      }
    }
    if (missingCorner) {
      issues.push({ code: 'MISSING_GROOVE_FLOOR_CORNER', grooveIndex });
    }
    if (!complete) {
      const bounds=grooveBounds(g);
      try {
        verifyPatch(floorPts,undefined,bounds.map(r=>r[0]),bounds.map(r=>r[1]),[],[],
          Math.min(toleranceMm,0.001),'groove floor');
      } catch (err) {
        issues.push({code:'INVALID_GROOVE_FLOOR_COVERAGE',grooveIndex,message:err.message});
      }
    }

    checks.push({ grooveIndex, floorZ, floorAreaMm2, expectedAreaMm2, intrusionCount });
  }

  return { ok: issues.length === 0, checks, issues };
}

// A calculated hole can be absent from a display mesh. If a face is open
// there, the entire gap must fit in that bore's section at this face.
function boreSection(panel,origin,bore,z,eps) {
  const basis=[panel.localX,panel.localY,panel.localZ];
  const at=basis.map(v=>v.reduce((s,n,k)=>s+n*(bore.at[k]-origin[k]),0));
  const axis=basis.map(v=>v.reduce((s,n,k)=>s+n*bore.axis[k],0));
  const radius=bore.d/2;
  if (axis[2]) {
    const depth=(z-at[2])*axis[2];
    if (depth < -eps || depth>bore.t+eps) return null;
    return (x,y)=>Math.hypot(x-at[0],y-at[1])<=radius+eps;
  }
  const chord2=radius**2-(z-at[2])**2;
  if (chord2<=0) return null;
  const i=axis[0]?0:1;
  return (x,y)=>{
    const p=[x-at[0],y-at[1]], depth=p[i]*axis[i];
    return depth>=-eps && depth<=bore.t+eps && Math.abs(p[1-i])<=Math.sqrt(chord2)+eps;
  };
}

// Sweep each broad face through every triangle vertex and pocket boundary.
// Within each slab the cross sections are affine, so checking both ends
// proves full, disjoint coverage. A duplicate cannot balance a missing patch.
export function verifyRectangularFaces(vertices,panel,blockOriginMm,bores) {
  if (!Array.isArray(vertices) || !vertices.length || vertices.length%3)
    throw Error('Missing rectangular panel mesh');
  const [w,h,t]=panel.faceSizeMm, eps=0.001;
  const origin=panel.panelOriginMm.map((x,i)=>x+blockOriginMm[i]);
  const pts=vertices.map(vector);
  for (const high of [false,true]) {
    const z=(high?t:0)-panel.coreOffsetZMm;
    const holes=bores.map(b=>boreSection(panel,origin,b,z,eps)).filter(Boolean);
    const lo=[0,0], hi=[w,h];
    for (const cut of panel.mitreCuts??[]) if (cut.high===high) {
      if (cut.max) hi[cut.axis]-=t;
      else lo[cut.axis]+=t;
    }
    const pockets=(panel.grooves??[]).filter(g=>g.through || g.highFace===high);
    verifyPatch(pts,z,lo,hi,pockets,holes,eps,(high?'high':'low')+' panel face');
  }
}

function verifyPatch(pts,z,lo,hi,pockets,holes,eps,label) {
  const xs=new Set([lo[0],hi[0]]), ys=new Set([lo[1],hi[1]]);
  const strips=[];
  const constant=y=>()=>y;
  for (const g of pockets) {
    const a=[g.startMm,g.centerMm-g.widthMm/2], b=[g.endMm,g.centerMm+g.widthMm/2];
    if (g.axis===1) { a.reverse(); b.reverse(); }
    xs.add(a[0]).add(b[0]);
    ys.add(a[1]).add(b[1]);
    strips.push({left:a[0],right:b[0],bottom:constant(a[1]),top:constant(b[1])});
  }
  const datums=[[...xs],[...ys]];
  const snap=(v,k)=>datums[k].find(n=>Math.abs(n-v)<=eps)??v;
  const line=(a,b)=>x=>a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
  for (let i=0;i<pts.length;i+=3) {
    const tri=pts.slice(i,i+3);
    if (z!==undefined && !tri.every(p=>Math.abs(p[2]-z)<=eps)) continue;
    const [a,b,c]=tri.map(p=>[snap(p[0],0),snap(p[1],1)]).sort((u,v)=>u[0]-v[0]);
    if (a[0]<lo[0] || c[0]>hi[0]) throw Error('Panel face exceeds stock');
    if (a[0]===c[0]) continue;
    const long=line(a,c), below=b[1]<long(b[0]);
    if (Math.abs(b[1]-long(b[0]))<1e-10) continue;
    xs.add(a[0]).add(b[0]).add(c[0]);
    for (const [u,v] of [[a,b],[b,c]]) if (u[0]<v[0]) {
      const short=line(u,v);
      strips.push({left:u[0],right:v[0],bottom:below?short:long,top:below?long:short});
    }
  }
  const cuts=[...xs].sort((a,b)=>a-b);
  strips.sort((a,b)=>a.left-b.left);
  let active=[], index=0, budget=2000000;
  for (let i=1;i<cuts.length;i++) {
    const left=cuts[i-1], right=cuts[i], mid=(left+right)/2;
    active=active.filter(r=>r.right>left);
    while (index<strips.length && strips[index].left<=left) active.push(strips[index++]);
    if ((budget-=active.length)<0) throw Error('Panel face sweep budget exceeded');
    active.sort((a,b)=>a.bottom(mid)-b.bottom(mid));
    let last=constant(lo[1]);
    for (const row of [...active,{bottom:constant(hi[1])}]) {
      const gaps=[left,right].map(x=>row.bottom(x)-last(x));
      if (gaps.some(d=>d < -eps)) throw Error('Overlapping panel face triangles');
      if (gaps.some(d=>d>eps) &&
          !holes.some(inside=>[left,right].every(x=>inside(x,last(x)) && inside(x,row.bottom(x)))))
        throw Error('Unexplained opening on '+label);
      last=row.top;
    }
  }
}

function panelRecord(p) {
  if (!p || typeof p.id !== 'string' || !p.id ||
      typeof p.artPos !== 'string' || !Number.isInteger(p.frontFace) ||
      typeof p.bevelHigh !== 'boolean') {
    throw new TypeError('Invalid mirrored bevel panel record');
  }
  return p;
}

// Opposite-bevel mirrored panels (for example upper and lower 45-degree trims)
// must retain distinct front faces and distinct ArtPos values after native numbering.
export function verifyMirroredBevelSeparation(pairs) {
  if (!Array.isArray(pairs) || !pairs.length) {
    throw new RangeError('Expected nonempty mirrored pair list');
  }
  const issues = [];
  for (const [pairIndex, pair] of pairs.entries()) {
    if (!pair || typeof pair !== 'object') throw new TypeError('Invalid mirror pair');
    const a = panelRecord(pair.first);
    const b = panelRecord(pair.second);
    if (a.id === b.id || a.bevelHigh === b.bevelHigh) {
      throw new RangeError('Mirror pair requires two distinct panels with opposite bevel sides');
    }
    if (!a.artPos.trim() || !b.artPos.trim()) {
      issues.push({ code: 'MISSING_ART_POS', pairIndex, firstId: a.id, secondId: b.id });
    }
    if (a.frontFace === b.frontFace) {
      issues.push({ code: 'IDENTICAL_FRONT_FACE', pairIndex, firstId: a.id, secondId: b.id });
    }
    if (a.artPos.trim() && a.artPos.trim() === b.artPos.trim()) {
      issues.push({ code: 'COLLAPSED_ART_POS', pairIndex, firstId: a.id, secondId: b.id, artPos: a.artPos.trim() });
    }
  }
  return { ok: issues.length === 0, issues };
}

// Local +Z is the front plastic (side 0). Hidden faces require affirmative consent.
export function visibleVeneer({faceVisibility:v,veneerHiddenFacesApproved:approved=false}) {
  if (!v || typeof v!=='object' || Array.isArray(v) || Object.keys(v).length!==2 ||
      !['front','back'].every(k=>Object.hasOwn(v,k) && typeof v[k]==='boolean') ||
      typeof approved!=='boolean' || !(v.front || v.back))
    throw Error('Invalid veneer face visibility');
  return {frontMm:v.front || approved ? .5 : 0, backMm:v.back || approved ? .5 : 0};
}
