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

// Verify straight rectangular face grooves, including the full cutter path.
export function verifyGrooveMesh(vertices, {
  sizeMm,
  grooves,
  coreOffsetZMm = 0,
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

  for (const [grooveIndex, g] of grooves.entries()) {
    if (!g || (g.axis !== 0 && g.axis !== 1) || typeof g.highFace !== 'boolean' ||
        !Number.isFinite(g.centerMm) || !Number.isFinite(g.startMm) || !Number.isFinite(g.endMm) ||
        !Number.isFinite(g.widthMm) || !Number.isFinite(g.depthMm) ||
        g.widthMm <= 0 || g.depthMm <= 0 || g.endMm <= g.startMm) {
      throw new TypeError('Invalid groove specification');
    }
    if (g.through===true) {
      if (g.axis!==0 || g.depthMm!==t || coreOffsetZMm!==0) throw Error('Invalid cutout depth or axis');
      const code=verifyThroughWalls(pts,g,size,toleranceMm);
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
    const xs=new Set([lo[0],hi[0]]), ys=new Set([lo[1],hi[1]]);
    const strips=[];
    const constant=y=>()=>y;
    for (const g of panel.grooves??[]) if (g.through || g.highFace===high) {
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
      if (!tri.every(p=>Math.abs(p[2]-z)<=eps)) continue;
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
          throw Error('Unexplained opening on '+(high?'high':'low')+' panel face');
        last=row.top;
      }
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
