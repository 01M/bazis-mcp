// Independent native admission oracle for explicit open sections. Validate
// the prepared panel boxes and local axes from the supplied spec, not from
// plan.panels (which could alias a wrong placement). Readback later checks each
// native panel against these independently constrained placements.
function validateSectionedCabinetPlacements(layout){
  const s=layout?.spec,sections=s?.sections,t=s?.panelThicknessMm;
  if(!Array.isArray(sections)||sections.length<2||sections.length>4||
    s.shelfCount!==undefined||(s.shelfFrontInsetMm??0)!==0||s.back!==undefined||s.doors!==undefined||
    t!==16||!Array.isArray(layout.placements))return false;
  const ids=new Set(),boxes=new Map(),W=s.widthMm,H=s.heightMm,D=s.depthMm;
  if(![W,H,D].every(n=>Number.isInteger(n)&&n>0&&n<=3000)||W<=2*t||H<=2*t)return false;
  const put=(id,min,max,standing)=>boxes.set(id,{min,max,standing});
  put('side-left',[0,0,0],[t,H,D],true);put('side-right',[W-t,0,0],[W,H,D],true);
  put('bottom',[t,0,0],[W-t,t,D],false);put('top',[t,H-t,0],[W-t,H,D],false);
  let x=t,extra=sections.length-1;
  for(let i=0;i<sections.length;i++){
    const a=sections[i];
    if(!a||typeof a.id!=='string'||!/^[a-z][a-z0-9-]{0,15}$/.test(a.id)||ids.has(a.id)||
      !Number.isInteger(a.openingWidthMm)||a.openingWidthMm<1||!Number.isInteger(a.shelfCount)||a.shelfCount<0||
      a.shelfCount>8)return false;
    ids.add(a.id);extra+=a.shelfCount;
    const inset=a.shelfFrontInsetMm??0,n=a.shelfCount+1,clear=H-2*t-a.shelfCount*t;
    if(extra>8||!Number.isInteger(inset)||inset<0||inset>=D||
      (!a.shelfCount&&inset!==0)||(a.shelfCount>0&&D-inset<=1)||clear<n)return false;
    const right=x+a.openingWidthMm;
    for(let j=1;j<=a.shelfCount;j++){
      // Cumulative clear gaps: first remainder gaps are one mm taller.
      const y=t+j*Math.floor(clear/n)+Math.min(j,clear%n)+(j-1)*t;
      put('section-'+a.id+'-shelf-'+j,[x,y,inset],[right,y+t,D],false);
    }
    x=right;
    if(i<sections.length-1){
      put('partition-'+(i+1),[x,t,0],[x+t,H-t,D],true);x+=t;
    }
  }
  if(x!==W-t||boxes.size!==layout.placements.length||boxes.size>12)return false;
  const eq=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
  if(!eq(layout.blockOriginMm,[1000,0,0]))return false;
  const seen=new Set();
  for(const p of layout.placements){
    const b=boxes.get(p?.panelId);
    if(!b||seen.has(p.panelId)||p.vertical!==undefined||p.bands!==undefined)return false;
    seen.add(p.panelId);
    const [x,y,z]=b.min,[X,Y,Z]=b.max,dx=X-x,dy=Y-y,dz=Z-z;
    if(!eq(p.worldMinMm,[1000+x,y,z])||!eq(p.worldMaxMm,[1000+X,Y,Z])||
      !eq(p.faceSizeMm,b.standing?[dz,dy,dx]:[dx,dz,dy])||
      !eq(p.ownerOriginMm,b.standing?[X,y,z]:[x,y,Z])||
      !eq(p.localX,b.standing?[0,0,1]:[1,0,0])||
      !eq(p.localY,b.standing?[0,1,0]:[0,0,-1])||
      !eq(p.localZ,b.standing?[-1,0,0]:[0,1,0])||
      p.frontPlaneZ!==z||!p.band||p.band.lengthMm!==(b.standing?dy:dx)||
      p.band.thicknessMm!==1||p.band.widthMm!==16||p.band.clipPanel!==true)return false;
  }
  return true;
}

/* Operator-run synthetic geometry probe. Stop the bridge first.
 * Only run the generated private runtime copy on its fresh prepared model.
 * Shared native builder and acceptance verifier. Used only in locally prepared scripts.
 * B3D save is permitted ONLY with the separately prepared save scope.
 */
function createCabinetRuntime(localGrant) {
  'use strict';
  const fs = require('fs');
  const path = require('path').win32;
  const crypto = require('crypto');
  const fixture = 'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b';
  const material = 'МДФ тестовый 16 мм\rLAB-MDF16';
  const backMaterial = 'МДФ тестовый 6 мм\rLAB-MDF6';
  const panelMaterial = p => p.panelId === 'back' ? backMaterial : material;
  const bandsFor = p => p.bands ?? (p.band ? [{...p.band,edge:'front'}] : []);
  const reportBands = p => p.edges ?? (p.edge ? [p.edge] : []);
  const plannedBandLength = layout => [...layout.plan.fabricationDraft.frontBands,
    ...(layout.plan.fabricationDraft.doorBands??[])].reduce((n,b)=>n+b.lengthMm,0);
  const calibration = localGrant?.layout?.stage === 'edge-calibration';
  const banded = localGrant?.layout?.stage === 'banded-cabinet';
  const drilling = localGrant?.layout?.stage === 'drilling-calibration';
  const fullDrilling = localGrant?.layout?.stage === 'drilled-cabinet';
  const applyBands = calibration || banded || drilling || fullDrilling;
  const blockName = fullDrilling ? 'DRILLED_CABINET_PROBE' : drilling ? 'DRILLING_CALIBRATION_PROBE' : calibration ? 'EDGE_CALIBRATION_PROBE' : banded ? 'BANDED_CABINET_PROBE' : 'CABINET_GEOMETRY_PROBE';
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
  const v = value => [value.x, value.y, value.z];
  const vec = values => geometry3d.VectorMake(...values);
  const near = (a, b) => Number.isFinite(a) && Math.abs(a - b) < 0.001;
  const equalVec = (a, b) => a.length === b.length && a.every((n, i) => near(n, b[i]));
  const add = (a, b) => a.map((n, i) => n + b[i]);

  function assertCanonical(filename) {
    check(path.isAbsolute(filename) && same(path.resolve(filename), filename), 'Invalid canonical path.');
    for (let cursor = filename; ; cursor = path.dirname(cursor)) {
      check(!fs.lstatSync(cursor).isSymbolicLink(), 'Link in laboratory path.');
      if (path.dirname(cursor) === cursor) break;
    }
    check(same(fs.realpathSync(filename), filename), 'Noncanonical path.');
  }

  function verifySource() {
    check(localGrant && process.platform === 'win32' && apiVersion.GetRealScriptApiVersion() === 9,
      'Prepare an authorized probe on API 9.');
    check(localGrant.mode === 'mcp' || !globalThis[Symbol.for('bazis-mcp.bridge')], 'Stop the bridge first.');
    const filename = localGrant.filename;
    const lab = path.join(process.env.LOCALAPPDATA || '', 'BazisMcpLab');
    check(path.isAbsolute(lab) &&
      same(path.resolve(filename), filename) && path.basename(filename).toLowerCase() === 'model.b3d' &&
      same(path.dirname(path.dirname(filename)), lab) &&
      /^cabinet-[a-f0-9]{32}$/i.test(path.basename(path.dirname(filename))), 'Wrong laboratory document.');
    assertCanonical(filename);
    const stat = fs.statSync(filename);
    check(stat.isFile() && stat.nlink === 1 && stat.size === 31158 &&
      crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex') === fixture,
      'Source fixture changed.');
    return filename;
  }

  function verifyDisk() {
    const source = verifySource();
    check(same(currentFileData.filename, source), 'Wrong laboratory document.');
    return source;
  }

  function projection(excludedRoots = new Set()) {
    const rows = [], seen = new Set();
    function walk(list, parentUid) {
      for (let i = 0; i < list.Count; i++) {
        const o = list.Objects[i], uid = String(o.UID);
        if (excludedRoots.has(uid)) continue;
        check(rows.length < (fullDrilling ? 27 : 10) && !seen.has(uid), 'Unexpected tree.');
        seen.add(uid);
        const row = { uid, parentUid, name: o.Name, list: Boolean(o.List),
          kind: objectTypeChecker.ObjectIsPanel(o) ? 'panel' :
            objectTypeChecker.ObjectIsBlock(o) ? 'block' :
              objectTypeChecker.ObjectIsLimits(o) ? 'frame' :
              objectTypeChecker.ObjectIsFastener(o) ? 'fastener' : 'other' };
        if (row.kind === 'panel') row.panel = {
          designation: o.Designation, articlePosition: o.ArtPos, material: o.MaterialName,
          thickness: o.Thickness, size: v(o.GSize), position: v(o.Position),
          min: v(o.GabMin), max: v(o.GabMax), bent: o.Bent,
          texture: o.TextureOrientation, contour: o.Contour.Count, cuts: o.Cuts.Count,
          edges: o.Butts.Count, plastics: o.Plastics.Count, assembly: o.IsAssemblyUnit
        };
        if (row.kind === 'fastener') row.holeCount = o.Holes.Count;
        rows.push(row);
        if (row.list) walk(o, uid);
      }
    }
    walk(currentFileData.model, null);
    return rows;
  }

  function validFullLayout(layout) {
    const s = layout.spec;
    if (!s || s.panelThicknessMm !== 16 || s.frontEdgeBandThicknessMm !== 1 ||
        s.carcassJoinery !== 'dowel8x30' ||
        (s.sections===undefined&&(!Number.isInteger(s.shelfCount)||s.shelfCount<0||s.shelfCount>8)) ||
        ![s.widthMm,s.heightMm,s.depthMm].every(n=>Number.isInteger(n) && n>0 && n<=3000) ||
        !Array.isArray(layout.placements) || !Array.isArray(layout.joints) ||
        (s.sections===undefined&&layout.placements.length !== 4 + s.shelfCount + Number(s.back==='overlay6') + 2*Number(s.doors==='overlay-double16')) ||
        layout.joints.length !== 8 || new Set(layout.joints.map(j=>j.id)).size !== 8 ||
        !equalVec(layout.blockOriginMm,[1000,0,0])) return false;
    if(s.sections!==undefined){
      if(!validateSectionedCabinetPlacements(layout))return false;
      for(const joint of layout.joints)validateJoint(joint);
      return true;
    }
    const ids = ['side-left','side-right','bottom','top',
      ...Array.from({length:s.shelfCount},(_,i)=>'shelf-'+(i+1)),
      ...(s.back==='overlay6'?['back']:[]), ...(s.doors==='overlay-double16'?['door-left','door-right']:[])];
    for (const [i,p] of layout.placements.entries()) {
      if (p.panelId !== ids[i] || !p.faceSizeMm.every(n=>Number.isFinite(n) && n>0 && n<=3000) ||
          p.faceSizeMm[2] !== (p.panelId==='back'?6:16)) return false;
      const bands=bandsFor(p);
      if (p.panelId==='back') { if (bands.length!==0 || p.vertical!==true) return false; }
      else if (p.panelId.startsWith('door-')) {
        if (p.vertical!==true || bands.length!==4 || new Set(bands.map(b=>b.edge)).size!==4 ||
          bands.some(b=>!['left','right','top','bottom'].includes(b.edge) ||
            b.lengthMm!==p.faceSizeMm[['left','right'].includes(b.edge)?1:0])) return false;
      } else if (bands.length!==1 || bands[0].edge!=='front' ||
          bands[0].lengthMm!==p.faceSizeMm[i<2?1:0]) return false;
      if (bands.some(b=>b.thicknessMm!==1 || b.widthMm!==16 || b.clipPanel!==true)) return false;
    }
    for (const joint of layout.joints) validateJoint(joint);
    return true;
  }

  function verifyFixtureProjection(){
    const rows = projection(), p = rows.find(row => row.uid === '107');
    check(currentFileData.model.Count === 2 && rows.length === 3 &&
      rows.some(r => r.uid === '105' && r.kind === 'frame' && r.parentUid === null && !r.list &&
        r.name === 'Габаритная рамка') &&
      rows.some(r => r.uid === '106' && r.kind === 'block' && r.parentUid === null && r.list &&
        r.name === 'BAZIS Lab') &&
      p && p.kind === 'panel' && !p.list && p.parentUid === '106' && p.name === 'Тестовая панель',
      'Wrong baseline tree.');
    const a = p.panel;
    check(a.designation === 'LAB.01.001' && a.material === material && a.thickness === 16 &&
      equalVec(a.size, [600, 400, 16.5]) && equalVec(a.position, [0, 0, 0]) &&
      equalVec(a.min, [0, 0, 0]) && equalVec(a.max, [600, 400, 16.5]) &&
      a.contour === 4 && a.cuts === 0 && a.edges === 0 && a.plastics === 1 &&
      a.bent === false && a.texture === 0 && a.assembly === false, 'Wrong baseline panel.');
    return rows;
  }

  function preflight() {
    const filename = verifyDisk();
    const now = Date.now();
    check(Number.isSafeInteger(localGrant.expiresAt) && localGrant.expiresAt > now &&
      localGrant.expiresAt <= now + 15 * 60 * 1000, 'Probe authorization expired.');
    const layout = localGrant.layout;
    check(layout && ((layout.stage === 'nominal-geometry-only' && layout.placements.length === 6) ||
      (calibration && layout.placements.length === 2 && layout.placements.every((p,i) =>
        p.band && p.band.thicknessMm === 1 && p.band.widthMm === 16 && p.band.lengthMm === 720 &&
        p.band.clipPanel === (i === 0))) ||
      (banded && layout.placements.length === 6 && layout.placements.every(p =>
        p.band && p.band.thicknessMm === 1 && p.band.widthMm === 16 && p.band.clipPanel === true &&
        p.band.lengthMm === (p.panelId.startsWith('side-') ? 720 : 768))) ||
      (fullDrilling && validFullLayout(layout)) ||
      (drilling && layout.placements.length === 2 &&
        layout.placements.map(p => p.panelId).join(',') === 'side-left,bottom' &&
        layout.placements.every(p => p.band && p.band.clipPanel === true && p.band.thicknessMm === 1 && p.band.widthMm === 16) &&
        layout.joint?.id === 'left-bottom-front' && layout.joint.holes.length === 2)), 'Wrong probe plan.');
    check(localGrant.mode !== 'verify' &&
      (localGrant.authorizeSave !== true || fullDrilling), 'Wrong build/save scope.');
    if (localGrant.authorizeSave === true) {
      for (const name of ['save-attempted','save-result.json','export','reopen-result.json','reopen-failure.json'])
        check(!fs.existsSync(path.join(path.dirname(filename),name)), 'Save or verification already attempted.');
    }
    const marker = path.join(path.dirname(filename), fullDrilling ? 'drilled-cabinet-attempted' : drilling ? 'drilling-calibration-attempted' : calibration ? 'edge-calibration-attempted' : banded ? 'banded-cabinet-attempted' : 'geometry-attempted');
    check(!fs.existsSync(marker), 'Probe already consumed.');
    for (const name of ['probe-result.json', 'probe-failure.json'])
      check(!fs.existsSync(path.join(path.dirname(filename), name)), 'Report already exists.');
    const rows=verifyFixtureProjection();
    return { marker, rows };
  }

  // Check all four actual undirected segments, not only their count or bbox.
  function inspectContour(panel, placement) {
    const [w, h] = placement.faceSizeMm;
    const corners = [[0, 0], [w, 0], [w, h], [0, h]];
    const required = new Set(['0:1', '1:2', '2:3', '0:3']);
    const front = [];
    const segments = [];
    check(panel.Contour.Count === 4, 'Expected four contour elements.');
    for (let i = 0; i < panel.Contour.Count; i++) {
      const e = panel.Contour.Objects[i];
      check(e.IsLine(), 'Nonlinear rectangular contour.');
      const line = e.AsLine();
      const a = [line.Pos1.x, line.Pos1.y], b = [line.Pos2.x, line.Pos2.y];
      const ai = corners.findIndex(c => equalVec(a, c)), bi = corners.findIndex(c => equalVec(b, c));
      check(ai >= 0 && bi >= 0 && required.delete([ai, bi].sort((x, y) => x - y).join(':')),
        'Unexpected or duplicate contour segment.');
      const ga = v(panel.ToGlobal(vec([...a, 0]))), gb = v(panel.ToGlobal(vec([...b, 0])));
      if (near(ga[2], placement.frontPlaneZ) && near(gb[2], placement.frontPlaneZ)) front.push(i);
      segments.push({ index: i, a, b, globalA: ga, globalB: gb });
    }
    check(required.size === 0 && (placement.vertical || front.length === 1), 'Contour or front edge invalid.');
    return { segments, frontElemIndex: placement.vertical ? null : front[0] };
  }

  function readback(panel, placement, blockOrigin, edgeCount = 0) {
    const pos = add(blockOrigin, placement.ownerOriginMm);
    check(equalVec(v(panel.ToGlobal(vec([0, 0, 0]))), pos), 'Wrong global panel origin.');
    for (const [axis, local] of [[placement.localX, [1,0,0]], [placement.localY, [0,1,0]],
      [placement.localZ, [0,0,1]]]) {
      check(equalVec(v(panel.ToGlobal(vec(local))), add(pos, axis)), 'Wrong local basis.');
    }
    check(equalVec(v(panel.Position), placement.ownerOriginMm) &&
      equalVec(v(panel.GSize), placement.faceSizeMm) &&
      equalVec(v(panel.GabMin), placement.worldMinMm) && equalVec(v(panel.GabMax), placement.worldMaxMm),
      'Wrong native geometry.');
    check(panel.MaterialName === panelMaterial(placement) && panel.Thickness === placement.faceSizeMm[2] && panel.Bent === false &&
      panel.Butts.Count === edgeCount && panel.Cuts.Count === 0 && panel.Plastics.Count === 0,
      'Unexpected panel features.');
    return { panelId: placement.panelId, uid: String(panel.UID), position: v(panel.Position),
      size: v(panel.GSize), boundsMin: v(panel.GabMin), boundsMax: v(panel.GabMax),
      ...inspectContour(panel, placement) };
  }

  // Observe the rebuilt geometry without assuming which contour/size semantics
  // BAZIS uses. Manufacturing blank dimensions still need independent GUI evidence.
  function bandIndex(contour, placement, band) {
    if (band.edge==='front') return contour.frontElemIndex;
    const axis=['left','right'].includes(band.edge)?0:1;
    const bound=['left','bottom'].includes(band.edge)?0:placement.faceSizeMm[axis];
    const matches=contour.segments.filter(s=>near(s.a[axis],bound)&&near(s.b[axis],bound));
    check(matches.length===1,'Band contour segment not unique.');
    return matches[0].index;
  }

  function edgeReport(panel, placement, baseline) {
    const bands=bandsFor(placement);
    check(panel.Butts.Count===bands.length && panel.Cuts.Count===0 && panel.Plastics.Count===0 &&
      panel.Thickness===placement.faceSizeMm[2] && panel.MaterialName===panelMaterial(placement) && !panel.Bent,
      'Unexpected edge features.');
    const contour=inspectContour(panel,placement);
    check(JSON.stringify(contour.segments)===JSON.stringify(baseline.segments),'Contour changed during banding.');
    const expected=bands.map(b=>({band:b,index:bandIndex(baseline,placement,b)}));
    const edges=[];
    for (let i=0;i<panel.Butts.Count;i++) {
      const b=panel.Butts.Butts[i];
      const edge={material:b.Material,thickness:b.Thickness,width:b.Width,clipPanel:b.ClipPanel,
        allowance:b.Allowance,overhung:b.Overhung,sign:b.Sign,elemIndex:b.ElemIndex,cutIndex:b.CutIndex};
      const found=expected.findIndex(e=>e.index===edge.elemIndex);
      check(found>=0,'Unexpected or duplicate band segment.');
      const {band}=expected.splice(found,1)[0];
      check(edge.material==='LAB PVC 1' && near(edge.thickness,band.thicknessMm) &&
        near(edge.width,band.widthMm) && edge.clipPanel===band.clipPanel &&
        near(edge.allowance,0) && near(edge.overhung,0) && edge.sign==='E1' && edge.cutIndex===-1,
        'Unexpected native edge data.');
      const attached=contour.segments[edge.elemIndex];
      const lengthMm=Math.hypot(attached.b[0]-attached.a[0],attached.b[1]-attached.a[1]);
      check(near(lengthMm,band.lengthMm),'Band length mismatch.');
      if (band.edge==='front') check(near(attached.globalA[2],placement.frontPlaneZ) &&
        near(attached.globalB[2],placement.frontPlaneZ),'Wrong front edge.');
      edges.push({...edge,lengthMm,...(placement.vertical?{side:band.edge}:{})});
    }
    check(expected.length===0,'Missing band.');
    edges.sort((a,b)=>a.elemIndex-b.elemIndex);
    const size=v(panel.GSize),boundsMin=v(panel.GabMin),boundsMax=v(panel.GabMax);
    check([...size,...boundsMin,...boundsMax].every(Number.isFinite) &&
      equalVec(v(panel.Position),baseline.position),'Panel moved or invalid bounds.');
    if (bands.every(b=>b.clipPanel)) check(equalVec(size,baseline.size) &&
      equalVec(boundsMin,baseline.boundsMin) && equalVec(boundsMax,baseline.boundsMax),
      'Clipped bands changed finished envelope.');
    return {panelId:placement.panelId,uid:String(panel.UID),
      ...(placement.vertical?{edges}:{edge:edges[0]}),before:baseline,
      after:{position:v(panel.Position),size,boundsMin,boundsMax,segments:contour.segments}};
  }

  // This is a synthetic drilling carrier, not a catalog dowel or a machined solid.
  // Position/direction of THole and TDrilledHole are tested rather than assumed.
  function validateJoint(joint) {
    check(joint && /^(left|right)-(bottom|top)-(front|rear)$/.test(joint.id) &&
      Array.isArray(joint.holes) && joint.holes.length === 2, 'Invalid joint.');
    const [side, horizontal, depth] = joint.id.split('-');
    const left = side === 'left';
    const s = localGrant.layout.spec;
    const entry = [left ? 16 : s.widthMm-16, horizontal === 'bottom' ? 8 : s.heightMm-8,
      depth === 'front' ? 40 : s.depthMm-40];
    const sign = left ? -1 : 1;
    check(joint.holes.every((h,i) =>
      equalVec([h.entryMm.x,h.entryMm.y,h.entryMm.z], entry) &&
      h.panelId === ['side-' + side,horizontal][i] && h.diameterMm === 8 &&
      h.depthMm === [12,20][i] &&
      equalVec([h.direction.x,h.direction.y,h.direction.z], [[sign,0,0],[-sign,0,0]][i])),
      'Wrong synthetic joint ' + joint.id);
    return entry;
  }

  function createDrillingCarrier(block, joint) {
    const expected = joint.holes;
    const entry = validateJoint(joint);
    const fastener = objects3d.NewFastener('LAB DRILLING CARRIER D8', block);
    if (fullDrilling) fastener.Name = 'LAB.D8.' + joint.id;
    fastener.Orient(vec([0,0,1]), vec([0,1,0]));
    fastener.Position = vec(entry);
    check(equalVec(v(fastener.ToGlobal(vec([0,0,0]))), add(localGrant.layout.blockOriginMm, entry)),
      'Wrong carrier origin.');
    for (const h of expected) {
      const hole = fastener.Holes.NewHole();
      hole.Position = vec([0,0,0]);
      hole.Direction = vec([h.direction.x,h.direction.y,h.direction.z]);
      hole.Diameter = h.diameterMm;
      hole.Depth = h.depthMm;
      hole.DrillMode = fastenerOperations.holeDrillMode.blind;
    }
    fastener.ReCalcGabarits();
    fastener.Build();
    return fastener;
  }

  function holeProjection(h) {
    const row = { position: v(h.Position), direction: v(h.Direction),
      diameterMm: h.Diameter, depthMm: h.Depth, drillMode: h.DrillMode };
    check([...row.position,...row.direction,row.diameterMm,row.depthMm].every(Number.isFinite),
      'Invalid hole projection.');
    return row;
  }

  function drillingReport(fastener, created, originalPanel, joint) {
    const inputHoles = [];
    check(fastener.Holes.Count === 2, 'Wrong carrier hole count.');
    for (let i=0; i<fastener.Holes.Count; i++) inputHoles.push(holeProjection(fastener.Holes.Items[i]));
    const targets = created.map(({panel,placement}) => ({panel, panelId:placement.panelId}));
    targets.push({panel:originalPanel,panelId:'original-fixture'});
    const calc = fastenerOperations.NewHoleDrilling();
    for (const {panel} of targets) calc.AddBody(panel);
    calc.AddFastener(fastener);
    calc.DrillHoles();
    const bodies = targets.map(({panel,panelId}) => {
      const info = calc.Bodies.FindBodyInfo(panel);
      const holes = [];
      if (info) {
        check(info.Holes.Count <= 8, 'Unexpected drilled hole count.');
        for (let i=0; i<info.Holes.Count; i++) {
          const h = info.Holes.Items[i];
          const raw = holeProjection(h);
          const expected = joint.holes.find(h => h.panelId === panelId);
          const candidates = [
            {frame:'global',position:raw.position,direction:raw.direction},
            {frame:'panel-local',position:v(panel.ToGlobal(vec(raw.position))),
              direction:v(panel.NToGlobal(vec(raw.direction)))},
            {frame:'fastener-local',position:v(fastener.ToGlobal(vec(raw.position))),
              direction:v(fastener.NToGlobal(vec(raw.direction)))}
          ];
          const entry = expected && add(localGrant.layout.blockOriginMm,
            [expected.entryMm.x,expected.entryMm.y,expected.entryMm.z]);
          const direction = expected && [expected.direction.x,expected.direction.y,expected.direction.z];
          const matchingFrames = expected ? candidates.filter(c =>
            equalVec(c.position,entry) && equalVec(c.direction,direction)).map(c=>c.frame) : [];
          holes.push({ ...raw, bodyUid:String(h.Body.UID), fastenerUid:String(h.Fastener.UID),
            oldHole:holeProjection(h.OldHole), candidates, matchingFrames,
            matchesExpected: Boolean(expected && matchingFrames.length === 1 &&
              near(raw.diameterMm,expected.diameterMm) && near(raw.depthMm,expected.depthMm) &&
              raw.drillMode === fastenerOperations.holeDrillMode.blind &&
              String(h.Body.UID) === String(panel.UID) && String(h.Fastener.UID) === String(fastener.UID)) });
        }
      }
      return { panelId, uid:String(panel.UID), hasInfo:Boolean(info), holes };
    });
    const inputMatches = inputHoles.every((h,i) => equalVec(h.position,[0,0,0]) &&
      equalVec(h.direction, [joint.holes[i].direction.x,joint.holes[i].direction.y,joint.holes[i].direction.z]) &&
      near(h.diameterMm,8) && near(h.depthMm,joint.holes[i].depthMm) &&
      h.drillMode === fastenerOperations.holeDrillMode.blind);
    const matched = inputMatches && bodies.every(b => b.panelId === 'original-fixture'
      ? b.holes.length === 0 : b.holes.length === 1 && b.holes[0].matchesExpected);
    return { jointId:joint.id, carrierUid:String(fastener.UID), expected:joint.holes, inputHoles,
      bodies, matched, calculatedHoleCount:bodies.reduce((n,b)=>n+b.holes.length,0) };
  }

  // Register all bodies and all carriers in ONE native calculation. Match each
  // result to exactly one expected (joint, target, global entry, axis, depth).
  // This catches cross-drilling, duplicate results and missing holes.
  function fullDrillingReport(carriers, created, originalPanel) {
    const origin = localGrant.layout.blockOriginMm;
    const targets = created.map(({panel,placement}) => ({panel,panelId:placement.panelId}));
    targets.push({panel:originalPanel,panelId:'original-fixture'});
    const expected = [], input = [];
    const calc = fastenerOperations.NewHoleDrilling();
    for (const {panel} of targets) calc.AddBody(panel);
    for (const {joint,fastener} of carriers) {
      const uid = String(fastener.UID), entry = validateJoint(joint);
      check(fastener.Holes.Count === 2 &&
        equalVec(v(fastener.ToGlobal(vec([0,0,0]))),add(origin,entry)), 'Wrong carrier geometry.');
      const holes = [];
      for (const [i,h] of joint.holes.entries()) {
        const raw = holeProjection(fastener.Holes.Items[i]);
        const direction = [h.direction.x,h.direction.y,h.direction.z];
        check(equalVec(raw.position,[0,0,0]) && equalVec(raw.direction,direction) &&
          equalVec(v(fastener.NToGlobal(vec(raw.direction))),direction) &&
          near(raw.diameterMm,h.diameterMm) && near(raw.depthMm,h.depthMm) &&
          raw.drillMode === fastenerOperations.holeDrillMode.blind, 'Wrong carrier hole.');
        holes.push(raw);
        expected.push({ jointId:joint.id, panelId:h.panelId, fastenerUid:uid,
          position:add(origin,entry), direction, diameterMm:h.diameterMm,depthMm:h.depthMm,
          drillMode:raw.drillMode, local:raw });
      }
      input.push({jointId:joint.id,uid,holes});
      calc.AddFastener(fastener);
    }
    check(expected.length === 16 && new Set(input.map(c=>c.uid)).size === 8, 'Wrong carrier count.');
    calc.DrillHoles();
    const seen = new Set();
    const bodies = targets.map(({panel,panelId}) => {
      const info = calc.Bodies.FindBodyInfo(panel);
      const holes = [];
      if (info) {
        check(info.Holes.Count <= 32, 'Unexpected number of drilled holes.');
        for (let i=0;i<info.Holes.Count;i++) {
          const h = info.Holes.Items[i], raw = holeProjection(h);
          const fastenerUid = String(h.Fastener.UID), bodyUid = String(h.Body.UID);
          const oldHole = holeProjection(h.OldHole);
          const candidates = expected.filter(e => e.panelId === panelId && e.fastenerUid === fastenerUid &&
            equalVec(e.position,raw.position) && equalVec(e.direction,raw.direction) &&
            near(raw.diameterMm,e.diameterMm) && near(raw.depthMm,e.depthMm) &&
            raw.drillMode === e.drillMode && bodyUid === String(panel.UID) &&
            equalVec(oldHole.position,e.local.position) && equalVec(oldHole.direction,e.local.direction) &&
            near(oldHole.diameterMm,e.local.diameterMm) && near(oldHole.depthMm,e.local.depthMm) &&
            oldHole.drillMode === e.local.drillMode);
          const key = candidates.length === 1 ? candidates[0].jointId + ':' + panelId : null;
          const matchesExpected = key !== null && !seen.has(key);
          if (matchesExpected) seen.add(key);
          holes.push({...raw,bodyUid,fastenerUid,oldHole,jointId:candidates[0]?.jointId ?? null,matchesExpected});
        }
      }
      holes.sort((a,b)=>String(a.jointId).localeCompare(String(b.jointId)) ||
        a.fastenerUid.localeCompare(b.fastenerUid));
      return {panelId,uid:String(panel.UID),hasInfo:Boolean(info),holes};
    });
    const calculatedHoleCount = bodies.reduce((n,b)=>n+b.holes.length,0);
    const matched = calculatedHoleCount === 16 && seen.size === 16 && bodies.every(b =>
      b.holes.length === expected.filter(e=>e.panelId===b.panelId).length &&
      b.holes.every(h=>h.matchesExpected));
    return { coordinateFrame:'global', input,expected,bodies,matched,calculatedHoleCount };
  }

  function writeReport(run, name, report) {
    const fd = fs.openSync(path.join(run,name), 'wx');
    try {
      fs.writeFileSync(fd, JSON.stringify(report, null, 2), 'utf8');
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
  }

  function publishReport(name, report) {
    writeReport(path.dirname(verifyDisk()),name,report);
  }

  function outputDigest(filename) {
    assertCanonical(filename);
    const stat = fs.statSync(filename);
    check(stat.isFile() && stat.nlink === 1 && stat.size > 4 &&
      stat.size <= 64*1024*1024, 'Invalid laboratory output.');
    const bytes = fs.readFileSync(filename);
    check(bytes.length === stat.size && bytes.subarray(0,4).toString('ascii') === 'BZ85',
      'Invalid B3D header or length.');
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    check(sha256 !== fixture, 'Output equals source fixture.');
    return {bytes:bytes.length,sha256};
  }

  function saveCabinet(result, verifyCommitted) {
    const source = verifyDisk(), run = path.dirname(source);
    check(fullDrilling && ['build','mcp'].includes(localGrant.mode) && localGrant.authorizeSave === true &&
      Date.now() < localGrant.expiresAt && result.drilling?.matched &&
      result.nativeCalculatedHoles === 16, 'Separate save authorization required.');
    const buildMarker = path.join(run,'drilled-cabinet-attempted');
    assertCanonical(buildMarker);
    const mark = fs.statSync(buildMarker);
    check(mark.isFile() && mark.nlink === 1 && mark.size === 0, 'Invalid build marker.');
    verifyCommitted();
    const fd = fs.openSync(path.join(run,'save-attempted'),'wx');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    const dir = path.join(run,'export');
    fs.mkdirSync(dir);
    assertCanonical(dir);
    const pending = path.join(dir,'pending.b3d'), output = path.join(dir,'result.b3d');
    check(!fs.existsSync(pending) && !fs.existsSync(output), 'Output already exists.');
    modelIOOperations.SaveModelToFile(pending);
    const digest = outputDigest(pending);
    verifyDisk();
    verifyCommitted();
    fs.linkSync(pending,output);
    fs.unlinkSync(pending);
    const published = outputDigest(output);
    check(JSON.stringify(published) === JSON.stringify(digest), 'Output changed during publication.');
    const report = {status:'saved-reopen-required', saved:true, sourceUnchanged:true,
      relativePath:'export/result.b3d', ...published};
    publishReport('save-result.json',report);
    return report;
  }

  // A fresh script on a manually reopened, hash-verified output. No history
  // mutations, no save, no dependency on UIDs remaining stable across reopen.
  function inspectCabinet(approvedHardwareRoots = []) {
      const layout = localGrant.layout, model=currentFileData.model;
      const excluded = new Set(approvedHardwareRoots);
      check(excluded.size===approvedHardwareRoots.length && excluded.size<=4 &&
        (excluded.size===0 || localGrant.mode==='furniture-inspect'), 'Wrong hardware inspection scope.');
      const rows=projection(excluded);
      const roots=Array.from({length:model.Count},(_,i)=>model.Objects[i]);
      const one = (objects,predicate,message) => {
        const matches=objects.filter(predicate); check(matches.length===1,message); return matches[0];
      };
      check(roots.length===3 && rows.length===4+layout.placements.length+layout.joints.length,
        'Unexpected reopened tree.');
      const frame=one(roots,o=>objectTypeChecker.ObjectIsLimits(o)&&o.Name==='Габаритная рамка','Missing frame.');
      const original=one(roots,o=>objectTypeChecker.ObjectIsBlock(o)&&o.Name==='BAZIS Lab','Missing fixture block.');
      const block=one(roots,o=>objectTypeChecker.ObjectIsBlock(o)&&o.Name===blockName,'Missing cabinet block.');
      check(!frame.List && original.Count===1 && block.Count===layout.placements.length+layout.joints.length+excluded.size,
        'Wrong reopened ownership.');
      const fixturePanel=original.Objects[0];
      check(objectTypeChecker.ObjectIsPanel(fixturePanel) && fixturePanel.Name==='Тестовая панель' &&
        fixturePanel.Designation==='LAB.01.001' && fixturePanel.MaterialName===material &&
        fixturePanel.Thickness===16 && equalVec(v(fixturePanel.Position),[0,0,0]) &&
        equalVec(v(fixturePanel.GSize),[600,400,16.5]) &&
        equalVec(v(fixturePanel.GabMin),[0,0,0]) && equalVec(v(fixturePanel.GabMax),[600,400,16.5]) &&
        fixturePanel.Contour.Count===4 && fixturePanel.Butts.Count===0 &&
        fixturePanel.Cuts.Count===0 && fixturePanel.Plastics.Count===1 &&
        fixturePanel.Bent===false && fixturePanel.TextureOrientation===0,'Reopened fixture changed.');
      check(equalVec(v(block.ToGlobal(vec([0,0,0]))),layout.blockOriginMm),'Wrong block origin.');
      const allChildren=Array.from({length:block.Count},(_,i)=>block.Objects[i]);
      check([...excluded].every(id=>allChildren.some(o=>String(o.UID)===id && o.List &&
        !objectTypeChecker.ObjectIsPanel(o) && !objectTypeChecker.ObjectIsFastener(o))), 'Wrong excluded fitting roots.');
      const children=allChildren.filter(o=>!excluded.has(String(o.UID)));
      const created=layout.placements.map(placement=>({
        placement,panel:one(children,o=>objectTypeChecker.ObjectIsPanel(o) &&
          o.Name===placement.panelId && o.Designation==='LAB.CAB.'+placement.panelId,'Missing panel '+placement.panelId)
      }));
      const panels=created.map(({panel,placement})=>{
        const baseline=readback(panel,placement,layout.blockOriginMm,bandsFor(placement).length);
        return edgeReport(panel,placement,baseline);
      });
      const carriers=layout.joints.map(joint=>({joint,fastener:one(children,
        o=>objectTypeChecker.ObjectIsFastener(o)&&o.Name==='LAB.D8.'+joint.id,'Missing joint '+joint.id)}));
      const drilling=fullDrillingReport(carriers,created,fixturePanel);
      check(drilling.matched,'Reopened drilling mismatch.');
      const totalBandLengthMm=panels.flatMap(reportBands).reduce((n,b)=>n+b.lengthMm,0);
      check(near(totalBandLengthMm,plannedBandLength(layout)),
        'Reopened band length mismatch.');
    return {objects:rows.length,panelCount:1+created.length,bandsApplied:panels.flatMap(reportBands).length,
      totalBandLengthMm,nativeCalculatedHoles:drilling.calculatedHoleCount,panels,drilling,tree:rows};
  }

  function verifyReopened() {
    check(fullDrilling && localGrant.mode === 'verify' && localGrant.authorizeSave === false &&
      validFullLayout(localGrant.layout), 'Wrong read-only acceptance scope.');
    const run = path.dirname(verifySource());
    const output = path.join(run,'export','result.b3d');
    check(same(currentFileData.filename,output), 'Open the published result.b3d first.');
    const manifestPath = path.join(run,'save-result.json');
    assertCanonical(manifestPath);
    const stat=fs.statSync(manifestPath);
    check(stat.isFile() && stat.nlink===1 && stat.size<=4096,'Invalid save manifest.');
    const manifest = JSON.parse(fs.readFileSync(manifestPath,'utf8'));
    const digest = outputDigest(output);
    check(manifest.status==='saved-reopen-required' && manifest.saved===true &&
      manifest.relativePath==='export/result.b3d' && manifest.bytes===digest.bytes &&
      manifest.sha256===digest.sha256,'Saved B3D hash mismatch.');
    check(!fs.existsSync(path.join(run,'reopen-result.json')) &&
      !fs.existsSync(path.join(run,'reopen-failure.json')), 'Verification already recorded.');
    try {
      const inspected = inspectCabinet();
      verifySource();
      check(same(currentFileData.filename,output) &&
        JSON.stringify(outputDigest(output))===JSON.stringify(digest) &&
        JSON.stringify(projection())===JSON.stringify(inspected.tree),'Readback changed file or model.');
      writeReport(run,'reopen-result.json',{status:'reopened-verified',sourceUnchanged:true,
        ...digest,...inspected,manufacturingBlankSizesVerified:false});
    } catch (error) {
      // Only after verified output and source. No native mutation or save here.
      verifySource();
      writeReport(run,'reopen-failure.json',{status:'verification-failed',message:String(error.message)});
      throw error;
    }
  }

  function createPanels(block,layout){
      let activeMaterial = null;
      return layout.placements.map(p => {
        const name = panelMaterial(p);
        if (activeMaterial!==name) {
          materialData.SetupActiveMaterial(name,p.faceSizeMm[2],0);
          activeMaterial=name;
        }
        const panel = objects3d.NewPanel(p.faceSizeMm[0], p.faceSizeMm[1],
          objects3d.PanelOrientation.front, block);
        panel.Name = p.panelId;
        panel.Designation = 'LAB.CAB.' + p.panelId;
        panel.Orient(vec(p.localZ), vec(p.localY));
        panel.Position = vec(p.ownerOriginMm);
        panel.Build();
        return { panel, placement: p };
      });
  }
  function applyPanelBands(created){
        for (const {panel, placement} of created) {
          for (const band of bandsFor(placement)) {
            const current=inspectContour(panel,placement);
            const data = materialData.CreateButtMaterialData('LAB PVC 1',band.thicknessMm,
              band.widthMm,true,'E1',0,band.clipPanel,0);
            panelOperations.AddButt(panel,bandIndex(current,placement,band),data);
            panel.Build();
          }
        }
  }

  function build(initial, autoSave) {
    const before = JSON.stringify(initial.rows);
    let started = false, committing = false, saveStarted = false, drillingEvidence = null;
    try {
      const fresh = preflight();
      check(JSON.stringify(fresh.rows) === before, 'Baseline changed.');
      const fd = fs.openSync(fresh.marker, 'wx');
      try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      started = true;
      // This may change active material selection; not assumed to be reverted.
      const layout = localGrant.layout;
      const model = currentFileData.model;
      const block = objects3d.NewBlock(blockName, model);
      block.Position = vec(layout.blockOriginMm);
      check(equalVec(v(block.ToGlobal(vec([0,0,0]))), layout.blockOriginMm), 'Wrong block origin.');
      const created = createPanels(block,layout);
      const report = () => created.map(({ panel, placement }) => {
        check(panel.Name === placement.panelId && panel.Designation === 'LAB.CAB.' + placement.panelId,
          'Wrong panel identity.');
        return readback(panel, placement, layout.blockOriginMm);
      });
      const nominal = report();
      if (applyBands) {
        applyPanelBands(created);
      }
      const resultReport = () => applyBands
        ? created.map(({panel, placement}, i) => edgeReport(panel, placement, nominal[i]))
        : report();
      const actual = resultReport();
      let carrier = null, carriers = [];
      // Identify the fixture by verified UID, not by an unchecked traversal assumption.
      let fixturePanel = null;
      if (drilling || fullDrilling) {
        for (let i=0;i<model.Count;i++) {
          const o=model.Objects[i];
          if (String(o.UID)==='106') fixturePanel=o.Objects[0];
        }
        check(fixturePanel && String(fixturePanel.UID)==='107', 'Original fixture unavailable.');
        if (fullDrilling) {
          carriers = layout.joints.map(joint => ({joint,fastener:createDrillingCarrier(block,joint)}));
          drillingEvidence = fullDrillingReport(carriers,created,fixturePanel);
        } else {
          carrier = createDrillingCarrier(block, layout.joint);
          drillingEvidence = drillingReport(carrier, created, fixturePanel, layout.joint);
        }
        check(drillingEvidence.matched, 'Native drilling did not match expected blind holes.');
        check(JSON.stringify(resultReport()) === JSON.stringify(actual), 'Drilling changed panel geometry or bands.');
      }
      const after = projection();
      const originalIds = new Set(initial.rows.map(r => r.uid));
      const blockUid = String(block.UID);
      check(model.Count === 3 && after.length === 4 + created.length + Number(drilling) + carriers.length &&
        JSON.stringify(after.filter(r => originalIds.has(r.uid))) === before &&
        after.some(r => r.uid === blockUid && r.kind === 'block' && r.parentUid === null &&
          r.list && r.name === blockName) &&
        (!drilling || after.some(r => r.uid === String(carrier.UID) && r.kind === 'fastener' &&
          r.parentUid === blockUid && r.holeCount === 2)) &&
        carriers.every(({fastener}) => after.some(r=>r.uid===String(fastener.UID) &&
          r.kind==='fastener' && r.parentUid===blockUid && r.holeCount===2)) &&
        actual.every(r => !originalIds.has(r.uid) &&
          after.some(a => a.uid === r.uid && a.kind === 'panel' && a.parentUid === blockUid)),
        'Unexpected assembly tree or baseline change.');
      const actualBands=applyBands ? actual.flatMap(reportBands) : [];
      const totalBandLengthMm=actualBands.reduce((n,b)=>n+b.lengthMm,0);
      if (banded || fullDrilling) check(near(totalBandLengthMm,
        plannedBandLength(layout)), 'Unexpected total band length.');
      verifyDisk();
      committing = true;
      historyOperations.CommitCurrentChanges(fullDrilling ? 'BAZIS Lab: drilled cabinet' : drilling ? 'BAZIS Lab: drilling calibration' : calibration ? 'BAZIS Lab: edge calibration' :
        banded ? 'BAZIS Lab: banded cabinet' : 'BAZIS Lab: cabinet nominal geometry');
      check(JSON.stringify(projection()) === JSON.stringify(after) &&
        JSON.stringify(resultReport()) === JSON.stringify(actual), 'Commit readback changed.');
      if (drilling) check(JSON.stringify(drillingReport(carrier, created, fixturePanel, layout.joint)) ===
        JSON.stringify(drillingEvidence), 'Drilling calculation changed after commit.');
      if (fullDrilling) check(JSON.stringify(fullDrillingReport(carriers,created,fixturePanel)) ===
        JSON.stringify(drillingEvidence), 'Full drilling calculation changed after commit.');
      verifyDisk();
      const result = { stage: layout.stage, status: 'committed-in-memory', sourceUnchanged: true,
        blockUid, panels: actual, tree: after, objects: 4 + created.length + Number(drilling) + carriers.length, panelCount: 1 + created.length,
        saved: false, bandsApplied: actualBands.length, totalBandLengthMm, holesApplied: 0,
        drilling: drillingEvidence, nativeCalculatedHoles: drillingEvidence?.calculatedHoleCount ?? 0,
        manufacturingBlankSizesVerified: false };
      publishReport('probe-result.json', result);
      if (autoSave && localGrant.authorizeSave === true) {
        saveStarted = true;
        saveCabinet(result, () => {
          check(JSON.stringify(projection()) === JSON.stringify(after) &&
            JSON.stringify(resultReport()) === JSON.stringify(actual) &&
            JSON.stringify(fullDrillingReport(carriers,created,fixturePanel)) === JSON.stringify(drillingEvidence),
            'Committed cabinet changed before/after save.');
        });
      }
      console.log('[PROBE RESULT]', JSON.stringify(result));
      console.log('[SOURCE UNCHANGED] true');
      console.log('[COMMITTED IN MEMORY; INDEPENDENT READ REQUIRED]');
      return result;
    } catch (error) {
      console.error('[PROBE ERROR]', error.message);
      let rollbackProjection = null;
      if (started && !committing) {
        try {
          historyOperations.RevertCurrentChanges();
          rollbackProjection = JSON.stringify(projection()) === before;
          console.log('[ROLLBACK PROJECTION]', rollbackProjection);
        } catch { console.error('[ROLLBACK UNCONFIRMED]'); }
      } else if (committing) console.error('[COMMIT OUTCOME UNKNOWN; DO NOT RETRY]');
      // Only publish after a local attempt began and the exact source still passes
      // verification. No error report is worth bypassing the document guard.
      if (started) {
        try {
          publishReport('probe-failure.json', {
            stage: localGrant.layout.stage, status: saveStarted ? 'save-outcome-unknown' : committing ? 'commit-outcome-unknown' : 'failed',
            message: String(error.message), rollbackProjection, drilling: drillingEvidence, saved: saveStarted ? null : false, retryAllowed: false
          });
        } catch (reportError) { console.error('[FAILURE REPORT UNAVAILABLE]', reportError.message); }
      }
      throw error;
    }
  }

  // MCP state holds only JSON snapshots, never native wrappers.
  let committed = null, snapshot = null, attempted = false, saveAttempted = false;
  function canBuild() {
    return localGrant?.mode === 'mcp' && !attempted && Date.now() < localGrant.expiresAt;
  }
  function canSave() {
    return localGrant?.mode === 'mcp' && localGrant.authorizeSave === true &&
      committed !== null && !saveAttempted && Date.now() < localGrant.expiresAt;
  }
  function buildPrepared() {
    check(canBuild(), 'Build not authorized.');
    attempted = true;
    const initial = preflight();
    const result = build(initial,false);
    snapshot = JSON.stringify(inspectCabinet());
    committed = result;
    return result;
  }
  function savePrepared() {
    check(canSave(), 'Save not authorized.');
    saveAttempted = true;
    try {
      return saveCabinet(committed, () => {
        check(JSON.stringify(inspectCabinet()) === snapshot, 'Committed cabinet changed.');
      });
    } catch (error) {
      try {
        publishReport('probe-failure.json',{stage:localGrant.layout.stage,status:'save-outcome-unknown',
          message:String(error.message),saved:null,retryAllowed:false});
      } catch { /* source guard or exclusive report may deny publication */ }
      throw error;
    }
  }
  // Used only by the locally prepared integrated furniture script. No save.
  function buildForFurniture() {
    check(localGrant?.mode==='furniture-build' && localGrant.authorizeSave===false && fullDrilling &&
      localGrant.layout.spec.doors==='overlay-double16', 'Wrong furniture build scope.');
    return build(preflight(),false);
  }
  function runStandalone() {
    if (localGrant?.mode === 'verify') return verifyReopened();
    const initial = preflight();
    execution.ContinueExecution();
    setTimeout(() => {
      try { build(initial,true); } catch { /* diagnostic report already attempted */ }
      finally { execution.CancelExecution(); }
    },50);
  }
  // Geometry-only project adapter: the same trusted panel/finish primitives,
  // but no legacy laboratory drilling carriers and no fixture in the result.
  // Read only: shared by the accepted geometry worker and isolated joint probe.
  function inspectSectionPanels(original,numbered,extraObjects=0,frontPlacements=[]){
    check(validateSectionedCabinetPlacements(original),'Invalid section placements.');
    const key='bazis-mcp.section.identity',name='Shared carcass draft';
    const normalized={...original,blockOriginMm:[0,0,0],placements:original.placements.map(p=>({...p,
      worldMinMm:[p.worldMinMm[0]-1000,...p.worldMinMm.slice(1)],
      worldMaxMm:[p.worldMaxMm[0]-1000,...p.worldMaxMm.slice(1)]}))};
    const identity=o=>objectData.GetObjectUserProperties(o).get(key);
      const model=currentFileData.model;
      check(model.Count===1,'Draft contains unexpected root or laboratory fixture.');
      const block=model.Objects[0];
      check(objectTypeChecker.ObjectIsBlock(block)&&block.Name===name&&identity(block)==='carcass'&&block.List&&
        block.Count===normalized.placements.length+frontPlacements.length+extraObjects&&equalVec(v(block.ToGlobal(vec([0,0,0]))),[0,0,0]),
        'Draft carcass hierarchy differs.');
      const objects=Array.from({length:block.Count},(_,i)=>block.Objects[i]);
      const byId=new Map(objects.map(o=>[identity(o),o]));
      check(byId.size===objects.length&&new Set([String(block.UID),...objects.map(o=>String(o.UID))]).size===objects.length+1,
        'Duplicate draft identities.');
      const panelEvidence=[...normalized.placements,...frontPlacements].map(p=>{
        const o=byId.get(p.panelId);
        check(o&&objectTypeChecker.ObjectIsPanel(o)&&!o.List&&o.Name===p.panelId,'Draft panel missing: '+p.panelId);
        const base=readback(o,p,normalized.blockOriginMm,bandsFor(p).length),edge=edgeReport(o,p,base);
        const {uid:_uid,...geometry}=base;
        check(Number.isInteger(o.TextureOrientation)&&Number.isInteger(o.FrontFace),'Missing draft face/texture metadata.');
        const pos=o.ArtPos;
        if(numbered)check(typeof pos==='string'&&pos.trim().length>0,'Missing native draft position.');
        return {...geometry,...(p.vertical?{edges:edge.edges}:{edge:edge.edge}),material:o.MaterialName,thickness:o.Thickness,
          textureOrientation:o.TextureOrientation,frontFace:o.FrontFace,
          designation:o.Designation,articlePosition:pos};
      });

    return {block,objects,byId,panelEvidence};
  }

  function buildCleanSectioned(g,io){
    const original=g.layout,plan=g.plan,dir=path.dirname(g.filename),candidate=path.join(dir,'candidate.b3d');
    const key='bazis-mcp.section.identity',name='Shared carcass draft';
    const eq=productPlanner.equivalent,report=(n,o)=>io.write(path.join(dir,n),o);
    let stage='preflight',committing=false,committed=false,started=false;
    const checkScope=(expected=g.filename)=>{
      check(process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9&&
        globalThis[Symbol.for('bazis-mcp.bridge')]===Symbol.for('bazis-mcp.product-worker')&&
        same(path.dirname(dir),path.join(process.env.LOCALAPPDATA,'BazisMcpLab'))&&
        /^project-[a-f0-9]{32}$/.test(path.basename(dir))&&path.basename(g.filename)==='model.b3d'&&
        same(g.output,path.join(dir,'export','result.b3d'))&&same(currentFileData.filename,expected),
        'Wrong shared carcass worker document.');
      io.canonical(dir);io.verifyInput();
    };
    checkScope();
    const hinged=plan.schemaVersion===5,joined=hinged||plan.schemaVersion===4,jointRecipe=g.jointRecipe,basePlan=hinged?hingedSectionBasePlan(plan):plan;
    const frontPlacements=hinged?g.frontRecipe?.placements:[];
    check(localGrant.mode==='worker-section-draft'&&
      (hinged?validateHingedSectionRecipe(plan,original,jointRecipe,g.calibration,g.frontRecipe,g.hingeCatalog):
        (g.frontRecipe===undefined&&g.hingeCatalog===undefined&&(joined?validateJoinedSectionRecipe(plan,original,jointRecipe,g.calibration):validateSectionedDraftPlan(plan,original)&&g.jointRecipe===undefined&&g.calibration===undefined)))&&Date.now()<g.expiresAt,
      'Wrong shared carcass draft plan or authorization.');
    verifyFixtureProjection();
    const normalized={...original,blockOriginMm:[0,0,0],placements:original.placements.map(p=>({...p,
      worldMinMm:[p.worldMinMm[0]-1000,...p.worldMinMm.slice(1)],
      worldMaxMm:[p.worldMaxMm[0]-1000,...p.worldMaxMm.slice(1)]}))};
    const jointReport={donorRepresentations:[]};
    const mount=joined?createNativeDowelMount({...jointRecipe,panelCount:basePlan.panels},
      b=>crypto.createHash('sha256').update(b).digest('hex'),'bazis-mcp.section.identity',jointReport):null;
    const hinges=hinged?createNativeSectionHinges(g.frontRecipe,jointRecipe.bores,g.hingeCatalog,b=>crypto.createHash('sha256').update(b).digest('hex')):null;
    let originalPanels,numberingTransition,hingeNumberingTransition,diagnostic=null,preHingeGeometry;
    const withoutNumbering=rows=>rows.map(h=>({...h,rows:h.rows.map(({articlePosition,designation,...r})=>r)}));
    const unnumbered=a=>a.map(({articlePosition,...r})=>r);
    const numberingFields=a=>a.map(({articlePosition,designation,...r})=>r);
    function firstDifference(expected,actual,field){
      if(eq(expected,actual))return null;
      if(expected&&actual&&typeof expected==='object'&&typeof actual==='object'&&Array.isArray(expected)===Array.isArray(actual)){
        for(const k of new Set([...Object.keys(expected),...Object.keys(actual)])){
          const d=firstDifference(expected[k],actual[k],field+'.'+k);if(d)return d;
        }
      }
      return {field,expected:expected??null,actual:actual??null};
    }
    function comparePanels(expected,actual,allowNumbering=false){
      const project=allowNumbering?numberingFields:unnumbered;
      const a=project(expected),b=project(actual);
      if(!eq(a,b)){
        const d=firstDifference(a,b,'panelEvidence');
        const index=Number(d?.field.split('.')[1]);
        diagnostic={...d,component:expected[index]?.panelId??null,phase:stage};
        throw Error('Mounted panel geometry or finish differs: '+diagnostic.field);
      }
    }
    function compareInspection(expected,actual,message){
      if(!eq(expected,actual)){
        const d=firstDifference(expected,actual,'inspection');
        const parts=d?.field.split('.')??[];
        diagnostic={...d,component:parts[1]==='panelEvidence'?expected.panelEvidence[Number(parts[2])]?.panelId??null:null,phase:stage};
        throw Error(message+': '+diagnostic.field);
      }
    }
    function inspect(numbered,allowNumbering=false){
      if(joined){
        const r=inspectSectionPanels(original,numbered,basePlan.fittings+(hinged?plan.hinges:0),frontPlacements);
        const baseIds=new Set([...original.placements.map(p=>p.panelId),...jointRecipe.recipes.map(p=>p.fittingId)]);
        const evidence=mount.inspect({...r,objects:r.objects.filter(o=>baseIds.has(objectData.GetObjectUserProperties(o).get(key))),
          panelEvidence:r.panelEvidence.slice(0,basePlan.panels)},numbered);
        if(hinged){
          const full=hinges.inspect(r);
          compareInspection({hingeEvidence:preHingeGeometry},{hingeEvidence:withoutNumbering(full.hingeEvidence)},'Native hinge geometry changed outside mount');
          Object.assign(evidence,full,{panelEvidence:r.panelEvidence,frontAttachmentVerified:true,motionClearanceVerified:false,
            hingeCatalogId:plan.hingeCatalogId,hinges:full.hingeEvidence.length});
        }
        comparePanels(originalPanels,r.panelEvidence,allowNumbering);
        check(r.panelEvidence.every(p=>typeof p.designation==='string'),'Invalid native panel designation.');
        return {...evidence,fixtureFree:true,positionsVerified:numbered,panels:r.panelEvidence.length,calculatedHoles:evidence.bores.length,
          attachmentVerified:true,nativeMountVerified:true,physicalMeshVerified:false,jointPolicy:plan.jointPolicy,calibrationId:plan.calibrationId,
          contacts:plan.contacts,fittings:evidence.fittingEvidence.length,construction:plan.construction,
          sizeMm:[plan.spec.widthMm,plan.spec.heightMm,plan.spec.depthMm]};
      }
      const {objects,panelEvidence}=inspectSectionPanels(original,numbered);
      const calc=fastenerOperations.NewHoleDrilling();
      for(const o of objects)calc.AddBody(o);
      // No internal attachment is claimed. Verify absence of unexpected
      // native calculated drilling rather than emitting the expected zero.
      calc.DrillHoles();
      for(const o of objects){
        const info=calc.Bodies.FindBodyInfo(o);
        check(!info||info.Holes.Count===0,'Unexpected native draft drilling.');
      }
      return {fixtureFree:true,positionsVerified:numbered,panels:panelEvidence.length,calculatedHoles:0,
        attachmentVerified:false,construction:'shared-carcass-open-sections',
        sizeMm:[plan.spec.widthMm,plan.spec.heightMm,plan.spec.depthMm],panelEvidence};
    }
    function recover(){
      try{
        io.verifyInput();
        check(modelIOOperations.LoadModelFromFile(g.filename),'Draft base reload failed.');
        checkScope();verifyFixtureProjection();
        return {status:'reopened-base-verified'};
      }catch(error){return {status:'not-verified',message:String(error.message).slice(0,256)};}
    }
    try{
      fs.writeFileSync(path.join(dir,'build-attempted'),'1',{flag:'wx'});started=true;
      if(joined){
        stage='calibrated-donor';
        check(Date.now()<g.expiresAt&&modelIOOperations.LoadModelFromFile(g.calibration.path),'Cannot load calibrated donor.');
        checkScope(g.calibration.path);mount.capture(currentFileData.model);
        check(modelIOOperations.LoadModelFromFile(g.filename),'Cannot reload private fixture.');
        checkScope();verifyFixtureProjection();
      }
      stage='isolate-fixture';
      const model=currentFileData.model;
      // Exact pinned fixture and full baseline check above; only its two roots
      // are present. Delete by verified UID, not arbitrary name or selection.
      for(const id of ['106','105']){
        const matches=Array.from({length:model.Count},(_,i)=>model.Objects[i]).filter(o=>String(o.UID)===id);
        check(matches.length===1,'Fixture root changed before removal.');objects3d.DeleteObject(matches[0]);
      }
      check(model.Count===0,'Fixture removal left unexpected objects.');
      stage='construct';
      const block=objects3d.NewBlock(name,model);block.Position=vec([0,0,0]);
      objectData.AddObjectUserProperties(block,new Map([[key,'carcass']]));
      const created=createPanels(block,normalized);
      for(const {panel,placement} of created)
        objectData.AddObjectUserProperties(panel,new Map([[key,placement.panelId]]));
      applyPanelBands(created);
      if(joined){
        const r=inspectSectionPanels(original,false);
        originalPanels=r.panelEvidence;
        mount.verifyBores(mount.calculate(r),[]);
        stage='dowel-import';checkScope();check(Date.now()<g.expiresAt,'Dowel mount authorization expired.');
        mount.mount(model,r.block,g.calibration.path,()=>{stage='dowel-mount';});checkScope();
        stage='dowel-drilling';
        if(hinged){
          mount.inspect(inspectSectionPanels(original,false,basePlan.fittings),false);
          stage='front-panels';
          const frontCreated=createPanels(r.block,{placements:frontPlacements});
          for(const {panel,placement} of frontCreated)objectData.AddObjectUserProperties(panel,new Map([[key,placement.panelId]]));
          applyPanelBands(frontCreated);
          const withFronts=inspectSectionPanels(original,false,basePlan.fittings,frontPlacements);
          comparePanels(originalPanels,withFronts.panelEvidence.slice(0,basePlan.panels));
          originalPanels=withFronts.panelEvidence;
          stage='hinge-mount';
          const observed=hinges.mount(model,r.block,withFronts.byId,()=>{checkScope();check(Date.now()<g.expiresAt,'Hinge mount authorization expired.');});
          preHingeGeometry=withoutNumbering(observed.hingeEvidence);
          stage='combined-drilling';
        }
      }
      const beforeNumbering=inspect(false);
      stage='numbering';
      nativeMoventoArrange(arrangePositions,model,'allObjects');
      // BAZIS's installed numbering settings may assign or clear Designation
      // along with ArtPos. Only that explicit operation owns these fields.
      // All shape, orientation, finish and drilling checks still run here.
      if(joined){
        const afterNumbering=inspect(true,true);
        const snapshot=rows=>rows.map(p=>({...p,articlePosition:p.articlePosition??null}));
        numberingTransition={schemaVersion:1,before:snapshot(beforeNumbering.panelEvidence),after:snapshot(afterNumbering.panelEvidence)};
        if(hinged)hingeNumberingTransition={schemaVersion:1,before:beforeNumbering.hingeEvidence,after:afterNumbering.hingeEvidence};
        originalPanels=afterNumbering.panelEvidence;
        stage='numbering-check';
        nativeMoventoArrange(arrangePositions,model,'check');
        compareInspection(afterNumbering,inspect(true),'Native numbering check changed joined evidence');
      }else nativeMoventoArrange(arrangePositions,model,'check');
      const inspection=inspect(true);
      checkScope();check(Date.now()<g.expiresAt,'Draft authorization expired.');
      stage='commit';committing=true;historyOperations.CommitCurrentChanges(hinged?'Calibrated shared carcass hinged fronts':joined?'Calibrated shared carcass joints':'Shared carcass geometry draft');committed=true;
      compareInspection(inspection,inspect(true),'Draft commit changed geometry or metadata');
      stage='save';checkScope();check(Date.now()<g.expiresAt,'Draft save authorization expired.');
      fs.writeFileSync(path.join(dir,'save-attempted'),'1',{flag:'wx'});
      check(!fs.existsSync(candidate),'Draft candidate already exists.');
      modelIOOperations.SaveModelToFile(candidate);
      const file=outputDigest(candidate);io.bytes(candidate,file);checkScope();
      compareInspection(inspection,inspect(true),'Draft save changed geometry or metadata');
      stage='candidate-publication';
      return nativeCandidatePublication(candidate,g.output,file,{
        canonical:io.canonical,bytes:io.bytes,recover,
        reopen(filename){
          check(Date.now()<g.expiresAt&&modelIOOperations.LoadModelFromFile(filename),'Draft native reload failed.');
          checkScope(filename);io.bytes(filename,file);
          const actual=inspect(true);compareInspection(inspection,actual,'Draft reopened semantics differ');
          nativeMoventoArrange(arrangePositions,currentFileData.model,'check');
          compareInspection(actual,inspect(true),'Draft reopened numbering changed');
          return actual;
        },
        complete(reopened){
          io.verifyInput();
          const extra=hinged?{numberingTransition,hingeNumberingTransition}:joined?{numberingTransition}:{};
          const savedInspection={...inspection,...extra};
          const reopenedInspection={...reopened,...extra};
          report('build-result.json',{status:'saved-draft',buildMethod:hinged?'native-shared-carcass-hinges':joined?'native-shared-carcass-dowels':'native-shared-carcass-draft',file,inspection:savedInspection});
          report('reopen-result.json',{status:'reopened-draft',method:'native-reload',file,inspection:reopenedInspection});
          return {file,inspection:reopenedInspection};
        }
      });
    }catch(error){
      if(started){
        const recovery=error.recovery??recover();
        report('build-failure.json',{stage,message:String(error.message),committing,committed,recovery,
          publication:error.publication??null,diagnostic,...(joined?{lastDrilling:jointReport.lastDrilling??null,lastRepresentation:jointReport.lastRepresentation??null,numberingTransition:numberingTransition??null,...(hinged?{hingeNumberingTransition:hingeNumberingTransition??null}:{})}:{}),retryAllowed:false});
      }
      throw error;
    }
  }
  return {preflight,canBuild,canSave,buildPrepared,savePrepared,runStandalone,inspectCabinet,buildForFurniture,buildCleanSectioned,inspectSectionPanels};
}


// Locally prepared version-three project drafts use no catalog or arbitrary
// remote geometry. This validation is independent of the offline compiler.
function validateSectionedDraftPlan(plan,layout){
  if(!plan||Object.keys(plan).sort().join(',')!=='attachmentVerified,calculatedHoles,construction,engineeringApproved,manufacturingBlankSizesVerified,panels,projectId,schemaVersion,spec'||
    plan.schemaVersion!==3||plan.construction!=='shared-carcass-open-sections'||!/^(layout-)[a-f0-9]{32}$/.test(plan.projectId)||
    plan.attachmentVerified!==false||plan.engineeringApproved!==false||plan.manufacturingBlankSizesVerified!==false||
    plan.calculatedHoles!==0||layout?.stage!=='sectioned-draft'||JSON.stringify(plan.spec)!==JSON.stringify(layout.spec)||
    layout.spec.carcassJoinery!==undefined||layout.spec.frontEdgeBandThicknessMm!==1||
    !validateSectionedCabinetPlacements(layout)||plan.panels!==layout.placements.length)return false;
  return true;
}
function runCleanSectionedCabinet(g,io){
  return createCabinetRuntime({mode:'worker-section-draft',layout:g.layout}).buildCleanSectioned(g,io);
}

// Independent bounded native admission for the new locally authorized scope.
// Reconstruct all required full contacts, and check the measured bore sites
// and pair/role association independently of the offline compiler.
function validateJoinedSectionRecipe(plan,layout,recipe,calibration){
 try{
  const {jointPolicy,calibrationId,contacts,fittings,...base}=plan;
  if(plan.schemaVersion!==4||jointPolicy!=='calibrated-dowel8x30-v1'||
    !/^[a-f0-9]{64}$/.test(calibrationId)||calibration?.file?.sha256!==calibrationId||
    !validateSectionedDraftPlan({...base,schemaVersion:3,calculatedHoles:0},layout)||
    contacts!==2*plan.panels-4||fittings!==2*contacts||plan.calculatedHoles!==2*fittings||
    recipe?.contacts?.length!==contacts||recipe?.recipes?.length!==fittings||recipe?.bores?.length!==plan.calculatedHoles||
    recipe?.donors?.length!==2)return false;
  const eq=productPlanner.equivalent,near=(a,b)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<0.001;
  const box=p=>({id:p.panelId,axis:p.localZ[0]!==0?0:1,min:[p.worldMinMm[0]-1000,...p.worldMinMm.slice(1)],
   max:[p.worldMaxMm[0]-1000,...p.worldMaxMm.slice(1)]});
  const panels=layout.placements.map(box),pairs=[],volumes=[];
  for(let i=0;i<panels.length;i++)for(let j=i+1;j<panels.length;j++){
   const a=panels[i],b=panels[j];
   if(a.axis===b.axis)continue;
   const lo=a.min.map((x,k)=>Math.max(x,b.min[k])),hi=a.max.map((x,k)=>Math.min(x,b.max[k]));
   const n=[0,1].filter(k=>near(lo[k],hi[k]));
   if(n.length!==1||hi[2]<=lo[2])continue;
   const axis=n[0],receiver=a.axis===axis?a:b,edge=receiver===a?b:a,t=edge.axis;
   if(!near(lo[t],edge.min[t])||!near(hi[t],edge.max[t]))continue;
   pairs.push({ids:[a.id,b.id],receiver,edge,axis,t,lo,hi});
  }
  if(pairs.length!==contacts||!eq(recipe.contacts,pairs.map(p=>p.ids)))return false;
  const mesh={method:'native-triangle-vertices-v1',triangles:0,surfaces:0,rawBounds:null,
   sha256:'4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945'};
  const repr={kind:'native-drilling-only',holeDefinitionCount:2,mesh};
  const definitions=[
   {position:[16.5,0,0],direction:[1,0,0],diameterMm:8,depthMm:22,drillMode:2},
   {position:[16.5,0,0],direction:[-1,0,0],diameterMm:8,depthMm:10,drillMode:2}];
  const nativeFitting=f=>f?.name==='Шкант 8х30'&&f.datumMode===3&&eq(f.size,[32,8,8])&&eq(f.holeDefinitions,definitions);
  if(!recipe.donors.every((d,i)=>d.id==='joint-1-'+(i+1)&&nativeFitting(d.fitting)&&eq(d.representation,repr)))return false;
  const intersects=(a,b)=>[0,1,2].every(k=>Math.min(a.max[k],b.max[k])-Math.max(a.min[k],b.min[k])>0.001);
  for(const [i,pair] of pairs.entries())for(let j=0;j<2;j++){
   const r=recipe.recipes[2*i+j],{receiver,edge,axis,t,lo,hi}=pair,id='joint-'+(i+1)+'-'+(j+1);
   const sign=near(receiver.max[axis],edge.min[axis])?1:-1;
   const N=[0,0,0];N[axis]=sign;const T=[-N[1],N[0],0],Z=[0,0,1],point=lo.slice();
   point[t]=(lo[t]+hi[t])/2+0.25*T[t];point[2]+=[72,296][j];
   const origin=point.map((v,k)=>v-16.5*N[k]),add=v=>origin.map((x,k)=>x+v[k]);
   if(r.fittingId!==id||r.source?.family!=='section-dowel-calibration'||r.source.componentId!==calibrationId||
    r.source.fittingId!==recipe.donors[j].id||r.receiverPanelId!==receiver.id||r.edgePanelId!==edge.id||
    r.nativeMountVerified!==false||r.engineeringApproved!==false||!nativeFitting(r.fitting)||
    !eq(r.fitting.pose,[origin,add(N),add(T),add(Z)])||r.bores?.length!==2)return false;
   const envelope={min:point.map((x,k)=>k===axis?x+Math.min(-10*sign,22*sign):x-4),
    max:point.map((x,k)=>k===axis?x+Math.max(-10*sign,22*sign):x+4)};
   if(!eq(r.fitting.bounds,envelope))return false;
   for(const [body,depth,direction] of [[receiver,10,N.map(x=>-x)],[edge,22,N]]){
    const expected={panelId:body.id,fittingId:id,position:point,direction,diameterMm:8,depthMm:depth,drillMode:2};
    if(r.bores.filter(h=>eq(h,expected)).length!==1)return false;
    const end=point.map((x,k)=>x+depth*direction[k]),v={id:body.id,
     min:point.map((x,k)=>k===axis?Math.min(x,end[k]):x-4),
     max:point.map((x,k)=>k===axis?Math.max(x,end[k]):x+4)};
    if(v.min.some((x,k)=>x<body.min[k]-0.001||v.max[k]>body.max[k]+0.001)||
      panels.some(b=>b.id!==body.id&&intersects(v,b))||volumes.some(b=>b.id===body.id&&intersects(v,b)))return false;
    volumes.push(v);
   }
  }
  return eq(recipe.recipes.flatMap(r=>r.bores),recipe.bores);
 }catch{return false;}
}
