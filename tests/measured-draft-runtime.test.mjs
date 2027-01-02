import test from 'node:test';
import {reviewCatalogGeometry} from '../scripts/catalog-geometry.mjs';
import {survey} from '../fixtures/veneer-calibration.mjs';
import {calibrationRows} from '../fixtures/calibration-xml.mjs';
import {readSpecificationRows} from '../fixtures/specification-xml.mjs';
import {verifyMeasuredXmlAgainstRecipe as verifyXml} from '../scripts/measured-xml-verify.mjs';
import {solid} from '../fixtures/shelf-support-calibration.mjs';
import {strikeTriangles} from '../fixtures/measured-strike.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import {
  catalogBytes,
  compositeCatalogBytes,
  compositeHingeLocalVertices,
  compositeHingeSite,
  compositePin,
  fittingSite,
  localVertices,
  moventoCatalogBytes,
  moventoPin,
  moventoRunnerLocalVertices,
  moventoRunnerSite,
  pin
} from '../fixtures/measured-fittings.mjs';
import { property } from '../fixtures/property.mjs';
import { donorAccess, donorJoinery } from '../fixtures/measured-donors.mjs';
import { stockFaces } from '../fixtures/measured-snapshot.mjs';
import { runnerBinding, runnerProject } from '../fixtures/measured-runner-binding.mjs';
import { golaSurvey } from '../fixtures/kitchen-gola.mjs';
import { lightingSurvey } from '../fixtures/groove-snapshot.mjs';
import { compilePanelLab } from '../scripts/panel-lab.mjs';
import { verifyReceiptRecord } from '../scripts/measured-package-evidence.mjs';
import {
  MEASURED_IDENTITY_KEY,
  donorNumberingTransition,
  donorReloadTransition,
  validateMeasuredDraftRecipe,
  verifyMeasuredDraftReadback,
  compileMeasuredDraftRecipe as compile
} from '../scripts/measured-draft-plan.mjs';
import {
  bundleMeasuredDraftScript,
  loadMeasuredDraftSources
} from '../scripts/measured-draft-bundle.mjs';

const winPath = path.win32;
// These isolated native API doubles exercise individual mechanisms.
const compileMeasuredDraftRecipe=(plan,options)=>compile({orderScope:'diagnostic',...plan},options);
const vec = (x, y, z) => ({ x, y, z });
const arr = v => [v.x, v.y, v.z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];

function makeAssemblyTransfer({ id, originMm, widthMm, heightMm, depthMm, panelThicknessMm, clearHeights, doors }) {
  const t = panelThicknessMm;
  const [bx, by, bz] = originMm;
  const placements = [];
  const addPanel = (panelId, x, y, z, dx, dy, dz, side) => {
    placements.push({
      panelId,
      faceSizeMm: side ? [dz, dy, dx] : [dx, dz, dy],
      ownerOriginMm: side ? [x + dx, y, z] : [x, y, z + dz],
      localX: side ? [0, 0, 1] : [1, 0, 0],
      localY: side ? [0, 1, 0] : [0, 0, -1],
      localZ: side ? [-1, 0, 0] : [0, 1, 0],
      worldMinMm: [bx + x, by + y, bz + z],
      worldMaxMm: [bx + x + dx, by + y + dy, bz + z + dz],
      frontPlaneZ: bz + z
    });
  };
  const addDoor = (panelId, x, y, z, dx, dy, dz) => {
    placements.push({
      panelId,
      faceSizeMm: [dx, dy, dz],
      ownerOriginMm: [x, y, z],
      localX: [1, 0, 0],
      localY: [0, 1, 0],
      localZ: [0, 0, 1],
      vertical: true,
      worldMinMm: [bx + x, by + y, bz + z],
      worldMaxMm: [bx + x + dx, by + y + dy, bz + z + dz],
      frontPlaneZ: bz + z
    });
  };
  addPanel('side-left', 0, 0, 0, t, heightMm, depthMm, true);
  addPanel('side-right', widthMm - t, 0, 0, t, heightMm, depthMm, true);
  addPanel('bottom', t, 0, 0, widthMm - 2 * t, t, depthMm, false);
  addPanel('top', t, heightMm - t, 0, widthMm - 2 * t, t, depthMm, false);
  let y = t;
  for (let i = 0; i < clearHeights.length - 1; i++) {
    y = Math.round((y + clearHeights[i]) * 1000) / 1000;
    addPanel('shelf-' + (i + 1), t, y, 0, widthMm - 2 * t, t, depthMm, false);
    y = Math.round((y + t) * 1000) / 1000;
  }
  if (doors) {
    const legacy = doors === 'overlay-double16';
    const d = legacy
      ? { mode: 'overlay-double', thicknessMm: 16, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 }
      : { mode: doors.mode, thicknessMm: doors.thicknessMm, gapMm: doors.gapMm ?? 2, perimeterGapMm: doors.perimeterGapMm ?? 2, centerGapMm: doors.centerGapMm ?? 2 };
    const perimUm = Math.round(d.perimeterGapMm * 1000);
    const centerUm = Math.round(d.centerGapMm * 1000);
    const frontZ = -(Math.round(d.gapMm * 1000) + d.thicknessMm * 1000) / 1000;
    const dh = (heightMm * 1000 - 2 * perimUm) / 1000;
    if (d.mode === 'overlay-double') {
      const spanUm = widthMm * 1000 - 2 * perimUm - centerUm;
      const leftUm = legacy ? Math.floor(spanUm / 2000) * 1000 : Math.floor(spanUm / 2);
      const rightUm = spanUm - leftUm;
      addDoor('door-left', perimUm / 1000, perimUm / 1000, frontZ, leftUm / 1000, dh, d.thicknessMm);
      addDoor('door-right', (perimUm + leftUm + centerUm) / 1000, perimUm / 1000, frontZ, rightUm / 1000, dh, d.thicknessMm);
    } else {
      const pid = d.mode === 'overlay-lift' ? 'door-top'
        : d.mode === 'overlay-single-left' ? 'door-left' : 'door-right';
      addDoor(pid, perimUm / 1000, perimUm / 1000, frontZ, (widthMm * 1000 - 2 * perimUm) / 1000, dh, d.thicknessMm);
    }
  }
  return {
    id,
    spec: { widthMm, heightMm, depthMm, panelThicknessMm, shelfCount: clearHeights.length - 1, ...(doors ? { doors } : {}) },
    layout: { blockOriginMm: [bx, by, bz], placements }
  };
}

// The entrypoint has a null grant. Each case supplies its own grant, globals,
// file system and fresh realm. Mutants still compile their own source on disk.
let runtimeScript;
function createSyntheticBazisHarness({ recipe, studyCatalog=new Map(), fault = '', commitShift = 1, roundStepsBefore = 11, roundStepsAfter = 7,
    clearDesignationsOnArrange = true, clearOnCheck = false, expiresMinutes = 30, residentHostActive = false,
    residentAuthorized = false, seedBytes = null, firstUid = 300, donorFile = null }) {
  const runDirectory = winPath.join('C:\\Lab\\BazisMcpLab', seedBytes ? recipe.projectId : 'measured-' + 'b'.repeat(32));
  const startModelPath = winPath.join(runDirectory, 'Start-MeasuredDraft.b3d');
  const outputPath = winPath.join(runDirectory, 'export', recipe.projectId + '.b3d');
  const candidatePath = winPath.join(runDirectory, 'candidate.b3d');

  const files = new Map();
  const folders = new Set([runDirectory]);
  const reports = new Map();
  const events = [];
  const arrangeOptions = [];
  const salonTypeEnum = {
    none: 0, box: 1, doorLeft: 2, doorRight: 3, doorFlap: 4, doorLift: 5,
    doorSlideLeft: 6, doorSlideRight: 7, facade: 8, handle: 9, support: 10
  };
  const fixtureBytes = seedBytes ?? Buffer.from('BZ85 synthetic pinned measured-draft fixture');
  const fixtureDigest = {
    bytes: fixtureBytes.length,
    sha256: crypto.createHash('sha256').update(fixtureBytes).digest('hex')
  };
  files.set(startModelPath, fixtureBytes);
  const filename=winPath.join(runDirectory,'demo.f3d');
  const hingeFilename=winPath.join(runDirectory,'hinge71b.fr3d');
  const moventoFilename=winPath.join(runDirectory,'movento350.fr3d');
  const flipperFilename=winPath.join(runDirectory,'flipper2574.fr3d');
  const tiponFilename=winPath.join(runDirectory,'tipon956a.fr3d');
  const padFilename=winPath.join(runDirectory,'pad16.f3d');
  const targetFilename=winPath.join(runDirectory,'targetj10.f3d');
  const flipperBytes=Buffer.from('FR3D FLIPPER 2574 synthetic');
  const tiponBytes=Buffer.from('FR3D TIPON 956A synthetic');
  const padBytes=Buffer.from('F3D PAD 16mm synthetic');
  const targetBytes=Buffer.from('F3D TARGET J10 16mm synthetic');
  const flipperPin=crypto.createHash('sha256').update(flipperBytes).digest('hex');
  const tiponPin=crypto.createHash('sha256').update(tiponBytes).digest('hex');
  const padPin=crypto.createHash('sha256').update(padBytes).digest('hex');
  const targetPin=crypto.createHash('sha256').update(targetBytes).digest('hex');
  const hasRigid=Boolean(recipe.fittings?.some(f=>f.catalogId==='demo'));
  const hasHinge=Boolean(recipe.fittings?.some(f=>f.catalogId==='hinge71b'));
  const hasMovento=Boolean(recipe.fittings?.some(f=>f.catalogId==='movento350'));
  const hasFlipper=Boolean(recipe.fittings?.some(f=>f.catalogId==='flipper2574'));
  const hasTipon=Boolean(recipe.fittings?.some(f=>f.catalogId==='tipon956a'));
  const hasPad=Boolean(recipe.fittings?.some(f=>f.catalogId==='pad16'));
  const hasTarget=Boolean(recipe.fittings?.some(f=>f.catalogId==='targetj10'));
  if (hasRigid) files.set(filename,fault==='changed-pin'?Buffer.from('changed catalog'):catalogBytes);
  if (hasHinge) files.set(hingeFilename,fault==='changed-pin'?Buffer.from('changed hinge'):compositeCatalogBytes);
  if (hasMovento) files.set(moventoFilename,fault==='changed-pin'?Buffer.from('changed movento'):moventoCatalogBytes);
  if (hasFlipper) files.set(flipperFilename,flipperBytes);
  if (hasTipon) files.set(tiponFilename,tiponBytes);
  if (hasPad) files.set(padFilename,padBytes);
  if (hasTarget) files.set(targetFilename,targetBytes);
  const datumMode={face:1,faceFace:7,faceButt:3,faceEdge:4,parallelFaces:8,box:5};
  function fastener(parent,mode,properties=[],sitePos=null) {
    const support=mode===datumMode.face || mode===datumMode.faceFace;
    const pos=sitePos ?? [16,support?390:8,40];
    const holes=(support?[-1]:[-1,1]).map(x=>({
      Position:vec(0,0,0),Direction:vec(x,0,0),Diameter:6,Depth:8,DrillMode:2
    }));
    const triangles=[];
    if (mode!==datumMode.box && fault!=='no-mesh') {
      for(let i=0;i<localVertices.length;i+=3) triangles.push({
        Vertex1:vec(...localVertices[i]),Vertex2:vec(...localVertices[i+1]),Vertex3:vec(...localVertices[i+2])
      });
    }
    return attach(parent,{kind:'fastener',UID:nextUid++,Owner:parent,List:false,Name:'demo',DatumMode:mode,
      sitePos:pos,
      properties:new Map(properties),Holes:{Count:holes.length,Items:holes},ToGlobal:p=>vec(...add(pos,arr(p))),
      GabMin:vec(pos[0]-8,pos[1]-3,pos[2]-3),GabMax:vec(pos[0]+8,pos[1]+3,pos[2]+3),
      TriListsCount:1,TriCount:()=>triangles.length,TriLists:[{Count:triangles.length,Triangles:triangles}]});
  }

  function compositeHinge(parent,site,properties=[]) {
    const pos=site.position;
    const asm=attach(parent,makeList('furnAsm','CLIP top BLUMOTION',nextUid++,parent));
    asm.Position=vec(...pos);
    asm.properties=new Map(properties);
    asm.siteId=site.id;
    const thick=site.requiredMemberPatterns?.[0]==='71B9550';
    const cupName=thick?'CLIP\r71B9550 MB V250 NI':fault==='composite-wrong-article'?'Петля X71B3550Y накладная':
      site.modelGapMm===0?'70T3550.TLMB':'Петля 71B3550 накладная';
    const cupAsm=attach(asm,makeList('furnAsm',cupName,nextUid++,asm));
    const plateAsm=attach(asm,makeList('furnAsm',thick?'Plate\r'+site.requiredMemberPatterns[1]+' MPL V500 NI':'Ответная планка 173L6100',nextUid++,asm));
    for(const [k,b] of site.bores.entries()) {
      const owner=k<3?cupAsm:plateAsm;
      const rel=b.at.map((v,i)=>v-pos[i]);
      attach(owner,{kind:'fastener',UID:nextUid++,Owner:owner,List:false,Name:'Carrier '+(k+1),
        targetPanelId:b.panelId,properties:new Map(),
        Holes:{Count:1,Items:[{Position:vec(...rel),Direction:vec(...b.axis),Diameter:b.d,Depth:b.t,DrillMode:b.drillMode}]},
        ToGlobal:p=>owner.ToGlobal(p),GabMin:vec(...b.at),GabMax:vec(...b.at),
        TriListsCount:0,TriCount:()=>0,TriLists:[]});
    }
    const yShift=fault==='composite-foreign-clash'?292:0;
    const zSign=recipe.frontFacing==='+Z'?-1:1;
    const meshVerts=compositeHingeLocalVertices.map(v=>[v[0],v[1]+yShift,v[2]*zSign]);
    const worldVerts=meshVerts.map(v=>add(v,pos));
    const meshTris=[];
    for(let i=0;i<meshVerts.length;i+=3) meshTris.push({
      Vertex1:vec(...meshVerts[i]),Vertex2:vec(...meshVerts[i+1]),Vertex3:vec(...meshVerts[i+2])
    });
    const gMin=[0,1,2].map(i=>Math.min(...worldVerts.map(v=>v[i])));
    const gMax=[0,1,2].map(i=>Math.max(...worldVerts.map(v=>v[i])));
    for(let k=0;k<6;k++) {
      const tris=k===0&&fault!=='no-mesh'?meshTris:[];
      attach(cupAsm,{kind:'other',UID:nextUid++,Owner:cupAsm,List:false,Name:'Body '+(k+1),
        properties:new Map(),ToGlobal:p=>cupAsm.ToGlobal(p),
        GabMin:vec(...gMin),GabMax:vec(...gMax),
        TriListsCount:tris.length?1:0,TriCount:()=>tris.length,
        TriLists:tris.length?[{Count:tris.length,Triangles:tris}]:[]});
    }
    return asm;
  }

  function compositeMovento(parent, site, properties = [], saved = null) {
    const pos = site.position;
    const rotated = site.rotate180Y === true;
    const tandem=site.requiredMemberPatterns[0]==='560F5500B TANDEM MP ZN';
    const asm = attach(parent, makeList('furnAsm', tandem?'Kit\r550H2700.03':'MOVENTO TIP-ON BLUMOTION', nextUid++, parent));
    if (tandem) for (const hand of ['L','R'])
      attach(asm,makeList('furnAsm','Lock\rT51.1700.04KUPP\u00a0'+hand+' 100 OR',nextUid++,asm));
    // Live API 9 box-mode MountFurniture can return Position=[0,0,0] until runtime sets mounted.Position!
    if (saved) {
      asm.Position = vec(...saved.position);
      if (fault !== 'movento-lost-angle') asm.axes = saved.axes;
    }
    asm.properties = new Map(properties);
    asm.siteId = site.id;
    asm.isMovento = true;
    const frameCount = fault === 'movento-extra-frame' ? 5 : (rotated ? 2 : 1);
    for (let fi = 0; fi < frameCount; fi++) {
      attach(asm, {
        kind: 'frame', Name: 'Elastic Frame ' + (fi + 1), UID: nextUid++, Owner: asm, List: false,
        properties: new Map(), ToGlobal: p => asm.ToGlobal(p), GabMin: vec(0, 0, 0), GabMax: vec(...site.boxSize)
      });
    }
    const runnerAsm = attach(asm, makeList('furnAsm', tandem?'Rails\r560F5500B TANDEM MP ZN':'Направляющие 760H3500S 40 кг', nextUid++, asm));
    // Inward carcass direction is +Z for frontFacing='-Z' and -Z for native BAZIS frontFacing='+Z'.
    const inwardZ = recipe.frontFacing === '+Z' ? -1 : 1;
    const zSign = rotated ? -inwardZ : inwardZ;
    const toLocal = pt => [rotated ? site.boxSize[0] - pt[0] : pt[0], pt[1], pt[2] * zSign];
    const toDir = d => [rotated ? -d[0] : d[0], d[1], d[2] * zSign];
    const meshVerts = moventoRunnerLocalVertices.map(toLocal);
    const meshTris = [];
    for (let i = 0; i < meshVerts.length; i += 3) {
      meshTris.push({ Vertex1: vec(...meshVerts[i]), Vertex2: vec(...meshVerts[i + 1]), Vertex3: vec(...meshVerts[i + 2]) });
    }
    const lockRightName = fault === 'movento-lost-lock' ? 'Замок правый unknown' : 'Замок правый T51.7601 R';
    attach(asm, {
      kind: 'other', Name: tandem?'Body':'Замок левый T51.7601 L', UID: nextUid++, Owner: asm, List: false,
      properties: new Map(), ToGlobal: p => asm.ToGlobal(p),
      get GabMin() { const pts = meshVerts.map(v => arr(asm.ToGlobal(vec(...v)))); return vec(...[0, 1, 2].map(i => Math.min(...pts.map(x => x[i])))); },
      get GabMax() { const pts = meshVerts.map(v => arr(asm.ToGlobal(vec(...v)))); return vec(...[0, 1, 2].map(i => Math.max(...pts.map(x => x[i])))); },
      TriListsCount: 1, TriCount: () => meshTris.length, TriLists: [{ Count: meshTris.length, Triangles: meshTris }]
    });
    attach(asm, {
      kind: 'other', Name: tandem?'Body':lockRightName, UID: nextUid++, Owner: asm, List: false,
      properties: new Map(), ToGlobal: p => asm.ToGlobal(p),
      GabMin: vec(...pos), GabMax: vec(...pos), TriListsCount: 0, TriCount: () => 0, TriLists: []
    });
    // The four-hole 350 mm fixture has an independently dimensioned local
    // template. Exercise the actual mount transform and serialized axes.
    const calibrated = site.bores.length === 4;
    for (const [k, b] of site.bores.entries()) {
      const right = (k >= 2) !== rotated;
      const rel = tandem ? [right ? site.boxSize[0] : 0,39,k%2 ? -261 : -37]
        : calibrated ? [right ? site.boxSize[0] : 0,36,k%2 ? -255 : -35]
        : toLocal(b.at.map((v, i) => i === 2 ? (v - pos[2]) * inwardZ : v - pos[i]));
      const direction = calibrated ? [right ? 1 : -1,0,0] : toDir([b.axis[0], b.axis[1], b.axis[2] * inwardZ]);
      attach(runnerAsm, {
        kind: 'fastener', UID: nextUid++, Owner: runnerAsm, List: false, Name: 'Runner Carrier ' + (k + 1),
        targetPanelId: b.panelId, properties: new Map(),
        Holes: { Count: 1, Items: [{ Position: vec(...rel), Direction: vec(...direction), Diameter: b.d, Depth: b.t, DrillMode: b.drillMode }] },
        ToGlobal: p => runnerAsm.ToGlobal(p), GabMin: vec(...b.at), GabMax: vec(...b.at),
        TriListsCount: 0, TriCount: () => 0, TriLists: []
      });
    }
    return asm;
  }

  function rigidConnector(parent, site, properties = []) {
    const pos = site.position;
    const isPad = site.requiredMemberPatterns?.includes('2 16230 10 BL') || site.catalogId === 'pad16';
    const isTarget = site.catalogId === 'targetj10';
    const name = isPad
      ? (fault === 'pad-wrong-art' ? 'PAD unknown' : 'PAD Скрытая стяжка-шкант\r2 16230 10 BL')
      : isTarget ? 'TARGET Стяжка винтовая J10\rTARGETJ10/P16/M6'
      : 'Стяжка межсекционная M4\rVC01FNL';
    const holes = site.bores.map(b => ({
      Position: vec(...b.at.map((v, i) => v - pos[i])),
      Direction: vec(...b.axis),
      Diameter: b.d,
      Depth: b.t,
      DrillMode: b.drillMode,
      targetPanelId: b.panelId
    }));
    const tris = fault === 'connector-unexpected-mesh'
      ? [{ Vertex1: vec(0, 0, 0), Vertex2: vec(1, 0, 0), Vertex3: vec(0, 1, 0) }]
      : [];
    return attach(parent, {
      kind: 'fastener', UID: nextUid++, Owner: parent, List: false, Name: name,
      DatumMode: datumMode[site.datumMode], siteId: site.id, sitePos: pos,
      isJoineryRigid: true, properties: new Map(properties),
      Holes: { Count: holes.length, Items: holes },
      ToGlobal: p => vec(...add(pos, arr(p))),
      GabMin: vec(...pos), GabMax: vec(...pos),
      TriListsCount: tris.length ? 1 : 0, TriCount: () => tris.length,
      TriLists: tris.length ? [{ Count: tris.length, Triangles: tris }] : []
    });
  }

  function smoothSupport(parent,site,properties=[]) {
    const asm=attach(parent,makeList('furnAsm','FLIPPER',nextUid++,parent));
    asm.Position=vec(...site.position);
    asm.properties=new Map(properties);
    asm.siteId=site.id;
    const hand=site.id.includes('-left-')?1:-1;
    const plate=solid([0,15].map(x=>[[x,0,-9],[x,0,9],[x,1.2,9],[x,1.2,-9]]));
    const stud=solid([[0,4.5],[1,4.5],[1,2.9],[11,2.9]].map(([a,r])=>
      Array.from({length:8},(_,i)=>[r*Math.cos(i*Math.PI/4),r*Math.sin(i*Math.PI/4),a])));
    for (const [i,points] of [plate,stud].entries()) {
      const ToGlobal=v=>asm.ToGlobal(i?vec(hand*v.z,7-v.y,hand*v.x):vec(hand*v.x,-v.y,hand*v.z));
      const world=points.map(p=>arr(ToGlobal(vec(...p))));
      const bounds=op=>vec(...[0,1,2].map(k=>op(...world.map(p=>p[k]))));
      const triangles=[];
      for(let j=0;j<points.length;j+=3)
        triangles.push({Vertex1:vec(...points[j]),Vertex2:vec(...points[j+1]),Vertex3:vec(...points[j+2])});
      const hole=i?{Position:vec(0,0,0),Direction:vec(0,0,-1),Diameter:5,Depth:13,DrillMode:0}:
        {Position:vec(6.5,0,0),Direction:vec(0,-1,0),Diameter:15,Depth:12,DrillMode:2};
      attach(asm,{kind:'fastener',UID:nextUid++,Owner:asm,List:false,properties:new Map(),
        Name:(i?'Stud':'Housing')+'\r'+site.requiredMemberPatterns[i],targetPanelId:site.panelIds[1-i],
        resolvedDrillMode:2,Holes:{Count:1,Items:[hole]},ToGlobal,GabMin:bounds(Math.min),GabMax:bounds(Math.max),
        TriListsCount:1,TriCount:()=>triangles.length,TriLists:[{Count:triangles.length,Triangles:triangles}]});
    }
    return asm;
  }

  function compositeGeneric(parent, site, properties = []) {
    const pos = site.position;
    const isFlipper = site.catalogId === 'flipper2574';
    const asm = attach(parent, makeList('furnAsm', isFlipper ? 'FLIPPER + шток' : 'TIP-ON усиленный + планка', nextUid++, parent));
    asm.Position = vec(...pos);
    asm.DatumMode = datumMode[site.datumMode];
    asm.properties = new Map(properties);
    asm.siteId = site.id;
    const meshVerts = isFlipper
      ? [[2, 3, -3], [10, 3, -3], [6, 10, 3]]
      : [[-3, -3, -60], [3, -3, -60], [0, 3, -2]];
    const worldVerts = meshVerts.map(v => add(v, pos));
    const gMin = [0, 1, 2].map(i => Math.min(...worldVerts.map(v => v[i])));
    const gMax = [0, 1, 2].map(i => Math.max(...worldVerts.map(v => v[i])));
    const tris = [{ Vertex1: vec(...meshVerts[0]), Vertex2: vec(...meshVerts[1]), Vertex3: vec(...meshVerts[2]) }];
    for (const [k, b] of site.bores.entries()) {
      const defAt = b.definitionStandoffMm !== undefined
        ? b.at.map((v, i) => v - b.definitionStandoffMm * b.axis[i])
        : b.at;
      const defT = b.definitionStandoffMm !== undefined ? b.t + b.definitionStandoffMm : b.t;
      const rel = defAt.map((v, i) => v - pos[i]);
      const name = isFlipper
        ? (k === 0 ? 'Шток евровинт\r2574 36' : (fault === 'flipper-missing-art' ? 'FLIPPER unknown' : 'FLIPPER прозрачный\r2574 20'))
        : 'TIP-ON ДЛИННЫЙ\r956A1002 TIP-ON';
      attach(asm, {
        kind: 'fastener', UID: nextUid++, Owner: asm, List: false, Name: name,
        targetPanelId: b.panelId, properties: new Map(),
        clippedAt: b.definitionStandoffMm !== undefined ? b.at : null,
        clippedT: b.definitionStandoffMm !== undefined ? b.t : null,
        resolvedDrillMode: fault === 'auto-drill-unresolved' ? b.drillMode : (b.calculatedDrillMode ?? b.drillMode),
        Holes: { Count: 1, Items: [{ Position: vec(...rel), Direction: vec(...b.axis), Diameter: b.d, Depth: defT, DrillMode: b.drillMode }] },
        ToGlobal: p => asm.ToGlobal(p), GabMin: vec(...gMin), GabMax: vec(...gMax),
        TriListsCount: k === 0 ? 1 : 0, TriCount: () => (k === 0 ? 1 : 0),
        TriLists: k === 0 ? [{ Count: 1, Triangles: tris }] : []
      });
    }
    if (!isFlipper && fault!=='strike-missing') {
      const b=site.bores[0],sign=-b.axis[2];
      const center=[b.at[0],b.at[1],b.at[2]+sign*(b.definitionStandoffMm+(fault==='strike-in-door'?1.5:0))];
      const plate=strikeTriangles([0,0,0],sign);
      const triangles=Array.from({length:plate.length/3},(_,k)=>({
        Vertex1:vec(...plate[k*3]),Vertex2:vec(...plate[k*3+1]),Vertex3:vec(...plate[k*3+2])
      }));
      attach(asm, {
        kind: 'other', UID: nextUid++, Owner: asm, List: false, Name: 'TIP-ON пластина\r955.1008 HPL',
        properties: new Map(), ToGlobal: p => vec(...add(center,arr(p))),
        GabMin: vec(...add(center,[-9,-6.5,-1])), GabMax: vec(...add(center,[9,6.5,1])),
        TriListsCount:1,TriCount:()=>triangles.length,TriLists:[{Count:triangles.length,Triangles:triangles}]
      });
    }
    return asm;
  }

  let nextUid = firstUid;
  let activeMaterial = null;

  function makeList(kind, Name, UID, parent) {
    return {
      kind,
      Name,
      UID,
      Owner: parent,
      List: true,
      Objects: [],
      Position: vec(0, 0, 0),
      axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
      _salonType: 0,
      _animation: null,
      get SalonType() { return this._salonType; },
      set SalonType(v) {
        this._salonType = v;
        if (v === salonTypeEnum.box || v === salonTypeEnum.doorSlideLeft || v === salonTypeEnum.doorSlideRight) {
          this._animation = { AxisStart: vec(0, 0, 0), AxisEnd: vec(0, 0, 300), DoorAngle: 0, DoorShift: 0, Duration: 1 };
        } else if (v === salonTypeEnum.doorLeft || v === salonTypeEnum.doorRight ||
                   v === salonTypeEnum.doorFlap || v === salonTypeEnum.doorLift) {
          const isRight = v === salonTypeEnum.doorRight;
          this._animation = {
            AxisStart: vec(isRight ? 300 : 0, 0, 0),
            AxisEnd: vec(isRight ? 300 : 0, 800, 0),
            DoorAngle: isRight ? -90 : 90,
            DoorShift: 0,
            Duration: 1
          };
        }
      },
      HasAnimation() { return this._animation !== null; },
      get Animation() {
        if (!this._animation) {
          this._animation = { AxisStart: vec(0, 0, 0), AxisEnd: vec(0, 0, 0), DoorAngle: 0, DoorShift: 0, Duration: 1 };
        }
        return this._animation;
      },
      Orient(zVec, yVec) {
        this.axes = [cross(arr(yVec), arr(zVec)), arr(yVec), arr(zVec)];
      },
      properties: new Map(),
      get Count() { return this.Objects.length; },
      ToGlobal(v) {
        const c = arr(v), p = arr(this.Position);
        const local = vec(...p.map((coord, axis) =>
          coord + c[0] * this.axes[0][axis] + c[1] * this.axes[1][axis] + c[2] * this.axes[2][axis]
        ));
        return this.Owner ? this.Owner.ToGlobal(local) : local;
      }
    };
  }

  function attach(parent, obj) {
    parent.Objects.push(obj);
    return obj;
  }

  function donorCarrier(parent, data) {
    const o = makeList('fastener',data.Name,nextUid++,parent);
    Object.assign(o,structuredClone(data),{List:false,properties:new Map(data.properties),
      isDonor:true,TriCount:()=>0,TriListsCount:0});
    return attach(parent,o);
  }
  const saveCarrier = ({Name,DatumMode,Holes,properties,Position,axes,ArtPos}) =>
    ({Name,DatumMode,Holes,properties:[...properties],Position,axes,ArtPos});
  // Use the transformed drilling segment inside the stock, not the site's
  // expected panelId, to associate this carrier with each of its two plates.
  function enters(panel,carrier,hole) {
    const point = carrier.ToGlobal(vec(...add(arr(hole.Position),arr(hole.Direction))));
    const lo = panel.GabMin, hi = panel.GabMax;
    return ['x','y','z'].every(k=>point[k]>lo[k] && point[k]<hi[k]);
  }

  function make2dContour() {
    const objs = [];
    return {
      Objects: objs,
      get Count() { return objs.length; },
      Clear() { objs.length = 0; },
      AddLine(x1, y1, x2, y2) {
        objs.push({
          type: 'line', a: [x1, y1], b: [x2, y2],
          IsLine: () => true, IsArc: () => false,
          AsLine: () => ({ Pos1: { x: x1, y: y1 }, Pos2: { x: x2, y: y2 } })
        });
      },
      AddArc(Pos1, Pos2, Center, ArcDir) {
        objs.push({
          type: 'arc', a: [Pos1.x, Pos1.y], b: [Pos2.x, Pos2.y], c: [Center.x, Center.y], ccw: ArcDir,
          IsLine: () => false, IsArc: () => true,
          AsArc: () => ({ Pos1: { x: Pos1.x, y: Pos1.y }, Pos2: { x: Pos2.x, y: Pos2.y }, Center: { x: Center.x, y: Center.y }, ArcDir })
        });
      }
    };
  }

  function makeRoundTris(w, h, r, t, steps) {
    const low = [[0, 0, 0], [w, 0, 0]];
    for (let i = 0; i <= steps; i++) {
      const a = i / steps * Math.PI / 2;
      low.push([w - r + r * Math.cos(a), h - r + r * Math.sin(a), 0]);
    }
    low.push([0, h, 0]);
    const high = low.map(([x, y]) => [x, y, t]);
    const tris = [];
    for (let i = 0; i < low.length; i++) {
      const j = (i + 1) % low.length;
      tris.push(
        { Vertex1: vec(...low[i]), Vertex2: vec(...low[j]), Vertex3: vec(...high[i]) },
        { Vertex1: vec(...high[i]), Vertex2: vec(...low[j]), Vertex3: vec(...high[j]) }
      );
      if (i && j) {
        tris.push(
          { Vertex1: vec(...low[0]), Vertex2: vec(...low[j]), Vertex3: vec(...low[i]) },
          { Vertex1: vec(...high[0]), Vertex2: vec(...high[i]), Vertex3: vec(...high[j]) }
        );
      }
    }
    return tris;
  }

  function makeBendTris(w, h, r, t, ccw) {
    const sign = ccw ? 1 : -1;
    const sweep = w / r;
    const pts = [];
    for (const y of [0, h]) {
      for (const rad of [r, r - t]) {
        for (const a of [0, sweep * 0.25, sweep * 0.5, sweep * 0.75, sweep]) {
          pts.push(vec(rad * Math.sin(a), y, sign * (r - rad * Math.cos(a))));
        }
      }
    }
    while (pts.length % 3 !== 0) pts.push(vec(pts[0].x, pts[0].y, pts[0].z));
    const tris = [];
    for (let i = 0; i < pts.length; i += 3) {
      tris.push({ Vertex1: pts[i], Vertex2: pts[i + 1], Vertex3: pts[i + 2] });
    }
    return tris;
  }

  function makePanel(w, h, coreT, parent, uid = nextUid++) {
    const o = {
      kind: 'panel',
      Name: '',
      UID: uid,
      Owner: parent,
      List: false,
      Position: vec(0, 0, 0),
      properties: new Map(),
      Designation: '',
      ArtPos: '',
      MaterialName: activeMaterial.name,
      Thickness: coreT,
      TextureOrientation: 0,
      FrontFace: 0,
      _bent: false,
      get Bent() { return this._bent; },
      set Bent(v) {
        if (v && (!this.BentContour || this.BentContour.Count !== 1)) {
          throw new Error('Bent contour is not assigned');
        }
        this._bent = Boolean(v);
      },
      BentDirection: 0,
      BentContour: make2dContour(),
      _roundSteps: roundStepsBefore,
      Cuts: {
        Cuts: [],
        get Count() { return this.Cuts.length; }
      },
      TriLists: [],
      get TriListsCount() { return this.TriLists.length; },
      TriCount() { return this.TriLists.reduce((s, l) => s + l.Count, 0); },
      Butts: {
        Butts: [],
        get Count() { return this.Butts.length; }
      },
      Plastics: {
        Plastics: [],
        get Count() { return this.Plastics.length; }
      },
      axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
      Orient(zVec, yVec) {
        this.axes = [cross(arr(yVec), arr(zVec)), arr(yVec), arr(zVec)];
      },
      Build() {
        if (this.Bent && this.BentContour.Count === 1) {
          const arc = this.BentContour.Objects[0].AsArc();
          const r = Math.hypot(arc.Pos1.x - arc.Center.x, arc.Pos1.y - arc.Center.y);
          const tris = makeBendTris(w, h, r, this.Thickness, arc.ArcDir);
          this.TriLists = [{ Count: tris.length, Triangles: tris }];
          return;
        }
        const arcObj = this.Contour?.Objects.find(e => e.IsArc?.());
        if (arcObj) {
          const arc = arcObj.AsArc();
          const r = Math.hypot(arc.Pos1.x - arc.Center.x, arc.Pos1.y - arc.Center.y);
          const tris = makeRoundTris(w, h, r, this.Thickness, this._roundSteps);
          this.TriLists = [{ Count: tris.length, Triangles: tris }];
          return;
        }
        const t = this.Thickness + this.frontVeneerMm() + this.backVeneerMm();
        const zLo = -this.backVeneerMm();
        const zHi = this.Thickness + this.frontVeneerMm();
        const triangles = [], pockets=[];
        for (const cut of this.Cuts.Cuts) {
          const traj = cut.Trajectory.lines[0];
          const prof = cut.Contour.lines;
          if (!traj) continue;
          if (prof.length === 4) {
            const lenAxis = Math.abs(traj[1] - traj[3]) < 1e-6 ? 0 : 1;
            const crossAxis = 1 - lenAxis;
            const center = lenAxis === 0 ? traj[1] : traj[0];
            const panelLen = lenAxis === 0 ? w : h;
            const l0 = Math.max(0, Math.min(lenAxis === 0 ? traj[0] : traj[1], lenAxis === 0 ? traj[2] : traj[3]));
            const l1 = Math.min(panelLen, Math.max(lenAxis === 0 ? traj[0] : traj[1], lenAxis === 0 ? traj[2] : traj[3]));
            const profXs = prof.flatMap(l => [l[0], l[2]]);
            const profYs = prof.flatMap(l => [l[1], l[3]]);
            const halfW = (Math.max(...profXs) - Math.min(...profXs)) / 2;
            const minV = Math.min(...profYs), maxV = Math.max(...profYs);
            const fromLow = minV < zLo;
            const floorZ = fromLow ? maxV : minV;
            const ptG = (c, l, z) => (crossAxis === 0 ? vec(c, l, z) : vec(l, c, z));
            const c0 = center - halfW, c1 = center + halfW;
            const entry=minV<zLo && maxV>zHi ? undefined : fromLow?zLo:zHi;
            pockets.push(lenAxis===0?[l0,c0,l1,c1,entry]:[c0,l0,c1,l1,entry]);
            if (minV<zLo && maxV>zHi) {
              const corners=[[c0,l0],[c1,l0],[c1,l1],[c0,l1]];
              const at=(i,z)=>ptG(...corners[i%4],z);
              for (let i=0;i<4;i++) {
                const a=at(i,zLo),b=at(i+1,zLo);
                const mouth=[['x',w],['y',h]].some(([k,span])=>
                  [0,span].some(v=>Math.abs(a[k]-v)<1e-7 && Math.abs(b[k]-v)<1e-7));
                if (mouth && fault!=='sealed-notch') continue;
                if (fault==='cutout-wall' && i===2) continue;
                triangles.push({Vertex1:at(i,zLo),Vertex2:at(i+1,zLo),Vertex3:at(i+1,zHi)},
                  {Vertex1:at(i,zLo),Vertex2:at(i+1,zHi),Vertex3:at(i,zHi)});
              }
              if (fault==='cutout-cap') triangles.push({Vertex1:at(0,zHi),Vertex2:at(1,zHi),Vertex3:at(2,zHi)});
              if (fault==='cutout-duplicate') triangles.push(triangles.at(-1));
              continue;
            }
            triangles.push({ Vertex1: ptG(c0, l0, floorZ), Vertex2: ptG(c1, l0, floorZ), Vertex3: ptG(c1, l1, floorZ) });
            triangles.push({ Vertex1: ptG(c0, l0, floorZ), Vertex2: ptG(c1, l1, floorZ), Vertex3: ptG(c0, l1, floorZ) });
            const path=[[c0,l0],[c1,l0],[c1,l1],[c0,l1]];
            const at=(i,z)=>ptG(...path[i%4],z);
            for (let i=0;i<4;i++) {
              if (i===0 && l0===0 || i===2 && l1===(lenAxis===0?w:h)) continue;
              if (fault==='blind-wall' && i===1) continue;
              triangles.push({Vertex1:at(i,entry),Vertex2:at(i+1,entry),Vertex3:at(i+1,floorZ)},
                {Vertex1:at(i,entry),Vertex2:at(i+1,floorZ),Vertex3:at(i,floorZ)});
            }
            if (fault === 'groove-uncut-cavity') {
              const midZ = fromLow ? (zLo + floorZ) / 2 : (zHi + floorZ) / 2;
              triangles.push({ Vertex1: ptG(center, (l0 + l1) / 2, midZ), Vertex2: ptG(c0, l0, floorZ), Vertex3: ptG(c1, l0, floorZ) });
            }
            continue;
          }
          if (prof.length !== 3) continue;
          const axis = Math.abs(traj[1] - traj[3]) < 1e-6 ? 1 : 0;
          const base = axis === 1 ? traj[1] : traj[0];
          const panelSpan = axis === 1 ? w : h;
          const tLo = axis === 1 ? Math.min(traj[0], traj[2]) : Math.min(traj[1], traj[3]);
          const tHi = axis === 1 ? Math.max(traj[0], traj[2]) : Math.max(traj[1], traj[3]);
          const clipLo = Math.max(0, tLo), clipHi = Math.min(panelSpan, tHi);
          const max = base > 0;
          const dir = (axis ? 1 : -1) * (max ? -1 : 1);
          const verts = prof.map(l => [l[0] * dir, l[1]]);
          const minX = Math.min(...verts.map(v => v[0]));
          const maxX = Math.max(...verts.map(v => v[0]));
          const minZ = Math.min(...verts.map(v => v[1]));
          const maxZ = Math.max(...verts.map(v => v[1]));
          const hyp = prof.find(l => Math.abs(l[0] - l[2]) > 1e-6 && Math.abs(l[1] - l[3]) > 1e-6);
          if (!hyp) continue;
          const ha = [hyp[0] * dir, hyp[1]], hb = [hyp[2] * dir, hyp[3]];
          const slope = (hb[0] - ha[0]) / (hb[1] - ha[1]);
          const high = slope > 0;
          const xAtZ = z => ha[0] + slope * (z - ha[1]);
          const edge = max ? (axis === 0 ? w : h) : 0;
          const posAtZ = z => {
            const xIn = Math.max(0, xAtZ(z));
            return max ? edge - xIn : edge + xIn;
          };
          const pt = (a, s, z) => (axis === 0 ? vec(a, s, z) : vec(s, a, z));
          const p00 = pt(posAtZ(zLo), clipLo, zLo);
          const p01 = pt(posAtZ(zLo), clipHi, zLo);
          const p11 = pt(posAtZ(zHi), clipHi, zHi);
          const p10 = pt(posAtZ(zHi), clipLo, zHi);
          const edgeCut=[0,0,w,h,high?zHi:zLo];
          edgeCut[axis+(max?0:2)]=posAtZ(edgeCut[4]);
          pockets.push(edgeCut);
          triangles.push({ Vertex1: p00, Vertex2: p01, Vertex3: p11 });
          triangles.push({ Vertex1: p00, Vertex2: p11, Vertex3: p10 });
          const hasVeneer = this.frontVeneerMm() > 0 || this.backVeneerMm() > 0;
          const coplanarGrazing = hasVeneer && (minX > -0.1 || tLo > -0.1 || tHi < panelSpan + 0.1 || minZ > zLo - 0.1 || maxZ < zHi + 0.1);
          if (minZ > zLo + 0.001 || maxZ < zHi - 0.001 || coplanarGrazing || fault === 'bevel-uncut-corner') {
            const badZ = high ? zLo + this.backVeneerMm() : zHi - this.frontVeneerMm();
            triangles.push({ Vertex1: pt(edge, clipLo, badZ), Vertex2: pt(edge, clipLo + 1, badZ), Vertex3: pt(edge, clipLo, high ? zLo : zHi) });
          }
        }
        const faces=stockFaces(w,h,zLo,zHi,pockets);
        for (let i=0;i<faces.length;i+=3)
          triangles.push({Vertex1:vec(...faces[i]),Vertex2:vec(...faces[i+1]),Vertex3:vec(...faces[i+2])});
        this.TriLists = triangles.length ? [{ Count: triangles.length, Triangles: triangles }] : [];
      },
      ToGlobal(v) {
        const c = arr(v);
        const p = arr(this.Position);
        const world = p.map((coord, axis) =>
          coord + c[0] * this.axes[0][axis] + c[1] * this.axes[1][axis] + c[2] * this.axes[2][axis]
        );
        return this.Owner.ToGlobal(vec(...world));
      },
      frontVeneerMm() {
        return this.Plastics.Plastics.filter(pl => pl.Side === 0).reduce((s, pl) => s + pl.Thickness, 0);
      },
      backVeneerMm() {
        return this.Plastics.Plastics.filter(pl => pl.Side === 1).reduce((s, pl) => s + pl.Thickness, 0);
      },
      grooveBounds() {
        let minX = 0, maxX = w, minY = 0, maxY = h;
        for (const cut of this.Cuts.Cuts) {
          if (cut.Contour.lines.length !== 4 || !cut.Trajectory.lines.length) continue;
          const [x1, y1] = cut.Trajectory.lines[0];
          if (x1 < minX) minX = x1;
          if (x1 > maxX) maxX = x1;
          if (y1 < minY) minY = y1;
          if (y1 > maxY) maxY = y1;
        }
        return { minX, maxX, minY, maxY };
      },
      get GSize() {
        if (this.Bent && this.TriLists.length) {
          const vs = this.TriLists.flatMap(l => l.Triangles.flatMap(t => [arr(t.Vertex1), arr(t.Vertex2), arr(t.Vertex3)]));
          return vec(...[0, 1, 2].map(k => Math.max(...vs.map(v => v[k])) - Math.min(...vs.map(v => v[k]))));
        }
        const { minX, maxX, minY, maxY } = this.grooveBounds();
        return vec(maxX - minX, maxY - minY, this.Thickness + this.frontVeneerMm() + this.backVeneerMm());
      },
      corners() {
        if (this.Bent && this.TriLists.length) {
          return this.TriLists.flatMap(l => l.Triangles.flatMap(t =>
            [t.Vertex1, t.Vertex2, t.Vertex3].map(v => arr(this.ToGlobal(v)))
          ));
        }
        const zLo = -this.backVeneerMm();
        const zHi = this.Thickness + this.frontVeneerMm();
        const { minX, maxX, minY, maxY } = this.grooveBounds();
        return [minX, maxX].flatMap(x => [minY, maxY].flatMap(y => [zLo, zHi].map(z => arr(this.ToGlobal(vec(x, y, z))))));
      },
      get GabMin() {
        const pts = this.corners();
        return vec(...[0, 1, 2].map(i => Math.min(...pts.map(pt => pt[i]))));
      },
      get GabMax() {
        const pts = this.corners();
        return vec(...[0, 1, 2].map(i => Math.max(...pts.map(pt => pt[i]))));
      }
    };
    const pts = [[0, 0], [w, 0], [w, h], [0, h]];
    o.Contour = make2dContour();
    for (let i = 0; i < 4; i++) {
      o.Contour.AddLine(pts[i][0], pts[i][1], pts[(i + 1) % 4][0], pts[(i + 1) % 4][1]);
    }
    return attach(parent, o);
  }

  function makePinnedFixtureModel() {
    const root = makeList('model', 'model', 0, null);
    attach(root, { kind: 'frame', Name: 'Габаритная рамка', UID: 105, List: false, Owner: root });
    const block = attach(root, makeList('block', 'BAZIS Lab', 106, root));
    activeMaterial = { name: 'МДФ тестовый 16 мм\rLAB-MDF16', t: 16 };
    const panel = makePanel(600, 400, 16, block, 107);
    panel.Name = 'Тестовая панель';
    panel.Designation = 'LAB.01.001';
    panel.Plastics.Plastics.push({ Material: 'Fixture Veneer', Thickness: 0.5, Side: 0, TextureOrientation: 0 });
    return root;
  }

  function serializePanel(o) {
    return {
      name: o.Name,
      designation: o.Designation,
      artPos: o.ArtPos,
      material: o.MaterialName,
      coreThickness: o.Thickness,
      w: o.Bent ? Math.max(...o.Contour.Objects.flatMap(e => [e.a[0], e.b[0]])) : arr(o.GSize)[0],
      h: o.Bent ? Math.max(...o.Contour.Objects.flatMap(e => [e.a[1], e.b[1]])) : arr(o.GSize)[1],
      position: arr(o.Position),
      axes: o.axes,
      textureOrientation: o.TextureOrientation,
      frontFace: o.FrontFace,
      bent: o.Bent,
      bentDirection: o.BentDirection,
      roundSteps: o._roundSteps,
      contour: o.Contour.Objects.map(e => e.type === 'arc'
        ? { type: 'arc', a: e.a, b: e.b, c: e.c, ccw: e.ccw }
        : { type: 'line', a: e.a, b: e.b }),
      bendPath: o.BentContour.Objects.map(e => e.type === 'arc'
        ? { type: 'arc', a: e.a, b: e.b, c: e.c, ccw: e.ccw }
        : { type: 'line', a: e.a, b: e.b }),
      properties: [...o.properties],
      bands: o.Butts.Butts,
      plastics: o.Plastics.Plastics,
      cuts: o.Cuts.Cuts.map(c => ({
        CutType: c.CutType,
        Name: c.Name,
        Sign: c.Sign,
        traj: c.Trajectory.lines,
        prof: c.Contour.lines
      }))
    };
  }

  function serializeModel(model) {
    return JSON.stringify({
      fittings:model.Objects.filter(o=>o.kind==='fastener'||o.kind==='furnAsm').map(o=>o.kind==='furnAsm'
        ? {kind:'furnAsm',properties:[...o.properties],siteId:o.siteId,position:arr(o.Position),axes:o.axes}
        : o.isJoineryRigid
          ? {kind:'fastener',isJoineryRigid:true,properties:[...o.properties],siteId:o.siteId}
          : {kind:'fastener',properties:[...o.properties],mode:o.DatumMode,sitePos:o.sitePos}),
      assemblies: model.Objects.filter(o=>o.kind==='block').map(b => ({
        name: b.Name,
        position: arr(b.Position),
        properties: [...b.properties],
        donors: b.Objects.filter(o=>o.isDonor).map(saveCarrier),
        subBlocks: b.Objects.filter(o => o.kind === 'block').map(sb => ({
          name: sb.Name,
          position: arr(sb.Position),
          properties: [...sb.properties],
          salonType: sb._salonType,
          animation: sb._animation ? {
            axisStart: arr(sb._animation.AxisStart),
            axisEnd: arr(sb._animation.AxisEnd),
            doorAngle: sb._animation.DoorAngle,
            doorShift: sb._animation.DoorShift,
            duration: sb._animation.Duration
          } : null,
          panels: sb.Objects.map(serializePanel)
        })),
        panels: b.Objects.filter(o => o.kind === 'panel').map(serializePanel)
      }))
    });
  }

  function deserializePanel(p, owner) {
    activeMaterial = { name: p.material, t: p.coreThickness };
    const o = makePanel(p.w, p.h, p.coreThickness, owner);
    o.Name = p.name;
    o.Designation = p.designation;
    o.ArtPos = p.artPos;
    o.Position = vec(...p.position);
    o.axes = p.axes;
    o.TextureOrientation = p.textureOrientation;
    o.FrontFace = p.frontFace;
    o.properties = new Map(p.properties);
    o._roundSteps = p.roundSteps ?? roundStepsBefore;
    if (Array.isArray(p.contour) && p.contour.length) {
      o.Contour.Clear();
      for (const seg of p.contour) {
        if (seg.type === 'arc') o.Contour.AddArc({ x: seg.a[0], y: seg.a[1] }, { x: seg.b[0], y: seg.b[1] }, { x: seg.c[0], y: seg.c[1] }, seg.ccw);
        else o.Contour.AddLine(seg.a[0], seg.a[1], seg.b[0], seg.b[1]);
      }
    }
    if (Array.isArray(p.bendPath) && p.bendPath.length) {
      o.BentContour.Clear();
      for (const seg of p.bendPath) {
        if (seg.type === 'arc') o.BentContour.AddArc({ x: seg.a[0], y: seg.a[1] }, { x: seg.b[0], y: seg.b[1] }, { x: seg.c[0], y: seg.c[1] }, seg.ccw);
        else o.BentContour.AddLine(seg.a[0], seg.a[1], seg.b[0], seg.b[1]);
      }
    }
    if (p.bent) {
      o.Bent = true;
      o.BentDirection = p.bentDirection ?? 0;
    }
    o.Butts.Butts = structuredClone(p.bands);
    o.Plastics.Plastics = structuredClone(p.plastics);
    o.Cuts.Cuts = (p.cuts ?? []).map(c => ({
      CutType: c.CutType,
      Name: c.Name,
      Sign: c.Sign,
      Trajectory: { lines: structuredClone(c.traj), get Count() { return this.lines.length; } },
      Contour: { lines: structuredClone(c.prof), get Count() { return this.lines.length; } }
    }));
    o.Build();
    return o;
  }

  function deserializeModel(json, corrupt = false) {
    const data = JSON.parse(json);
    const root = makeList('model', 'model', 0, null);
    for (const asm of data.assemblies) {
      const block = attach(root, makeList('block', asm.name, nextUid++, root));
      block.Position = vec(...asm.position);
      block.properties = new Map(asm.properties);
      for (const sb of asm.subBlocks ?? []) {
        const sub = attach(block, makeList('block', sb.name, nextUid++, block));
        sub.Position = vec(...sb.position);
        sub.properties = new Map(sb.properties);
        sub._salonType = sb.salonType ?? 0;
        sub._animation = sb.animation ? {
          AxisStart: vec(...sb.animation.axisStart),
          AxisEnd: vec(...sb.animation.axisEnd),
          DoorAngle: sb.animation.doorAngle,
          DoorShift: sb.animation.doorShift,
          Duration: sb.animation.duration
        } : null;
        for (const p of sb.panels) deserializePanel(p, sub);
      }
      for (const p of asm.panels) deserializePanel(p, block);
      for (const f of asm.donors) donorCarrier(block,f);
    }
    if (fault === 'bevel-lost-cut' && root.Objects[0]) {
      const cutPanel = root.Objects[0].Objects.find(p => p.Cuts?.Count > 0);
      if (cutPanel) { cutPanel.Cuts.Cuts.pop(); cutPanel.Build(); }
    }
    for (const f of data.fittings) {
      if (f.kind === 'furnAsm') {
        const site = recipe.fittings.find(s => s.id === f.siteId);
        if (site.kind === 'runner') compositeMovento(root, site, f.properties, f);
        else if (site.diagnosticStud) smoothSupport(root,site,f.properties);
        else if (site.catalogId === 'flipper2574' || site.catalogId === 'tipon956a') compositeGeneric(root, site, f.properties);
        else compositeHinge(root, site, f.properties);
      } else if (f.isJoineryRigid) {
        const site = recipe.fittings.find(s => s.id === f.siteId);
        rigidConnector(root, site, f.properties);
      } else {
        fastener(root, f.mode, f.properties, f.sitePos);
      }
    }
    if (corrupt && root.Objects[0]?.Objects[0]) {
      root.Objects[0].Objects[0].Position.x += 2;
    }
    return root;
  }

  const startModel = () => seedBytes ? makeList('model', 'model', 0, null) : makePinnedFixtureModel();
  const nativeDoc = {
    filename: fault === 'wrong-active-doc' ? 'C:\\Customer\\order.b3d' : startModelPath,
    model: fault === 'customer-model'
      ? (() => {
          const m = makeList('model', 'model', 0, null);
          attach(m, makeList('block', 'Customer Closet', 999, m));
          return m;
        })()
      : startModel()
  };

  const mockFs = {
    lstatSync: () => ({ isSymbolicLink: () => false }),
    realpathSync: Object.assign(f => f, {native: f => f}),
    statSync: f => ({ isFile: () => files.has(f), size: files.get(f)?.length ?? 0, nlink: 1 }),
    existsSync: f => files.has(f) || folders.has(f),
    readFileSync: f => {
      assert.ok(files.has(f), 'Missing mock file: ' + f);
      return files.get(f);
    },
    writeFileSync(f, data, opts) {
      if (opts?.flag === 'wx') assert.ok(!files.has(f), 'File already exists: ' + f);
      const buf = Buffer.isBuffer(data) ? Buffer.from(data) : Buffer.from(String(data), 'utf8');
      files.set(f, buf);
      if (f.endsWith('.json')) reports.set(winPath.basename(f), JSON.parse(buf.toString('utf8')));
    },
    mkdirSync(f) {
      folders.add(f);
    },
    linkSync(src, dst) {
      assert.ok(files.has(src) && !files.has(dst));
      files.set(dst, Buffer.from(files.get(src)));
    },
    unlinkSync(f) {
      files.delete(f);
    }
  };

  if (fault === 'preexisting-attempt') {
    files.set(winPath.join(runDirectory, 'draft-attempted'), Buffer.from('1'));
  }

  const catalogEntries=[];
  const studies=new Map();
  for (const [catalogId,bytes] of studyCatalog) {
    const filename=winPath.join(runDirectory,catalogId+'.fr3d');
    files.set(filename,bytes);
    studies.set(filename,catalogId);
    catalogEntries.push({catalogId,filename,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  }
  if (donorFile) {
    const {catalogId,sha256}=recipe.fittings.find(f=>f.donor);
    const filename=winPath.join(runDirectory,donorFile.name);
    files.set(filename,donorFile.bytes);
    catalogEntries.push({catalogId,sha256,filename,bytes:donorFile.bytes.length});
  }
  if (hasRigid) catalogEntries.push({catalogId:'demo',filename,bytes:catalogBytes.length,sha256:pin});
  if (hasHinge) catalogEntries.push({catalogId:'hinge71b',filename:hingeFilename,bytes:compositeCatalogBytes.length,sha256:compositePin});
  if (hasMovento) catalogEntries.push({catalogId:'movento350',filename:moventoFilename,bytes:moventoCatalogBytes.length,sha256:moventoPin});
  if (hasFlipper) catalogEntries.push({catalogId:'flipper2574',filename:flipperFilename,bytes:flipperBytes.length,sha256:flipperPin});
  if (hasTipon) catalogEntries.push({catalogId:'tipon956a',filename:tiponFilename,bytes:tiponBytes.length,sha256:tiponPin});
  if (hasPad) catalogEntries.push({catalogId:'pad16',filename:padFilename,bytes:padBytes.length,sha256:padPin});
  if (hasTarget) catalogEntries.push({catalogId:'targetj10',filename:targetFilename,bytes:targetBytes.length,sha256:targetPin});
  if (!catalogEntries.length) catalogEntries.push({catalogId:'demo',filename,bytes:catalogBytes.length,sha256:pin});
  const grant = {
    schemaVersion: 1,
    mode: 'measured-carcass-draft',
    ...(residentAuthorized ? {resident:true} : {}),
    identityKey: MEASURED_IDENTITY_KEY,
    runDirectory,
    catalog:catalogEntries,
    startModelPath,
    outputPath,
    ...(seedBytes ? {revision: 'a'.repeat(40)} : {}),
    [seedBytes ? 'emptySeed' : 'fixture']: fault === 'fixture-digest-mismatch'
      ? { bytes: fixtureDigest.bytes, sha256: 'f'.repeat(64) }
      : fixtureDigest,
    expiresAt: fault === 'expired' ? Date.now() - 1000 : Date.now() + expiresMinutes * 60 * 1000,
    recipe
  };
  if (seedBytes) {
    const manifest = {
      schemaVersion: 1, projectId: recipe.projectId, runDirectory, startModelPath, outputPath,
      revision: grant.revision, expiresAt: grant.expiresAt, emptySeed: fixtureDigest,
      grantSha256: crypto.createHash('sha256').update(JSON.stringify(grant)).digest('hex'),
      ...(residentAuthorized ? {resident: true} : {}),
      engineeringApproved: false, productionApproved: false, manufacturingBlankSizesVerified: false, attachmentVerified: false
    };
    files.set(winPath.join(runDirectory, 'manifest.json'), Buffer.from(JSON.stringify(manifest)));
  }

  runtimeScript ??= new vm.Script(bundleMeasuredDraftScript({
    ...loadMeasuredDraftSources(), grant: null
  }).script, { filename: 'Build-MeasuredDraft.js' });
  const ctx = {
    require: name => name === 'fs' ? mockFs : name === 'path' ? path : name === 'crypto' ? crypto : null,
    process: { platform: 'win32', env: { LOCALAPPDATA: 'C:\\Lab' } },
    console,
    Date,
    currentFileData: nativeDoc,
    apiVersion: { GetRealScriptApiVersion: () => 9 },
    geometry2d: { VectorMake: (x, y) => ({ x, y }), NewContour: () => make2dContour() },
    geometry3d: { VectorMake: vec },
    objectTypeChecker: {
      ObjectIsFastener: o=>o.kind==='fastener',
      ObjectIsPanel: o => o.kind === 'panel',
      ObjectIsBlock: o => o.kind === 'block',
      ObjectIsLimits: o => o.kind === 'frame'
    },
    objects3d: {
      PanelOrientation: { front: 1 },
      CloneObject(o,parent) {
        events.push('clone:'+o.properties.get(MEASURED_IDENTITY_KEY));
        return donorCarrier(parent,saveCarrier(o));
      },
      DeleteObject(o) {
        events.push('delete:' + o.UID);
        o.Owner.Objects.splice(o.Owner.Objects.indexOf(o), 1);
      },
      NewBlock(name, parent) {
        events.push('block:' + name);
        return attach(parent, makeList('block', name, nextUid++, parent));
      },
      NewPanel(w, h, _orient, parent) {
        events.push('panel');
        return makePanel(w, h, activeMaterial.t, parent);
      }
    },
    materialData: {
      SetupActiveMaterial(name, t) {
        activeMaterial = { name, t };
      },
      CreateButtMaterialData(Material, Thickness, Width, _a, Sign, Overhung, ClipPanel, Allowance) {
        return { Material, Thickness, Width, Sign, Overhung, ClipPanel, Allowance };
      },
      CreateMaterialData(Material, Thickness, MaterialWidth = 0) {
        return { Material, Thickness, MaterialWidth };
      }
    },
    panelOperations: {
      faceType: { front: 0, back: 1 },
      cutType: { freeForm: 2 },
      AddCut(panel, CutType, Name, Sign) {
        events.push('cut:' + Sign);
        const make2d = () => {
          const lines = [];
          return { lines, get Count() { return lines.length; }, AddLine(x1, y1, x2, y2) { lines.push([x1, y1, x2, y2]); } };
        };
        const cut = { CutType, Name, Sign, Trajectory: make2d(), Contour: make2d() };
        panel.Cuts.Cuts.push(cut);
        return cut;
      },
      AddButt(panel, ElemIndex, data) {
        events.push('butt');
        panel.Butts.Butts.push({ ...data, ElemIndex, CutIndex: -1 });
      },
      AddPlastic(panel, isFront, data) {
        events.push('plastic:' + (isFront ? 'front' : 'back'));
        const entry = {
          Material: data.Material,
          Thickness: data.Thickness,
          MaterialWidth: data.MaterialWidth ?? 0,
          Side: isFront ? 0 : 1,
          TextureOrientation: 0
        };
        panel.Plastics.Plastics.push(entry);
        return entry;
      }
    },
    objectData: {
      salonType: salonTypeEnum,
      GetObjectUserProperties: o => o.properties,
      AddObjectUserProperties(o, map) {
        for (const [k, v] of map) o.properties.set(k, v);
      }
    },
    fastenerOperations: {
      datumMode,
      FindConnectedFasteners(side,end) {
        events.push('links:'+winPath.basename(nativeDoc.filename));
        assert.ok(side.properties.get(MEASURED_IDENTITY_KEY).includes('/side-'));
        assert.equal(side.Owner,end.Owner);
        return side.Owner.Objects.filter(o=>o.isDonor &&
          [side,end].every(panel=>o.Holes.Items.some(h=>enters(panel,o,h))));
      },
      CreateFurnitureInfo(file) {
        const isHingeFile=file===hingeFilename;
        const isMoventoFile=file===moventoFilename;
        const isFlipperFile=file===flipperFilename;
        const isTiponFile=file===tiponFilename;
        const isPadFile=file===padFilename;
        const isTargetFile=file===targetFilename;
        assert.ok(studies.has(file) || file===filename || isHingeFile || isMoventoFile || isFlipperFile || isTiponFile || isPadFile || isTargetFile, 'Unexpected catalog file: ' + file);
        const catId = studies.get(file) ?? (isHingeFile ? 'hinge71b' : isMoventoFile ? 'movento350' : isFlipperFile ? 'flipper2574' : isTiponFile ? 'tipon956a' : isPadFile ? 'pad16' : isTargetFile ? 'targetj10' : 'demo');
        const site=recipe.fittings.find(f=>f.catalogId===catId);
        const spec=site.datumMode;
        const mode=typeof spec==='number'?spec:datumMode[spec];
        return {FileName:file,FindDatumMode:()=>fault==='bad-datum'?99:mode};
      },
      MountFurniture(info,params) {
        events.push('mount');
        const mode=info.FindDatumMode();
        const isHingeFile=info.FileName===hingeFilename;
        const isMoventoFile=info.FileName===moventoFilename;
        const isFlipperFile=info.FileName===flipperFilename;
        const isTiponFile=info.FileName===tiponFilename;
        const isPadFile=info.FileName===padFilename;
        const isTargetFile=info.FileName===targetFilename;
        if (studies.has(info.FileName)) {
          const site=recipe.fittings.find(f=>f.catalogId===studies.get(info.FileName) &&
            f.position.every((v,i)=>Math.abs(v-arr(params.position)[i])<.001));
          assert.ok(site);
          const owner=params.furnOwner;
          if (site.kind==='runner') {
            assert.deepEqual(arr(params.boxSize),site.boxSize);
            return compositeMovento(owner,site);
          }
          if (site.kind==='connector') return rigidConnector(owner,site);
          if (site.diagnosticStud) return smoothSupport(owner,site);
          return compositeHinge(owner,site);
        }
        if (isPadFile || isTargetFile) {
          const catId = isPadFile ? 'pad16' : 'targetj10';
          const pArr = arr(params.position);
          const site = recipe.fittings.find(f => f.catalogId === catId && f.position.every((v, i) => Math.abs(v - pArr[i]) < 0.001));
          assert.ok(site, 'Matching joinery connector site not found: ' + catId);
          return rigidConnector(params.furnOwner, site);
        }
        if (isFlipperFile || isTiponFile) {
          assert.deepEqual(Object.keys(params).sort(), ['furnOwner', 'panel1', 'panel2', 'position']);
          const catId = isFlipperFile ? 'flipper2574' : 'tipon956a';
          if (isFlipperFile) {
            assert.ok(params.panel1.Name.startsWith('shelf-'), 'FLIPPER panel1 must be shelf');
            assert.ok(params.panel2.Name.startsWith('side-'), 'FLIPPER panel2 must be side');
          } else {
            assert.equal(params.panel1.Name, 'bottom', 'TIP-ON faceEdge panel1 must be body panel');
            assert.ok(params.panel2.Name.startsWith('door-'), 'TIP-ON faceEdge panel2 must be door');
          }
          const pArr = arr(params.position);
          const site = recipe.fittings.find(f => f.catalogId === catId && f.position.every((v, i) => Math.abs(v - pArr[i]) < 0.001));
          assert.ok(site, 'Matching composite catalog site not found: ' + catId);
          return compositeGeneric(params.furnOwner, site);
        }
        if (isMoventoFile) {
          assert.deepEqual(Object.keys(params).sort(),['boxSize','furnOwner','position']);
          const pArr=arr(params.position);
          const site=recipe.fittings.find(f=>f.catalogId==='movento350' &&
            f.position.every((v,i)=>Math.abs(v-pArr[i])<0.001));
          assert.ok(site, 'Matching MOVENTO runner site not found');
          assert.deepEqual(arr(params.boxSize),site.boxSize);
          return compositeMovento(params.furnOwner, site);
        }
        if (isHingeFile) {
          assert.deepEqual(Object.keys(params).sort(),['furnOwner','panel1','panel2','position']);
          assert.ok(params.panel1.Name.startsWith('side-'), 'Composite hinge panel1 must be side');
          assert.ok(params.panel2.Name.startsWith('door-'), 'Composite hinge panel2 must be door');
          const pArr=arr(params.position);
          const site=recipe.fittings.find(f=>f.catalogId==='hinge71b' &&
            f.position.every((v,i)=>Math.abs(v-pArr[i])<0.001));
          assert.ok(site, 'Matching composite hinge site not found');
          return compositeHinge(params.furnOwner,site);
        }
        const keys=mode===5?['boxSize']:mode===1?['panel1','rotationAngle']:['panel1','panel2'];
        assert.deepEqual(Object.keys(params).sort(),[...keys,'position','furnOwner'].sort());
        if (mode===datumMode.faceFace) { assert.equal(params.panel1.Name,'shelf-1'); assert.equal(params.panel2.Name,'side-left'); } else { if (params.panel1) assert.equal(params.panel1.Name,'side-left'); if (params.panel2) assert.equal(params.panel2.Name,'bottom'); }
        // panel2 checked above according to live API 9 faceFace vs faceButt order.
        const result=fastener(params.furnOwner,mode,[],arr(params.position));
        if (fault==='profile') attach(params.furnOwner,{kind:'profile',UID:nextUid++});
        return result;
      },
      NewHoleDrilling() {
        const mounted=[];
        const bodies = [];
        let drilled = false;
        return {
          AddBody: o => bodies.push(o),
          AddFastener: o=>mounted.push(o),
          DrillHoles() { events.push('drill-check'); drilled = true; },
          Bodies: {
            FindBodyInfo(o) {
              assert.equal(drilled, true);
              assert.ok(bodies.includes(o));
              if (mounted.length) {
                const hits=[];
                const panelIdentity=o.properties.get(MEASURED_IDENTITY_KEY);
                for (const f of mounted) {
                  if (f.isJoineryRigid || f.isDonor) {
                    for (const h of f.Holes.Items) {
                      if (f.isDonor ? !enters(o,f,h) : h.targetPanelId !== panelIdentity) continue;
                      const start = arr(f.ToGlobal(h.Position));
                      const end = arr(f.ToGlobal(vec(...add(arr(h.Position), arr(h.Direction)))));
                      hits.push({ Fastener: f, Body: o, Position: vec(...start),
                        Direction: vec(...end.map((v, i) => v - start[i])),
                        Diameter: h.Diameter, Depth: h.Depth, DrillMode: h.DrillMode });
                    }
                    continue;
                  }
                  if (f.targetPanelId) {
                    if (f.targetPanelId===panelIdentity) {
                      for (const h of f.Holes.Items) {
                        const start=arr(f.ToGlobal(h.Position));
                        const end=arr(f.ToGlobal(vec(...add(arr(h.Position),arr(h.Direction)))));
                        hits.push({Fastener:f,Body:o,Position:vec(...(f.clippedAt ?? start)),
                          Direction:vec(...end.map((v,i)=>v-start[i])),Diameter:h.Diameter,
                          Depth:f.clippedT ?? h.Depth,
                          DrillMode:f.resolvedDrillMode ?? h.DrillMode});
                      }
                    }
                    continue;
                  }
                  const support=f.DatumMode===1 || f.DatumMode===datumMode.faceFace;
                  const pos=f.sitePos ?? [16,support?390:8,40];
                  if (o.Name==='side-left' || (!support && o.Name==='bottom')) {
                    hits.push({Fastener:f,Body:o,Position:vec(...pos),
                      Direction:vec(o.Name==='side-left'?-1:1,0,0),Diameter:6,Depth:8,DrillMode:2});
                  }
                }
                if (hits.length) {
                  if (fault==='wrong-owner') hits[0].Fastener={UID:1};
                  if (fault==='lost-bore' && nativeDoc.filename===candidatePath) hits.length=0;
                  if (fault==='changed-bore' && nativeDoc.filename===outputPath) hits[0].Depth++;
                  if (fault === 'stale-binding-pilot' && nativeDoc.filename === candidatePath &&
                      panelIdentity === 'a/b/door-right') {
                    // Keep the new carrier definitions intact. Reintroduce just one
                    // calculated pilot from the 900 mm version into the 920 mm model.
                    const pilot = hits.find(h => h.Diameter === 2 && h.Position.y === 77.5);
                    assert.equal(pilot?.Position.x, 888);
                    pilot.Position.x = 868;
                  }
                }
                if (fault==='null-shelf' && o.Name==='shelf-1') return null;
                if (fault==='null-side' && o.Name==='side-left') return null;
                if (fault==='missing-empty' && !hits.length) return undefined;
                if (fault==='malformed-shelf' && o.Name==='shelf-1') return {};
                return {Holes:{Count:hits.length,Items:hits}};
              }
              return { Holes: { Count: fault === 'unexpected-hole' && o === bodies[0] ? 1 : 0 } };
            }
          }
        };
      }
    },
    arrangePositions: {
      ArrangeMode: { allObjects: 1, check: 2 },
      ArrangeAccuarcy: { thousandth: 3 },
      NewArranger() {
        const parameters = { options: { LoadFromSettings() {} } };
        return {
          parameters,
          errors: [],
          ArrangeObjects() {
            events.push(parameters.arrangeMode === 1 ? 'arrange:all' : 'arrange:check');
            arrangeOptions.push({ ...parameters.options });
            if (fault === 'numbering-fail') return false;
            const collectBlockPanels = block => block.Objects.flatMap(o =>
              o.kind === 'panel' ? [o] : o.kind === 'block' ? o.Objects.filter(c => c.kind === 'panel') : []
            );
            const allPanels = nativeDoc.model.Objects.filter(b => b.kind === 'block').flatMap(collectBlockPanels);
            if (parameters.arrangeMode === 1) {
              let pos = 1;
              for (const o of allPanels) {
                o.ArtPos = fault === 'bevel-collapsed-artpos' && o.Cuts?.Count > 0 ? '99' : String(pos++);
                if (clearDesignationsOnArrange) o.Designation = '';
              }
              for (const b of nativeDoc.model.Objects) for (const o of b.Objects??[])
                if (o.isDonor) o.ArtPos=o.Name.includes('7x50')?'S':'D';
            } else {
              if (clearOnCheck) for (const panel of allPanels) panel.Designation = '';
              if (fault === 'check-artpos') allPanels[0].ArtPos = 'changed';
              if (fault === 'check-replaced') allPanels[0].Designation = 'foreign';
              if (fault === 'check-uid') allPanels[0].UID = allPanels[1].UID;
            }
            return true;
          }
        };
      }
    },
    historyOperations: {
      CommitCurrentChanges(label) {
        events.push('commit:' + label);
        if (fault === 'commit-corrupt' && nativeDoc.model.Objects[0]?.Objects[0]) {
          nativeDoc.model.Objects[0].Objects[0].Position.y += commitShift;
        }
        if (fault === 'round-commit-retessellate') {
          for (const b of nativeDoc.model.Objects.filter(o => o.kind === 'block')) {
            for (const p of b.Objects.filter(o => o.kind === 'panel')) {
              if (p.Contour.Objects.some(e => e.IsArc?.())) {
                p._roundSteps = roundStepsAfter;
                p.Build();
              }
            }
          }
        }
      }
    },
    modelIOOperations: {
      LoadFileIntoCurrentModel(filename,staging) {
        events.push('donor:'+winPath.basename(filename));
        assert.equal(staging.Owner,nativeDoc.model);
        const hole=(x,sign,Diameter,Depth,DrillMode)=>({
          Position:vec(x,0,0),Direction:vec(sign,0,0),Diameter,Depth,DrillMode
        });
        const nested=attach(staging,makeList('block','Samples',nextUid++,staging));
        for (const [kind,Name,Items] of [
          ['connector','Test screw 7x50\rSCREW-S',[hole(0,1,8,donorFile.throughT,1),hole(16,1,5,35,2)]],
          ['dowel','Test pin 8x30\rPIN-S',[hole(16,1,8,20,2),hole(16,-1,8,10,2)]]
        ]) donorCarrier(nested,{Name,DatumMode:3,Holes:{Count:Items.length,Items},
          properties:[[MEASURED_IDENTITY_KEY,'D187L/'+kind+'/1']]});
        return true;
      },
      SaveModelToFile(filepath) {
        events.push('save:' + winPath.basename(filepath));
        const serialized = serializeModel(nativeDoc.model);
        files.set(filepath, Buffer.from('BZ85' + serialized, 'utf8'));
      },
      LoadModelFromFile(filepath) {
        const base = winPath.basename(filepath);
        events.push('load:' + base);
        if (!files.has(filepath)) return false;
        nativeDoc.filename = filepath;
        if (filepath === startModelPath) {
          nativeDoc.model = startModel();
          return true;
        }
        const corrupt =
          (fault === 'candidate-reload-corrupt' && filepath === candidatePath) ||
          (fault === 'published-reload-corrupt' && filepath === outputPath);
        nativeDoc.model = deserializeModel(files.get(filepath).toString('utf8', 4), corrupt);
        if (fault === 'swap-panel-keys' && filepath === outputPath) {
          const [left,right] = nativeDoc.model.Objects[0].Objects;
          const key = left.properties.get(MEASURED_IDENTITY_KEY);
          left.properties.set(MEASURED_IDENTITY_KEY, right.properties.get(MEASURED_IDENTITY_KEY));
          right.properties.set(MEASURED_IDENTITY_KEY, key);
        }
        const fitting=nativeDoc.model.Objects.find(o=>o.kind==='fastener');
        if(fitting && fault==='shift-mesh' && filepath===candidatePath) fitting.TriLists[0].Triangles[0].Vertex1.x+=0.1;
        if(fitting && fault==='lost-identity' && filepath===outputPath) fitting.properties.clear();
        const comp=nativeDoc.model.Objects.find(o=>o.kind==='furnAsm');
        if (fault==='strike-invalid-reload' && filepath===candidatePath) {
          const kit=nativeDoc.model.Objects.find(o=>o.siteId==='magnet');
          kit.Objects[1].TriLists[0].Count++;
        }
        if(comp && fault==='composite-lost-carrier' && filepath===candidatePath) comp.Objects[1].Objects.pop();
        if(comp && fault==='composite-lost-member' && filepath===outputPath) comp.Objects[0].Objects.pop();
        if(comp && fault==='composite-lost-identity' && filepath===outputPath) comp.properties.clear();
        const subBlocks = nativeDoc.model.Objects
          .filter(o => o.kind === 'block')
          .flatMap(b => b.Objects.filter(c => c.kind === 'block'));
        if (subBlocks.length) {
          const lift = subBlocks.find(s => s._salonType === salonTypeEnum.doorLift);
          if (fault === 'lift-axis' && filepath === candidatePath) lift._animation.AxisStart.y--;
          if (fault === 'lift-sign' && filepath === outputPath) lift._animation.DoorAngle *= -1;
          for (const [type,path] of [['doorLeft',candidatePath],['doorRight',outputPath]]) {
            if (fault==='inward-'+type && filepath===path)
              subBlocks.find(s=>s._salonType===salonTypeEnum[type])._animation.DoorAngle*=-1;
          }
          if (fault==='animation-frame' && filepath===candidatePath) {
            const sub=subBlocks[0], transform=sub.ToGlobal.bind(sub);
            sub.ToGlobal=v=>{const point=transform(v);point.x+=1;return point;};
          }
          if (fault === 'anim-lost-reload' && filepath === candidatePath) subBlocks[0]._animation = null;
          if (fault === 'anim-wrong-angle' && filepath === outputPath) {
            const doorSub = subBlocks.find(s => s._salonType === salonTypeEnum.doorRight || s._salonType === salonTypeEnum.doorLeft);
            if (doorSub?._animation) doorSub._animation.DoorAngle += 5;
          }
          if (fault === 'anim-wrong-slide' && filepath === candidatePath) {
            const boxSub = subBlocks.find(s => s._salonType === salonTypeEnum.box);
            if (boxSub?._animation) boxSub._animation.AxisEnd.z -= 25;
          }
        }
        return true;
      }
    }
  };

  runtimeScript.runInNewContext(ctx);
  if (residentHostActive) ctx[Symbol.for('bazis-mcp.resident-host')] = true;
  return {
    run: () => ctx.runMeasuredDraftBuild(grant, residentAuthorized),
    grant, ctx,
    files,
    reports,
    events,
    arrangeOptions,
    nativeDoc,
    startModelPath,
    candidatePath,
    outputPath
  };
}

test('veneer studies retain finished faces and exact composite inventory through both reloads and XML',()=>{
  for (const second of [false,true]) for (const facing of ['+Z','-Z']) {
    const {plan,options,studyCatalog}=survey(second,facing);
    const {recipe}=compile(plan,options);
    validateMeasuredDraftRecipe(recipe,{native:true});
    const h=createSyntheticBazisHarness({recipe,studyCatalog,residentAuthorized:true,residentHostActive:true,
      seedBytes:Buffer.from('BZ85 synthetic start')});
    const receipt=h.run(),inspection=receipt.inspection;
    assert.equal(receipt.status,'MeasuredDraftReopened');
    assert.ok(receipt.anchorRestored && receipt.numberingEvidence.length===4 &&
      receipt.numberingEvidence.every(row=>row.verified));
    assert.deepEqual(h.files.get(h.candidatePath),h.files.get(h.outputPath));
    const read=()=>verifyMeasuredDraftReadback(recipe,inspection).ok;
    assert.ok(read());
    const geometry=reviewCatalogGeometry(recipe,inspection.fittings,{calculatedBores:inspection.bores});
    assert.equal(geometry.supports.length,4);
    assert.equal(geometry.physicalFitVerified,false);
    const xml=readSpecificationRows(...calibrationRows(recipe,inspection));
    const check=()=>verifyXml(recipe,xml,{receipt,failOnZeroWidthProfiles:true});
    const result=check();
    assert.ok(result.ok,JSON.stringify(result.issues));
    assert.equal(result.totals.xmlBores,second?32:16);
    const corrupt=(obj,key,value,run)=>{
      const before=obj[key];obj[key]=value;
      assert.equal(run(),false,key);obj[key]=before;
    };
    const accepted=()=>check().ok;
    const side=xml.panels.find(p=>p.name==='side-left');
    for (const t of [16,16.5,17].filter(t=>t!==Number(side.thicknessMm))) corrupt(side,'thicknessMm',t,accepted);
    for (const p of xml.panels) for (const hole of p.holes??[]) corrupt(hole,'z',Number(hole.z)+.5,accepted);
    for (const b of inspection.bores) corrupt(b.at,b.axis.findIndex(Boolean),b.at[b.axis.findIndex(Boolean)]+.5,read);
    const smooth=inspection.fittings.find(f=>f.id.startsWith('smooth-'));
    corrupt(smooth.members[1],'name','Housing\r2574 20',read);
    corrupt(smooth.members[2],'name','Stud\r2574 36',read);
    for (const pattern of ['2574 23','2574 50',...(second?['71B9550','173L6100','175H3100']:[])]) {
      const row=xml.hardware.find(r=>r.code.startsWith(pattern));
      corrupt(row,'quantity',2,accepted);
    }
    if (second) {
      const hinge=inspection.fittings.find(f=>f.id==='cross-top');
      corrupt(hinge.members.find(m=>m.name.includes('71B9550')),'name','CLIP\r71B9550 OTHER',read);
      const hingeRow=xml.hardware.find(r=>r.code.startsWith('71B9550'));
      const standalone=()=>verifyXml(recipe,xml,{failOnZeroWidthProfiles:true}).ok;
      assert.ok(standalone());
      for (const key of ['code','objectCode','materialCode']) hingeRow[key]='71B9550 OTHER';
      assert.equal(standalone(),false);
      for (const key of ['code','objectCode','materialCode']) hingeRow[key]='71B9550 MB V250 NI';
      const runner=inspection.fittings.find(f=>f.id==='tandem');
      corrupt(runner.members[0],'name','Kit',read);
      const left=runner.members.find(m=>m.name.includes('KUPP') && m.name.includes('L 100'));
      corrupt(left,'name','Lock\rT51.1700.04KUPP R 100 OR',read);
      const wrapper=xml.hardware.find(r=>r.code==='550H2700.03');
      corrupt(wrapper,'code','Other',accepted);
      const lock=xml.hardware.find(r=>r.code.includes('KUPP L'));
      corrupt(lock,'path',[0,200,1],accepted);
      corrupt(lock,'quantity',2,accepted);
      const saved=xml.hardware;
      xml.hardware=saved.filter(row=>row!==lock);
      assert.equal(accepted(),false);
      xml.hardware=saved;
    }
  }
});

test('display names preserve measured keys and designations through numbering and both reloads', () => {
  const transfer = makeAssemblyTransfer({id:'a/b',originMm:[0,0,0],widthMm:600,heightMm:800,
    depthMm:360,panelThicknessMm:16,clearHeights:[376,376]});
  const {recipe} = compileMeasuredDraftRecipe({
    source:'synthetic labels',width:600,height:800,depth:360,transfer:[transfer]
  }, {displayNames:'ru',comparePanelNames:false,displayNameByAssembly:{'a/b':'Нижний шкаф'},
    displayNameByPanel:{'a/b/side-left':'Боковина','a/b/side-right':'Боковина'}});
  const h = createSyntheticBazisHarness({recipe,clearOnCheck:true});
  const receipt = h.run();
  assert.equal(receipt.anchorRestored,true);
  assert.equal(h.arrangeOptions.length,4);
  assert.ok(h.arrangeOptions.every(o=>o.comparePanelNames === false));
  const [block] = receipt.inspection.assemblies;
  assert.equal(block.id,'a/b');
  assert.equal(block.blockName,'Нижний шкаф');
  for (const [i,part] of recipe.assemblies[0].panels.entries()) {
    const p = block.panels.find(row=>row.identity === 'a/b/'+part.panelId);
    assert.equal(p.name,i<2?'Боковина':part.displayName);
    assert.equal(p.designation,'MD.01.'+part.panelId);
    assert.equal(p.articlePosition,String(i+1));
  }
  const failed = createSyntheticBazisHarness({recipe,fault:'swap-panel-keys'});
  assert.throws(()=>failed.run());
  assert.equal(failed.reports.get('failure.json').stage,'reload-published');
  assert.equal(failed.reports.get('failure.json').recovery.status,'reopened-anchor-verified');
});

test('ordered core and face layers persist through both synthetic reloads',()=>{
  const {plan}=compilePanelLab();
  const entry=plan.transfer[0];
  entry.layout.placements=entry.layout.placements.slice(2);
  const layer=(side,material,thicknessMm)=>({side,material,thicknessMm,textureOrientation:0});
  const materialByPanel={
    'probe/stack':{material:'core',coreMm:16,layers:[layer(1,'core',16),layer(0,'oak',0.5),layer(1,'oak',0.5)]},
    'probe/leather':{material:'core',coreMm:16,layers:[layer(0,'leather',1)]}
  };
  const compile=()=>compileMeasuredDraftRecipe(plan,{materialByPanel,frontEdgeBand:null});
  const {recipe}=compile();
  const result=createSyntheticBazisHarness({recipe}).run();
  const stack=result.inspection.assemblies[0].panels.find(x=>x.identity==='probe/stack');
  assert.equal(stack.finishedSizeMm[2],33);
  assert.deepEqual(Array.from(stack.veneers,x=>x.thicknessMm),[16,0.5,0.5]);
  assert.equal(result.anchorRestored,true);
  materialByPanel['probe/stack'].layers[0].thicknessMm=15;
  assert.throws(compile,/material binding/);
});

test('bundler normalizes LF/CRLF identically and rejects tampered marker', () => {
  const sources = loadMeasuredDraftSources();
  const toLf = text => text.replace(/\r\n?/g, '\n');
  const lfSources = Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, toLf(v)]));
  const crlfSources = Object.fromEntries(Object.entries(lfSources).map(([k, v]) => [k, v.replace(/\n/g, '\r\n')]));
  const raw = bundleMeasuredDraftScript({ ...sources, grant: null });
  const lf = bundleMeasuredDraftScript({ ...lfSources, grant: null });
  const crlf = bundleMeasuredDraftScript({ ...crlfSources, grant: null });
  assert.equal(raw.scriptSha256, lf.scriptSha256);
  assert.equal(lf.scriptSha256, crlf.scriptSha256);
  assert.equal(raw.implementationSha256, lf.implementationSha256);
  assert.equal(lf.implementationSha256, crlf.implementationSha256);
  assert.throws(() => bundleMeasuredDraftScript({ ...sources, runtimeSource: 'function x() {}', grant: null }));
});

test('bundled runtime resolves four distinct shelf tapes on both signed fronts',()=>{
  const plan={source:'synthetic',width:600,height:800,depth:350,
    transfer:[makeAssemblyTransfer({id:'r/base',originMm:[0,0,0],widthMm:600,heightMm:800,
      panelThicknessMm:16,depthMm:350,clearHeights:[350,402]})],
    shelfDetails:[{identity:'r/base/shelf-1',sideGapMm:.5,totalDeductionMm:1,
      source:'shop',edgesMm:{front:2,rear:.4,left:.8,right:1}}]};
  for (const frontFacing of ['+Z','-Z']) {
    const {recipe}=compileMeasuredDraftRecipe(plan,{frontFacing});
    const receipt=createSyntheticBazisHarness({recipe}).run();
    assert.equal(receipt.status,'MeasuredDraftReopened');
    assert.equal(receipt.totals.bands,8);
  }
});

test('bundled native runtime builds multi-assembly veneered carcass, restores designations after ArrangeObjects, reloads candidate and published B3D, and restores anchor', () => {
  const plan = {
    source: 'synthetic native multi-assembly build',
    width: 1200,
    height: 900,
    depth: 400,
    transfer: [
      makeAssemblyTransfer({
        id: 'left/low',
        originMm: [0, 0, 26],
        widthMm: 600,
        heightMm: 900,
        depthMm: 374,
        panelThicknessMm: 17,
        clearHeights: [424.5, 424.5]
      }),
      makeAssemblyTransfer({
        id: 'right/low',
        originMm: [600, 0, 26],
        widthMm: 600,
        heightMm: 900,
        depthMm: 374,
        panelThicknessMm: 17,
        clearHeights: [866]
      })
    ]
  };
  const { recipe } = compileMeasuredDraftRecipe(plan, {
    projectId: 'measured-' + 'c'.repeat(32),
    veneer: { frontMm: 0.5, backMm: 0.5 },
    removableShelfSideGapMm: 1.25
  });

  const harness = createSyntheticBazisHarness({ recipe, clearDesignationsOnArrange: true });
  const receipt = harness.run();

  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.anchorRestored, true);
  assert.equal(receipt.designationsRestoredCount, 9);
  assert.equal(receipt.totals.panels, 9);
  assert.equal(receipt.totals.veneers, 18);
  assert.equal(receipt.engineeringApproved, false);
  assert.equal(receipt.productionApproved, false);
  assert.equal(receipt.manufacturingBlankSizesVerified, false);
  assert.equal(receipt.attachmentVerified, false);

  // Anchor fixture must be cleanly restored as the active model after completion.
  assert.equal(harness.nativeDoc.filename, harness.startModelPath);
  assert.equal(harness.nativeDoc.model.Count, 2);
  assert.equal(harness.files.has(harness.candidatePath), true);
  assert.equal(harness.files.has(harness.outputPath), true);
  assert.equal(harness.reports.get('receipt.json').status, 'MeasuredDraftReopened');
  assert.deepEqual(harness.events.filter(e => e.startsWith('delete:')), ['delete:106', 'delete:105']);
  assert.deepEqual(
    harness.events.filter(e => e.startsWith('load:')),
    ['load:candidate.b3d', 'load:' + recipe.projectId + '.b3d', 'load:Start-MeasuredDraft.b3d']
  );
});

function emptyDraft({resident = false, ...options} = {}) {
  const transfer = [makeAssemblyTransfer({ id: 'a/low', originMm: [0, 0, 0],
    widthMm: 600, heightMm: 800, depthMm: 380, panelThicknessMm: 16, clearHeights: [768] })];
  const {recipe} = compileMeasuredDraftRecipe({source: 'empty start', width: 600, height: 800, depth: 380, transfer},
    {projectId: 'measured-' + 'c'.repeat(32), materialName: 'Oak', frontEdgeBand: null});
  return createSyntheticBazisHarness({recipe, seedBytes: Buffer.from('BZ85 empty start'), firstUid: 105,
    residentHostActive: resident, residentAuthorized: resident, ...options});
}

test('empty draft starts without deletion, allows fresh UIDs and verifies both reloads and restoration', () => {
  for (const resident of [false, true]) {
    const h = emptyDraft({resident, firstUid: resident ? 106 : 105});
    const before = Buffer.from(h.files.get(h.startModelPath));
    const result = h.run();
    assert.equal(result.status, 'MeasuredDraftReopened');
    assert.equal(result.anchorRestored, true);
    assert.equal(result.inspection.fixtureFree, true);
    assert.deepEqual(h.reports.get('receipt.json').emptySeed, h.grant.emptySeed);
    assert.equal(result.revision, h.grant.revision);
    assert.equal(result.grantSha256, crypto.createHash('sha256').update(JSON.stringify(h.grant)).digest('hex'));
    assert.ok(result.numberingEvidence.length === 4 && result.numberingEvidence.every(e => e.verified));
    assert.equal(verifyMeasuredDraftReadback(h.grant.recipe, result.inspection).ok, true);
    assert.deepEqual(h.events.filter(e => /^(delete|load):/.test(e)), [
      'load:candidate.b3d', 'load:' + h.grant.recipe.projectId + '.b3d', 'load:Start-MeasuredDraft.b3d']);
    assert.deepEqual(h.files.get(h.candidatePath), h.files.get(h.outputPath));
    assert.deepEqual(h.files.get(h.startModelPath), before);
    assert.equal(h.nativeDoc.filename, h.startModelPath);
    assert.equal(h.nativeDoc.model.Count, 0);
    assert.throws(() => h.run(), /attempt already consumed/);
  }
});

test('compact host entrypoint runs the checked plan and native builder through both synthetic reloads', async () => {
  const {readFileSync}=await import('node:fs');
  const {bundleEmptyHost,hash,hostScriptVariants}=await import('../scripts/local-preparation.mjs');
  const {bundleMeasuredDraftLibrary}=await import('../scripts/measured-draft-bundle.mjs');
  const read=file=>readFileSync(new URL('../bridge/'+file,import.meta.url),'utf8');
  const h=emptyDraft({resident:true}),{grant:g,files,reports}=h;
  const directory=winPath.join(winPath.dirname(g.runDirectory),'host-'+'d'.repeat(32));
  const here=file=>winPath.join(directory,file),job=file=>winPath.join(g.runDirectory,file);
  const put=(file,data)=>files.set(file,Buffer.from(JSON.stringify(data)));
  const anchor=here('anchor.b3d'),revision=g.revision;
  const measured=bundleMeasuredDraftLibrary(loadMeasuredDraftSources());
  const {script,plan}=bundleEmptyHost({directory,anchor,file:g.emptySeed,revision},
    measured,read('resident-host.js'),read('product-worker.js'));
  files.set(here('host.js'),Buffer.from(script));
  files.set(here('measured-plan.js'),plan);
  files.set(anchor,files.get(h.startModelPath));
  files.set(g.catalog[0].filename,catalogBytes);
  put(here('host.json'),{Revision:revision,ModelPath:anchor,RunDirectory:directory,
    AnchorFile:g.emptySeed,AnchorMode:'empty-seed',ScriptPath:here('host.js'),ScriptSha256:hash(script),
    LaunchEmptyAuthorized:false,EditorScriptSha256:hostScriptVariants(script)});
  put(job('measured-grant.json'),g);
  const manifest=JSON.parse(files.get(job('manifest.json')));
  put(job('manifest.json'),{...manifest,implementationSha256:measured.implementationSha256});
  const measuredId=g.recipe.projectId,grantSha256=manifest.grantSha256;
  const load=h.ctx.modelIOOperations.LoadModelFromFile;
  const loads=[];
  let tick;
  h.nativeDoc.filename=anchor;
  const context={...h.ctx,require:n=>n==='vm'?vm:h.ctx.require(n),
    execution:{ContinueExecution(){},CancelExecution(){}},setInterval:f=>{tick=f;return 1;},clearInterval(){},
    modelIOOperations:{...h.ctx.modelIOOperations,LoadModelFromFile(file){
      loads.push(file);
      if(file!==anchor)return load(file);
      h.nativeDoc.filename=anchor;
      return true;
    }}};
  // No fallback to the harness's standalone program or pre-set host marker.
  delete context.runMeasuredDraftBuild;
  delete context[Symbol.for('bazis-mcp.resident-host')];
  vm.runInNewContext(script,context);
  assert.equal(reports.get('host-ready.json').sourceVerificationRequired,true);
  put(here('request.json'),{measuredId,grantSha256,hostScriptSha256:hash(script),startBefore:Date.now()+20000});
  tick();
  assert.equal(reports.get('host-stopped.json'),undefined);
  assert.deepEqual(loads,[h.startModelPath,h.candidatePath,h.outputPath,h.startModelPath,anchor]);
  const receipt=reports.get('receipt.json');
  assert.equal(verifyMeasuredDraftReadback(g.recipe,receipt.inspection).ok,true);
  put(job('host-measured-acceptance.json'),{measuredId,revision,grantSha256,independentReadbackVerified:true,
    receiptSha256:hash(files.get(job('receipt.json'))),candidateSha256:hash(files.get(h.candidatePath)),
    outputSha256:hash(files.get(h.outputPath)),engineeringApproved:false,productionApproved:false,
    manufacturingBlankSizesVerified:false,attachmentVerified:false});
  tick();
  assert.equal(reports.get('host-complete.json').anchorRestored,true);
  assert.equal(files.has(here('request.json')),false);
});

function refusedBeforeStart(h, reason) {
  assert.throws(() => h.run(), reason);
  assert.deepEqual(h.events, []);
  assert.equal(h.files.has(winPath.join(h.grant.runDirectory, 'draft-attempted')), false);
  assert.equal(h.files.has(h.outputPath), false);
}

test('empty draft rejects mixed pins, wrong revision, path, header, digest and nonempty documents before claiming', () => {
  for (const kind of ['panel', 'frame']) {
    const h = emptyDraft();
    h.nativeDoc.model.Objects.push({kind, Visible: false, UID: 105});
    refusedBeforeStart(h, /exactly zero objects/);
  }
  for (const value of [false, '0', undefined, null, NaN, -1]) {
    const h = emptyDraft();
    Object.defineProperty(h.nativeDoc.model, 'Count', {value});
    refusedBeforeStart(h, /exactly zero objects/);
  }
  for (const edit of [
    h => {
      h.grant.fixture = h.grant.emptySeed;
      const file = winPath.join(h.grant.runDirectory, 'manifest.json');
      const manifest = JSON.parse(h.files.get(file));
      manifest.grantSha256 = crypto.createHash('sha256').update(JSON.stringify(h.grant)).digest('hex');
      h.files.set(file, Buffer.from(JSON.stringify(manifest)));
    },
    h => { h.grant.emptySeed.fixture = {}; },
    h => { h.grant.revision = 'b'.repeat(40); },
    h => { h.ctx.process.env.LOCALAPPDATA = 'C:\\Other'; },
    h => { h.grant.recipe.projectId = 'measured-' + 'd'.repeat(32); },
    h => { h.files.get(h.startModelPath)[5] ^= 1; },
    h => { h.grant.startModelPath = winPath.join(h.grant.runDirectory, 'wrong.b3d'); },
    h => { h.grant.outputPath = winPath.join(h.grant.runDirectory, 'export', 'wrong.b3d'); },
    h => { h.ctx.require('fs').lstatSync = p => ({isSymbolicLink: () => p === h.grant.runDirectory}); },
    h => { h.ctx.require('fs').realpathSync.native = p => p === h.startModelPath ? 'C:\\redirected.b3d' : p; },
    h => {
      const fs = h.ctx.require('fs'), stat = fs.statSync;
      fs.statSync = p => ({...stat(p), nlink: p === h.startModelPath ? 2 : 1});
    }
  ]) {
    const h = emptyDraft();
    edit(h);
    refusedBeforeStart(h, /pin|grant|manifest|paths|digest|Link|realpath|file state/);
  }
  for (const edit of [
    m => { m.fixture = m.emptySeed; },
    m => { m.revision = 'b'.repeat(40); },
    m => { m.grantSha256 = '0'.repeat(64); },
    m => { m.emptySeed.bytes++; },
    m => { m.emptySeed.sha256 = '0'.repeat(64); },
    m => { m.attachmentVerified = true; }
  ]) {
    const h = emptyDraft({resident: true});
    const file = winPath.join(h.grant.runDirectory, 'manifest.json');
    const manifest = JSON.parse(h.files.get(file));
    edit(manifest);
    h.files.set(file, Buffer.from(JSON.stringify(manifest)));
    refusedBeforeStart(h, /manifest differs/);
  }
  refusedBeforeStart(emptyDraft({seedBytes: Buffer.from('BZ85')}), /pin/);
  for (const seedBytes of [Buffer.from('B3D! invalid'), Buffer.from([0xc2, 0x5a, 0x38, 0x35, 0])]) {
    refusedBeforeStart(emptyDraft({seedBytes}), /Invalid empty seed header/);
  }
});

test('empty draft checks bytes before loading and refuses to restore over an unrelated document', () => {
  for (const phase of ['save-candidate', 'reload-candidate', 'reload-published']) {
    const h = emptyDraft();
    const io = h.ctx.modelIOOperations, save = io.SaveModelToFile, fs = h.ctx.require('fs'), link = fs.linkSync;
    io.SaveModelToFile = file => {
      save(file);
      if (phase === 'save-candidate') h.files.get(file)[0] ^= 0x80;
      if (phase === 'reload-candidate') h.files.get(h.startModelPath)[4] ^= 1;
    };
    fs.linkSync = (src, dst) => {
      link(src, dst);
      if (phase === 'reload-published') h.files.get(h.startModelPath)[4] ^= 1;
    };
    assert.throws(() => h.run(), phase === 'save-candidate' ? /Invalid candidate header/ : /digest mismatch/);
    assert.equal(h.reports.get('failure.json').stage, phase);
    const expected = phase === 'save-candidate' ? ['load:Start-MeasuredDraft.b3d']
      : phase === 'reload-published' ? ['load:candidate.b3d'] : [];
    assert.deepEqual(h.events.filter(e => e.startsWith('load:')), expected);
    assert.equal(h.files.has(h.outputPath), false);
    assert.equal(h.reports.has('receipt.json'), false);
  }
  const h = emptyDraft({resident: true});
  const io = h.ctx.modelIOOperations, load = io.LoadModelFromFile;
  io.LoadModelFromFile = file => {
    const ok = load(file);
    if (file === h.candidatePath) h.nativeDoc.filename = 'C:\\Other\\model.b3d';
    return ok;
  };
  assert.throws(() => h.run(), /Active BAZIS document does not match/);
  assert.equal(h.reports.get('failure.json').recovery.status, 'not-verified');
  assert.deepEqual(h.events.filter(e => e.startsWith('load:')), ['load:candidate.b3d']);
  assert.equal(h.files.has(h.outputPath), false);
});

test('empty draft detects seed changes at each reload and never retries an uncertain restore', () => {
  for (const phase of ['reload-candidate', 'reload-published', 'restore-anchor']) {
    const h = emptyDraft({resident: true});
    const target = {'reload-candidate': h.candidatePath, 'reload-published': h.outputPath,
      'restore-anchor': h.startModelPath}[phase];
    const io = h.ctx.modelIOOperations, load = io.LoadModelFromFile;
    io.LoadModelFromFile = file => {
      const ok = load(file);
      if (file === target) h.files.get(h.startModelPath)[4] ^= 1;
      return ok;
    };
    assert.throws(() => h.run(), /digest mismatch/);
    const failure = h.reports.get('failure.json');
    assert.equal(failure.stage, phase);
    assert.equal(failure.recovery.status, 'not-verified');
    assert.equal(failure.retryAllowed, false);
    assert.equal(h.files.has(h.outputPath), false);
    assert.equal(h.reports.has('receipt.json'), false);
    assert.equal(h.events.filter(e => e === 'load:Start-MeasuredDraft.b3d').length, phase === 'restore-anchor' ? 1 : 0);
  }
  for (const fault of ['', 'candidate-reload-corrupt']) {
    const h = emptyDraft({fault});
    const io = h.ctx.modelIOOperations, load = io.LoadModelFromFile;
    io.LoadModelFromFile = file => {
      const ok = load(file);
      if (file === h.startModelPath) h.nativeDoc.model.Objects.push({kind: 'frame', UID: 105});
      return ok;
    };
    assert.throws(() => h.run(), fault ? /Candidate reload readback failed.*PANEL_POSITION_MISMATCH/ : /Anchor model restoration failed/);
    const failure = h.reports.get('failure.json');
    assert.equal(failure.recovery.status, 'not-verified');
    assert.match(failure.recovery.message, /exactly zero objects/);
    assert.equal(failure.retryAllowed, false);
    assert.equal(h.events.filter(e => e === 'load:Start-MeasuredDraft.b3d').length, 1);
    assert.equal(h.files.has(h.outputPath), false);
    assert.equal(h.reports.has('receipt.json'), false);
  }
});

test('property: empty draft admission and recovery depend on exact bytes and native emptiness independently', () => {
  property('empty draft pin and native count', 12, r => {
    const seedBytes = Buffer.concat([Buffer.from('BZ85'), Buffer.alloc(r.int(1, 512), r.int(0, 255))]);
    const options = {resident: r.pick([true, false]), firstUid: r.int(100, 109), seedBytes};
    const valid = emptyDraft(options);
    const receipt = valid.run();
    assert.equal(receipt.anchorRestored, true);
    assert.equal(valid.nativeDoc.model.Count, 0);
    assert.equal(verifyMeasuredDraftReadback(valid.grant.recipe, receipt.inspection).ok, true);
    assert.deepEqual(valid.files.get(valid.candidatePath), valid.files.get(valid.outputPath));
    assert.equal(valid.events.some(e => e.startsWith('delete:')), false);
    const h = emptyDraft(options);
    h.nativeDoc.model.Objects.push(...Array.from({length: r.int(1, 4)}, () => ({
      UID: r.int(1, 500), kind: r.pick(['panel', 'block', 'frame']), Visible: r.pick([true, false])
    })));
    refusedBeforeStart(h, /exactly zero objects/);
    const changed = emptyDraft({...options, seedBytes: Buffer.from(seedBytes)});
    changed.files.get(changed.startModelPath)[r.int(0, seedBytes.length - 1)] ^= r.int(1, 255);
    refusedBeforeStart(changed, /digest mismatch/);
    const failed = emptyDraft({...options, fault: r.pick(['numbering-fail', 'candidate-reload-corrupt', 'published-reload-corrupt'])});
    assert.throws(() => failed.run());
    assert.equal(failed.reports.get('failure.json').recovery.status, 'reopened-anchor-verified');
    assert.equal(failed.nativeDoc.model.Count, 0);
    assert.equal(failed.nativeDoc.filename, failed.startModelPath);
    assert.equal(failed.files.has(failed.outputPath), false);
    assert.equal(failed.events.some(e => e.startsWith('delete:')), false);
  });
});

test('bundled readback rejects persistent panel faults before numbering or saving', () => {
  const transfer = makeAssemblyTransfer({
    id: 'a/b', originMm: [0, 0, 0], widthMm: 600, heightMm: 400, depthMm: 400,
    panelThicknessMm: 16, clearHeights: [368]
  });
  const { recipe } = compileMeasuredDraftRecipe({
    source: 'square sides', width: 600, height: 400, depth: 400, transfer: [transfer]
  }, { frontEdgeBand: null });
  assert.equal(createSyntheticBazisHarness({ recipe }).run().status, 'MeasuredDraftReopened');
  // Each fault is present at the first Build. The square side keeps its XYZ bounds
  // even when the local axes are exchanged or one corner is inset by 20 mm.
  for (const [code, corrupt] of [
    ['PANEL_TEXTURE_MISMATCH', p => { p.TextureOrientation = 1; }],
    ['PANEL_FRONT_FACE_MISMATCH', p => { delete p.FrontFace; }],
    ['PANEL_FRAME_MISMATCH', p => { [p.axes[0], p.axes[1]] = [p.axes[1], p.axes[0]]; }],
    ['PANEL_FACE_MESH_INVALID', p => {
      const vs=stockFaces(400,400,0,16,[[80,90,100,110]]);
      const triangles=[];
      for (let i=0;i<vs.length;i+=3)
        triangles.push({Vertex1:vec(...vs[i]),Vertex2:vec(...vs[i+1]),Vertex3:vec(...vs[i+2])});
      p.TriLists=[{Triangles:triangles,Count:triangles.length}];
    }],
    ['PANEL_CONTOUR_MISMATCH', p => {
      p.Contour.Clear();
      for (const line of [[0,0,400,0], [400,0,400,400], [400,400,20,400], [20,400,0,0]])
        p.Contour.AddLine(...line);
    }]
  ]) {
    const h = createSyntheticBazisHarness({ recipe });
    const create = h.ctx.objects3d.NewPanel;
    h.ctx.objects3d.NewPanel = (...args) => {
      h.ctx.objects3d.NewPanel = create;
      const panel = create(...args);
      const build = panel.Build.bind(panel);
      panel.Build = () => { build(); corrupt(panel); };
      return panel;
    };
    assert.throws(() => h.run(), new RegExp('Pre-numbering readback failed: .*' + code));
    assert.equal(h.events.some(e => /^(arrange|commit|save):/.test(e)), false);
    assert.equal(h.files.has(h.outputPath), false);
  }
});

test('native runtime rejects unauthorized document, customer model, digest mismatch, expiry and replay before any mutation', () => {
  const plan = {
    source: 'synthetic guard test',
    width: 600,
    height: 800,
    depth: 380,
    transfer: [
      makeAssemblyTransfer({
        id: 'a/low',
        originMm: [0, 0, 0],
        widthMm: 600,
        heightMm: 800,
        depthMm: 380,
        panelThicknessMm: 16,
        clearHeights: [768]
      })
    ]
  };
  const { recipe } = compileMeasuredDraftRecipe(plan);

  for (const fault of ['wrong-active-doc', 'customer-model', 'fixture-digest-mismatch', 'expired', 'preexisting-attempt']) {
    const harness = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => harness.run(), undefined, fault);
    assert.equal(harness.events.length, 0, `No native mutation allowed before preflight rejection: ${fault}`);
    assert.equal(harness.files.has(harness.outputPath), false, fault);
  }
});

test('native runtime faults restore anchor fixture, write failure receipt with retryAllowed=false and never leave unverified published B3D', () => {
  const plan = {
    source: 'synthetic fault recovery test',
    width: 600,
    height: 800,
    depth: 380,
    transfer: [
      makeAssemblyTransfer({
        id: 'a/low',
        originMm: [0, 0, 0],
        widthMm: 600,
        heightMm: 800,
        depthMm: 380,
        panelThicknessMm: 16,
        clearHeights: [376, 376]
      })
    ]
  };
  const { recipe } = compileMeasuredDraftRecipe(plan);

  for (const fault of ['check-artpos', 'check-replaced', 'check-uid', 'unexpected-hole', 'numbering-fail', 'commit-corrupt', 'candidate-reload-corrupt', 'published-reload-corrupt']) {
    const harness = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => harness.run(), undefined, fault);
    assert.equal(harness.files.has(harness.outputPath), false, `Published output must not survive fault: ${fault}`);
    assert.equal(harness.nativeDoc.filename, harness.startModelPath, `Anchor filename must be restored: ${fault}`);
    assert.equal(harness.nativeDoc.model.Count, 2, `Anchor fixture must be restored: ${fault}`);
    const failure = harness.reports.get('failure.json');
    assert.equal(failure.status, 'MeasuredDraftFailed', fault);
    assert.equal(failure.retryAllowed, false, fault);
    assert.equal(failure.recovery.status, 'reopened-anchor-verified', fault);
    if (fault === 'published-reload-corrupt') {
      assert.equal(failure.publication, 'unverified-output-removed');
    }
  }
});

test('commit mismatch preserves both snapshots before recovery and blocks saving', () => {
  const transfer = [makeAssemblyTransfer({ id: 'a/low', originMm: [0, 0, 0],
    widthMm: 600, heightMm: 800, depthMm: 380, panelThicknessMm: 16, clearHeights: [768] })];
  const { recipe } = compileMeasuredDraftRecipe({ source: 'commit regression', width: 600,
    height: 800, depth: 380, transfer });
  function verify(commitShift) {
    const h = createSyntheticBazisHarness({ recipe, fault: 'commit-corrupt', commitShift });
    assert.throws(() => h.run(), /changed during CommitCurrentChanges/);
    const failure = h.reports.get('failure.json');
    const {before,after,stage,readback} = failure.snapshotMismatch;
    const y = s => s.assemblies[0].panels[0].positionMm[1];
    assert.equal(y(after)-y(before),commitShift);
    assert.equal(stage,'commit');
    assert.equal(readback.ok,false);
    assert.equal(failure.recovery.status,'reopened-anchor-verified');
    assert.equal(failure.retryAllowed,false);
    assert.equal(h.files.has(h.outputPath),false);
    assert.equal(h.events.some(e=>e.startsWith('save:')),false);
  }
  verify(1);
  property('commit snapshot shift',8,r=>verify(r.pick([-1,1])*r.int(1,500)/4));
});

test('measured draft restores blank Designation after every check without changing ArtPos', () => {
  const transfer = [makeAssemblyTransfer({ id: 'a/low', originMm: [0, 0, 0],
    widthMm: 600, heightMm: 800, depthMm: 380, panelThicknessMm: 16, clearHeights: [768] })];
  const { recipe } = compileMeasuredDraftRecipe({ source: 'check regression', width: 600,
    height: 800, depth: 380, transfer });
  const receipt = createSyntheticBazisHarness({ recipe, clearOnCheck: true }).run();
  assert.deepEqual(Array.from(receipt.numberingEvidence, e => e.restored), [4, 4, 4, 4]);
  assert.ok(receipt.numberingEvidence.every(e => e.verified));
});

test('property: bundled measured-draft native runtime preserves generated multi-assembly models and fails closed on faults', () => {
  property('measured-draft-native', 24, r => {
    const asmCount = r.int(1, 2);
    const heightMm = r.int(600, 1200);
    const depthMm = r.int(320, 480);
    const veneerMm = r.pick([0, 0.5]);
    const coreMm = r.pick([16, 18]);
    const finishedMm = coreMm + 2 * veneerMm;
    const shelfGapMm = r.pick([0, 1.25]);

    const transfer = [];
    let x = 0;
    for (let i = 0; i < asmCount; i++) {
      const widthMm = r.int(400, 700);
      const shelfCount = r.int(0, 2);
      const clearTotal = Math.round((heightMm - (shelfCount + 2) * finishedMm) * 1000);
      const n = shelfCount + 1;
      const each = Math.floor(clearTotal / n);
      const clearHeights = Array.from({ length: n }, (_, k) =>
        (each + (k === n - 1 ? clearTotal - each * n : 0)) / 1000
      );
      transfer.push(makeAssemblyTransfer({
        id: `m${i + 1}/low`,
        originMm: [x, 0, 0],
        widthMm,
        heightMm,
        depthMm,
        panelThicknessMm: finishedMm,
        clearHeights
      }));
      x += widthMm;
    }

    const { recipe } = compileMeasuredDraftRecipe(
      { source: 'seeded native runtime test', width: x, height: heightMm, depth: depthMm, transfer },
      { veneer: veneerMm > 0 ? { frontMm: veneerMm, backMm: veneerMm } : null, removableShelfSideGapMm: shelfGapMm }
    );

    const clearOnCheck = r.pick([true, false]);
    const okHarness = createSyntheticBazisHarness({ recipe, clearOnCheck, clearDesignationsOnArrange: r.pick([true, false]) });
    const receipt = okHarness.run();
    assert.equal(receipt.status, 'MeasuredDraftReopened');
    assert.equal(receipt.anchorRestored, true);
    assert.equal(receipt.totals.panels, recipe.totals.panels);
    assert.deepEqual(Array.from(receipt.numberingEvidence.slice(1), e => e.restored),
      Array(3).fill(clearOnCheck ? recipe.totals.panels : 0));

    const faultHarness = createSyntheticBazisHarness({
      recipe,
      fault: r.pick(['unexpected-hole', 'candidate-reload-corrupt', 'published-reload-corrupt'])
    });
    assert.throws(() => faultHarness.run());
    assert.equal(faultHarness.files.has(faultHarness.outputPath), false);
    assert.equal(faultHarness.nativeDoc.filename, faultHarness.startModelPath);
  });
});

test('one visible veneer keeps the local core and drilling through numbering and both reloads',()=>{
  function exercise(front,widthMm) {
    const t=16.5,offset=front?0:.5;
    const transfer=[makeAssemblyTransfer({id:'a',originMm:[0,0,0],widthMm,heightMm:800,
      depthMm:380,panelThicknessMm:t,clearHeights:[767]})];
    const fitting=fittingSite('dowel','box');
    for (const point of [fitting.position,...fitting.bores.map(b=>b.at)]) {
      point[0]=t;
      point[1]=8+offset;
    }
    const {recipe}=compileMeasuredDraftRecipe({source:'synthetic',width:widthMm,height:800,depth:380,
      transfer,fittings:[fitting]},{frontEdgeBand:null,frontFacing:'-Z',
      veneer:{faceVisibility:{front,back:!front}}});
    const h=createSyntheticBazisHarness({recipe,clearDesignationsOnArrange:true});
    const receipt=h.run();
    assert.equal(receipt.status,'MeasuredDraftReopened');
    assert.deepEqual(h.events.filter(e=>e.startsWith('plastic:')),Array(4).fill(front?'plastic:front':'plastic:back'));
    assert.ok(h.events.includes('arrange:all') && h.events.includes('save:candidate.b3d'));
    assert.deepEqual(h.events.filter(e=>e.startsWith('load:')).slice(0,2),
      ['load:candidate.b3d','load:'+recipe.projectId+'.b3d']);
    const {inspection}=receipt;
    assert.equal(inspection.bores.length,2);
    const bottom=inspection.assemblies[0].panels.find(p=>p.identity==='a/bottom');
    assert.equal(bottom.frameMm[0][1],offset);
    assert.equal(bottom.coreThicknessMm,16);
    assert.equal(bottom.veneers.length,1);
    assert.equal(bottom.veneers[0].side,front?0:1);
    bottom.frameMm[0][1]+=.001;
    assert.equal(verifyMeasuredDraftReadback(recipe,inspection).ok,false);
    bottom.frameMm[0][1]=offset;
    const [layer]=bottom.veneers;
    for (const bad of [[],[layer,layer],[{...layer,side:1-layer.side}],[{...layer,thicknessMm:.501}]]) {
      bottom.veneers=bad;
      assert.equal(verifyMeasuredDraftReadback(recipe,inspection).ok,false);
    }
  }
  for (const front of [true,false]) exercise(front,600);
  property('single plastic reload',4,r=>exercise(r.pick([true,false]),r.int(440,750)));
});

function withFitting(kind,mode) {
  const transfer=[makeAssemblyTransfer({id:'a',originMm:[0,0,0],widthMm:600,heightMm:800,
    depthMm:380,panelThicknessMm:16,clearHeights:[376,376]})];
  return compileMeasuredDraftRecipe({source:'synthetic catalog',width:600,height:800,depth:380,
    transfer,fittings:[fittingSite(kind,mode)]},{removableShelfSideGapMm:1.25}).recipe;
}
test('mounted rigid catalog sites survive both loads in face, faceButt and box modes',()=>{
  for(const [kind,mode] of [['shelfSupport','face'],['connector','faceButt'],['dowel','box']]) {
    const recipe=withFitting(kind,mode);
    const harness=createSyntheticBazisHarness({recipe,clearOnCheck:true});
    const result=harness.run();
    assert.equal(result.inspection.placement[0].physicalMeshVerified,kind!=='dowel');
    assert.equal(result.inspection.bores.length,kind==='shelfSupport'?1:2);
    assert.equal(result.anchorRestored,true);
    assert.equal(result.attachmentVerified,false);
    assert.equal(harness.events.filter(e=>e.startsWith('load:')).length,3);
  }
});
test('catalog pin, mount inventory, bore associations and reload faults fail closed',()=>{
  const recipe=withFitting('shelfSupport','face');
  for(const fault of ['changed-pin','bad-datum','profile','no-mesh','wrong-owner','lost-bore','changed-bore','shift-mesh','lost-identity']){
    const h=createSyntheticBazisHarness({recipe,fault});
    assert.throws(()=>h.run(),undefined,fault);
    assert.equal(h.files.has(h.outputPath),false);
    if(fault==='bad-datum') assert.equal(h.events.includes('mount'),false);
    if(fault==='changed-pin') assert.equal(h.events.length,0);
    else {
      const report=h.reports.get('failure.json');
      assert.equal(report.recovery.status,'reopened-anchor-verified');
      if(fault==='lost-bore'||fault==='shift-mesh') assert.equal(report.stage,'reload-candidate');
      if(fault==='changed-bore'||fault==='lost-identity') assert.equal(report.stage,'reload-published');
    }
  }
});

test('seeded fitting reloads bind every bore to the reopened model',()=>{
  property('measured-fitting-reload',12,r=>{
    const [kind,mode]=r.pick([['shelfSupport','face'],['dowel','box'],['connector','faceButt']]);
    const recipe=withFitting(kind,mode);
    const clearOnCheck=r.pick([true,false]);
    const success=createSyntheticBazisHarness({recipe,clearOnCheck,fault:r.pick(['null-shelf','missing-empty'])}).run();
    const expected=recipe.fittings[0].bores;
    assert.equal(success.inspection.bores.length,expected.length);
    for(const bore of expected) {
      const match=success.inspection.bores.find(h=>h.panelId===bore.panelId);
      assert.equal(match.fittingId,'mount');
      assert.deepEqual(Array.from(match.axis),bore.axis);
      assert.deepEqual(Array.from(match.at),bore.at);
    }
    const fault=r.pick(['lost-bore','changed-bore','lost-identity']);
    const h=createSyntheticBazisHarness({recipe,clearOnCheck,fault});
    assert.throws(()=>h.run());
    assert.equal(h.reports.get('failure.json').stage,fault==='lost-bore'?'reload-candidate':'reload-published');
    assert.equal(h.files.has(h.outputPath),false);
  });
});

test('absent body info skips undrilled shelves but cannot hide required bores',()=>{
  const recipe=withFitting('shelfSupport','face');
  const ok=createSyntheticBazisHarness({recipe,fault:'null-shelf'}).run();
  assert.equal(ok.status,'MeasuredDraftReopened');
  assert.equal(ok.inspection.calculatedHoles,1);
  assert.equal(ok.inspection.bores[0].panelId,'a/side-left');
  for(const [fault,error] of [['null-side',/calculated bore mismatch/],
    ['malformed-shelf',/Missing or invalid calculated body evidence/]]) {
    const h=createSyntheticBazisHarness({recipe,fault});
    assert.throws(()=>h.run(),error);
    assert.equal(h.files.has(h.outputPath),false);
    assert.equal(h.reports.get('failure.json').recovery.status,'reopened-anchor-verified');
  }
});

test('numeric support datum pins resolve through native enums without guessing',()=>{
  const recipe=withFitting('shelfSupport','face');
  const named=withFitting('shelfSupport','face');
  delete named.fittings[0].rotationAngle;
  named.fittings[0].datumMode='faceFace';
  assert.equal(createSyntheticBazisHarness({recipe:named}).run().inspection.fittings[0].resolvedDatumMode,'faceFace');
  const site=recipe.fittings[0];
  site.datumMode=7;
  const h=createSyntheticBazisHarness({recipe});
  assert.equal(h.run().inspection.fittings[0].resolvedDatumMode,'faceFace');
  site.datumMode=98;
  const invalid=createSyntheticBazisHarness({recipe});
  assert.throws(()=>invalid.run(),/Unknown or ambiguous support datum/);
  assert.equal(invalid.events.includes('mount'),false);
});

test('fitting verification failures record compact native bore and datum diagnostics without dumping mesh vertices',()=>{
  const recipe=withFitting('shelfSupport','face');
  recipe.fittings[0].bores[0].drillMode=0;
  const h=createSyntheticBazisHarness({recipe});
  assert.throws(()=>h.run(),/native hole mismatch mount/);
  assert.equal(h.files.has(h.outputPath),false);
  const report=h.reports.get('failure.json');
  assert.equal(report.status,'MeasuredDraftFailed');
  assert.equal(report.stage,'pre-numbering-readback');
  assert.equal(report.recovery.status,'reopened-anchor-verified');
  assert.ok(report.diagnostic,'Expected compact fitting diagnostic in failure.json');
  assert.equal(report.diagnostic.datumModes.face,1);
  assert.equal(report.diagnostic.observedFittings.length,1);
  assert.equal(report.diagnostic.observedFittings[0].vertices,undefined);
  assert.ok(report.diagnostic.observedFittings[0].triangleCount>0);
  assert.equal(report.diagnostic.observedFittings[0].definitions[0].drillMode,2);
  assert.equal(report.diagnostic.observedFittings[0].rawDefinitions.length,1);
  assert.equal(report.diagnostic.calculatedBores.length,1);
  assert.equal(report.diagnostic.expectedFittings[0].bores[0].drillMode,0);
});

function hingedCabinetRecipe({ withSupport = false, yTop = 700, yBot = 100 } = {}) {
  const transfer = [makeAssemblyTransfer({
    id: 'a',
    originMm: [0, 0, 26],
    widthMm: 600,
    heightMm: 800,
    depthMm: 374,
    panelThicknessMm: 16,
    clearHeights: [376, 376],
    doors: { mode: 'overlay-single-left', thicknessMm: 24, gapMm: 2, perimeterGapMm: 2 }
  })];
  const fittings = [
    compositeHingeSite({ id: 'hinge-low', assemblyId: 'a', side: 'left', y: yBot, sideInnerX: 16, doorRearZ: 24 }),
    compositeHingeSite({ id: 'hinge-high', assemblyId: 'a', side: 'left', y: yTop, sideInnerX: 16, doorRearZ: 24 })
  ];
  if (withSupport) {
    const sup = fittingSite('shelfSupport', 'faceFace');
    sup.id = 'support-1';
    sup.position = [16, 390, 66];
    sup.bores[0].at = [16, 390, 66];
    fittings.push(sup);
  }
  return compileMeasuredDraftRecipe(
    { source: 'synthetic hinged cabinet', width: 600, height: 800, depth: 400, transfer, fittings },
    { veneer: { frontMm: 0.5, backMm: 0.5 }, removableShelfSideGapMm: 1.25 }
  ).recipe;
}

test('composite catalog hinges and 4-edge veneered overlay doors survive ArrangeObjects, candidate reload and published reload', () => {
  const recipe = hingedCabinetRecipe({ withSupport: true });
  const h = createSyntheticBazisHarness({ recipe, clearOnCheck: true, fault: 'null-shelf' });
  const receipt = h.run();
  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.anchorRestored, true);
  assert.equal(receipt.totals.panels, 6);
  // 5 carcass panels (1 band each) + 1 door (4 bands) = 9 bands.
  assert.equal(receipt.totals.bands, 9);
  assert.equal(receipt.totals.calculatedHoles, 11);
  assert.equal(receipt.inspection.placement.length, 3);
  assert.equal(receipt.inspection.placement[0].assembly, 'composite');
  assert.equal(receipt.inspection.placement[0].memberCount, 14);
  assert.equal(receipt.inspection.placement[0].carrierCount, 5);
  assert.equal(receipt.inspection.placement[2].physicalMeshVerified, true);
  const door = receipt.inspection.assemblies[0].panels.find(p => p.identity === 'a/door-left');
  assert.deepEqual(Array.from(door.bands, b => b.edge), ['left', 'right', 'bottom', 'top']);
  assert.equal(door.veneers.length, 2);
  assert.equal(h.events.filter(e => e.startsWith('load:')).length, 3);
});

test('resized 71B3550 and FLIPPER bindings survive both reloads and reject a stale calculated pilot', () => {
  const hardwareBindings = ['left', 'right'].map(side => ({
    id: 'hinge-' + side, article: '71B3550', panelId: 'a/b/door-' + side,
    catalogId: 'hinge71b', sha256: compositePin
  }));
  hardwareBindings.push({
    id: 'supports', article: 'FLIPPER', panelId: 'a/b/shelf-1', catalogId: 'flipper2574',
    sha256: crypto.createHash('sha256').update('FR3D FLIPPER 2574 synthetic').digest('hex')
  });
  function compile(width, frontFacing) {
    const body = makeAssemblyTransfer({
      id: 'a/b', originMm: [0, 0, 20], widthMm: width, heightMm: 800, depthMm: 380,
      panelThicknessMm: 16, clearHeights: [376, 376],
      doors: { mode: 'overlay-double', thicknessMm: 18, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 }
    });
    return compileMeasuredDraftRecipe({
      source: 'synthetic resized fittings', width, height: 800, depth: 400,
      transfer: [body], hardwareBindings
    }, { frontFacing, removableShelfSideGapMm: 0 }).recipe;
  }

  for (const facing of ['-Z', '+Z']) {
    const old = compile(900, facing);
    const recipe = compile(920, facing);
    assert.deepEqual(recipe.fittings.map(f => f.id).sort(), old.fittings.map(f => f.id).sort());
    const oldPilot = old.fittings.flatMap(f => f.bores).find(b =>
      b.panelId === 'a/b/door-right' && b.d === 2 && b.at[1] === 77.5);
    const z = n => facing === '+Z' ? 400 - n : n;
    assert.deepEqual(oldPilot?.at, [868, 77.5, z(18)]);
    const h = createSyntheticBazisHarness({ recipe, clearOnCheck: true });
    const receipt = h.run();
    assert.equal(receipt.status, 'MeasuredDraftReopened');
    assert.equal(receipt.anchorRestored, true);
    assert.deepEqual(Array.from(receipt.numberingEvidence, e => e.phase),
      ['numbering', 'numbering-check', 'reload-candidate', 'reload-published']);
    assert.equal(receipt.inspection.placement.length, 8);
    assert.ok(receipt.inspection.placement.every(p => p.physicalMeshVerified && p.assembly === 'composite'));
    // Independent dimensions in the resized model. The harness normally derives
    // synthetic carriers from the recipe, so comparing only to it would be circular.
    const expected = [];
    const intoDoor = [0, 0, facing === '+Z' ? 1 : -1];
    for (const [side, wallX, cupX, pilotX, normal] of [
      ['left', 16, 22.5, 32, -1], ['right', 904, 897.5, 888, 1]
    ]) {
      const door = 'a/b/door-' + side, wall = 'a/b/side-' + side;
      for (const y of [100, 700]) {
        expected.push([door, cupX, y, z(18), ...intoDoor, 35, 13, 2]);
        for (const sign of [-1, 1]) {
          expected.push([door, pilotX, y + sign * 22.5, z(18), ...intoDoor, 2, 10, 2]);
          expected.push([wall, wallX, y + sign * 16, z(55), normal, 0, 0, 2, 10, 2]);
        }
      }
      for (const depth of [57, 363]) {
        expected.push([wall, wallX, 399, z(depth), normal, 0, 0, 5, 9, 2]);
        expected.push(['a/b/shelf-1', cupX, 392, z(depth), 0, 1, 0, 15, 12, 2]);
      }
    }
    const observed = Array.from(receipt.inspection.bores, b => [b.panelId, ...b.at, ...b.axis, b.d, b.t, b.drillMode]);
    assert.deepEqual(observed.sort(), expected.sort());
    const bad = createSyntheticBazisHarness({ recipe, fault: 'stale-binding-pilot' });
    assert.throws(() => bad.run(), /calculated bore mismatch/);
    const failure = bad.reports.get('failure.json');
    assert.equal(failure.stage, 'reload-candidate');
    assert.equal(failure.recovery.status, 'reopened-anchor-verified');
    assert.equal(failure.retryAllowed, false);
    assert.equal(bad.files.has(bad.outputPath), false);
    const stale = failure.diagnostic.calculatedBores.filter(b => b.at[0] === 868);
    assert.equal(stale.length, 1);
    assert.deepEqual(stale[0].at, oldPilot.at);
  }
});

test('composite fitting and door banding runtime faults fail closed, recover anchor and record compact diagnostics', () => {
  const recipe = hingedCabinetRecipe();
  for (const [fault, expectedStage] of [
    ['composite-wrong-article', 'pre-numbering-readback'],
    ['composite-foreign-clash', 'pre-numbering-readback'],
    ['composite-lost-carrier', 'reload-candidate'],
    ['composite-lost-member', 'reload-published'],
    ['composite-lost-identity', 'reload-published']
  ]) {
    const h = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => h.run(), undefined, fault);
    assert.equal(h.files.has(h.outputPath), false, fault);
    assert.equal(h.nativeDoc.filename, h.startModelPath, fault);
    const report = h.reports.get('failure.json');
    assert.equal(report.status, 'MeasuredDraftFailed', fault);
    assert.equal(report.stage, expectedStage, fault);
    assert.equal(report.recovery.status, 'reopened-anchor-verified', fault);
    if (expectedStage === 'pre-numbering-readback') {
      assert.ok(report.diagnostic, fault);
      assert.equal(report.diagnostic.observedFittings[0].vertices, undefined);
      assert.equal(report.diagnostic.observedFittings[0].members.length, 14);
    }
  }
});

test('property: composite hinged doors survive reload and fail closed on carrier or member drift', () => {
  property('measured-composite-fitting-reload', 12, r => {
    const yBot = r.int(80, 160);
    const yTop = r.int(640, 720);
    const recipe = hingedCabinetRecipe({ withSupport: r.pick([true, false]), yBot, yTop });
    const ok = createSyntheticBazisHarness({ recipe, clearOnCheck: r.pick([true, false]) }).run();
    assert.equal(ok.status, 'MeasuredDraftReopened');
    assert.equal(ok.inspection.calculatedHoles, recipe.totals.calculatedHoles);
    const fault = r.pick(['composite-lost-carrier', 'composite-lost-member', 'composite-lost-identity']);
    const bad = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => bad.run());
    assert.equal(bad.files.has(bad.outputPath), false);
    assert.equal(bad.reports.get('failure.json').recovery.status, 'reopened-anchor-verified');
  });
});

test('veneered panels with 45-degree mitre bevels and mirrored ArtPos separation survive ArrangeObjects and both native reloads', () => {
  const transfer = [makeAssemblyTransfer({
    id: 'a',
    originMm: [0, 0, 0],
    widthMm: 600,
    heightMm: 800,
    depthMm: 380,
    panelThicknessMm: 17,
    clearHeights: [766]
  })];
  const mitreCuts = [
    { panelId: 'a/bottom', axis: 1, max: true, high: false, mirrorGroup: 'trim-h' },
    { panelId: 'a/top', axis: 1, max: true, high: true, mirrorGroup: 'trim-h' }
  ];
  const { recipe } = compileMeasuredDraftRecipe(
    { source: 'synthetic native mitre bevel', width: 600, height: 800, depth: 380, transfer, mitreCuts },
    { veneer: { frontMm: 0.5, backMm: 0.5 } }
  );
  const h = createSyntheticBazisHarness({ recipe, clearOnCheck: true });
  const receipt = h.run();
  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.totals.mitreCuts, 2);
  assert.equal(receipt.anchorRestored, true);
  const bot = receipt.inspection.assemblies[0].panels.find(p => p.identity === 'a/bottom');
  const top = receipt.inspection.assemblies[0].panels.find(p => p.identity === 'a/top');
  assert.equal(bot.cuts, 1);
  assert.equal(top.cuts, 1);
  assert.equal(bot.frontFace, 0);
  assert.equal(top.frontFace, 1);
  assert.notEqual(bot.articlePosition, top.articlePosition);

  for (const [fault, stage] of [
    ['bevel-uncut-corner', 'pre-numbering-readback'],
    ['bevel-collapsed-artpos', 'numbering-check'],
    ['bevel-lost-cut', 'reload-candidate']
  ]) {
    const fh = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => fh.run(), undefined, fault);
    assert.equal(fh.files.has(fh.outputPath), false, fault);
    assert.equal(fh.reports.get('failure.json').stage, stage, fault);
    assert.equal(fh.reports.get('failure.json').recovery.status, 'reopened-anchor-verified', fault);
  }
});

function cornerDoorPlan(turn,frontFacing) {
  const left=turn==='left';
  function wing(id,wing,atLeft,strip) {
    const body=makeAssemblyTransfer({id,originMm:[0,0,18],widthMm:600,heightMm:720,
      depthMm:560,panelThicknessMm:16,clearHeights:[688],doors:'overlay-double16'});
    const x=atLeft?-strip:600;
    body.layout.placements.push({panelId:'corner-filler',faceSizeMm:[strip,720,16],
      ownerOriginMm:[x,0,0],localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],
      vertical:true,worldMinMm:[x,0,18],worldMaxMm:[x+strip,720,34],frontPlaneZ:18});
    return {...body,wing};
  }
  const wall=anchorId=>({anchorId,lengthMm:1220,spanMm:600,faceMm:560,depthMm:578});
  return {source:'synthetic corner',width:1220,height:720,depth:1220,frontFacing,
    corner:{turn,A:wall('a/base'),B:wall('b/base'),fillerMm:{A:60,B:60},handleMm:{A:0,B:0},
      clearanceMm:2,datumMm:[left?0:1220,0,frontFacing==='+Z'?0:1220]},
    transfer:[wing('a/base','A',left,76),wing('b/base','B',!left,60)]};
}

test('global kitchen pulls constrain the lower and upper filler independently',()=>{
  function check(turn,facing,upper,overflow) {
    const plan=cornerDoorPlan(turn,facing);
    if (upper) {
      const tier={bottomMm:800};
      plan.height=1520;
      for (const unit of structuredClone(plan.transfer)) {
        unit.id=unit.id.replace('/base','/high');
        unit.layout.blockOriginMm[1]=800;
        for (const p of unit.layout.placements) {
          p.worldMinMm[1]+=800;
          p.worldMaxMm[1]+=800;
        }
        plan.transfer.push(unit);
        tier[unit.wing]={anchorId:unit.id,startMm:620,faceMm:560,heightMm:720,fillerMm:60};
      }
      plan.corner.tiers=[tier];
    }
    plan.kinematics={doorMaxAngleDeg:1,handleProjectionMm:40};
    const {recipe}=compileMeasuredDraftRecipe(plan);
    assert.equal(recipe.kitchenMotion.handleProjectionMm,40);
    const reason=upper?/upper front clearance/:/front and handle clearance/;
    recipe.kitchenMotion.handleProjectionMm+=overflow;
    assert.throws(()=>validateMeasuredDraftRecipe(recipe),reason);
    plan.kinematics.handleProjectionMm+=overflow;
    assert.throws(()=>compileMeasuredDraftRecipe(plan),reason);
  }
  for (const upper of [false,true]) check('left','+Z',upper,0.001);
  property('corner global handle',10,({int,pick})=>check(pick(['left','right']),pick(['-Z','+Z']),
    pick([false,true]),int(1,100)/10));
});

// Independent transfer geometry, including a real half-overlay section at
// the middle partition. Keep this fixture usable without dist or Zod.
function upperLiftPlan(facing, {primary='+Z',height=430,angle=86,section=false,projection=0}={}) {
  const side = facing.endsWith('X');
  const plan = side ? cornerDoorPlan(facing==='+X'?'left':'right',primary)
    : {source:'synthetic suspended cabinet',width:600,depth:578,frontFacing:facing,transfer:[]};
  const doors = {mode:'overlay-lift',thicknessMm:16};
  const upper = makeAssemblyTransfer({id:'b/upper',originMm:[0,1400,278],widthMm:600,heightMm:height,
    depthMm:300,panelThicknessMm:16,clearHeights:[height-32],doors});
  const parts = upper.layout.placements;
  const leaf = parts.at(-1);
  if (section) {
    delete upper.spec.doors;
    delete upper.spec.shelfCount;
    upper.spec.sections = [{id:'open',openingWidthMm:276,shelfCount:0},
      {id:'store',openingWidthMm:276,shelfCount:0,doors}];
    leaf.panelId = 'door-top-store';
    leaf.faceSizeMm[0] = 296;
    leaf.ownerOriginMm[0] = leaf.worldMinMm[0] = 302;
    parts.push({...parts[0],panelId:'partition-1',ownerOriginMm:[308,16,0],faceSizeMm:[300,height-32,16],
      worldMinMm:[292,1416,278],worldMaxMm:[308,1400+height-16,578]});
  }
  if (side) upper.wing = 'B';
  plan.height = 1400+height;
  plan.ceilingYMm = plan.height+400;
  const doorLimiters = {[upper.id+'/'+leaf.panelId]:angle};
  for (const base of plan.transfer) for (const hand of ['left','right']) doorLimiters[base.id+'/door-'+hand] = 35;
  plan.transfer.push(upper);
  plan.kinematics = {nativeAnimation:true,doorMaxAngleDeg:180,doorLimiters,handleProjectionMm:projection};
  return plan;
}

test('lift axes and signs survive both reloads for whole and section fronts on all four normals',()=>{
  const normals = {'+Z':[0,0,1],'-Z':[0,0,-1],'+X':[1,0,0],'-X':[-1,0,0]};
  for (const [facing,normal] of Object.entries(normals)) {
    property('lift-reload-'+facing, 2, ({int}) => {
      const angle = int(650,1160)/10, height = int(350,530);
      for (const section of [false,true]) {
        const primary = section ? '-Z' : '+Z';
        const plan = upperLiftPlan(facing,{primary,section,height,angle,projection:6});
        const {recipe,kinematics} = compileMeasuredDraftRecipe(plan,{doorVeneer:{frontMm:0.5,backMm:0.5}});
        assert.equal(kinematics.ok,true);
        const h = createSyntheticBazisHarness({recipe,clearOnCheck:true});
        const receipt = h.run();
        assert.equal(receipt.status,'MeasuredDraftReopened');
        assert.equal(receipt.anchorRestored,true);
        assert.ok(h.events.includes('load:candidate.b3d') && h.events.includes('load:'+recipe.projectId+'.b3d'));
        const upper = receipt.inspection.assemblies.find(a=>a.id==='b/upper');
        const block = upper.animatedBlocks[0], a = block.animation;
        assert.equal(block.id,section?'b/upper/door-top-store':'b/upper/door-top');
        assert.equal(block.salonType,'doorLift');
        assert.deepEqual(Array.from(upper.panels.find(p=>p.identity===block.id).bands,b=>b.edge),
          ['left','right','bottom','top']);
        const world = v => Array.from(v,(n,i)=>n+upper.originMm[i]);
        const start = world(a.axisStartMm), end = world(a.axisEndMm);
        const point = u => {
          const top = 1400+height-2;
          if (facing.endsWith('Z')) return [u,top,facing==='+Z'?318:260];
          const s = facing==='+X'?1220-u:620+u;
          return [facing==='+X'?318:902,top,primary==='+Z'?s:1220-s];
        };
        assert.deepEqual(start,point(section?302:2));
        assert.deepEqual(end,point(598));
        const velocity = cross(end.map((n,i)=>n-start[i]),[0,-1,0]);
        assert.deepEqual(velocity.map(n=>Math.sign(n*a.doorAngleDeg)+0),normal);
        assert.equal(Math.abs(a.doorAngleDeg),angle);
        assert.equal(a.doorShiftMm,0);
      }
    });
  }
});

test('lift admission rejects altered top axes, signs, metadata, opening limits and missing four-edge finishes',()=>{
  const plan = upperLiftPlan('+X',{section:true});
  const {recipe} = compileMeasuredDraftRecipe(plan);
  for (const tamper of [
    (r,p,b,a)=>a.axisEndMm[2]++,
    (r,p,b,a)=>a.axisStartMm[1]--,
    (r,p,b,a)=>{delete a.axisStartMm;delete a.axisEndMm;},
    (r,p,b,a)=>a.doorAngleDeg*=-1,
    (r,p,b,a)=>a.doorAngleDeg+=1,
    (r,p,b,a)=>a.doorShiftMm=1,
    (r,p,b,a)=>{p.openingAngleDeg++;a.doorAngleDeg--;},
    (r,p,b)=>b.salonType='doorFlap',
    (r,p)=>p.hingeSide='right',
    (r,p)=>p.sectionId='open',
    (r,p)=>delete p.role,
    (r,p)=>{r.totals.bands-=4;r.totals.totalBandLengthMm-=2*(p.faceSizeMm[0]+p.faceSizeMm[1]);p.bands=[];},
    r=>{delete r.assemblies.at(-1).animatedBlocks;r.totals.animatedBlocks--;},
    r=>delete r.liftMotion
  ]) {
    const copy = structuredClone(recipe);
    const upper = copy.assemblies.at(-1), block = upper.animatedBlocks[0];
    tamper(copy,upper.panels.find(p=>p.identity===block.id),block,block.animation);
    assert.throws(()=>validateMeasuredDraftRecipe(copy),/lift|role|four edges/i);
  }
  assert.throws(()=>compileMeasuredDraftRecipe(plan,{frontEdgeBand:false}),/four edges/);
  for (const [fault,stage] of [['lift-axis','reload-candidate'],['lift-sign','reload-published']]) {
    const h = createSyntheticBazisHarness({recipe,fault});
    assert.throws(()=>h.run());
    const failure = h.reports.get('failure.json');
    assert.equal(failure.stage,stage);
    assert.equal(failure.recovery.status,'reopened-anchor-verified');
    assert.ok(failure.snapshotMismatch.readback.issues.some(i=>i.code==='ANIMATION_ROTATE_MISMATCH'));
    assert.equal(h.files.has(h.outputPath),false);
  }
});

test('lift clearances retain the tighter ceiling and survive disabling animation or overriding compiler options',()=>{
  const plan = upperLiftPlan('-Z',{angle:90,projection:40});
  plan.ceilingYMm = plan.height+18;
  plan.kinematics.nativeAnimation = false;
  const {recipe,kinematics,verdict} = compileMeasuredDraftRecipe(plan,{kinematics:{ceilingYMm:3000,handleProjectionMm:5}});
  assert.equal(recipe.assemblies[0].animatedBlocks,undefined);
  assert.equal(kinematics.liftSweeps[0].ceilingClearanceMm,-20);
  assert.equal(verdict.status,'blocked');
  assert.equal(verdict.issues[0].code,'door-vs-ceiling');
  assert.equal(verdict.issues[0].maxSafeDoorLimiterDeg,30);
  const h = createSyntheticBazisHarness({recipe});
  assert.throws(()=>h.run(),/Blocked lift motion/);
  assert.equal(h.files.has(h.outputPath),false);
  const forged = structuredClone(recipe);
  forged.verdict.kinematicsOk = true;
  assert.throws(()=>validateMeasuredDraftRecipe(forged),/Lift motion verdict/);
  plan.kinematics.enforce = true;
  assert.throws(()=>compileMeasuredDraftRecipe(plan,{kinematics:{enforce:false}}),/kinematics conflict/);
  plan.kinematics.doorLimiters['b/upper/door-top'] = 30;
  const admitted = compileMeasuredDraftRecipe(plan).recipe;
  assert.equal(admitted.verdict.kinematicsOk,true);
  admitted.assemblies[0].panels.at(-1).openingAngleDeg = 31;
  assert.throws(()=>validateMeasuredDraftRecipe(admitted),/limiter mismatch/);
  plan.kinematics.ceilingYMm = plan.height+17;
  assert.throws(()=>compileMeasuredDraftRecipe(plan),/kinematics conflict/);
});

test('lift overrides cannot erase a surveyed lamp or increase an individual stop',()=>{
  const plan = upperLiftPlan('+Z',{angle:85});
  const lamp = {id:'lamp',minMm:[300,1780,-110],maxMm:[320,1840,-80]};
  plan.kinematics.obstacles = [lamp];
  const id = 'b/upper/door-top';
  const run = kinematics => compileMeasuredDraftRecipe(plan,{kinematics});
  for (const obstacles of [[],[structuredClone(lamp)],[{...lamp,id:'second'}]]) {
    const result = run({obstacles,doorLimiters:{[id]:150}});
    assert.equal(result.verdict.status,'blocked');
    assert.equal(result.kinematics.conflicts[0].obstacleId,'lamp');
    assert.equal(result.recipe.assemblies[0].panels.at(-1).openingAngleDeg,85);
  }
  assert.equal(run({doorLimiters:{[id]:40}}).kinematics.ok,true);
  assert.throws(()=>run({obstacles:[{...lamp,maxMm:[320,1840,-85]}]}),/inconsistent/);
  const {recipe} = run({});
  const a = recipe.assemblies[0];
  delete a.spec.doors;
  delete recipe.liftMotion;
  delete a.animatedBlocks;
  delete recipe.totals.animatedBlocks;
  for (const p of a.panels) {
    delete p.role;
    delete p.hingeSide;
    delete p.openingAngleDeg;
  }
  assert.throws(()=>validateMeasuredDraftRecipe(recipe),/declared panel roles/);
});

test('corner leaf pivots, edge indices and panel frames survive both stored copies',()=>{
  for (const turn of ['left','right']) for (const frontFacing of ['+Z','-Z']) {
    const plan=cornerDoorPlan(turn,frontFacing);
    const {recipe,kinematics}=compileMeasuredDraftRecipe(plan,{animateOpenings:true,
      frontEdgeBand:{thicknessMm:1},kinematics:{doorMaxAngleDeg:45}});
    assert.equal(kinematics.ok,true);
    const receipt=createSyntheticBazisHarness({recipe,clearOnCheck:true}).run();
    assert.equal(receipt.status,'MeasuredDraftReopened');
    const snap=JSON.parse(JSON.stringify(receipt.inspection));
    const b=snap.assemblies.find(a=>a.id==='b/base'),left=turn==='left',plus=frontFacing==='+Z';
    const door=b.animatedBlocks.find(a=>a.id.endsWith('/door-left')).animation;
    const world=door.axisStartMm.map((n,i)=>n+b.originMm[i]);
    assert.deepEqual(world,[left?562:658,2,left?(plus?1218:2):(plus?622:598)]);
    assert.equal(door.doorAngleDeg,plus?-45:45);
    const side=b.panels.find(p=>p.identity.endsWith('/side-left'));
    assert.equal(side.bands[0].edge,'front');
    assert.equal(verifyMeasuredDraftReadback(recipe,snap).ok,true);
    door.axisStartMm[0]+=1;
    assert.ok(verifyMeasuredDraftReadback(recipe,snap).issues.some(i=>i.code==='ANIMATION_ROTATE_MISMATCH'));
    side.frameMm[0][0]+=1;
    assert.ok(verifyMeasuredDraftReadback(recipe,snap).issues.some(i=>i.code==='PANEL_FRAME_MISMATCH'));
  }
});

test('corner admission distrusts declarations, wall closure and moving datums',()=>{
  const plan=cornerDoorPlan('left','+Z');
  const {recipe,kinematics}=compileMeasuredDraftRecipe(plan,{animateOpenings:true});
  const hit=kinematics.conflicts.find(c=>c.kind==='door-vs-door');
  assert.equal(hit.frontPivotLimitDeg,51);
  assert.deepEqual([hit.firstDoorId,hit.secondDoorId,hit.maxSafeSymmetricLimiterDeg],
    ['a/base/door-left','b/base/door-right',50]);
  // With a stop below 90°, native playback changes to the rear edge.
  const limited=angle=>compileMeasuredDraftRecipe(plan,{animateOpenings:true,
    kinematics:{doorLimiters:{[hit.firstDoorId]:angle,[hit.secondDoorId]:angle}}}).kinematics;
  assert.ok(limited(51).conflicts.some(c=>c.kind==='door-vs-door'));
  assert.equal(limited(50).ok,true);
  for (const change of [
    r=>r.corner.datumMm[0]++,r=>r.corner.B.spanMm++,r=>r.corner.handleMm.B=40.001,
    r=>r.corner.B.depthMm++,r=>r.assemblies[1].panels.forEach(p=>{delete p.role}),
    r=>r.assemblies[1].quarterTurn=-1,r=>r.assemblies[1].frontFacing='-X',
    r=>r.assemblies[1].panels.at(-1).worldMaxMm[2]--,
    r=>r.assemblies[1].animatedBlocks[0].animation.axisStartMm[2]++,
    r=>r.assemblies[1].animatedBlocks[0].animation.doorAngleDeg*=-1
  ]) {
    const copy=structuredClone(recipe);
    change(copy);
    assert.throws(()=>validateMeasuredDraftRecipe(copy),/Corner/);
  }
});

test('corner bearing straddles the full butt seam and both plinth returns close',()=>{
  const plan=cornerDoorPlan('left','+Z');
  plan.height=758;
  // Independent local survey. A carries the seam support. The 18 mm lip
  // leaves 42 mm between the seam and the first B cabinet.
  for (const asm of plan.transfer) {
    const a=asm.wing==='A', parts=asm.layout.placements;
    const strip=(panelId,x,y,z,w,h,t,flat=false)=>parts.push({panelId,
      faceSizeMm:flat?[w,t,h]:[w,h,t],ownerOriginMm:[x,y,z+(flat?t:0)],
      localX:[1,0,0],localY:flat?[0,0,-1]:[0,1,0],localZ:flat?[0,1,0]:[0,0,1],
      worldMinMm:[x,y,z+18],worldMaxMm:[x+w,y+h,z+t+18],frontPlaneZ:z+18});
    asm.spec.countertop={thicknessMm:38,frontMm:18,...(a?{leftMm:620}:{rightMm:42})};
    asm.spec.plinth={heightMm:100,frontInsetMm:40};
    for (const p of parts) {
      if (p.panelId==='bottom' || p.panelId==='corner-filler' || p.panelId.startsWith('door-')) {
        p.worldMinMm[1]+=100;
        p.ownerOriginMm[1]+=100;
        if (p.panelId==='bottom') p.worldMaxMm[1]+=100;
        else p.faceSizeMm[1]-=100;
      }
    }
    strip('countertop',a?-620:0,720,-18,a?1220:642,38,578,true);
    strip('plinth',16,0,40,568,100,16);
    strip('corner-plinth',a?-116:600,0,40,a?116:100,100,16);
    if (a) strip('corner-support',-620,0,-26,504,720,16);
  }
  const {recipe}=compileMeasuredDraftRecipe(plan);
  for (const [wing,id,axis,reason] of [[0,'corner-support',2,'corner-support joint'],
    [1,'corner-plinth',2,'corner-plinth joint'],[1,'countertop',2,'worktop seam']]) {
    const broken=structuredClone(recipe);
    const p=broken.assemblies[wing].panels.find(p=>p.panelId===id);
    p.worldMinMm[axis]+=1;
    assert.throws(()=>validateMeasuredDraftRecipe(broken),new RegExp(reason));
  }
});

test('corner MOVENTO follows both perpendicular axes through numbering and reloads', () => {
  for (const turn of ['left','right']) for (const frontFacing of ['+Z','-Z']) {
    const left=turn==='left', plus=frontFacing==='+Z';
    const body=(id,wing,z)=>({...makeAssemblyTransfer({id,originMm:[0,0,z],widthMm:600,
      heightMm:900,depthMm:380,panelThicknessMm:16,clearHeights:[868]}),wing});
    const a=body('wall/base','A',0), b=body('r/a','B',20);
    const add=(asm,panelId,x,y,z,w,h,t,axis=2)=>{
      const dz=asm.layout.blockOriginMm[2], side=axis===0, flat=axis===1;
      asm.layout.placements.push({panelId,faceSizeMm:side?[t,h,w]:flat?[w,t,h]:[w,h,t],
        ownerOriginMm:[x+(side?w:0),y,z+(flat?t:0)],
        localX:side?[0,0,1]:[1,0,0],localY:flat?[0,0,-1]:[0,1,0],
        localZ:side?[-1,0,0]:flat?[0,1,0]:[0,0,1],vertical:axis===2,
        worldMinMm:[x,y,z+dz],worldMaxMm:[x+w,y+h,z+dz+t],frontPlaneZ:z+dz});
    };
    add(a,'corner-filler',left?-76:600,0,0,76,900,16);
    add(b,'corner-filler',left?600:-60,0,0,60,900,16);
    b.spec.drawers=runnerProject(350).runs[0].levels[0].cabinet.drawers;
    add(b,'d-side-left',21,30,0,16,140,340,0);
    add(b,'d-side-right',563,30,0,16,140,340,0);
    add(b,'d-bottom',37,42,0,526,16,340,1);
    add(b,'d-front',37,58,0,526,112,16);
    add(b,'d-back',37,58,324,526,112,16);
    add(b,'d-facade',2,2,-20,596,220,18);
    const wing=(anchorId,depthMm)=>({anchorId,spanMm:600,lengthMm:1040,faceMm:380,depthMm});
    const corner={turn,A:wing(a.id,380),B:wing(b.id,400),fillerMm:{A:60,B:60},
      handleMm:{A:0,B:0},clearanceMm:2,datumMm:[left?0:1040,0,plus?0:1040]};
    const {recipe}=compileMeasuredDraftRecipe({source:'synthetic perpendicular MOVENTO',frontFacing,
      width:1040,height:900,depth:1040,corner,transfer:[a,b],hardwareBindings:[runnerBinding(350)]},
      {frontEdgeBand:null,animateOpenings:true});
    const result=createSyntheticBazisHarness({recipe,clearOnCheck:true}).run();
    assert.equal(result.status,'MeasuredDraftReopened');
    assert.equal(result.anchorRestored,true);
    const observed=Array.from(result.inspection.bores,h=>[h.panelId,...h.at,...h.axis,h.d,h.t]);
    const expected=[];
    for (const [hand,u,s] of [['left',16,-1],['right',584,1]]) for (const inset of [58,278]) {
      const z=left?(plus?1040-u:u):(plus?440+u:600-u);
      expected.push(['r/a/side-'+hand,left?400-inset:640+inset,64,z,0,0,left===plus?-s:s,2,10]);
    }
    assert.deepEqual(observed.sort(),expected.sort());
    const broken=createSyntheticBazisHarness({recipe,fault:'movento-lost-angle'});
    assert.throws(()=>broken.run(),/native hole mismatch/);
    assert.equal(broken.reports.get('failure.json').stage,'reload-candidate');
    assert.equal(broken.files.has(broken.outputPath),false);
  }
});

test('MOVENTO box-mode composite runner with elastic frame survives ArrangeObjects and both native reloads', () => {
  const base = makeAssemblyTransfer({
    id: 'a',
    originMm: [0, 0, 20],
    widthMm: 600,
    heightMm: 800,
    depthMm: 380,
    panelThicknessMm: 16,
    clearHeights: [768]
  });
  // Add drawer box panels (SKW=526, SKL=340, sideClear=5 -> X=[21..579], Y=[30..170], Z=[20..360]).
  const addP = (panelId, faceSizeMm, ownerOriginMm, localX, localY, localZ, min, max) => {
    base.layout.placements.push({ panelId, faceSizeMm, ownerOriginMm, localX, localY, localZ, worldMinMm: min, worldMaxMm: max, frontPlaneZ: min[2] });
  };
  addP('d1-bottom', [526, 308, 16], [37, 43, 324], [1, 0, 0], [0, 0, -1], [0, 1, 0], [37, 43, 36], [563, 59, 344]);
  addP('d1-back', [526, 140, 16], [37, 30, 324], [1, 0, 0], [0, 1, 0], [0, 0, 1], [37, 30, 344], [563, 170, 360]);
  const runner = moventoRunnerSite({ id: 'movento-1', assemblyId: 'a', drawerId: 'd1', leftX: 16, openingWidth: 568, yBottom: 30, zFront: 20 });
  const { recipe } = compileMeasuredDraftRecipe(
    { source: 'synthetic native MOVENTO', frontFacing: '-Z', width: 600, height: 800, depth: 400, transfer: [base], fittings: [runner] }
  );
  const h = createSyntheticBazisHarness({ recipe, clearOnCheck: true });
  const receipt = h.run();
  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.anchorRestored, true);
  assert.equal(receipt.totals.calculatedHoles, 8);
  assert.equal(receipt.inspection.placement[0].assembly, 'composite');
  assert.equal(receipt.inspection.placement[0].carrierCount, 8);
  assert.equal(receipt.inspection.fittings[0].members.filter(m => m.kind === 'frame').length, 1);

  // Real BLUM MOVENTO .fr3d assets extend into -Z and include nested TIP-ON elastic frames: verify rotate180Y + 2 frames.
  const rotRunner = { ...runner, rotate180Y: true };
  const rotRecipe = compileMeasuredDraftRecipe(
    { source: 'synthetic native MOVENTO rotated', frontFacing: '-Z', width: 600, height: 800, depth: 400, transfer: [base], fittings: [rotRunner] }
  ).recipe;
  const rotReceipt = createSyntheticBazisHarness({ recipe: rotRecipe, clearOnCheck: true }).run();
  assert.equal(rotReceipt.status, 'MeasuredDraftReopened');
  assert.equal(rotReceipt.inspection.fittings[0].members.filter(m => m.kind === 'frame').length, 2);

  for (const fault of ['movento-lost-lock', 'movento-extra-frame']) {
    const fh = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => fh.run(), undefined, fault);
    assert.equal(fh.files.has(fh.outputPath), false, fault);
    assert.equal(fh.reports.get('failure.json').recovery.status, 'reopened-anchor-verified', fault);
  }
});

function animatedComboRecipe({ nominalLengthMm = 350, doorMaxAngleDeg = 110, doorRightLimiter = 86, comparePanelNames = false, frontFacing = '-Z' } = {}) {
  const left = makeAssemblyTransfer({
    id: 'left', originMm: [0, 0, 20], widthMm: 600, heightMm: 800, depthMm: 380,
    panelThicknessMm: 16, clearHeights: [768],
    doors: { mode: 'overlay-double', thicknessMm: 18, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 }
  });
  const right = makeAssemblyTransfer({
    id: 'right', originMm: [626, 0, 20], widthMm: 600, heightMm: 800, depthMm: 380,
    panelThicknessMm: 16, clearHeights: [768]
  });
  right.spec.drawers = [{ id: 'd1', runner: 'blum-movento-760h', nominalLengthMm }];
  const addP = (panelId, faceSizeMm, ownerOriginMm, localX, localY, localZ, min, max) => {
    right.layout.placements.push({ panelId, faceSizeMm, ownerOriginMm, localX, localY, localZ, worldMinMm: min, worldMaxMm: max, frontPlaneZ: min[2] });
  };
  addP('d1-bottom', [526, 308, 16], [37, 43, 324], [1, 0, 0], [0, 0, -1], [0, 1, 0], [663, 43, 36], [1189, 59, 344]);
  addP('d1-back', [526, 140, 16], [37, 30, 324], [1, 0, 0], [0, 1, 0], [0, 0, 1], [663, 30, 344], [1189, 170, 360]);
  addP('d1-facade', [596, 220, 18], [2, 2, -20], [1, 0, 0], [0, 1, 0], [0, 0, 1], [628, 2, 0], [1224, 222, 18]);

  const fittings = [
    compositeHingeSite({ id: 'hinge-l1', assemblyId: 'left', side: 'left', y: 100, sideInnerX: 16, doorRearZ: 18 }),
    { ...moventoRunnerSite({ id: 'movento-1', assemblyId: 'right', drawerId: 'd1', leftX: 642, openingWidth: 568, yBottom: 30, zFront: 20 }), rotate180Y: true }
  ];
  return compileMeasuredDraftRecipe(
    {
      source: 'synthetic stage6 animated combo',
      width: 1226, height: 800, depth: 400,
      transfer: [left, right],
      fittings,
      kinematics: {
        enforce: true,
        nativeAnimation: true,
        doorMaxAngleDeg,
        doorLimiters: { 'left/door-right': doorRightLimiter }
      }
    },
    { comparePanelNames, frontFacing }
  ).recipe;
}

test('animated drawers and doors with kinematics limiters and geometry-grouped numbering survive ArrangeObjects and both native reloads', () => {
  const recipe = animatedComboRecipe({ nominalLengthMm: 350, doorMaxAngleDeg: 110, doorRightLimiter: 86, comparePanelNames: false });
  assert.equal(recipe.totals.animatedBlocks, 3);
  assert.equal(recipe.numbering.comparePanelNames, false);

  // 8-hour workday TTL (480 min) is accepted; 481 min is rejected before any mutation.
  const h = createSyntheticBazisHarness({ recipe, clearOnCheck: true, expiresMinutes: 480 });
  const receipt = h.run();
  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.anchorRestored, true);
  assert.equal(receipt.totals.animatedBlocks, 3);
  assert.equal(h.arrangeOptions.length, 4);
  assert.ok(h.arrangeOptions.every(o => o.comparePanelNames === false));
  assert.ok(receipt.animationDefaults['left/door-left']);
  assert.ok(receipt.animationDefaults['left/door-right']);
  assert.ok(receipt.animationDefaults['right/d1']);

  const leftAnim = receipt.inspection.assemblies[0].animatedBlocks;
  const rightAnim = receipt.inspection.assemblies[1].animatedBlocks;
  assert.equal(leftAnim.length, 2);
  assert.equal(rightAnim.length, 1);
  assert.equal(leftAnim.find(b => b.id === 'left/door-left').animation.doorAngleDeg, 110);
  // Local +Y, right hinge and -Z require a negative signed limiter.
  assert.equal(leftAnim.find(b => b.id === 'left/door-right').animation.doorAngleDeg, -86);
  assert.deepEqual(Array.from(rightAnim[0].animation.axisStartMm), [0, 0, 0]);
  assert.deepEqual(Array.from(rightAnim[0].animation.axisEndMm), [0, 0, -350]);

  assert.throws(
    () => createSyntheticBazisHarness({ recipe, expiresMinutes: 481 }).run(),
    /TTL bound/
  );

  for (const [fault, expectedStage] of [
    ['anim-lost-reload', 'reload-candidate'],
    ['anim-wrong-angle', 'reload-published'],
    ['anim-wrong-slide', 'reload-candidate']
  ]) {
    const fh = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => fh.run(), undefined, fault);
    assert.equal(fh.files.has(fh.outputPath), false, fault);
    assert.equal(fh.reports.get('failure.json').stage, expectedStage, fault);
    assert.equal(fh.reports.get('failure.json').recovery.status, 'reopened-anchor-verified', fault);
  }
});

test('side hinges reject inward velocity on both hands, front signs and native reloads',()=>{
  for (const frontFacing of ['+Z','-Z']) {
    const recipe=animatedComboRecipe({frontFacing});
    const inspection=createSyntheticBazisHarness({recipe}).run().inspection;
    for (const type of ['doorLeft','doorRight']) {
      const block=data=>data.assemblies[0].animatedBlocks.find(b=>b.salonType===type);
      const copy=structuredClone(recipe);
      block(copy).animation.doorAngleDeg*=-1;
      assert.throws(()=>validateMeasuredDraftRecipe(copy),/must open outward/);
      const snap=structuredClone(inspection);
      const a=block(snap).animation;
      a.doorAngleDeg*=-1;
      const fails=()=>verifyMeasuredDraftReadback(recipe,snap).issues.map(i=>i.code);
      assert.ok(fails().includes('ANIMATION_NOT_OUTWARD'));
      a.doorAngleDeg*=-1;
      [a.axisStartMm,a.axisEndMm]=[a.axisEndMm,a.axisStartMm];
      assert.ok(fails().includes('ANIMATION_NOT_OUTWARD'));
      a.doorAngleDeg*=-1;
      assert.deepEqual(fails(),['ANIMATION_ROTATE_MISMATCH']);
      const h=createSyntheticBazisHarness({recipe,fault:'inward-'+type});
      assert.throws(()=>h.run(),/ANIMATION_NOT_OUTWARD/);
      const failure=h.reports.get('failure.json');
      assert.equal(failure.stage,type==='doorLeft'?'reload-candidate':'reload-published');
      assert.equal(failure.recovery.status,'reopened-anchor-verified');
      assert.equal(h.files.has(h.outputPath),false);
    }
    const shifted=createSyntheticBazisHarness({recipe,fault:'animation-frame'});
    assert.throws(()=>shifted.run(),/animation coordinate frame/);
  }
});

test('property: wide swings clear the zero-seat side and preserve the finished hinge edge',()=>{
  property('swing-seated-side',8,({int})=>{
    const thicknessMm=22, widthMm=int(400,585), angle=int(91,110);
    for (const frontFacing of ['+Z','-Z']) for (const hand of ['left','right']) {
      const recipe=seatedMagneticRecipe({frontFacing,hand,widthMm,angle});
      const asm=recipe.assemblies[0], a=asm.animatedBlocks[0].animation;
      const side=hand==='left'?1:-1, normal=frontFacing==='+Z'?1:-1;
      const world=a.axisStartMm.map((n,i)=>n+asm.blockOriginMm[i]);
      assert.deepEqual(world,[side===1?2:widthMm-2,0.25,normal===1?260+thicknessMm:3]);
      assert.deepEqual(a.axisEndMm.map((x,i)=>x-a.axisStartMm[i]),[0,1097.75,0]);
      assert.equal(a.doorAngleDeg,-normal*side*angle);
      // Extremes of a rigid rectangle occur at its four vertices.
      for(let tick=0;tick<=angle;tick++){
        const theta=Math.sign(a.doorAngleDeg)*tick*Math.PI/180;
        for(const dx of [0,side*(widthMm-4)]) for(const dz of [0,-normal*thicknessMm]) {
          const advance=normal*(dz*Math.cos(theta)-dx*Math.sin(theta));
          assert.ok(advance>=-thicknessMm-1e-9);
        }
      }
      for (const endpoint of [a.axisStartMm,a.axisEndMm]) endpoint[2]-=normal*thicknessMm;
      assert.throws(()=>validateMeasuredDraftRecipe(recipe),/hinge axis/);
    }
  });
});

test('property: corner return velocity follows the actual free edge after either quarter turn',()=>{
  property('swing-return',4,({int})=>{
    for (const turn of ['left','right']) for (const facing of ['+Z','-Z']) {
      const {recipe}=compileMeasuredDraftRecipe(cornerDoorPlan(turn,facing),
        {animateOpenings:true,kinematics:{doorMaxAngleDeg:int(15,45)}});
      const asm=recipe.assemblies.find(a=>a.wing==='B');
      for (const block of asm.animatedBlocks) {
        const a=block.animation, p=asm.panels.find(p=>p.identity===block.id);
        const start=a.axisStartMm.map((v,i)=>v+asm.blockOriginMm[i]);
        const dz=p.worldMinMm[2]+p.worldMaxMm[2]-2*start[2];
        const speed=(a.axisEndMm[1]-a.axisStartMm[1])*dz*Math.sign(a.doorAngleDeg);
        assert.equal(Math.sign(speed),turn==='left'?1:-1);
        a.doorAngleDeg*=-1;
        assert.throws(()=>validateMeasuredDraftRecipe(recipe),/must open outward/);
        a.doorAngleDeg*=-1;
      }
    }
  });
});

test('property: animated opening blocks preserve slide vectors, limiter angles and reload identity', () => {
  property('measured-animated-reload', 12, r => {
    const nl = r.pick([300, 350, 400, 450, 500]);
    const maxAngle = r.int(95, 115);
    const limiter = r.int(75, 86);
    const comparePanelNames = r.pick([true, false]);
    const recipe = animatedComboRecipe({ nominalLengthMm: nl, doorMaxAngleDeg: maxAngle, doorRightLimiter: limiter, comparePanelNames });
    const h = createSyntheticBazisHarness({ recipe, clearOnCheck: r.pick([true, false]) });
    const ok = h.run();
    assert.equal(ok.status, 'MeasuredDraftReopened');
    assert.ok(h.arrangeOptions.every(o => o.comparePanelNames === comparePanelNames));
    const drawerAnim = ok.inspection.assemblies[1].animatedBlocks[0];
    assert.deepEqual(Array.from(drawerAnim.animation.axisEndMm), [0, 0, -nl]);
    const rightDoor = ok.inspection.assemblies[0].animatedBlocks.find(b => b.id === 'left/door-right');
    assert.equal(Math.abs(rightDoor.animation.doorAngleDeg), limiter);

    const fault = r.pick(['anim-lost-reload', 'anim-wrong-angle', 'anim-wrong-slide']);
    const bad = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => bad.run());
    assert.equal(bad.files.has(bad.outputPath), false);
    assert.equal(bad.reports.get('failure.json').recovery.status, 'reopened-anchor-verified');
  });
});

test('native BAZIS +Z face-forward orientation places fronts at +Z, unrotates MOVENTO, slides drawers +Z, and survives both reloads', () => {
  const recipe = animatedComboRecipe({
    nominalLengthMm: 350, doorMaxAngleDeg: 110, doorRightLimiter: 86,
    comparePanelNames: false, frontFacing: '+Z'
  });
  assert.equal(recipe.frontFacing, '+Z');
  assert.deepEqual(recipe.assemblies[0].blockOriginMm, [0, 0, 0]);
  const doorLeft = recipe.assemblies[0].panels.find(p => p.panelId === 'door-left');
  assert.deepEqual(doorLeft.worldMinMm, [2, 2, 382]);
  assert.deepEqual(doorLeft.worldMaxMm, [299, 798, 400]);
  const sideLeft = recipe.assemblies[0].panels.find(p => p.panelId === 'side-left');
  assert.deepEqual(sideLeft.worldMinMm, [0, 0, 0]);
  assert.deepEqual(sideLeft.worldMaxMm, [16, 800, 380]);
  assert.equal(sideLeft.frontPlaneZ, 380);
  const movento = recipe.fittings.find(f => f.id === 'movento-1');
  assert.equal(movento.rotate180Y, false);
  assert.deepEqual(movento.position, [642, 30, 380]);
  const hinge = recipe.fittings.find(f => f.id === 'hinge-l1');
  assert.deepEqual(hinge.position, [16, 100, 382]);
  assert.deepEqual(hinge.bores[0].axis, [0, 0, 1]);

  const h = createSyntheticBazisHarness({ recipe, clearOnCheck: true, expiresMinutes: 480 });
  const receipt = h.run();
  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.anchorRestored, true);
  const drawerAnim = receipt.inspection.assemblies[1].animatedBlocks[0];
  assert.deepEqual(Array.from(drawerAnim.animation.axisEndMm), [0, 0, 350]);
  const sideSnap = receipt.inspection.assemblies[0].panels.find(p => p.identity === 'left/side-left');
  assert.equal(sideSnap.bands.length, 1);
  assert.equal(sideSnap.bands[0].edge, 'front');
});

test('general curved panels with CW bend and round fillet retessellation survive ArrangeObjects, commit and both native reloads', () => {
  const plan = {
    source: 'synthetic general curved native runtime',
    width: 1500,
    height: 900,
    depth: 500,
    panelCurves: [
      { panelId: 'a/b/bend-cw', kind: 'bend', radiusMm: 1500, ccw: false, direction: 0 },
      { panelId: 'a/b/round-top', kind: 'round', radiusMm: 80 }
    ],
    transfer: [{
      id: 'a/b',
      spec: { depthMm: 400 },
      layout: {
        blockOriginMm: [100, 50, 20],
        placements: [
          {
            panelId: 'bend-cw',
            faceSizeMm: [930.537, 800, 16],
            ownerOriginMm: [0, 0, 0],
            localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
            worldMinMm: [100, 50, 20], worldMaxMm: [1030.537, 850, 36], frontPlaneZ: 20
          },
          {
            panelId: 'round-top',
            faceSizeMm: [400, 300, 16],
            ownerOriginMm: [1000, 0, 300],
            localX: [1, 0, 0], localY: [0, 0, -1], localZ: [0, 1, 0],
            worldMinMm: [1100, 50, 20], worldMaxMm: [1500, 66, 320], frontPlaneZ: 20
          }
        ]
      }
    }]
  };
  const { recipe } = compileMeasuredDraftRecipe(plan, {
    projectId: 'measured-' + 'e'.repeat(32),
    frontEdgeBand: null,
    frontFacing: '+Z'
  });
  assert.equal(recipe.panelLab, undefined);
  assert.equal(recipe.totals.curvedPanels, 2);

  const h = createSyntheticBazisHarness({
    recipe,
    fault: 'round-commit-retessellate',
    roundStepsBefore: 11,
    roundStepsAfter: 7,
    clearOnCheck: true
  });
  const receipt = h.run();
  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.anchorRestored, true);
  assert.ok(receipt.roundCommit);
  const beforeRound = receipt.roundCommit.before.assemblies[0].panels.find(p => p.identity === 'a/b/round-top');
  const afterRound = receipt.roundCommit.after.assemblies[0].panels.find(p => p.identity === 'a/b/round-top');
  assert.equal(beforeRound.curveEvidence.triangles, 56);
  assert.equal(afterRound.curveEvidence.triangles, 40);
  const finalBend = receipt.inspection.assemblies[0].panels.find(p => p.identity === 'a/b/bend-cw');
  assert.equal(finalBend.bent, true);
  assert.equal(finalBend.curveEvidence.bend.path[0].ccw, false);
});

test('composite FLIPPER (edgeOpen + auto drillMode) and faceEdge TIP-ON ejector survive ArrangeObjects and both reloads', () => {
  const flipperPin = crypto.createHash('sha256').update(Buffer.from('FR3D FLIPPER 2574 synthetic')).digest('hex');
  const tiponPin = crypto.createHash('sha256').update(Buffer.from('FR3D TIPON 956A synthetic')).digest('hex');
  const bath = makeAssemblyTransfer({
    id: 'a/b',
    originMm: [0, 0, 24],
    widthMm: 1106,
    heightMm: 1205,
    depthMm: 188,
    panelThicknessMm: 16,
    clearHeights: [441, 716],
    doors: { mode: 'overlay-double', thicknessMm: 22, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 }
  });
  // Input fittings are in -Z design coordinates (depth = 212 = 188 + 24); frontFacing='+Z' mirrors Z cleanly.
  const fittings = [
    {
      id: 'flipper-l1',
      catalogId: 'flipper2574',
      sha256: flipperPin,
      kind: 'shelfSupport',
      assembly: 'composite',
      requiredMemberPatterns: ['2574 20', '2574 36'],
      meshPolicy: 'required',
      datumMode: 'faceFace',
      panelIds: ['a/b/side-left', 'a/b/shelf-1'],
      position: [16, 457, 61],
      bores: [
        { panelId: 'a/b/side-left', at: [16, 464, 61], axis: [-1, 0, 0], d: 5, t: 9, drillMode: 0, calculatedDrillMode: 2 },
        { panelId: 'a/b/shelf-1', at: [22.5, 457, 61], axis: [0, 1, 0], d: 15, t: 12, drillMode: 2, edgeOpen: true }
      ]
    },
    {
      id: 'tipon-l1',
      catalogId: 'tipon956a',
      sha256: tiponPin,
      kind: 'ejector',
      assembly: 'composite',
      mechanism: 'magnetic',
      requiredMemberPatterns: ['956A1002', '955.1008'],
      meshPolicy: 'required',
      datumMode: 'faceEdge',
      panelIds: ['a/b/bottom', 'a/b/door-left'],
      position: [503, 8, 24],
      bores: [
        { panelId: 'a/b/bottom', at: [503, 9, 24], axis: [0, 0, 1], d: 10, t: 74, drillMode: 2, definitionStandoffMm: 2 }
      ]
    }
  ];
  const project={ source: 'synthetic bath flipper + faceEdge tipon', width: 1106, height: 1205, depth: 212, transfer: [bath], fittings };
  const blocked=compileMeasuredDraftRecipe(project,{frontEdgeBand:null,frontFacing:'+Z'});
  assert.equal(blocked.ok,false);
  assert.ok(blocked.verdict.issues.some(issue=>issue.code==='EJECTOR_GAP_TOO_SMALL'));
  assert.ok(blocked.recipe.unverified.includes('STRIKE_PLATE_DATUM_UNVERIFIED'));
  // Keep the 76 mm definition. Mount XYZ cannot establish plate clearance.
  const clear=makeAssemblyTransfer({id:'a/b',originMm:[0,0,25],widthMm:1106,heightMm:1205,
    depthMm:188,panelThicknessMm:16,clearHeights:[441,716],doors:{...bath.spec.doors,gapMm:3}});
  const adjusted=structuredClone(fittings);
  for (const f of adjusted) {
    f.position[2]++;
    for (const h of f.bores) h.at[2]++;
  }
  adjusted[1].position[1]=9;
  Object.assign(adjusted[1].bores[0],{t:73,definitionStandoffMm:3});
  const { recipe } = compileMeasuredDraftRecipe(
    {...project,depth:213,transfer:[clear],fittings:adjusted},
    { frontEdgeBand: null, frontFacing: '+Z' }
  );
  assert.equal(recipe.totals.calculatedHoles, 3);
  const h = createSyntheticBazisHarness({ recipe, clearOnCheck: true });
  const receipt = h.run();
  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.anchorRestored, true);
  assert.equal(receipt.totals.calculatedHoles, 3);
  assert.equal(receipt.inspection.fittings.find(f => f.id === 'tipon-l1').resolvedDatumMode, 'faceEdge');

  const tip=receipt.inspection.fittings.find(f=>f.id==='tipon-l1');
  assert.deepEqual(Array.from(tip.members,m=>[m.firstTriangle,m.triangleCount]),[[0,0],[0,1],[1,12]]);
  assert.equal(receipt.inspection.placement.find(f=>f.id===tip.id).strikePlate.contactAreaMm2,234);
  for (const fault of ['auto-drill-unresolved', 'flipper-missing-art','strike-in-door']) {
    const fh = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => fh.run(), undefined, fault);
    assert.equal(fh.files.has(fh.outputPath), false, fault);
    assert.equal(fh.reports.get('failure.json').recovery.status, 'reopened-anchor-verified', fault);
  }
});

function seatedMagneticRecipe({frontFacing='+Z',hand='left',widthMm=480,angle}={}) {
  const pair={modelGapMm:0,workingGapMm:3};
  const cabinet=makeAssemblyTransfer({id:'a',originMm:[0,0,25],widthMm,heightMm:1100,
    depthMm:260,panelThicknessMm:16,clearHeights:[1068],
    doors:{mode:'overlay-single-'+hand,thicknessMm:22,gapMm:0,perimeterGapMm:2}});
  delete cabinet.spec.doors.gapMm;
  Object.assign(cabinet.spec.doors,pair,{insetsMm:{bottom:0.25}});
  const panel=cabinet.layout.placements.at(-1);
  panel.ownerOriginMm[1]=panel.worldMinMm[1]=0.25;
  panel.faceSizeMm[1]+=1.75;
  const base={...pair,panelId:'a/door-'+hand};
  const hardwareBindings=[
    {...base,id:'clip',article:'70T3550',catalogId:'hinge71b',sha256:compositePin,
      calibration:{cupOffsetMm:6.5,pilotOffsetMm:16,pilotPitchMm:45,platePitchMm:32}},
    {...base,id:'magnet',article:'956A1002',catalogId:'tipon956a',bodyPanelId:'a/bottom',
      sha256:crypto.createHash('sha256').update('FR3D TIPON 956A synthetic').digest('hex'),
      calibration:{doorInsetMm:50,boreFromInnerMm:9,mountFromInnerMm:0,mountFromDoorRearMm:1}}
  ];
  return compileMeasuredDraftRecipe({source:'synthetic magnetic calibration',width:widthMm,
    height:1100,depth:285,transfer:[cabinet],hardwareBindings},{frontFacing,frontEdgeBand:null,
      ...(angle?{animateOpenings:true,kinematics:{doorMaxAngleDeg:angle}}:{})}).recipe;
}

test('zero seat calibration preserves current partial mesh evidence and stops before drilling on a lost member',()=>{
  const recipe=seatedMagneticRecipe();
  const receipt=createSyntheticBazisHarness({recipe}).run();
  assert.equal(receipt.status,'MeasuredDraftReopened');
  assert.equal(receipt.inspection.placement.find(p=>p.id==='magnet').strikePlate.lowerMarginMm,0.25);
  assert.equal(receipt.inspection.fittings.find(p=>p.id==='magnet').vertices.length,39);
  for (const fault of ['strike-missing','strike-invalid-reload','strike-in-door']) {
    const h=createSyntheticBazisHarness({recipe,fault});
    assert.throws(()=>h.run(),/required member pattern|mesh surface|penetrates door/);
    const failure=h.reports.get('failure.json');
    assert.equal(failure.retryAllowed,false);
    assert.equal(failure.recovery.status,'reopened-anchor-verified');
    assert.equal(h.files.has(h.outputPath),false);
    const d=failure.diagnostic;
    assert.equal(d.stage,failure.stage);
    assert.ok(d.observedFittings.some(f=>f.id.startsWith('clip') && f.vertices.length===6));
    if (fault==='strike-invalid-reload') {
      assert.equal(d.stage,'reload-candidate');
      assert.equal(d.incomplete,true);
      assert.equal(d.reading.id,'magnet');
      assert.equal(d.reading.vertices.length,3);
      assert.equal(d.observedFittings.some(f=>f.id==='magnet'),false);
    } else if (fault==='strike-missing') {
      assert.equal(d.incomplete,true);
      assert.equal(h.events.includes('drill-check'),false);
    } else assert.equal(d.observedFittings.find(f=>f.id==='magnet').vertices.length,39);
  }
});

function donorDraft({originMm=[25,30,7],frontFacing='+Z',depthMm=187,fault,throughT=16,
    name='donor.b3d',bytes=Buffer.from('BZ85 synthetic drilling donor')}={}) {
  const cab=makeAssemblyTransfer({id:'a/b',originMm,widthMm:600,heightMm:800,
    depthMm,panelThicknessMm:16,clearHeights:[768]});
  const sha256=crypto.createHash('sha256').update(bytes).digest('hex');
  const joinery=donorJoinery('a/b',sha256);
  if (depthMm===219) for (const group of joinery) group.zOffsetsFromFrontMm[1]+=32;
  const {recipe}=compileMeasuredDraftRecipe({source:'synthetic drilling donor',orderScope:'full-order',
    width:600+originMm[0],height:800+originMm[1],depth:depthMm+originMm[2],
    assemblyAccess:donorAccess(),transfer:[cab],joinery},
    {frontEdgeBand:null,frontFacing,displayNames:'ru'});
  return createSyntheticBazisHarness({recipe,fault,donorFile:{name,bytes,throughT},clearOnCheck:true,
    residentHostActive:true,residentAuthorized:true,seedBytes:Buffer.from('BZ85 empty start')});
}

test('one pinned donor import clones both hands inside the block and rechecks every contact through both reloads',()=>{
  const h=donorDraft();
  const receipt=h.run(), s=receipt.inspection;
  assert.ok(!Object.hasOwn(receipt,'donorNumberingTransition'));
  assert.ok(!Object.hasOwn(receipt,'donorNumberingBeforeSha256'));
  assert.ok(!Object.hasOwn(receipt,'donorReloadTransitions'));
  assert.equal(receipt.anchorRestored,true);
  assert.equal(s.rootCount,1);
  assert.equal(s.fittings.length,16);
  assert.equal(s.bores.length,32);
  assert.ok(s.placement.every(p=>p.physicalMeshVerified===false));
  assert.equal(verifyMeasuredDraftReadback(h.grant.recipe,s).ok,true);
  assert.equal(h.events.filter(e=>e.startsWith('donor:')).length,1);
  assert.equal(h.events.filter(e=>e.startsWith('delete:')).length,1);
  assert.equal(h.events.includes('mount'),false);
  for (const kind of ['connector','dowel'])
    assert.equal(h.events.filter(e=>e==='clone:D187L/'+kind+'/1').length,8);
  assert.ok(h.arrangeOptions.length===4 && h.arrangeOptions.every(o=>o.arrangeFasteners));
  for (const filename of [h.candidatePath,h.outputPath])
    assert.equal(h.events.filter(e=>e==='links:'+winPath.basename(filename)).length,8);
  assert.equal(h.nativeDoc.model.Count,0);
  for (const f of h.grant.recipe.fittings) {
    const item=s.fittings.find(o=>o.id===f.id);
    const left=f.panelIds[0].endsWith('left'), bottom=f.panelIds[1].endsWith('bottom');
    assert.equal(item.ownerAssemblyId,'a/b');
    assert.equal(item.nativeDatumMode,3);
    assert.equal(item.articlePosition,f.kind==='connector'?'S':'D');
    assert.deepEqual(Array.from(item.connectedPanelIds),f.panelIds);
    assert.deepEqual(Array.from(item.pose[0]),[left?25:625,bottom?38:822,f.position[2]]);
    assert.equal(item.pose[1][0]-item.pose[0][0],left?1:-1);
    assert.equal(item.pose[2][1]-item.pose[0][1],-1);
    assert.equal(item.pose[3][2]-item.pose[0][2],left?-1:1);
    assert.deepEqual(Array.from(item.rawDefinitions,b=>b.t),f.kind==='connector'?[16,35]:[20,10]);
    for (const b of f.bores) {
      const actual=s.bores.find(hole=>hole.fittingId===f.id && hole.panelId===b.panelId);
      assert.deepEqual(Array.from(actual.at),b.at);
      assert.deepEqual(Array.from(actual.axis),b.axis);
    }
  }
});

function rejectDonor(h,stage,reason) {
  assert.throws(()=>h.run(),reason);
  const failure=h.reports.get('failure.json');
  assert.equal(failure.stage,stage);
  assert.equal(failure.recovery.status,'reopened-anchor-verified');
  assert.equal(failure.retryAllowed,false);
  assert.ok(!h.files.has(h.outputPath) && !h.reports.has('receipt.json'));
  assert.equal(h.nativeDoc.model.Count,0);
}

const donorThroughT=15.999999999999996;
const screws=h=>h.nativeDoc.model.Objects[0].Objects.filter(o=>o.isDonor && o.Holes.Items[0].DrillMode===1);

// The first drilling call follows fitting inspection. At that point a native
// depth adjustment affects the calculated bores already in the first snapshot.
// On the first arranger call the earlier bores have also been collected.
function settleThrough(h,alsoBores,change) {
  const api=alsoBores?h.ctx.arrangePositions:h.ctx.fastenerOperations;
  const method=alsoBores?'NewArranger':'NewHoleDrilling';
  const original=api[method];
  api[method]=()=>{
    api[method]=original;
    change(screws(h));
    return original();
  };
}

function settledDonors(alsoBores,depths,options) {
  const h=donorDraft({...options,throughT:donorThroughT}), expected=[];
  const plan=vm.runInContext('measuredDraftPlan',h.ctx), verify=plan.verifyMeasuredDraftReadback;
  let digest;
  plan.verifyMeasuredDraftReadback=(recipe,snapshot,options)=>{
    if (!options.requirePositions) digest=crypto.createHash('sha256')
      .update(JSON.stringify(snapshot,(key,v)=>key==='articlePosition'?undefined:v)).digest('hex');
    return verify(recipe,snapshot,options);
  };
  settleThrough(h,alsoBores,items=>items.forEach((o,i)=>{
    const afterT=depths[i%depths.length];
    o.Holes.Items[0].Depth=afterT;
    expected.push({id:o.properties.get(MEASURED_IDENTITY_KEY),index:0,beforeT:donorThroughT,afterT,
      deltaMm:afterT-donorThroughT,beforeBoreT:alsoBores?donorThroughT:afterT,afterBoreT:afterT});
  }));
  const {inspection}=h.run();
  const receipt=h.reports.get('receipt.json');
  assert.equal(expected.length,8);
  assert.deepEqual(receipt.donorNumberingTransition,expected);
  assert.match(digest,/^[0-9a-f]{64}$/);
  assert.equal(receipt.donorNumberingBeforeSha256,digest);
  verifyReceiptRecord(receipt,h.grant.recipe);
  assert.equal(receipt.anchorRestored,true);
  assert.ok(h.events.some(e=>e.startsWith('commit:')));
  for (const file of [h.candidatePath,h.outputPath]) assert.ok(h.events.includes('load:'+winPath.basename(file)));
  for (const {id,afterT} of expected) {
    const item=inspection.fittings.find(f=>f.id===id);
    assert.equal(item.rawDefinitions[0].t,afterT);
    assert.equal(item.definitions[0].t,afterT);
    assert.equal(inspection.bores.find(b=>b.fittingId===id && b.drillMode===1).t,afterT);
  }
}

test('donor through depths settle only during numbering',()=>{
  for (const alsoBores of [false,true]) settledDonors(alsoBores,[16.000000000000004,16.000000000000096]);
  settledDonors(true,[donorThroughT+9.99998e-10,donorThroughT-9.99998e-10]);
});

function rejectNumbering(h,path,reason=/Numbering changed fittings/) {
  assert.throws(()=>h.run(),reason);
  const failure=h.reports.get('failure.json'), d=failure.snapshotMismatch;
  assert.equal(failure.stage,'numbering-check');
  assert.equal(failure.retryAllowed,false);
  assert.equal(failure.recovery.status,'reopened-anchor-verified');
  assert.equal(d.stage,'numbering-check');
  assert.equal(d.firstDifference.path,path);
  assert.ok(d.firstDifference.before.length<=160 && d.firstDifference.after.length<=160);
  assert.equal(d.before,undefined);
  assert.equal(d.after,undefined);
  for (const key of ['before','after']) for (const f of h.grant.recipe.fittings)
    assert.ok(d.uidIdentities[key].some(row=>row.identity===f.id));
  assert.ok(!h.events.some(e=>e.startsWith('commit:')) && !h.reports.has('receipt.json'));
}

test('numbering rejects unrelated fitting and bore changes with bounded diagnostics',()=>{
  for (const delta of [1e-6,0.001,1.00001e-9]) {
    const h=donorDraft({throughT:donorThroughT});
    settleThrough(h,true,([s])=>{s.Holes.Items[0].Depth+=delta;});
    rejectNumbering(h,'$.fittings[0].rawDefinitions[0].t');
  }
  for (const [field,change] of [
    ['rawDefinitions[1].t',s=>{s.Holes.Items[1].Depth+=1e-13;}],
    ['rawDefinitions[0].d',s=>{s.Holes.Items[0].Diameter+=1e-13;}],
    ['rawDefinitions[0].at[0]',s=>{s.Holes.Items[0].Position.x+=1e-13;}],
    ['rawDefinitions[0].axis[0]',s=>{s.Holes.Items[0].Direction.x+=1e-13;}],
    ['pose[0][0]',s=>{s.Position.x+=1e-13;}]
  ]) {
    const h=donorDraft();
    settleThrough(h,true,([s])=>change(s));
    rejectNumbering(h,'$.fittings[0].'+field);
  }
  const dowel=donorDraft();
  settleThrough(dowel,true,([s])=>{
    const pin=s.Owner.Objects.find(o=>o.isDonor && o.Holes.Items[0].DrillMode===2);
    pin.Holes.Items[0].Depth+=1e-13;
  });
  rejectNumbering(dowel,'$.fittings[8].rawDefinitions[0].t');
  const hinge=createSyntheticBazisHarness({recipe:hingedCabinetRecipe()});
  settleThrough(hinge,true,()=>{
    const assembly=hinge.nativeDoc.model.Objects.find(o=>o.kind==='furnAsm');
    assembly.Objects[0].Objects[0].Holes.Items[0].Depth+=1e-13;
  });
  rejectNumbering(hinge,'$.fittings[0].definitions[0].t');
  // Inject independent fields immediately after real readback. Some faults
  // (notably a changed panel pair) would otherwise stop inside link checks.
  for (const [field,change,composite] of [
    ['fittings[0].rawDefinitions[0].t',s=>{s.fittings[0].rawDefinitions[0].t+=1e-13;}],
    ['fittings[0].connectedPanelIds[0]',s=>s.fittings[0].connectedPanelIds.reverse()],
    ['fittings[0].name',s=>{s.fittings[0].name+=' ';}],
    ['fittings[0].definitions[0].drillMode',s=>{s.fittings[0].definitions[0].drillMode=2;}],
    ['fittings[0].members[0].name',s=>{s.fittings[0].members[0].name+=' ';},true],
    ['fittings[0].vertices[0][0]',s=>{s.fittings[0].vertices[0][0]+=1e-13;},true],
    ['bores[0].t',s=>{s.bores[0].t+=1e-13;}]
  ]) {
    const h=composite?createSyntheticBazisHarness({recipe:hingedCabinetRecipe()}):donorDraft();
    const plan=vm.runInContext('measuredDraftPlan',h.ctx), verify=plan.verifyMeasuredDraftReadback;
    plan.verifyMeasuredDraftReadback=(recipe,snapshot,options)=>{
      const verdict=verify(recipe,snapshot,options);
      if (verdict.ok && options.requirePositions) change(snapshot);
      return verdict;
    };
    rejectNumbering(h,'$.'+field);
  }
});

test('numbering retains the first difference when drilling or links fail during collection',()=>{
  const h=donorDraft(), ops=h.ctx.fastenerOperations, create=ops.NewHoleDrilling;
  settleThrough(h,true,()=>{
    ops.NewHoleDrilling=()=>{
      const calc=create(), find=calc.Bodies.FindBodyInfo;
      calc.Bodies.FindBodyInfo=panel=>{
        const info=find(panel);
        const bore=info.Holes.Items.find(b=>b.DrillMode===1);
        if (bore) bore.Depth++;
        return info;
      };
      return calc;
    };
  });
  rejectNumbering(h,'$.bores[0].t',/calculated bore mismatch/);
  const disconnected=donorDraft();
  settleThrough(disconnected,true,()=>{disconnected.ctx.fastenerOperations.FindConnectedFasteners=()=>[];});
  rejectNumbering(disconnected,'$.fittings[0].connectedPanelIds',/Incomplete native donor links/);
  assert.equal(disconnected.reports.get('failure.json').linkMismatch.firstDifference.kind,'count');
});

test('donor numbering projection binds the connector and its one through bore',()=>{
  const h=donorDraft(), inspection=h.run().inspection;
  const hinge=hingedCabinetRecipe();
  const composite=createSyntheticBazisHarness({recipe:hinge}).run().inspection;
  const recipe=structuredClone(h.grant.recipe);
  recipe.fittings.push(...hinge.fittings);
  inspection.fittings.push(...composite.fittings);
  inspection.bores.push(...composite.bores);
  function project(edit) {
    const plan=structuredClone(recipe), before=structuredClone(inspection), after=structuredClone(before);
    const item=after.fittings[0], site=plan.fittings.find(f=>f.id===item.id);
    const through=s=>s.bores.find(b=>b.fittingId===item.id && b.drillMode===1);
    item.rawDefinitions[0].t=item.definitions[0].t=through(after).t=16+1e-13;
    edit(site,item,through(after),before.fittings[0],through(before),after);
    const saved=JSON.stringify([before,after]);
    const result=donorNumberingTransition(plan,before,after);
    assert.equal(JSON.stringify([before,after]),saved);
    return result;
  }
  assert.equal(project(()=>{}).length,1);
  assert.equal(donorNumberingTransition(recipe,inspection,inspection),null);
  for (const edit of [
    site=>{delete site.donor;},site=>{site.kind='dowel';},site=>{site.assembly='composite';},
    (site,item,bore,old,prior)=>{
      for (const hole of [site.bores[0],item.rawDefinitions[0],item.definitions[0],bore,
        old.rawDefinitions[0],old.definitions[0],prior]) hole.drillMode=2;
    },
    (site,item,bore,old)=>{
      for (const hole of [site.bores[0],item.rawDefinitions[0],item.definitions[0],old.rawDefinitions[0],old.definitions[0]])
        hole.drillMode=2;
    },
    (site,item,bore,old)=>{old.rawDefinitions[0].t=old.definitions[0].t=16+1e-6;},
    (site,item,bore,old)=>{old.rawDefinitions[0].t+=1e-13;},
    (site,item)=>{item.rawDefinitions[0].t+=1e-13;},
    site=>{site.bores[0].panelId=site.bores[1].panelId;},
    (site,item,bore,old,prior)=>{bore.drillMode=prior.drillMode=2;},
    (site,item,bore)=>{bore.t+=2e-12;},
    (site,item,bore,old,prior)=>{prior.t-=1e-6;},
    (site,item,bore,old,prior,after)=>{after.bores.find(b=>b.fittingId!==item.id && b.drillMode===1).t=bore.t;},
    (site,item,bore,old,prior,after)=>{after.fittings.at(-1).vertices[0][0]+=1e-13;},
    (site,item,bore,old,prior,after)=>{after.fittings.at(-1).members[0].name+=' ';},
    (site,item)=>{item.connectedPanelIds.reverse();},
    (site,item)=>{item.definitions[1].t+=1e-13;}
  ]) assert.equal(project(edit),null,String(edit));
});

const loadedDepth=16.000000000000004, numberedDepth=16.000000000000096;

// Keep the drilling result independent from the shared native definition.
// Four connectors on one hand are refined at numbering and merged at load.
function reloadDonors(depths,{boreDelta=0,early,alter}={}) {
  const h=donorDraft({throughT:donorThroughT});
  const right=()=>screws(h).filter((_,i)=>i%4>=2);
  const drilling=h.ctx.fastenerOperations, create=drilling.NewHoleDrilling;
  let step=-1;
  drilling.NewHoleDrilling=()=>{
    const calc=create(),find=calc.Bodies.FindBodyInfo;
    calc.Bodies.FindBodyInfo=panel=>{
      const info=find(panel);
      if(step>=0 || early && h.events.some(e=>e.startsWith('commit:'))){
        for(const hole of info.Holes.Items)
          if(hole.DrillMode===1 && right().includes(hole.Fastener)) hole.Depth=numberedDepth+boreDelta;
      }
      return info;
    };
    return calc;
  };
  function setDepth(t){
    for(const s of right()) s.Holes.Items[0].Depth=t;
  }
  const io=h.ctx.modelIOOperations, load=io.LoadModelFromFile;
  io.LoadModelFromFile=file=>{
    const ok=load(file);
    if(file!==h.startModelPath){
      step=file===h.candidatePath?0:2;
      setDepth(depths[step]);
      if(alter) alter(right()[0]);
    }
    return ok;
  };
  const api=h.ctx.arrangePositions, newArranger=api.NewArranger;
  api.NewArranger=()=>{
    const arranger=newArranger(), arrange=arranger.ArrangeObjects;
    arranger.ArrangeObjects=()=>{
      const ok=arrange();
      if(step>=0) setDepth(depths[++step]);
      return ok;
    };
    return arranger;
  };
  settleThrough(h,true,items=>items.forEach((s,i)=>{
    s.Holes.Items[0].Depth=i%4>=2?numberedDepth:loadedDepth;
  }));
  if(early){
    const api=early==='commit'?h.ctx.historyOperations:io;
    const method=early==='commit'?'CommitCurrentChanges':'SaveModelToFile', original=api[method];
    api[method]=(...args)=>{
      const result=original(...args);
      setDepth(loadedDepth);
      return result;
    };
  }
  return h;
}

test('donor reload records stable and oscillating definitions with exact bores',()=>{
  function exercise(t,checked){
    const h=reloadDonors([t,checked,t,checked]);
    h.run();
    const receipt=h.reports.get('receipt.json');
    const phases=['reload-candidate/load','reload-candidate/check','reload-published/load','reload-published/check'];
    const entries=receipt.donorReloadTransitions;
    assert.deepEqual(entries.map(e=>e.stage+'/'+e.step),checked===t?phases.slice(0,1):phases);
    for(const e of entries) assert.equal(e.changes.length,4);
    for(const {id} of entries[0].changes){
      const item=receipt.inspection.fittings.find(f=>f.id===id);
      assert.equal(item.rawDefinitions[0].t,checked);
      assert.equal(item.definitions[0].t,checked);
      assert.equal(receipt.inspection.bores.find(b=>b.fittingId===id && b.drillMode===1).t,numberedDepth);
    }
    assert.equal(receipt.donorNumberingTransition.length,8);
    verifyReceiptRecord(receipt,h.grant.recipe);
    assert.equal(receipt.anchorRestored,true);
  }
  exercise(loadedDepth,loadedDepth);
  exercise(loadedDepth,numberedDepth);
  property('through definition reload',4,({pick,int})=>{
    const t=16+pick([-1,1])*int(1,950)*1e-12;
    exercise(t,pick([t,numberedDepth]));
  });
});

test('donor reload rejects early changes and unequal load or check snapshots',()=>{
  const a=loadedDepth,b=numberedDepth;
  for(const early of ['commit','save-candidate']) rejectDonor(reloadDonors([a,a,a,a],{early}),early);
  for(const [depths,step] of [[[a,b,b,b],'load'],[[a,b,16,b],'load'],[[a,b,a,a],'check'],[[a,a,a,b],'check']]){
    const h=reloadDonors(depths);
    rejectDonor(h,'reload-published');
    const d=h.reports.get('failure.json').snapshotMismatch;
    assert.equal(d.step,step);
    assert.equal(d.readback.ok,true);
    assert.match(d.firstDifference.path,/rawDefinitions/);
  }
  rejectDonor(reloadDonors([b+1.01e-9]),'reload-candidate');
  rejectDonor(reloadDonors([a],{boreDelta:1e-14}),'reload-candidate');
  rejectDonor(reloadDonors([a],{alter:s=>{s.Holes.Items[1].Depth+=1e-13;}}),'reload-candidate');
  property('reload requires exact bores and peer phases',4,({int,pick})=>{
    const delta=pick([-1,1])*int(1,900)*1e-14;
    rejectDonor(reloadDonors([a,b,a,b],{boreDelta:delta}),'reload-candidate');
    rejectDonor(reloadDonors([a,b,a,b+delta]),'reload-published');
  });
});

test('reload projection preserves positions, blind holes, unrelated geometry and every bore',()=>{
  const h=donorDraft(),before=structuredClone(h.run().inspection),recipe=h.grant.recipe;
  const item=before.fittings[0],prior=before.bores.find(b=>b.fittingId===item.id && b.drillMode===1);
  const project=(edit,t=loadedDepth)=>{
    const after=structuredClone(before),next=after.fittings[0];
    next.rawDefinitions[0].t=next.definitions[0].t=t;
    edit(after,next);
    const saved=JSON.stringify([before,after]);
    const result=donorReloadTransition(recipe,before,after);
    assert.equal(JSON.stringify([before,after]),saved);
    return result;
  };
  assert.equal(project(()=>{}).length,1);
  assert.equal(donorReloadTransition(recipe,before,before),null);
  for(const edit of [
    s=>{s.bores[0].t+=1e-14;},s=>{s.bores.push({...prior});},s=>{s.bores.reverse();},
    s=>{s.assemblies[0].panels[0].articlePosition+='1';},s=>{s.animations=[];},
    s=>{const f=s.fittings.at(-1); f.rawDefinitions[0].t=f.definitions[0].t+=1e-13;},
    (s,f)=>{f.articlePosition+='1';},(s,f)=>{f.name+=' ';},(s,f)=>{f.connectedPanelIds.reverse();},
    (s,f)=>{f.rawDefinitions[0].t+=1e-13;},(s,f)=>{f.rawDefinitions[1].t=f.definitions[1].t+=1e-13;},
    (s,f)=>{f.pose[0][0]+=1e-13;},(s,f)=>{f.definitions[0].axis[0]+=1e-13;},
    (s,f)=>{f.rawDefinitions[0].d+=1e-13;},(s,f)=>{f.rawDefinitions[0].at[0]+=1e-13;}
  ]) assert.equal(project(edit),null,String(edit));
  for(const t of [NaN,Infinity,16+1.1e-9]) assert.equal(project(()=>{},t),null);
  prior.t=16-8e-10;
  assert.equal(project(()=>{},16+8e-10),null);
  prior.t=16;
  item.rawDefinitions[0].t=item.definitions[0].t=16-8e-10;
  assert.equal(project(()=>{},16+8e-10),null);
  item.rawDefinitions[0].t=item.definitions[0].t=16;
  item.rawDefinitions[0].t+=1e-13;
  assert.equal(project(()=>{}),null);
  item.rawDefinitions[0].t=16;
  const site=recipe.fittings.find(f=>f.id===item.id);
  for(const patch of [{assembly:'composite'},{kind:'dowel'},{donor:null}]){
    const changed=structuredClone(recipe);
    Object.assign(changed.fittings.find(f=>f.id===site.id),patch);
    const after=structuredClone(before);
    after.fittings[0].rawDefinitions[0].t=after.fittings[0].definitions[0].t=loadedDepth;
    assert.equal(donorReloadTransition(changed,before,after),null);
  }
  const hinge=hingedCabinetRecipe();
  const composite=createSyntheticBazisHarness({recipe:hinge}).run().inspection;
  const mixed=structuredClone(recipe);
  mixed.fittings.push(...hinge.fittings);
  before.fittings.push(...composite.fittings);
  before.bores.push(...composite.bores);
  const after=structuredClone(before);
  after.fittings[0].rawDefinitions[0].t=after.fittings[0].definitions[0].t=loadedDepth;
  after.fittings.at(-1).vertices[0][0]+=1e-13;
  assert.equal(donorReloadTransition(mixed,before,after),null);
});

test('later donor depth changes remain byte exact',()=>{
  const phases=[['commit','CommitCurrentChanges'],['save-candidate','SaveModelToFile'],
    ['reload-candidate','LoadModelFromFile'],['reload-published','LoadModelFromFile']];
  function rejectDrift([stage,method],index,delta) {
    const h=donorDraft();
    settleThrough(h,false,([s])=>{s.Holes.Items[0].Depth+=1e-13;});
    const api=stage==='commit'?h.ctx.historyOperations:h.ctx.modelIOOperations, original=api[method];
    api[method]=(...args)=>{
      const result=original(...args);
      if (!stage.startsWith('reload') || args[0]===(stage==='reload-candidate'?h.candidatePath:h.outputPath))
        screws(h)[index].Holes.Items[0].Depth+=delta;
      return result;
    };
    rejectDonor(h,stage);
    const d=h.reports.get('failure.json').snapshotMismatch;
    assert.equal(d.readback.ok,true);
    assert.equal(d.firstDifference.path,'$.fittings['+index+'].rawDefinitions[0].t');
    assert.equal(d.before.fittings[0].rawDefinitions[0].t,16+1e-13);
  }
  for (const phase of phases) rejectDrift(phase,0,1e-13);
  property('no later through depth changes',4,r=>
    rejectDrift(r.pick(phases),r.int(0,7),r.pick([-1,1])*r.int(1,500)*1e-13));
});

test('property: only the numbered donor through depth can settle',()=>{
  property('numbered through depth',6,r=>{
    const options={frontFacing:r.pick(['+Z','-Z']),depthMm:r.pick([187,219])};
    const alsoBores=r.pick([false,true]), sign=r.pick([-1,1]);
    settledDonors(alsoBores,[donorThroughT+sign*r.int(1,9999)*1e-13],options);
    const h=donorDraft(options), index=r.int(0,7);
    settleThrough(h,alsoBores,items=>{items[index].Holes.Items[0].Depth+=sign*r.int(11,9000)*1e-10;});
    rejectNumbering(h,'$.fittings['+index+'].rawDefinitions[0].t');
    const blind=donorDraft(options),pin=r.pick([true,false]),k=pin?r.int(0,1):1;
    settleThrough(blind,alsoBores,items=>{
      const target=pin?items[0].Owner.Objects.filter(o=>o.isDonor && o.Holes.Items[0].DrillMode===2)[index]:items[index];
      target.Holes.Items[k].Depth+=sign*r.int(1,500)*1e-13;
    });
    rejectNumbering(blind,'$.fittings['+(pin?8+index:index)+'].rawDefinitions['+k+'].t');
  });
});

test('donor staging preserves the primary clone failure separately from cleanup',()=>{
  function check(n,cleanupFails) {
    const h=donorDraft(),ops=h.ctx.objects3d,clone=ops.CloneObject;
    let copies=0;
    ops.CloneObject=(...args)=>{
      if (++copies===n) throw Error('clone failed '+n);
      return clone(...args);
    };
    if (cleanupFails) ops.DeleteObject=()=>{throw Error('staging deletion failed');};
    rejectDonor(h,'mount-fittings',n<=16?/clone failed/:/staging deletion failed/);
    const report=h.reports.get('failure.json');
    assert.equal(report.message,n<=16?'clone failed '+n:'staging deletion failed');
    assert.equal(report.cleanupError,cleanupFails?'staging deletion failed':undefined);
    assert.equal(copies,Math.min(n,16));
    assert.equal(h.events.includes('arrange:all'),false);
  }
  check(1,true);
  check(17,true);
  check(2,false);
  property('failed stage cleanup',4,r=>check(r.int(1,16),r.pick([true,false])));
});

test('failed native links retain the queried pair and exact UID to identity evidence',()=>{
  function check(published,issue,index) {
    const h=donorDraft(), api=h.ctx.fastenerOperations, links=api.FindConnectedFasteners;
    const at=published?h.outputPath:h.candidatePath;
    let prior,pair;
    api.FindConnectedFasteners=(...args)=>{
      const hits=links(...args);
      if (h.nativeDoc.filename===at) {
        pair=args.map(o=>o.properties.get(MEASURED_IDENTITY_KEY));
        prior=hits.map(o=>({uid:String(o.UID),identity:o.properties.get(MEASURED_IDENTITY_KEY)}));
        if (issue==='count') hits.pop();
        else if (issue==='foreign') hits[index]={UID:9999};
        else hits[index]=hits[0];
      }
      return hits;
    };
    const stage=published?'reload-published':'reload-candidate';
    rejectDonor(h,stage,/native donor link/);
    const d=h.reports.get('failure.json').linkMismatch;
    assert.equal(d.stage,stage);
    assert.deepEqual(d.panelIds,pair);
    assert.deepEqual(d.expected,prior);
    if (issue==='count') {
      assert.deepEqual(d.actual,prior.slice(0,-1));
      assert.deepEqual(d.firstDifference,{kind:'count',expected:4,actual:3});
    } else {
      const problem=issue==='foreign'?{uid:'9999',identity:null}:prior[0];
      assert.deepEqual(d.actual,prior.with(index,problem));
      assert.deepEqual(d.firstDifference,{kind:'foreign-or-duplicate',index,...problem});
    }
  }
  for(const issue of ['foreign','count','duplicate']) check(false,issue,1);
  property('reloaded link provenance',4,r=>check(r.pick([true,false]),r.pick(['foreign','duplicate']),r.int(1,3)));
});

test('large reload differences keep the first field, bounded context and both local UID maps',()=>{
  function check(published,index,length) {
    const h=donorDraft(), io=h.ctx.modelIOOperations, load=io.LoadModelFromFile;
    const api=h.ctx.arrangePositions,create=api.NewArranger;
    api.NewArranger=()=>{
      const arranger=create(), arrange=arranger.ArrangeObjects;
      arranger.ArrangeObjects=()=>{
        const result=arrange();
        if(arranger.parameters.arrangeMode===1)
          h.nativeDoc.model.Objects[0].Objects[0].ArtPos='A'.repeat(length);
        return result;
      };
      return arranger;
    };
    let expectedId,actualUid;
    io.LoadModelFromFile=file=>{
      const loaded=load(file);
      if (file===(published?h.outputPath:h.candidatePath)) {
        const panels=h.nativeDoc.model.Objects[0].Objects.filter(o=>o.kind==='panel');
        expectedId=panels[index].properties.get(MEASURED_IDENTITY_KEY);
        actualUid=String(panels[index].UID);
        panels[index].ArtPos='changed-first';
        panels.at(-1).ArtPos='changed-second';
      }
      return loaded;
    };
    const stage=published?'reload-published':'reload-candidate';
    rejectDonor(h,stage,/reopened semantics differ/);
    const d=h.reports.get('failure.json').snapshotMismatch;
    assert.equal(d.stage,stage);
    assert.equal(d.readback.ok,true); // Nonempty positions still fail exact equality.
    assert.equal(d.firstDifference.path,'$.assemblies[0].panels['+index+'].articlePosition');
    assert.ok(d.firstDifference.offset>length);
    assert.match(d.firstDifference.after,/changed-first/);
    assert.ok(d.firstDifference.before.length<=160 && d.firstDifference.after.length<=160);
    assert.ok(!d.firstDifference.before.includes('changed-first'));
    if (length>2000000) {
      assert.ok(d.firstDifference.beforeLength>length && d.firstDifference.afterLength>length);
      assert.equal(d.before,undefined);
      assert.equal(d.after,undefined);
      assert.ok(JSON.stringify(d).length<10000);
    }
    const uid=rows=>rows.find(o=>o.identity===expectedId).uid;
    assert.equal(uid(d.uidIdentities.after),actualUid);
    assert.notEqual(uid(d.uidIdentities.before),actualUid);
    for (const map of Object.values(d.uidIdentities))
      assert.ok(h.grant.recipe.fittings.every(f=>map.some(o=>o.identity===f.id)));
  }
  check(false,1,2000100);
  check(true,2,2000100);
  property('first changed position',3,r=>check(r.pick([true,false]),r.int(1,2),r.int(1,3000)));
});

test('donor pins and native definitions fail before cloning and import errors clean staging',()=>{
  for (const [options,change,reason] of [
    [{name:'donor.f3d'},()=>{},/Missing local catalog pin/],
    [{bytes:Buffer.from([0xc2,90,56,53,0])},()=>{},/donor header/],
    [{},h=>{h.files.get(h.grant.catalog[0].filename)[4]++;},/digest mismatch/],
    [{},h=>{
      const fs=h.ctx.require('fs'),stat=fs.statSync;
      fs.statSync=p=>p===h.grant.catalog[0].filename?{...stat(p),nlink:2}:stat(p);
    },/file state/]
  ]) {
    const h=donorDraft(options);
    change(h);
    assert.throws(()=>h.run(),reason);
    assert.equal(h.events.length,0);
  }
  for (const [alter,reason] of [
    [(s,d,group)=>group.Objects.push(s),/Ambiguous/],
    [(s,d)=>d.properties.clear(),/Invalid native donor/],
    [s=>{s.List=true;},/Invalid native donor/],
    [s=>{s.kind='other';},/Invalid native donor/],
    [s=>{s.Name+=' ';},/Invalid native donor/],
    [s=>{s.DatumMode=0;},/Invalid native donor/],
    [s=>{s.TriCount=()=>1;},/Invalid native donor/],
    [s=>{s.TriListsCount=1;s.TriLists=[{Count:1}];},/Unexpected donor triangles/],
    [s=>{s.Holes.Count=3;},/Invalid native donor/],
    [s=>{s.Holes.Items[0].DrillMode=2;},/local donor holes/],
    [s=>{s.Holes.Items[0].Diameter++;},/local donor holes/],
    [s=>{s.Holes.Items[0].Position.x++;},/local donor holes/],
    [s=>{s.Holes.Items[1].Depth++;},/local donor holes/],
    [(s,d)=>{d.Holes.Items[0].Depth=22;},/local donor holes/],
    [(s,d)=>{d.Holes.Items[0].Direction.x=-1;},/local donor holes/],
    [(s,d)=>{d.Holes.Items[1].Direction.x=1;},/local donor holes/],
    [(s,d)=>{d.Holes.Items[1].DrillMode=1;},/local donor holes/],
    [(s,d)=>{d.Holes.Items[1].Diameter=5;},/local donor holes/],
    [(s,d)=>{d.Holes.Items[1].Position.z=NaN;},/local donor holes/],
    [(s,d,g,h)=>{h.files.get(h.grant.catalog[0].filename)[5]++;},/digest mismatch/],
    [(s,d,g,h)=>{h.grant.expiresAt=0;},/expired before donor clone/],
    [()=>false,/Native donor import failed/]
  ]) {
    const h=donorDraft(), io=h.ctx.modelIOOperations, load=io.LoadFileIntoCurrentModel;
    io.LoadFileIntoCurrentModel=(file,stage)=>{
      load(file,stage);
      const group=stage.Objects[0];
      return alter(...group.Objects,group,h)!==false;
    };
    rejectDonor(h,'mount-fittings',reason);
    assert.equal(h.events.filter(e=>e.startsWith('clone:')).length,0);
    assert.equal(h.events.filter(e=>e.startsWith('delete:')).length,1);
  }
});

test('cloning verifies owner and identity and rejects residual donor roots and inconsistent links',()=>{
  for (const [alter,reason] of [
    [o=>{o.Name+=' ';},/Invalid native donor/],
    [o=>{o.Owner.Objects.pop();},/outside mounting block/],
    [o=>{o.Holes.Items.pop();o.Holes.Count--;},/Invalid native donor/],
    [(o,h)=>{h.ctx.objectData.AddObjectUserProperties=()=>{};},/clone identity/],
    [(o,h)=>{h.ctx.objects3d.DeleteObject=()=>{};},/staging or extra root/],
    [(o,h)=>{h.files.get(h.grant.catalog[0].filename)[5]++;},/digest mismatch/]
  ]) {
    const h=donorDraft(), ops=h.ctx.objects3d, clone=ops.CloneObject;
    ops.CloneObject=(source,owner)=>{
      const o=clone(source,owner);
      alter(o,h);
      return o;
    };
    rejectDonor(h,'mount-fittings',reason);
  }
  for (const [phase,alter,reason] of [
    ['pre-numbering-readback',hits=>hits.pop(),/Incomplete native donor links/],
    ['reload-candidate',hits=>{hits[1]=hits[0];},/duplicate native donor link/],
    ['reload-published',hits=>{hits[1]={UID:9999};},/duplicate native donor link/]
  ]) {
    const h=donorDraft(), api=h.ctx.fastenerOperations, links=api.FindConnectedFasteners;
    const at=phase==='reload-candidate'?h.candidatePath:phase==='reload-published'?h.outputPath:h.startModelPath;
    api.FindConnectedFasteners=(...args)=>{
      const hits=links(...args);
      if (h.nativeDoc.filename===at) alter(hits);
      return hits;
    };
    rejectDonor(h,phase,reason);
    const diagnostic=h.reports.get('failure.json').diagnostic;
    assert.equal(diagnostic.stage,phase);
    assert.equal(diagnostic.incomplete,true);
    assert.equal(diagnostic.calculatedBores.length,32);
  }
});

test('property: donor transforms and panel membership are rechecked on independently loaded copies',()=>{
  property('resident-joinery-carriers',8,r=>{
    const options={frontFacing:r.pick(['+Z','-Z']),depthMm:r.pick([187,219]),
      originMm:[r.int(0,200),r.int(0,90),r.int(0,10)]};
    const success=donorDraft(options).run();
    assert.equal(success.inspection.bores.length,32);
    const h=donorDraft(options), io=h.ctx.modelIOOperations, load=io.LoadModelFromFile;
    const at=r.pick([h.outputPath,h.candidatePath]);
    io.LoadModelFromFile=file=>{
      const loaded=load(file);
      if (file===at) {
        const block=h.nativeDoc.model.Objects[0];
        const clone=r.pick(block.Objects.filter(o=>o.isDonor));
        r.pick([
          o=>{o.ArtPos='';},o=>{o.Name+=' ';},o=>{o.DatumMode=0;},o=>{o.Position.z+=1;},
          o=>{o.Holes.Items[0].Depth++;},o=>{o.axes[1][1]=1;},
          o=>{block.Objects.splice(block.Objects.indexOf(o),1);h.nativeDoc.model.Objects.push(o);}
        ])(clone);
      }
      return loaded;
    };
    rejectDonor(h,at===h.outputPath?'reload-published':'reload-candidate');
  });
  for (const [fault,stage] of [['wrong-owner','pre-numbering-readback'],['lost-bore','reload-candidate'],
    ['changed-bore','reload-published']]) rejectDonor(donorDraft({fault}),stage);
});

test('compiled carcass joinery (PAD drilling-only + TARGET J10 cam+bolt) survives ArrangeObjects, commit and both native reloads', () => {
  const padPin = crypto.createHash('sha256').update(Buffer.from('F3D PAD 16mm synthetic')).digest('hex');
  const targetPin = crypto.createHash('sha256').update(Buffer.from('F3D TARGET J10 16mm synthetic')).digest('hex');
  const cab = makeAssemblyTransfer({
    id: 'a/b',
    originMm: [0, 0, 0],
    widthMm: 600,
    heightMm: 800,
    depthMm: 380,
    panelThicknessMm: 16,
    clearHeights: [376, 376],
    back: { mode: 'inset', thicknessMm: 8 }
  });
  const joinery = [
    {
      idPrefix: 'pad_bot',
      catalogId: 'pad16',
      sha256: padPin,
      kind: 'connector',
      assembly: 'rigid',
      requiredMemberPatterns: ['2 16230 10 BL'],
      meshPolicy: 'drilling-only',
      datumMode: 'face',
      rotationAngle: 0,
      panelOrder: 'receiver-first',
      edgeFace: 'mid',
      seams: [
        { receiverPanelId: 'a/b/side-left', edgePanelId: 'a/b/bottom' },
        { receiverPanelId: 'a/b/side-right', edgePanelId: 'a/b/bottom' }
      ],
      zOffsetsFromFrontMm: [50, 320],
      localBores: [
        { target: 'receiver', fromFace: 'mating', d: 5, t: 11.5, drillMode: 2 },
        { target: 'edge', fromFace: 'mating', d: 8, t: 30, drillMode: 2 }
      ]
    },
    {
      idPrefix: 'tgt_top',
      catalogId: 'targetj10',
      sha256: targetPin,
      kind: 'connector',
      assembly: 'rigid',
      requiredMemberPatterns: ['TARGETJ10/P16/M6'],
      meshPolicy: 'drilling-only',
      datumMode: 'faceFace',
      panelOrder: 'edge-first',
      edgeFace: 'inner',
      seams: [
        { receiverPanelId: 'a/b/side-left', edgePanelId: 'a/b/top' },
        { receiverPanelId: 'a/b/side-right', edgePanelId: 'a/b/top' }
      ],
      zOffsetsFromFrontMm: [50, 320],
      localBores: [
        { target: 'edge', fromFace: 'mating', d: 10, t: 40, drillMode: 2 },
        { target: 'edge', fromFace: 'edgeMountFace', alongEdgeMm: 20, d: 10, t: 8, drillMode: 2 },
        { target: 'receiver', fromFace: 'mating', d: 8, t: 13, drillMode: 2 }
      ]
    }
  ];
  const { recipe } = compileMeasuredDraftRecipe(
    { source: 'synthetic joined carcass', width: 600, height: 800, depth: 380, transfer: [cab], joinery },
    { frontEdgeBand: null, frontFacing: '+Z' }
  );
  assert.equal(recipe.totals.fittings, 8);
  assert.equal(recipe.totals.calculatedHoles, 20);
  const h = createSyntheticBazisHarness({ recipe, clearOnCheck: true });
  const receipt = h.run();
  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.anchorRestored, true);
  assert.equal(receipt.totals.calculatedHoles, 20);
  assert.equal(receipt.inspection.placement.every(p => p.physicalMeshVerified === false), true);

  for (const fault of ['pad-wrong-art', 'connector-unexpected-mesh']) {
    const fh = createSyntheticBazisHarness({ recipe, fault });
    assert.throws(() => fh.run(), undefined, fault);
    assert.equal(fh.files.has(fh.outputPath), false, fault);
    assert.equal(fh.reports.get('failure.json').recovery.status, 'reopened-anchor-verified', fault);
  }
});

test('plinth, grooved back (AddCut freeForm 4-segment) and parallelFaces inter-module joinery survive ArrangeObjects and both reloads', () => {
  const targetPin = crypto.createHash('sha256').update(Buffer.from('F3D TARGET J10 16mm synthetic')).digest('hex');
  const W = 600, H = 900, D = 400, t = 16, plinthH = 100, gD = 8, gW = 4, rearOff = 16;
  const gMaxZ = D - rearOff, gMinZ = gMaxZ - gW;
  const makeGroovedModule = (id, bx) => ({
    id,
    spec: {
      widthMm: W, heightMm: H, depthMm: D, panelThicknessMm: t, shelfCount: 0,
      plinth: { heightMm: plinthH, frontInsetMm: 50, thicknessMm: t, sideMode: 'between-sides' },
      back: { mode: 'grooved', thicknessMm: 4, rearOffsetMm: rearOff, grooveDepthMm: gD, grooveWidthMm: gW }
    },
    layout: {
      blockOriginMm: [bx, 0, 0],
      placements: [
        {
          panelId: 'side-left', faceSizeMm: [D, H, t], ownerOriginMm: [t, 0, 0],
          localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0],
          worldMinMm: [bx, 0, 0], worldMaxMm: [bx + t, H, D], frontPlaneZ: 0,
          grooves: [{ name: 'Паз под заднюю стенку', sign: 'П4x8', widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: true,
            worldMinMm: [bx + t - gD, plinthH + t - gD, gMinZ], worldMaxMm: [bx + t, H - t + gD, gMaxZ] }]
        },
        {
          panelId: 'side-right', faceSizeMm: [D, H, t], ownerOriginMm: [W, 0, 0],
          localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0],
          worldMinMm: [bx + W - t, 0, 0], worldMaxMm: [bx + W, H, D], frontPlaneZ: 0,
          grooves: [{ name: 'Паз под заднюю стенку', sign: 'П4x8', widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: true,
            worldMinMm: [bx + W - t, plinthH + t - gD, gMinZ], worldMaxMm: [bx + W - t + gD, H - t + gD, gMaxZ] }]
        },
        {
          panelId: 'bottom', faceSizeMm: [W - 2 * t, D, t], ownerOriginMm: [t, plinthH, D],
          localX: [1, 0, 0], localY: [0, 0, -1], localZ: [0, 1, 0],
          worldMinMm: [bx + t, plinthH, 0], worldMaxMm: [bx + W - t, plinthH + t, D], frontPlaneZ: 0,
          grooves: [{ name: 'Паз под заднюю стенку', sign: 'П4x8', widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: false,
            worldMinMm: [bx + t, plinthH + t - gD, gMinZ], worldMaxMm: [bx + W - t, plinthH + t, gMaxZ] }]
        },
        {
          panelId: 'top', faceSizeMm: [W - 2 * t, D, t], ownerOriginMm: [t, H - t, D],
          localX: [1, 0, 0], localY: [0, 0, -1], localZ: [0, 1, 0],
          worldMinMm: [bx + t, H - t, 0], worldMaxMm: [bx + W - t, H, D], frontPlaneZ: 0,
          grooves: [{ name: 'Паз под заднюю стенку', sign: 'П4x8', widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: false,
            worldMinMm: [bx + t, H - t, gMinZ], worldMaxMm: [bx + W - t, H - t + gD, gMaxZ] }]
        },
        {
          panelId: 'plinth', faceSizeMm: [W - 2 * t, plinthH, t], ownerOriginMm: [t, 0, 50],
          localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
          worldMinMm: [bx + t, 0, 50], worldMaxMm: [bx + W - t, plinthH, 50 + t], frontPlaneZ: 50
        },
        {
          panelId: 'back', faceSizeMm: [W - 2 * t + 2 * gD, H - plinthH - 2 * t + 2 * gD, 4],
          ownerOriginMm: [t - gD, plinthH + t - gD, gMinZ],
          localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
          worldMinMm: [bx + t - gD, plinthH + t - gD, gMinZ],
          worldMaxMm: [bx + W - t + gD, H - t + gD, gMaxZ], frontPlaneZ: gMinZ
        }
      ]
    }
  });

  const joinery = [{
    idPrefix: 'tie',
    catalogId: 'targetj10',
    sha256: targetPin,
    kind: 'connector',
    assembly: 'rigid',
    requiredMemberPatterns: ['TARGETJ10/P16/M6'],
    meshPolicy: 'drilling-only',
    jointType: 'parallel',
    datumMode: 'parallelFaces',
    seams: [{ receiverPanelId: 'm1/cab/side-right', edgePanelId: 'm2/cab/side-left' }],
    yOffsetsFromBottomMm: [200, 700],
    zOffsetsFromFrontMm: [80, 300],
    localBores: [
      { target: 'receiver', fromFace: 'opposite', d: 5, t: 16, drillMode: 1 },
      { target: 'edge', fromFace: 'mating', d: 5, t: 16, drillMode: 1 }
    ]
  }];

  const { recipe } = compileMeasuredDraftRecipe(
    { source: 'synthetic plinth+groove+parallel', width: 2 * W, height: H, depth: D, transfer: [makeGroovedModule('m1/cab', 0), makeGroovedModule('m2/cab', W)], joinery },
    { frontEdgeBand: null, frontFacing: '+Z' }
  );
  assert.equal(recipe.totals.grooves, 8);
  assert.equal(recipe.totals.fittings, 4);
  assert.equal(recipe.totals.calculatedHoles, 8);

  const h = createSyntheticBazisHarness({ recipe, clearOnCheck: true });
  const receipt = h.run();
  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.anchorRestored, true);
  assert.equal(receipt.totals.grooves, 8);
  assert.equal(receipt.totals.calculatedHoles, 8);

  // Uncut groove cavity fault MUST fail closed before saving and recover anchor!
  const fh = createSyntheticBazisHarness({ recipe, fault: 'groove-uncut-cavity' });
  assert.throws(() => fh.run(), /GROOVE_MESH_INVALID/);
  assert.equal(fh.files.has(fh.outputPath), false);
  assert.equal(fh.reports.get('failure.json').recovery.status, 'reopened-anchor-verified');
});

test('prepared route and active bridge cannot be overridden by a measured grant', () => {
  const {recipe}=compilePanelLab('measured-'+'b'.repeat(32));
  function reject(resident,alter,pattern) {
    const h=createSyntheticBazisHarness({recipe,residentHostActive:resident,residentAuthorized:resident});
    alter(h);
    assert.throws(h.run,pattern);
    assert.deepEqual(h.events,[]);
    assert.equal(h.files.has(winPath.join(h.grant.runDirectory,'draft-attempted')),false);
  }
  reject(false, h=>{h.grant.resident=true;}, /execution route/);
  reject(true, h=>{delete h.grant.resident;}, /execution route/);
  for(const resident of [true,false]){
    reject(resident, h=>{
      h.grant.allowActiveBridge=true;
      h.ctx[Symbol.for('bazis-mcp.bridge')]=true;
    }, /Stop the read-only bridge/);
  }
  const markers=['host-claimed','host-measured-rejected.json','resident-result.json','measured-grant.json','host-failure.json','host-request.json',
    'host-native-complete.json','host-complete.json','host-measured-acceptance.json','host-measured-acceptance.pending','worker-attempted','batch-stopped.json'];
  for(const name of markers)reject(false,h=>{
    h.files.set(winPath.join(h.grant.runDirectory,name),Buffer.from('cancelled'));
  }, /Resident evidence/);
  property('measured-route-identity',12,r=>{
    const resident=r.pick([true,false]);
    reject(resident,h=>{h.grant.resident=r.pick(resident?[false,null,1,'true']:[false,null,1,'false',true]);},/execution route/);
  });
});

test('measured draft runtime enforces resident host symbol guard and 60-minute resident TTL', () => {
  const { recipe } = compileMeasuredDraftRecipe({
    source: 'synthetic resident guard',
    width: 600,
    height: 800,
    depth: 400,
    transfer: [makeAssemblyTransfer({
      id: 'left/low',
      originMm: [0, 0, 0],
      widthMm: 600,
      heightMm: 800,
      depthMm: 400,
      panelThicknessMm: 16,
      clearHeights: [376, 376]
    })]
  }, { frontEdgeBand: null });

  // Resident authorization inside active host with <= 60-minute TTL succeeds
  const ok = createSyntheticBazisHarness({
    recipe,
    residentHostActive: true,
    residentAuthorized: true,
    expiresMinutes: 60
  });
  const receipt = ok.run();
  assert.equal(receipt.status, 'MeasuredDraftReopened');
  assert.equal(receipt.anchorRestored, true);

  // Resident authorization WITHOUT active host symbol fails closed before native edits
  const noHost = createSyntheticBazisHarness({
    recipe,
    residentHostActive: false,
    residentAuthorized: true,
    expiresMinutes: 30
  });
  assert.throws(() => noHost.run(), /authorization does not match host context/);
  assert.equal(noHost.events.length, 0);

  // Standalone execution INSIDE active resident host fails closed before native edits
  const standaloneInHost = createSyntheticBazisHarness({
    recipe,
    residentHostActive: true,
    residentAuthorized: false,
    expiresMinutes: 30
  });
  assert.throws(() => standaloneInHost.run(), /authorization does not match host context/);
  assert.equal(standaloneInHost.events.length, 0);

  // Resident execution refuses > 60-minute TTL (even though standalone allows up to 480)
  const overTtl = createSyntheticBazisHarness({
    recipe,
    residentHostActive: true,
    residentAuthorized: true,
    expiresMinutes: 61
  });
  assert.throws(() => overTtl.run(), /60-minute TTL/);
  assert.equal(overTtl.events.length, 0);
});

test('property: groove AddCut trajectories stay within panel bounds without expanding GSize or GabMin', () => {
  property('groove-trajectory-bounds', 24, r => {
    const W = r.int(400, 1100);
    const H = r.int(500, 1200);
    const D = r.int(300, 600);
    const t = r.pick([16, 18, 22]);
    const plinthH = r.pick([0, 80, 100]);
    const gW = r.pick([4, 6]);
    const gD = r.int(4, Math.min(10, t - 4));
    const rearOff = r.int(8, 20);
    const stoppedSides = r.pick([true, false]);
    const gMinZ = D - rearOff - gW;
    const gMaxZ = D - rearOff;
    const sStartY = stoppedSides ? plinthH + t - gD : 0;
    const sEndY = stoppedSides ? H - t + gD : H;
    const transfer = [{
      id: 'm1/cab',
      spec: {
        widthMm: W, heightMm: H, depthMm: D, panelThicknessMm: t, shelfCount: 0,
        ...(plinthH ? { plinth: { heightMm: plinthH, frontInsetMm: 40 } } : {}),
        back: { mode: 'grooved', thicknessMm: gW, rearOffsetMm: rearOff, grooveDepthMm: gD, grooveWidthMm: gW, clearanceMm: 0, stoppedSides }
      },
      layout: {
        blockOriginMm: [0, 0, 0],
        placements: [
          {
            panelId: 'side-left', faceSizeMm: [D, H, t], ownerOriginMm: [t, 0, 0],
            localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0],
            worldMinMm: [0, 0, 0], worldMaxMm: [t, H, D], frontPlaneZ: 0,
            grooves: [{ name: 'Паз', sign: `П${gW}x${gD}`, widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: stoppedSides,
              worldMinMm: [t - gD, sStartY, gMinZ], worldMaxMm: [t, sEndY, gMaxZ] }]
          },
          {
            panelId: 'side-right', faceSizeMm: [D, H, t], ownerOriginMm: [W, 0, 0],
            localX: [0, 0, 1], localY: [0, 1, 0], localZ: [-1, 0, 0],
            worldMinMm: [W - t, 0, 0], worldMaxMm: [W, H, D], frontPlaneZ: 0,
            grooves: [{ name: 'Паз', sign: `П${gW}x${gD}`, widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: stoppedSides,
              worldMinMm: [W - t, sStartY, gMinZ], worldMaxMm: [W - t + gD, sEndY, gMaxZ] }]
          },
          {
            panelId: 'bottom', faceSizeMm: [W - 2 * t, D, t], ownerOriginMm: [t, plinthH, D],
            localX: [1, 0, 0], localY: [0, 0, -1], localZ: [0, 1, 0],
            worldMinMm: [t, plinthH, 0], worldMaxMm: [W - t, plinthH + t, D], frontPlaneZ: 0,
            grooves: [{ name: 'Паз', sign: `П${gW}x${gD}`, widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: false,
              worldMinMm: [t, plinthH + t - gD, gMinZ], worldMaxMm: [W - t, plinthH + t, gMaxZ] }]
          },
          {
            panelId: 'top', faceSizeMm: [W - 2 * t, D, t], ownerOriginMm: [t, H - t, D],
            localX: [1, 0, 0], localY: [0, 0, -1], localZ: [0, 1, 0],
            worldMinMm: [t, H - t, 0], worldMaxMm: [W - t, H, D], frontPlaneZ: 0,
            grooves: [{ name: 'Паз', sign: `П${gW}x${gD}`, widthMm: gW, depthMm: gD, rearOffsetMm: rearOff, stopped: false,
              worldMinMm: [t, H - t, gMinZ], worldMaxMm: [W - t, H - t + gD, gMaxZ] }]
          },
          ...(plinthH ? [{
            panelId: 'plinth', faceSizeMm: [W - 2 * t, plinthH, t], ownerOriginMm: [t, 0, 40],
            localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
            worldMinMm: [t, 0, 40], worldMaxMm: [W - t, plinthH, 40 + t], frontPlaneZ: 40
          }] : []),
          {
            panelId: 'back', faceSizeMm: [W - 2 * t + 2 * gD, H - plinthH - 2 * t + 2 * gD, gW],
            ownerOriginMm: [t - gD, plinthH + t - gD, gMinZ],
            localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
            worldMinMm: [t - gD, plinthH + t - gD, gMinZ],
            worldMaxMm: [W - t + gD, H - t + gD, gMaxZ], frontPlaneZ: gMinZ
          }
        ]
      }
    }];
    const { recipe } = compileMeasuredDraftRecipe(
      { source: 'seeded groove trajectory', width: W, height: H, depth: D, transfer },
      { frontEdgeBand: null, frontFacing: r.pick(['+Z', '-Z']) }
    );
    const receipt = createSyntheticBazisHarness({ recipe }).run();
    assert.equal(receipt.status, 'MeasuredDraftReopened');
    assert.equal(receipt.totals.grooves, 4);
  });
});

test('multiple LED AddCut profiles and a cable entry survive both synthetic reloads',()=>{
  const {recipe}=compileMeasuredDraftRecipe(lightingSurvey(),{frontEdgeBand:null});
  const receipt=createSyntheticBazisHarness({recipe}).run();
  const cuts=receipt.inspection.assemblies[0].panels.find(p=>p.cuts).cutDetails;
  assert.deepEqual([...cuts].map(c=>c.sign),[
    'cable-entry:0:H:180:361:383:16:18:above-entry','led:0:H:120:82:282:14:7:above',
    'led:0:L:120:82:282:14:7:under1','led:0:L:240:82:282:14:7:under2']);
  assert.ok(cuts.every(c=>c.freeForm===true));
  for (const fault of ['blind-wall','cutout-cap','groove-uncut-cavity']) {
    const bad=createSyntheticBazisHarness({recipe,fault});
    assert.throws(()=>bad.run(),/GROOVE_MESH_INVALID/);
    assert.equal(bad.files.has(bad.outputPath),false);
  }
});

test('Gola L and C AddCut mouths remain open across both synthetic reloads',()=>{
  for (const frontFacing of ['-Z','+Z']) {
    const plan=golaSurvey();
    plan.hardwareBindings=[runnerBinding(350)];
    const {recipe}=compileMeasuredDraftRecipe(plan,{frontFacing,animateOpenings:true});
    const receipt=createSyntheticBazisHarness({recipe,clearOnCheck:true}).run();
    assert.equal(receipt.status,'MeasuredDraftReopened');
    assert.equal(receipt.anchorRestored,true);
    assert.equal(receipt.totals.grooves,4);
    assert.equal(receipt.inspection.bores.length,4);
    for (const p of receipt.inspection.assemblies[0].panels.filter(p=>p.identity.includes('/side-'))) {
      assert.equal(p.cuts,2);
      assert.equal(p.bands[0].lengthMm,900);
      assert.equal(p.bands[0].clipPanel,true);
    }
    for (const fault of ['sealed-notch','cutout-cap','cutout-duplicate']) {
      const bad=createSyntheticBazisHarness({recipe,fault});
      assert.throws(()=>bad.run(),/GROOVE_MESH_INVALID/);
      assert.equal(bad.files.has(bad.outputPath),false);
      assert.equal(bad.reports.get('failure.json').recovery.status,'reopened-anchor-verified');
    }
  }
});

test('countertop AddCut opens the roof and rejects capped or missing reveal faces',()=>{
  const slab=(panelId,x,y,w,t)=>({
    panelId,faceSizeMm:[w,500,t],ownerOriginMm:[x,y,500],localX:[1,0,0],localY:[0,0,-1],localZ:[0,1,0],
    worldMinMm:[x,y,0],worldMaxMm:[x+w,y+t,500],frontPlaneZ:0,
    ...(y?{grooves:[{name:'Cutout sink',sign:'RECT-sink-80-90-280-300-'+t,through:true,
      widthMm:300,depthMm:t,stopped:true,worldMinMm:[80,y,90],worldMaxMm:[360,y+t,390]}]}:{})});
  const side=(panelId,x)=>({panelId,faceSizeMm:[500,700,16],ownerOriginMm:[x+16,0,0],
    localX:[0,0,1],localY:[0,1,0],localZ:[-1,0,0],
    worldMinMm:[x,0,0],worldMaxMm:[x+16,700,500],frontPlaneZ:0});
  const plan={source:'synthetic',width:600,height:730,depth:500,transfer:[{id:'one/base',
    spec:{panelThicknessMm:16,widthMm:600,heightMm:700,depthMm:500,shelfCount:0,
      niche:{widthMm:600,depthMm:500},countertop:{thicknessMm:30,cutouts:[
        {id:'sink',xMm:80,frontMm:90,widthMm:280,depthMm:300}]}},
    layout:{blockOriginMm:[0,0,0],placements:[side('side-left',0),side('side-right',584),
      slab('bottom',16,0,568,16),slab('top',16,684,568,16),slab('countertop',0,700,600,30)]}}]};
  for(const frontFacing of ['-Z','+Z']){
    const {recipe}=compileMeasuredDraftRecipe(plan,{frontFacing,frontEdgeBand:null});
    const receipt=createSyntheticBazisHarness({recipe,clearOnCheck:true}).run();
    assert.equal(receipt.status,'MeasuredDraftReopened');
    assert.equal(receipt.totals.grooves,2);
    for(const fault of ['cutout-cap','cutout-wall','cutout-duplicate']){
      const bad=createSyntheticBazisHarness({recipe,fault});
      assert.throws(()=>bad.run(),/GROOVE_MESH_INVALID/);
      assert.equal(bad.files.has(bad.outputPath),false);
      assert.equal(bad.reports.get('failure.json').recovery.status,'reopened-anchor-verified');
    }
  }
});
