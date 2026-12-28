import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {property} from '../fixtures/property.mjs';
import {addStrike} from '../fixtures/measured-strike.mjs';
import {
  catalogBytes,
  compositeCatalogBytes,
  compositeHingeLocalVertices,
  compositeHingeSite,
  fittingSite,
  localVertices,
  moventoCatalogBytes,
  moventoRunnerLocalVertices,
  moventoRunnerSite
} from '../fixtures/measured-fittings.mjs';
import {resolveFittingMesh,validateFittingLayout,verifyFittingEvidence} from '../scripts/measured-fittings.mjs';
import {pinMeasuredCatalog} from '../scripts/measured-draft-bundle.mjs';

const add=(a,b)=>a.map((v,i)=>v+b[i]);
function setup(site=fittingSite(),offset=[0,0,0]) {
  const panel=(panelId,min,max)=>({panelId,identity:'a/'+panelId,
    worldMinMm:add(min,offset),worldMaxMm:add(max,offset)});
  const assemblies=[{panels:[panel('side-left',[0,0,0],[16,800,380]),
    panel('shelf-1',[17.25,392,0],[582.75,408,380]),panel('bottom',[16,0,0],[584,16,380])]}];
  site.position=add(site.position,offset);
  for(const bore of site.bores) bore.at=add(bore.at,offset);
  const actual={id:site.id,datumMode:site.datumMode,definitions:structuredClone(site.bores),
    frame:'local',vertices:localVertices.map(v=>add(v,site.position))};
  const holes=structuredClone(site.bores).map(b=>({...b,fittingId:site.id}));
  const validate=()=>validateFittingLayout([site],assemblies);
  const verify=()=>verifyFittingEvidence([site],assemblies,[actual],holes);
  return {site,assemblies,actual,holes,validate,verify};
}

test('catalog manifest binds each unique local file to the recipe digest',()=>{
  const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'synthetic-pin-')));
  try {
    const filename=path.join(dir,'demo.f3d');
    fs.writeFileSync(filename,catalogBytes);
    const site=fittingSite(), manifest=[{catalogId:site.catalogId,filename}];
    assert.equal(pinMeasuredCatalog([site],manifest)[0].sha256,site.sha256);
    assert.throws(()=>pinMeasuredCatalog([site],[]));
    assert.throws(()=>pinMeasuredCatalog([site],[...manifest,...manifest]));
    assert.throws(()=>pinMeasuredCatalog([site],[{catalogId:'demo',filename:'relative.f3d'}]));
    fs.writeFileSync(filename,Buffer.alloc(catalogBytes.length));
    assert.throws(()=>pinMeasuredCatalog([site],manifest),/SHA-256/);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test('native mesh frame requires exactly one consistent interpretation',()=>{
  property('measured-fitting-placement',48,r=>{
    const f=setup(fittingSite(),[r.int(100,300),r.int(0,200),r.int(-200,200)]);
    const {vertices}=f.actual,min=add(f.site.position,[-8,-3,-3]),max=add(f.site.position,[8,3,3]);
    const shifted=vertices.map(v=>add(v,f.site.position));
    assert.equal(resolveFittingMesh(localVertices,vertices,min,max).frame,'local');
    assert.equal(resolveFittingMesh(vertices,shifted,min,max).frame,'global');
    assert.throws(()=>resolveFittingMesh(vertices,vertices,min,max),/frame/);
    assert.throws(()=>resolveFittingMesh(localVertices,shifted,min,max),/frame/);
    assert.equal(f.validate(),1);
    assert.equal(f.verify()[0].physicalMeshVerified,true);
  });
});

test('catalog topology rejects impossible bores and invalid mesh policy',()=>{
  for(const change of [s=>s.meshPolicy='drilling-only',s=>s.sha256='missing',s=>s.datumMode='unknown',
    s=>s.bores[0].axis=[0,0,0],s=>s.bores[0].at[0]--,s=>s.bores[0].t=17,
    s=>s.bores.push(structuredClone(s.bores[0])),s=>s.panelIds[1]='missing',s=>s.filename='demo.f3d']){
    const f=setup();change(f.site);assert.throws(f.validate);
  }
  const dowel=setup(fittingSite('dowel','faceButt'));
  assert.equal(dowel.validate(),2);
  assert.throws(dowel.verify,/unexpected dowel mesh/);
  dowel.actual.vertices=[];
  dowel.actual.frame='none';
  assert.equal(dowel.verify()[0].physicalMeshVerified,false);
  dowel.site.bores[1].at[1]++;
  assert.throws(dowel.validate,/dowel joint/);
});

test('native definitions and calculated holes require unique body and fastener associations',()=>{
  property('measured-fitting-readback',36,r=>{
    const f=setup(fittingSite(),[r.int(0,500),r.int(-50,50),r.int(0,500)]);
    const hole=f.holes[0];
    for(const change of [{at:add(hole.at,[0,0.1,0])},{axis:[1,0,0]},{d:6.1},{t:7.9},{drillMode:1},
      {panelId:'a/bottom'},{fittingId:'alien'}]) {
      f.holes[0]={...hole,...change};
      assert.throws(f.verify,/calculated bore/);
    }
    f.holes[0]=hole;
    f.holes.push({...hole,fittingId:'extra'});
    assert.throws(f.verify,/extra calculated/);
    f.holes.pop();
    f.actual.definitions[0].axis=[1,0,0];
    assert.throws(f.verify,/native hole/);
  });
});

test('support requires contact, collar clearance and solid clearance at the receiving panel',()=>{
  const f=setup();
  f.actual.vertices[4][1]-=0.1;
  assert.throws(f.verify,/no contact/);
  f.actual.vertices[4][1]+=0.1;
  f.actual.vertices[0][1]--;
  assert.throws(f.verify,/COLLAR/);
  const cut=setup();
  cut.actual.vertices[0][1]+=3;
  assert.throws(cut.verify,/outside bore/);
  const foreign=setup();
  foreign.assemblies[0].panels.push({identity:'other/back',worldMinMm:[18,389,39],worldMaxMm:[21,394,43]});
  assert.throws(foreign.verify,/FOREIGN_PANEL_COLLISION/);
});

function roundSupport(n,phase,radius=2,shift=0) {
  const f=setup();
  const rim=Array.from({length:n},(_,i)=>{
    const a=phase+2*Math.PI*i/n;
    return [20,390+shift+radius*Math.cos(a),40+radius*Math.sin(a)];
  });
  // Triangulated end cap with a centre point and a separate embedded shank.
  f.actual.vertices=f.actual.vertices.slice(0,3);
  for(let i=0;i<n;i++) f.actual.vertices.push([20,390+shift,40],rim[i],rim[(i+1)%n]);
  return f;
}

test('cylindrical shelf contact is invariant under rim tessellation and phase',()=>{
  const off=roundSupport(11,Math.PI/22);
  assert.ok(off.actual.vertices.filter(p=>p[0]>=17.25).every(p=>p[1]<392));
  assert.ok(Math.abs(off.verify()[0].metrics.supportRadiusMm-2)<1e-10);
  const sparse=setup();
  sparse.actual.vertices[4]=[20,390,42];
  assert.throws(sparse.verify,/incomplete support rim/);
  property('measured-round-contact',48,r=>{
    const n=r.int(5,32),phase=r.int(-180,180)*Math.PI/180;
    assert.equal(roundSupport(n,phase).verify()[0].physicalMeshVerified,true);
    for(const delta of [-0.01,0.01]){
      assert.throws(roundSupport(n,phase,2+delta).verify);
      assert.throws(roundSupport(n,phase,2,delta).verify);
    }
    const misplaced=roundSupport(n,phase);
    misplaced.assemblies[0].panels[1].worldMinMm[0]=21;
    assert.throws(misplaced.verify,/no contact/);
  });
});

test('native float32 evidence alone enables receiver clearance',()=>{
  const f=setup();
  const raw=structuredClone(localVertices);
  raw[0][1]=Math.fround(3.000002);
  const project=()=>Object.assign(f.actual,resolveFittingMesh(raw,raw.map(v=>add(v,f.site.position)),
    [8,385,35],[24,395,45]));
  project();
  assert.equal(f.verify()[0].toleranceMm,1e-4);
  raw[0][1]=3.000002;
  project();
  assert.throws(f.verify,/outside bore/);
  raw[0][1]=Math.fround(3.0002);
  project();
  assert.throws(f.verify,/outside bore/);
});

function compositeSetup(overrides = {}) {
  const site = compositeHingeSite(overrides);
  const panel = (panelId, min, max) => ({ panelId, identity: 'a/' + panelId, worldMinMm: min, worldMaxMm: max });
  const assemblies = [{
    panels: [
      panel('side-left', [0, 0, 26], [16, 800, 400]),
      panel('door-left', [2, 2, 0], [598, 798, 24]),
      panel('shelf-1', [17.25, 392, 26], [582.75, 408, 400]),
      panel('bottom', [16, 0, 26], [584, 16, 400])
    ]
  }];
  const members = [
    { parentIndex: null, name: 'CLIP top BLUMOTION', kind: 'assembly', carrier: false, boreCount: 0 },
    { parentIndex: 0, name: 'Петля 71B3550 накладная', kind: 'assembly', carrier: false, boreCount: 0 },
    { parentIndex: 0, name: 'Ответная планка 173L6100', kind: 'assembly', carrier: false, boreCount: 0 },
    ...Array.from({ length: 5 }, (_, i) => ({
      parentIndex: i < 3 ? 1 : 2,
      name: 'Carrier ' + (i + 1),
      kind: 'fastener',
      carrier: true,
      boreCount: 1
    })),
    ...Array.from({ length: 6 }, (_, i) => ({
      parentIndex: 1,
      name: 'Body ' + (i + 1),
      kind: 'other',
      carrier: false,
      boreCount: 0
    }))
  ];
  const actual = {
    id: site.id,
    assembly: 'composite',
    datumMode: site.datumMode,
    members,
    carrierCount: 5,
    definitions: structuredClone(site.bores),
    frame: 'local',
    float32Source: true,
    vertices: compositeHingeLocalVertices.map(v => add(v, site.position))
  };
  const holes = structuredClone(site.bores).map(b => ({ ...b, fittingId: site.id }));
  const validate = () => validateFittingLayout([site], assemblies);
  const verify = () => verifyFittingEvidence([site], assemblies, [actual], holes);
  return { site, assemblies, actual, holes, validate, verify };
}

test('composite hinge validates overlay pair, article word boundaries, multi-carrier bores and foreign collisions', () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'synthetic-fr3d-')));
  try {
    const fr3d = path.join(dir, 'hinge.fr3d');
    fs.writeFileSync(fr3d, compositeCatalogBytes);
    const site = compositeHingeSite();
    assert.equal(pinMeasuredCatalog([site], [{ catalogId: site.catalogId, filename: fr3d }])[0].sha256, site.sha256);
    const badExt = path.join(dir, 'hinge.txt');
    fs.writeFileSync(badExt, compositeCatalogBytes);
    assert.throws(() => pinMeasuredCatalog([site], [{ catalogId: site.catalogId, filename: badExt }]), /Invalid local catalog/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  const c = compositeSetup();
  assert.equal(c.validate(), 5);
  const res = c.verify();
  assert.equal(res[0].assembly, 'composite');
  assert.equal(res[0].physicalMeshVerified, true);
  assert.equal(res[0].memberCount, 14);
  assert.equal(res[0].carrierCount, 5);

  // Reject rigid hinge, wrong datumMode, non-door target, excessive standoff, deep cup, bore clash.
  const badRigid = compositeSetup();
  badRigid.site.assembly = 'rigid';
  assert.throws(badRigid.validate, /composite assembly/);

  const badDatum = compositeSetup();
  badDatum.site.datumMode = 'face';
  badDatum.site.rotationAngle = 0;
  assert.throws(badDatum.validate, /faceFace/);

  const badTarget = compositeSetup();
  badTarget.site.panelIds[1] = 'a/bottom';
  badTarget.site.bores.forEach(b => { if (b.panelId === 'a/door-left') b.panelId = 'a/bottom'; });
  assert.throws(badTarget.validate, /invalid hinge panels/);

  const farDoor = compositeSetup();
  farDoor.assemblies[0].panels[0].worldMinMm[2] = 40; // 16 mm standoff > 10 mm
  assert.throws(farDoor.validate, /front clearance/);

  const deepCup = compositeSetup();
  deepCup.site.bores[0].t = 25; // exceeds 24 mm door
  assert.throws(deepCup.validate, /outside panel/);

  // Word-boundary article enforcement: substring match must fail, duplicate match must fail.
  const badBoundary = compositeSetup();
  badBoundary.actual.members[1].name = 'Петля X71B3550Y накладная';
  assert.throws(badBoundary.verify, /required member pattern/);

  const dupArticle = compositeSetup();
  dupArticle.actual.members[8].name = 'Duplicate 71B3550';
  assert.throws(dupArticle.verify, /required member pattern/);

  // Foreign shelf colliding with composite hinge arm must fail closed.
  const clash = compositeSetup();
  clash.assemblies[0].panels.push({
    panelId: 'shelf-clash',
    identity: 'a/shelf-clash',
    worldMinMm: [17.25, 92, 26],
    worldMaxMm: [582.75, 108, 400]
  });
  assert.throws(clash.verify, /composite mesh cuts foreign panel/);

  // Missing one of five carrier bores must fail closed.
  const missingHole = compositeSetup();
  missingHole.holes.pop();
  assert.throws(missingHole.verify, /calculated bore/);
});

function moventoSetup(openingWidth = 568, nominalLength = 350) {
  const site = moventoRunnerSite({ openingWidth, nominalLength });
  const sideLeftX = 16;
  const sideRightX = sideLeftX + openingWidth;
  const skw = openingWidth - 42;
  const skl = nominalLength - 10;
  const panel = (panelId, min, max) => ({ panelId, identity: 'a/' + panelId, worldMinMm: min, worldMaxMm: max });
  const assemblies = [{
    panels: [
      panel('side-left', [0, 0, 20], [sideLeftX, 800, 400]),
      panel('side-right', [sideRightX, 0, 20], [sideRightX + 16, 800, 400]),
      panel('d1-bottom', [sideLeftX + 21, 43, 36], [sideLeftX + 21 + skw, 59, 20 + skl - 16]),
      panel('d1-back', [sideLeftX + 21, 30, 20 + skl - 16], [sideLeftX + 21 + skw, 170, 20 + skl]),
      panel('shelf-1', [sideLeftX + 1.25, 450, 20], [sideRightX - 1.25, 466, 400])
    ]
  }];
  const members = [
    { parentIndex: null, name: 'MOVENTO TIP-ON BLUMOTION', kind: 'assembly', carrier: false, boreCount: 0 },
    { parentIndex: 0, name: 'Elastic Frame', kind: 'frame', carrier: false, boreCount: 0 },
    { parentIndex: 0, name: `Направляющие 760H${nominalLength}0S 40 кг`, kind: 'assembly', carrier: false, boreCount: 0 },
    { parentIndex: 0, name: 'Замок левый T51.7601 L', kind: 'other', carrier: false, boreCount: 0 },
    { parentIndex: 0, name: 'Замок правый T51.7601 R', kind: 'other', carrier: false, boreCount: 0 },
    ...site.bores.map((_, i) => ({
      parentIndex: 2,
      name: 'Runner Carrier ' + (i + 1),
      kind: 'fastener',
      carrier: true,
      boreCount: 1
    }))
  ];
  const actual = {
    id: site.id,
    assembly: 'composite',
    datumMode: site.datumMode,
    members,
    carrierCount: site.bores.length,
    definitions: structuredClone(site.bores),
    frame: 'local',
    float32Source: true,
    vertices: moventoRunnerLocalVertices.map(v => add(v, site.position))
  };
  const holes = structuredClone(site.bores).map(b => ({ ...b, fittingId: site.id }));
  return {
    site,
    assemblies,
    actual,
    holes,
    validate: () => validateFittingLayout([site], assemblies),
    verify: () => verifyFittingEvidence([site], assemblies, [actual], holes)
  };
}

test('MOVENTO box-mode composite runner validates opening width, multi-count article patterns, multi-panel bores and blind residuals', () => {
  const m = moventoSetup();
  assert.equal(m.validate(), 8);
  const res = m.verify();
  assert.equal(res[0].assembly, 'composite');
  assert.equal(res[0].physicalMeshVerified, true);
  assert.equal(res[0].carrierCount, 8);

  // Wrong opening width in boxSize must fail closed.
  const badW = moventoSetup();
  badW.site.boxSize[0] += 2;
  assert.throws(badW.validate, /width does not match opening/);

  // Only one T51.7601 lock instead of required count: 2 must fail closed.
  const oneLock = moventoSetup();
  oneLock.actual.members[4].name = 'Замок правый unknown';
  assert.throws(oneLock.verify, /required member pattern/);

  // Foreign shelf colliding with runner mesh must fail closed.
  const clash = moventoSetup();
  clash.assemblies[0].panels.push({
    panelId: 'shelf-low',
    identity: 'a/shelf-low',
    worldMinMm: [17, 36, 20],
    worldMaxMm: [580, 52, 400]
  });
  assert.throws(clash.verify, /composite mesh cuts foreign panel/);

  // Blind bore (drillMode 2) equal to full 16 mm panel thickness must fail closed, while through-bore (drillMode 1) passes!
  const conn = setup(fittingSite('connector', 'faceButt'));
  conn.site.bores[0].t = 16;
  assert.throws(conn.validate, /blind bore penetrates opposite face/);
  conn.site.bores[0].drillMode = 1;
  assert.equal(conn.validate(), 2);
});

test('property: MOVENTO box-mode runners validate variable opening widths and reject single-lock or residual faults', () => {
  property('measured-movento-runner', 32, r => {
    const openingWidth = r.int(350, 900);
    const m = moventoSetup(openingWidth, 350);
    assert.equal(m.validate(), 8);
    assert.equal(m.verify()[0].physicalMeshVerified, true);
    const badLock = moventoSetup(openingWidth, 350);
    badLock.actual.members.splice(4, 1);
    assert.throws(badLock.verify, /required member pattern/);
  });
});

test('composite FLIPPER shelf support validates mid-shelf pin, two-panel bores, patterns and foreign collisions', () => {
  const panel = (panelId, min, max) => ({ panelId, identity: 'a/' + panelId, worldMinMm: min, worldMaxMm: max });
  const assemblies = [{
    panels: [
      panel('side-left', [0, 0, 8], [16, 1205, 198]),
      panel('shelf-1', [16, 457, 8], [1090, 473, 198]),
      panel('bottom', [16, 0, 8], [1090, 16, 198])
    ]
  }];
  const flipperSite = {
    id: 'flipper-1',
    catalogId: 'flipper',
    sha256: 'f'.repeat(64),
    kind: 'shelfSupport',
    assembly: 'composite',
    requiredMemberPatterns: ['FLIPPER'],
    meshPolicy: 'required',
    datumMode: 'faceFace',
    panelIds: ['a/side-left', 'a/shelf-1'],
    position: [16, 457, 150],
    bores: [
      { panelId: 'a/side-left', at: [16, 464, 150], axis: [-1, 0, 0], d: 5, t: 13, drillMode: 2 },
      { panelId: 'a/shelf-1', at: [24, 457, 150], axis: [0, 1, 0], d: 15, t: 11, drillMode: 2 }
    ]
  };
  const actual = {
    id: 'flipper-1',
    assembly: 'composite',
    datumMode: 'faceFace',
    members: [
      { parentIndex: null, name: 'Сборка полкодержателя + шток евровинт', kind: 'assembly', carrier: false, boreCount: 0 },
      { parentIndex: 0, name: 'FLIPPER Корпус', kind: 'fastener', carrier: true, boreCount: 1 },
      { parentIndex: 0, name: 'Шток евровинт', kind: 'fastener', carrier: true, boreCount: 1 }
    ],
    carrierCount: 2,
    definitions: structuredClone(flipperSite.bores),
    frame: 'local',
    float32Source: true,
    vertices: [[18, 460, 148], [26, 460, 148], [22, 466, 152]]
  };
  const holes = flipperSite.bores.map(b => ({ ...b, fittingId: 'flipper-1' }));
  assert.equal(validateFittingLayout([flipperSite], assemblies, { frontFacing: '+Z' }), 2);
  const res = verifyFittingEvidence([flipperSite], assemblies, [actual], holes);
  assert.equal(res[0].assembly, 'composite');
  assert.equal(res[0].physicalMeshVerified, true);

  // Missing shelf bore must fail closed.
  const noShelfBore = structuredClone(flipperSite);
  noShelfBore.bores.pop();
  assert.throws(() => validateFittingLayout([noShelfBore], assemblies, { frontFacing: '+Z' }), /both mating panels/);

  // Foreign panel collision must fail closed.
  const badMesh = structuredClone(actual);
  badMesh.vertices = [[100, 4, 50], [120, 4, 50], [110, 12, 60]];
  assert.throws(() => verifyFittingEvidence([flipperSite], assemblies, [badMesh], holes), /composite mesh cuts foreign panel/);
});

const makeDoorScene = ({ standOff = 2, hingeMechanism, hingePattern = '70T3550', ejectorMechanism = 'magnetic' }) => {
  const panel = (panelId, min, max) => ({ panelId, identity: 'a/' + panelId, worldMinMm: min, worldMaxMm: max });
  const assemblies = [{
    panels: [
      panel('side-left', [0, 0, 8], [16, 1205, 198]),
      panel('top', [16, 1189, 8], [1090, 1205, 198]),
      panel('door-left', [2, 2, 198 + standOff], [551.5, 1203, 220 + standOff])
    ]
  }];
  const hinge = {
    id: 'hinge-1',
    catalogId: 'hinge',
    sha256: 'a'.repeat(64),
    kind: 'hinge',
    assembly: 'composite',
    ...(hingeMechanism ? { mechanism: hingeMechanism } : {}),
    requiredMemberPatterns: [hingePattern, '173L6100'],
    meshPolicy: 'required',
    datumMode: 'faceFace',
    panelIds: ['a/side-left', 'a/door-left'],
    position: [16, 100, 198 + standOff],
    bores: [
      { panelId: 'a/door-left', at: [24.5, 100, 198 + standOff], axis: [0, 0, 1], d: 35, t: 13, drillMode: 2 },
      ...[84,116].map(y=>({ panelId: 'a/side-left', at: [16, y, 161], axis: [-1, 0, 0], d: 3, t: 2, drillMode: 2 }))
    ]
  };
  const ejector = {
    id: 'tipon-1',
    catalogId: 'tipon',
    sha256: 'b'.repeat(64),
    kind: 'ejector',
    assembly: 'rigid',
    mechanism: ejectorMechanism,
    meshPolicy: 'required',
    datumMode: 'face',
    rotationAngle: 0,
    panelIds: ['a/top', 'a/door-left'],
    position: [520, 1197, 198],
    bores: [
      { panelId: 'a/top', at: [520, 1197, 198], axis: [0, 0, -1], d: 10, t: 76, drillMode: 2 }
    ]
  };
  return { assemblies, fittings: [hinge, ejector] };
};

test('pinned door articles reject contradictory declarations and unresolved magnetic pairs', () => {
  const check = ({fittings,assemblies}) => validateFittingLayout(fittings, assemblies, { frontFacing: '+Z' });
  assert.throws(() => check(makeDoorScene({ hingePattern: '71B3550', hingeMechanism: 'unsprung' })),
    /mechanism conflicts with 71B3550/);
  assert.throws(() => check(makeDoorScene({ hingePattern: '70T3550', hingeMechanism: 'sprung', ejectorMechanism: 'buffer' })),
    /mechanism conflicts with 70T3550/);
  const scene = makeDoorScene({ hingePattern: '71B3550', ejectorMechanism: 'buffer' });
  const ejector = scene.fittings[1];
  ejector.requiredMemberPatterns = [{pattern: '956A1002', count: 1}];
  assert.throws(() => check(scene), /mechanism conflicts with 956A1002/);
  delete ejector.mechanism;
  assert.throws(() => check(scene), /magnetic ejector conflicts with sprung hinge/);

  assert.throws(() => check(makeDoorScene({ hingePattern: 'CUSTOM' })), /unknown hinge mechanism/);
  assert.equal(check(makeDoorScene({ hingePattern: 'CUSTOM', hingeMechanism: 'unsprung' })), 4);
  assert.equal(check(makeDoorScene({ hingePattern: 'CUSTOM', ejectorMechanism: 'buffer' })), 4);
  assert.equal(check(makeDoorScene({ hingePattern: '70T3550.TLMB' })), 4);
  assert.throws(() => check(makeDoorScene({ hingePattern: '70T3550.OTHER' })), /unknown hinge mechanism/);
  assert.throws(() => check(makeDoorScene({ hingePattern: '71B3550 MB', hingeMechanism: 'unsprung' })),
    /mechanism conflicts with 71B3550/);
});

test('property: article evidence and declared mechanisms vary independently on the same door', () => {
  property('door-article-evidence', 48, r => {
    const pattern = code => r.pick([code, {pattern: code, count: 1}]);
    const [article, expected] = r.pick([['71B3550', 'sprung'], ['70T3550', 'unsprung'],
      ['70T3550.TLMB', 'unsprung'], ['CUSTOM', undefined]]);
    const declared = r.pick([undefined, 'sprung', 'unsprung']);
    const {assemblies,fittings} = makeDoorScene({
      standOff: r.int(2, 8), hingePattern: pattern(article), hingeMechanism: declared
    });
    const [hinge, ejector] = fittings;
    hinge.requiredMemberPatterns = r.shuffle(hinge.requiredMemberPatterns);
    ejector.requiredMemberPatterns = [pattern('956A1002')];
    if (r.pick([true, false])) delete ejector.mechanism;
    const run = () => validateFittingLayout(r.shuffle(fittings), assemblies, { frontFacing: '+Z' });
    if (expected && declared && expected !== declared) assert.throws(run, /mechanism conflicts with/);
    else if ((expected ?? declared) === 'unsprung') assert.equal(run(), 4);
    else assert.throws(run, /unknown hinge mechanism|magnetic ejector conflicts with sprung hinge/);
  });
});

test('door ejector and hardware compatibility gate block sprung-hinge magnet conflicts, zero actuation gap and thick MOVENTO sides', () => {
  // Valid BLUM TIP-ON pairing: unsprung hinge + magnetic ejector + 2 mm standoff gap.
  const ok = makeDoorScene({ standOff: 2, hingeMechanism: 'unsprung', hingePattern: '70T3550', ejectorMechanism: 'magnetic' });
  assert.equal(validateFittingLayout(ok.fittings, ok.assemblies, { frontFacing: '+Z' }), 4);

  // Buffer ejector (e.g. K-PUSH TECH rubber buffer) + sprung hinge + 2 mm gap is compatible.
  const okBuffer = makeDoorScene({ standOff: 2, hingeMechanism: 'sprung', hingePattern: '71B3550', ejectorMechanism: 'buffer' });
  assert.equal(validateFittingLayout(okBuffer.fittings, okBuffer.assemblies, { frontFacing: '+Z' }), 4);

  // Magnetic TIP-ON + 71B3550 sprung hinge (even with mechanism omitted) must fail closed!
  const badSprungAuto = makeDoorScene({ standOff: 2, hingePattern: '71B3550', ejectorMechanism: 'magnetic' });
  assert.throws(() => validateFittingLayout(badSprungAuto.fittings, badSprungAuto.assemblies, { frontFacing: '+Z' }), /magnetic ejector conflicts with sprung hinge/);

  // Explicit sprung hinge + magnetic ejector must fail closed!
  const badSprungExplicit = makeDoorScene({ standOff: 2, hingeMechanism: 'sprung', hingePattern: 'CUSTOM', ejectorMechanism: 'magnetic' });
  assert.throws(() => validateFittingLayout(badSprungExplicit.fittings, badSprungExplicit.assemblies, { frontFacing: '+Z' }), /magnetic ejector conflicts with sprung hinge/);

  // Zero (or < 1.5 mm) front standoff gap with door ejector must fail closed!
  const badZeroGap = makeDoorScene({ standOff: 0, hingeMechanism: 'unsprung', hingePattern: '70T3550', ejectorMechanism: 'magnetic' });
  assert.throws(() => validateFittingLayout(badZeroGap.fittings, badZeroGap.assemblies, { frontFacing: '+Z' }), /1\.5 mm front actuation gap/);

  // MOVENTO 760H runner with 17 mm finished drawer side must fail closed; 16 mm passes!
  const movOk = moventoSetup(568, 350);
  movOk.assemblies[0].panels.push(
    { panelId: 'd1-side-left', identity: 'a/d1-side-left', worldMinMm: [21, 30, 20], worldMaxMm: [37, 170, 360] },
    { panelId: 'd1-side-right', identity: 'a/d1-side-right', worldMinMm: [563, 30, 20], worldMaxMm: [579, 170, 360] }
  );
  movOk.site.panelIds.push('a/d1-side-left', 'a/d1-side-right');
  assert.equal(movOk.validate(), 8);

  const movThick = structuredClone({ site: movOk.site, assemblies: movOk.assemblies });
  movThick.assemblies[0].panels[5].worldMaxMm[0] = 38; // 17 mm veneered side!
  assert.throws(() => validateFittingLayout([movThick.site], movThick.assemblies), /exceeds 16 mm/);
});

test('property: hardware compatibility gate enforces actuation gap, magnet-spring pairing and MOVENTO side thickness', () => {
  property('hardware-compatibility-gate', 32, r => {
    const gap = r.pick([0, 0.5, 1.0, 1.4, 1.5, 2.0, 3.0]);
    const sprung = r.pick([true, false]);
    const magnetic = r.pick([true, false]);
    const {assemblies, fittings} = makeDoorScene({
      standOff: gap, hingeMechanism: sprung ? 'sprung' : 'unsprung',
      hingePattern: sprung ? '71B3550' : '70T3550', ejectorMechanism: magnetic ? 'magnetic' : 'buffer'
    });
    const shouldPass = gap >= 1.5 && magnetic!==sprung;
    if (shouldPass) assert.equal(validateFittingLayout(fittings, assemblies, { frontFacing: '+Z' }), 4);
    else assert.throws(() => validateFittingLayout(fittings, assemblies, { frontFacing: '+Z' }));
  });
});

test('FLIPPER edgeOpen pocket, auto drillMode resolution, spaced articles and faceEdge ejector validate strictly', () => {
  const panel = (panelId, min, max) => ({ panelId, identity: 'a/' + panelId, worldMinMm: min, worldMaxMm: max });
  const assemblies = [{
    panels: [
      panel('side-left', [0, 0, 8], [16, 1205, 196]),
      panel('side-right', [1090, 0, 8], [1106, 1205, 196]),
      panel('bottom', [16, 0, 8], [1090, 16, 196]),
      panel('shelf-1', [16, 457, 8], [1090, 473, 196]),
      panel('door-left', [2, 2, 198], [552, 1203, 220])
    ]
  }];

  const flipper = {
    id: 'flipper-l1',
    catalogId: 'flipper',
    sha256: 'f'.repeat(64),
    kind: 'shelfSupport',
    assembly: 'composite',
    requiredMemberPatterns: ['2574 20', '2574 36'],
    meshPolicy: 'required',
    datumMode: 'faceFace',
    panelIds: ['a/side-left', 'a/shelf-1'],
    position: [16, 457, 159],
    bores: [
      { panelId: 'a/side-left', at: [16, 464, 159], axis: [-1, 0, 0], d: 5, t: 9, drillMode: 0, calculatedDrillMode: 2 },
      { panelId: 'a/shelf-1', at: [22.5, 457, 159], axis: [0, 1, 0], d: 15, t: 12, drillMode: 2, edgeOpen: true }
    ]
  };
  const tipOnFaceEdge = {
    id: 'tipon-l1',
    catalogId: 'tipon',
    sha256: 'e'.repeat(64),
    kind: 'ejector',
    assembly: 'composite',
    mechanism: 'magnetic',
    requiredMemberPatterns: ['956A1002', '955.1008'],
    meshPolicy: 'required',
    datumMode: 'faceEdge',
    panelIds: ['a/bottom', 'a/door-left'],
    position: [503, 8, 196],
    bores: [
      { panelId: 'a/bottom', at: [503, 8, 196], axis: [0, 0, -1], d: 10, t: 76, drillMode: 2 }
    ]
  };

  assert.equal(validateFittingLayout([flipper, tipOnFaceEdge], assemblies, { frontFacing: '+Z' }), 3);

  const actual = [
    {
      id: 'flipper-l1',
      assembly: 'composite',
      datumMode: 'faceFace',
      members: [
        { parentIndex: null, name: 'FLIPPER Полкодержатель + шток', kind: 'assembly', carrier: false, boreCount: 0 },
        { parentIndex: 0, name: 'FLIPPER полкодерж.\r2574 20', kind: 'fastener', carrier: true, boreCount: 1 },
        { parentIndex: 0, name: 'Шток евровинт\r2574 36', kind: 'fastener', carrier: true, boreCount: 1 }
      ],
      carrierCount: 2,
      definitions: flipper.bores.map(({ calculatedDrillMode, edgeOpen, ...b }) => b),
      frame: 'local',
      float32Source: true,
      vertices: [[18, 460, 155], [26, 460, 155], [22, 466, 163]]
    },
    {
      id: 'tipon-l1',
      assembly: 'composite',
      datumMode: 'faceEdge',
      members: [
        { parentIndex: null, name: 'TIP-ON усиленный + планка', kind: 'assembly', carrier: false, boreCount: 0 },
        { parentIndex: 0, name: 'TIP-ON ДЛИННЫЙ\r956A1002 TIP-ON', kind: 'fastener', carrier: true, boreCount: 1 },
        { parentIndex: 0, name: 'TIP-ON пластина\r955.1008 HPL', kind: 'other', carrier: false, boreCount: 0 }
      ],
      carrierCount: 1,
      definitions: tipOnFaceEdge.bores.map(b => ({ ...b })),
      frame: 'local',
      float32Source: true,
      vertices: [[500, 4, 130], [506, 4, 130], [503, 12, 195]]
    }
  ];
  const calculated = [
    { ...flipper.bores[0], drillMode: 2, fittingId: 'flipper-l1' },
    { ...flipper.bores[1], fittingId: 'flipper-l1' },
    { ...tipOnFaceEdge.bores[0], fittingId: 'tipon-l1' }
  ];
  addStrike(actual[1],[503,9,198],1);
  const verified = verifyFittingEvidence([flipper, tipOnFaceEdge], assemblies, actual, calculated);
  assert.equal(verified.length, 2);
  assert.equal(verified[0].physicalMeshVerified, true);
  assert.equal(verified[1].physicalMeshVerified, true);

  // Without edgeOpen: true, the 1 mm edge-overhanging Ø15 pocket must fail closed.
  const noEdgeOpen = structuredClone(flipper);
  delete noEdgeOpen.bores[1].edgeOpen;
  assert.throws(() => validateFittingLayout([noEdgeOpen], assemblies, { frontFacing: '+Z' }), /bore outside panel/);

  // edgeOpen bore center outside panel must fail closed.
  const centerOut = structuredClone(flipper);
  centerOut.bores[1].at[0] = 15.5;
  assert.throws(() => validateFittingLayout([centerOut], assemblies, { frontFacing: '+Z' }), /center outside panel/);

  // edgeOpen bore at a corner crossing two lateral edges must fail closed.
  const cornerCross = structuredClone(flipper);
  cornerCross.bores[1].at[2] = 192; // 192 + 7.5 = 199.5 > 196
  assert.throws(() => validateFittingLayout([cornerCross], assemblies, { frontFacing: '+Z' }), /exactly one lateral panel edge/);

  // edgeOpen bore fully interior (crossing 0 edges) must fail closed.
  const interiorEdgeOpen = structuredClone(flipper);
  interiorEdgeOpen.bores[1].at[0] = 40;
  assert.throws(() => validateFittingLayout([interiorEdgeOpen], assemblies, { frontFacing: '+Z' }), /exactly one lateral panel edge/);

  // edgeOpen bore crossing both opposite panel edges must fail closed.
  const oppositeCross = structuredClone(flipper);
  oppositeCross.bores[1].d = 2000;
  assert.throws(() => validateFittingLayout([oppositeCross], assemblies, { frontFacing: '+Z' }), /opposite panel edges/);

  // calculatedDrillMode is forbidden on non-zero drillMode definitions.
  const badCalcMode = structuredClone(flipper);
  badCalcMode.bores[1].calculatedDrillMode = 2;
  assert.throws(() => validateFittingLayout([badCalcMode], assemblies, { frontFacing: '+Z' }), /invalid bore/);

  // Auto definition resolving to blind (calculatedDrillMode: 2) still enforces blind depth < panel thickness.
  const deepAuto = structuredClone(flipper);
  deepAuto.bores[0].t = 16;
  assert.throws(() => validateFittingLayout([deepAuto], assemblies, { frontFacing: '+Z' }), /blind bore penetrates opposite face/);

  // Native definition drillMode mismatch (2 instead of 0) or calculated mismatch (0 instead of 2) fails closed.
  const badDefDrill = structuredClone(actual);
  badDefDrill[0].definitions[0].drillMode = 2;
  assert.throws(() => verifyFittingEvidence([flipper, tipOnFaceEdge], assemblies, badDefDrill, calculated), /native hole mismatch/);

  const badCalcDrill = structuredClone(calculated);
  badCalcDrill[0].drillMode = 0;
  assert.throws(() => verifyFittingEvidence([flipper, tipOnFaceEdge], assemblies, actual, badCalcDrill), /calculated bore mismatch/);

  // Spaced article codes still enforce word boundaries and reject consecutive spaces.
  const badSpacePat = structuredClone(flipper);
  badSpacePat.requiredMemberPatterns = ['2574  20'];
  assert.throws(() => validateFittingLayout([badSpacePat], assemblies, { frontFacing: '+Z' }), /invalid requiredMemberPatterns/);

  const badArtMatch = structuredClone(actual);
  badArtMatch[0].members[1].name = 'FLIPPER\r12574 20';
  assert.throws(() => verifyFittingEvidence([flipper, tipOnFaceEdge], assemblies, badArtMatch, calculated), /required member pattern/);

  // faceEdge ejector rejects rotationAngle and zero actuation gap.
  const badFaceEdgeAngle = structuredClone(tipOnFaceEdge);
  badFaceEdgeAngle.rotationAngle = 0;
  assert.throws(() => validateFittingLayout([badFaceEdgeAngle], assemblies, { frontFacing: '+Z' }), /rotationAngle/);

  const zeroGapAsm = structuredClone(assemblies);
  zeroGapAsm[0].panels[4].worldMinMm[2] = 196;
  assert.throws(() => validateFittingLayout([tipOnFaceEdge], zeroGapAsm, { frontFacing: '+Z' }), /1\.5 mm front actuation gap/);
});

test('property: edge-open shelf pockets and auto-resolved drillModes validate geometry and reject perturbations', () => {
  property('edge-open-and-auto-drill', 32, r => {
    const w = r.int(500, 1200);
    const depth = r.int(200, 500);
    const shelfY = r.int(250, 900);
    const rightSide = r.pick([false, true]);
    const z = r.int(40, depth - 40);
    const panel = (panelId, min, max) => ({ panelId, identity: 'a/' + panelId, worldMinMm: min, worldMaxMm: max });
    const assemblies = [{
      panels: [
        panel('side-left', [0, 0, 8], [16, 1200, 8 + depth]),
        panel('side-right', [w - 16, 0, 8], [w, 1200, 8 + depth]),
        panel('shelf-1', [16, shelfY, 8], [w - 16, shelfY + 16, 8 + depth])
      ]
    }];
    const sideId = rightSide ? 'a/side-right' : 'a/side-left';
    const seamX = rightSide ? w - 16 : 16;
    const pinAxisX = rightSide ? 1 : -1;
    const pocketX = rightSide ? seamX - 6.5 : seamX + 6.5;
    const site = {
      id: 'flp',
      catalogId: 'flp',
      sha256: 'c'.repeat(64),
      kind: 'shelfSupport',
      assembly: 'composite',
      requiredMemberPatterns: ['2574 20', '2574 36'],
      meshPolicy: 'required',
      datumMode: 'faceFace',
      panelIds: [sideId, 'a/shelf-1'],
      position: [seamX, shelfY, 8 + z],
      bores: [
        { panelId: sideId, at: [seamX, shelfY + 7, 8 + z], axis: [pinAxisX, 0, 0], d: 5, t: 9, drillMode: 0, calculatedDrillMode: 2 },
        { panelId: 'a/shelf-1', at: [pocketX, shelfY, 8 + z], axis: [0, 1, 0], d: 15, t: 12, drillMode: 2, edgeOpen: true }
      ]
    };
    assert.equal(validateFittingLayout([site], assemblies, { frontFacing: '+Z' }), 2);

    const fault = r.pick(['no-flag', 'center-out', 'corner', 'interior', 'deep-auto']);
    const bad = structuredClone(site);
    if (fault === 'no-flag') delete bad.bores[1].edgeOpen;
    else if (fault === 'center-out') bad.bores[1].at[0] = seamX + (rightSide ? 0.5 : -0.5);
    else if (fault === 'corner') bad.bores[1].at[2] = 8 + depth - 2;
    else if (fault === 'interior') bad.bores[1].at[0] = seamX + (rightSide ? -20 : 20);
    else bad.bores[0].t = 16;
    assert.throws(() => validateFittingLayout([bad], assemblies, { frontFacing: '+Z' }));
  });
});

test('composite TIP-ON kit definitionStandoffMm clips across actuation gap and 7-panel MOVENTO covers full drawer box', () => {
  const panel = (panelId, min, max) => ({ panelId, identity: 'a/' + panelId, worldMinMm: min, worldMaxMm: max });
  const assemblies = [{
    panels: [
      panel('side-left', [0, 0, 8], [16, 1205, 196]),
      panel('bottom', [16, 0, 8], [1090, 16, 196]),
      panel('door-left', [2, 2, 198], [552, 1203, 220])
    ]
  }];
  const tipOnKit = {
    id: 'tipon-kit-1',
    catalogId: 'tipon_kit',
    sha256: 'd'.repeat(64),
    kind: 'ejector',
    assembly: 'composite',
    mechanism: 'magnetic',
    requiredMemberPatterns: ['956A1002', '955.1008'],
    meshPolicy: 'required',
    datumMode: 'faceFace',
    panelIds: ['a/bottom', 'a/door-left'],
    position: [503, 8, 197],
    bores: [
      { panelId: 'a/bottom', at: [503, 9, 196], axis: [0, 0, -1], d: 10, t: 74, drillMode: 2, definitionStandoffMm: 2 }
    ]
  };
  assert.equal(validateFittingLayout([tipOnKit], assemblies, { frontFacing: '+Z' }), 1);

  const actual = [{
    id: 'tipon-kit-1',
    assembly: 'composite',
    datumMode: 'faceFace',
    members: [
      { parentIndex: null, name: 'TIP-ON усиленный + планка', kind: 'assembly', carrier: false, boreCount: 0 },
      { parentIndex: 0, name: 'TIP-ON ДЛИННЫЙ\r956A1002 TIP-ON', kind: 'fastener', carrier: false, boreCount: 0 },
      { parentIndex: 0, name: 'TIP-ON пластина\r955.1008 HPL', kind: 'fastener', carrier: false, boreCount: 0 },
      { parentIndex: 0, name: 'Отверстие глухое_d10x76 мм.', kind: 'fastener', carrier: true, boreCount: 1 }
    ],
    carrierCount: 1,
    definitions: [{ at: [503, 9, 198], axis: [0, 0, -1], d: 10, t: 76, drillMode: 2 }],
    frame: 'local',
    float32Source: true,
    vertices: [[500, 4, 124], [506, 4, 124], [503, 14, 198]]
  }];
  const calculated = [{ panelId: 'a/bottom', fittingId: 'tipon-kit-1', at: [503, 9, 196], axis: [0, 0, -1], d: 10, t: 74, drillMode: 2 }];
  addStrike(actual[0],[503,9,198],1);
  assert.equal(verifyFittingEvidence([tipOnKit], assemblies, actual, calculated)[0].physicalMeshVerified, true);

  // Wrong definitionStandoffMm (3 != actual 2 mm door standoff) must fail layout validation.
  const badGap = structuredClone(tipOnKit);
  badGap.bores[0].definitionStandoffMm = 3;
  assert.throws(() => validateFittingLayout([badGap], assemblies, { frontFacing: '+Z' }), /definitionStandoffMm must match/);

  // Unshifted definition (at Z=196, t=74 instead of Z=198, t=76) must fail evidence verification.
  const unshiftedDef = structuredClone(actual);
  unshiftedDef[0].definitions[0] = { at: [503, 9, 196], axis: [0, 0, -1], d: 10, t: 74, drillMode: 2 };
  assert.throws(() => verifyFittingEvidence([tipOnKit], assemblies, unshiftedDef, calculated), /native hole mismatch/);

  // Non-ejector fitting cannot specify definitionStandoffMm.
  const nonEjector = setup();
  nonEjector.site.bores[0].definitionStandoffMm = 2;
  assert.throws(nonEjector.validate, /invalid bore/);

  // MOVENTO runner supports all 7 mating panels (2 cabinet sides + 5 drawer box panels), rejects 8.
  const mov7 = moventoSetup(568, 350);
  mov7.assemblies[0].panels.push(
    { panelId: 'd1-side-left', identity: 'a/d1-side-left', worldMinMm: [21, 30, 20], worldMaxMm: [37, 170, 360] },
    { panelId: 'd1-side-right', identity: 'a/d1-side-right', worldMinMm: [563, 30, 20], worldMaxMm: [579, 170, 360] },
    { panelId: 'd1-front', identity: 'a/d1-front', worldMinMm: [37, 59, 20], worldMaxMm: [563, 170, 36] }
  );
  mov7.site.panelIds.push('a/d1-side-left', 'a/d1-side-right', 'a/d1-front');
  assert.equal(mov7.site.panelIds.length, 7);
  assert.equal(mov7.validate(), 8);
  assert.equal(mov7.verify()[0].physicalMeshVerified, true);

  const mov8 = structuredClone({ site: mov7.site, assemblies: mov7.assemblies });
  mov8.assemblies[0].panels.push({ panelId: 'd1-facade', identity: 'a/d1-facade', worldMinMm: [2, 2, 0], worldMaxMm: [598, 220, 18] });
  mov8.site.panelIds.push('a/d1-facade');
  assert.throws(() => validateFittingLayout([mov8.site], mov8.assemblies), /distinct panel identities/);
});

test('property: ejector definitionStandoffMm tracks arbitrary valid actuation gaps and rejects drift', () => {
  property('ejector-definition-standoff', 24, r => {
    const gap = r.pick([1.5, 2, 2.5, 3, 4]);
    const x = r.int(100, 900);
    const fullDepth = r.pick([50, 76]);
    const calcDepth = fullDepth - gap;
    const panel = (panelId, min, max) => ({ panelId, identity: 'a/' + panelId, worldMinMm: min, worldMaxMm: max });
    const assemblies = [{
      panels: [
        panel('bottom', [16, 0, 8], [1090, 16, 196]),
        panel('door-left', [2, 2, 196 + gap], [552, 1203, 218 + gap])
      ]
    }];
    const kit = {
      id: 'ej', catalogId: 'ej', sha256: 'e'.repeat(64), kind: 'ejector', assembly: 'composite',
      mechanism: 'magnetic', requiredMemberPatterns: ['956A1002'], meshPolicy: 'required',
      datumMode: 'faceFace', panelIds: ['a/bottom', 'a/door-left'], position: [x, 8, 196 + gap / 2],
      bores: [{ panelId: 'a/bottom', at: [x, 9, 196], axis: [0, 0, -1], d: 10, t: calcDepth, drillMode: 2, definitionStandoffMm: gap }]
    };
    assert.equal(validateFittingLayout([kit], assemblies, { frontFacing: '+Z' }), 1);
    const actual = [{
      id: 'ej', assembly: 'composite', datumMode: 'faceFace',
      members: [
        { parentIndex: null, name: 'TIP-ON kit', kind: 'assembly', carrier: false, boreCount: 0 },
        { parentIndex: 0, name: '956A1002', kind: 'fastener', carrier: true, boreCount: 1 }
      ],
      carrierCount: 1,
      definitions: [{ at: [x, 9, 196 + gap], axis: [0, 0, -1], d: 10, t: fullDepth, drillMode: 2 }],
      frame: 'local', float32Source: true,
      vertices: [[x - 3, 4, 196 - calcDepth], [x + 3, 4, 196 - calcDepth], [x, 14, 196 + gap]]
    }];
    const calc = [{ panelId: 'a/bottom', fittingId: 'ej', at: [x, 9, 196], axis: [0, 0, -1], d: 10, t: calcDepth, drillMode: 2 }];
    assert.equal(verifyFittingEvidence([kit], assemblies, actual, calc)[0].physicalMeshVerified, true);
    const badDef = structuredClone(actual);
    badDef[0].definitions[0].t = calcDepth;
    assert.throws(() => verifyFittingEvidence([kit], assemblies, badDef, calc), /native hole mismatch/);
  });
});

test('carcass connectors enforce drilling-only policy, through-bore thickness, perpendicular cam intersections, rigid patterns and multi-axis meshes', () => {
  const panel = (panelId, min, max) => ({ panelId, identity: 'a/' + panelId, worldMinMm: min, worldMaxMm: max });
  const assemblies = [{
    panels: [
      panel('side-left', [0, 0, 8], [16, 800, 388]),
      panel('bottom', [16, 0, 8], [584, 16, 388]),
      panel('shelf-1', [16, 400, 8], [584, 416, 388])
    ]
  }];

  // 1. Rigid drilling-only PAD connector with rigid requiredMemberPatterns.
  const pad = {
    id: 'pad-1',
    catalogId: 'pad',
    sha256: 'a'.repeat(64),
    kind: 'connector',
    assembly: 'rigid',
    requiredMemberPatterns: ['2 16230 10 BL'],
    meshPolicy: 'drilling-only',
    datumMode: 'face',
    rotationAngle: 0,
    panelIds: ['a/side-left', 'a/bottom'],
    position: [16, 8, 310],
    bores: [
      { panelId: 'a/side-left', at: [16, 8, 310], axis: [-1, 0, 0], d: 5, t: 11.5, drillMode: 2 },
      { panelId: 'a/bottom', at: [16, 8, 310], axis: [1, 0, 0], d: 8, t: 30, drillMode: 2 }
    ]
  };
  assert.equal(validateFittingLayout([pad], assemblies, { frontFacing: '+Z' }), 2);
  const padActual = [{
    id: 'pad-1',
    datumMode: 'face',
    name: 'PAD Скрытая стяжка-шкант\r2 16230 10 BL',
    definitions: structuredClone(pad.bores),
    vertices: [],
    frame: 'none'
  }];
  const padCalc = pad.bores.map(b => ({ ...b, fittingId: 'pad-1' }));
  assert.equal(verifyFittingEvidence([pad], assemblies, padActual, padCalc)[0].physicalMeshVerified, false);

  // Unexpected non-empty mesh on drilling-only connector must fail closed.
  const padWithMesh = structuredClone(padActual);
  padWithMesh[0].vertices = [[10, 8, 310], [12, 9, 310], [11, 7, 310]];
  padWithMesh[0].frame = 'local';
  assert.throws(() => verifyFittingEvidence([pad], assemblies, padWithMesh, padCalc), /unexpected connector mesh/);

  // Rigid article pattern mismatch must fail closed.
  const padWrongArt = structuredClone(padActual);
  padWrongArt[0].name = 'PAD unknown';
  assert.throws(() => verifyFittingEvidence([pad], assemblies, padWrongArt, padCalc), /required member pattern/);

  // Composite connector cannot use drilling-only meshPolicy.
  const badCompDrillOnly = { ...structuredClone(pad), assembly: 'composite' };
  assert.throws(() => validateFittingLayout([badCompDrillOnly], assemblies, { frontFacing: '+Z' }), /invalid mesh policy/);

  // Rigid fitting cannot request pattern count > 1.
  const badRigidCount = { ...structuredClone(pad), requiredMemberPatterns: [{ pattern: '2 16230 10 BL', count: 2 }] };
  assert.throws(() => validateFittingLayout([badRigidCount], assemblies, { frontFacing: '+Z' }), /invalid requiredMemberPatterns/);

  // 2. Through-bore (drillMode: 1) must match exact panel thickness (16 mm passes, 12 mm fails).
  const kon = {
    id: 'kon-1',
    catalogId: 'kon',
    sha256: 'b'.repeat(64),
    kind: 'connector',
    assembly: 'rigid',
    meshPolicy: 'drilling-only',
    datumMode: 'faceButt',
    panelIds: ['a/side-left', 'a/bottom'],
    position: [16, 8, 250],
    bores: [
      { panelId: 'a/side-left', at: [0, 8, 250], axis: [1, 0, 0], d: 8, t: 16, drillMode: 1 },
      { panelId: 'a/bottom', at: [16, 8, 250], axis: [1, 0, 0], d: 5, t: 37, drillMode: 2 }
    ]
  };
  assert.equal(validateFittingLayout([kon], assemblies, { frontFacing: '+Z' }), 2);
  const shallowThrough = structuredClone(kon);
  shallowThrough.bores[0].t = 12;
  assert.throws(() => validateFittingLayout([shallowThrough], assemblies, { frontFacing: '+Z' }), /through bore depth must match panel thickness/);

  // 3. Perpendicular cam + bolt bores inside ONE connector (TARGET J10 / Rastex) pass; parallel or cross-fitting fail!
  const target = {
    id: 'tgt-1',
    catalogId: 'tgt',
    sha256: 'c'.repeat(64),
    kind: 'connector',
    assembly: 'rigid',
    requiredMemberPatterns: ['TARGETJ10/P16/M6'],
    meshPolicy: 'drilling-only',
    datumMode: 'faceFace',
    panelIds: ['a/shelf-1', 'a/side-left'],
    position: [16, 400, 310],
    bores: [
      { panelId: 'a/shelf-1', at: [16, 408, 310], axis: [1, 0, 0], d: 10, t: 40, drillMode: 2 },
      { panelId: 'a/shelf-1', at: [36, 400, 310], axis: [0, 1, 0], d: 10, t: 8, drillMode: 2 },
      { panelId: 'a/side-left', at: [16, 408, 310], axis: [-1, 0, 0], d: 8, t: 13, drillMode: 2 }
    ]
  };
  assert.equal(validateFittingLayout([target], assemblies, { frontFacing: '+Z' }), 3);

  // Parallel overlapping bores inside same connector must still fail closed.
  const parallelOverlap = structuredClone(target);
  parallelOverlap.bores[1] = { panelId: 'a/shelf-1', at: [16, 408, 312], axis: [1, 0, 0], d: 10, t: 30, drillMode: 2 };
  assert.throws(() => validateFittingLayout([parallelOverlap], assemblies, { frontFacing: '+Z' }), /overlapping bores/);

  // Perpendicular overlapping bores from TWO DIFFERENT connectors must fail closed.
  const secondConn = {
    ...structuredClone(target),
    id: 'tgt-2',
    bores: [
      { panelId: 'a/shelf-1', at: [36, 400, 310], axis: [0, 1, 0], d: 10, t: 8, drillMode: 2 },
      { panelId: 'a/side-left', at: [16, 408, 250], axis: [-1, 0, 0], d: 8, t: 13, drillMode: 2 }
    ]
  };
  const firstOnlyEdge = structuredClone(target);
  firstOnlyEdge.bores.splice(1, 1);
  assert.throws(() => validateFittingLayout([firstOnlyEdge, secondConn], assemblies, { frontFacing: '+Z' }), /overlapping bores/);

  // 4. Multi-axis rigid connector with physical mesh (corner bracket 40x40x20): checks drilled panels + foreign panels!
  const bracket = {
    id: 'brk-1',
    catalogId: 'brk',
    sha256: 'd'.repeat(64),
    kind: 'connector',
    assembly: 'rigid',
    requiredMemberPatterns: ['3147'],
    meshPolicy: 'required',
    datumMode: 'faceFace',
    panelIds: ['a/shelf-1', 'a/side-left'],
    position: [16, 400, 150],
    bores: [
      { panelId: 'a/shelf-1', at: [33, 400, 150], axis: [0, 1, 0], d: 2.5, t: 2.5, drillMode: 2 },
      { panelId: 'a/side-left', at: [16, 383, 150], axis: [-1, 0, 0], d: 2.5, t: 2.5, drillMode: 2 }
    ]
  };
  assert.equal(validateFittingLayout([bracket], assemblies, { frontFacing: '+Z' }), 2);
  const brkActual = [{
    id: 'brk-1',
    datumMode: 'faceFace',
    name: 'Уголок 40х40х20\r3147',
    definitions: structuredClone(bracket.bores),
    frame: 'local',
    vertices: [
      // Body clear in corner [18..50, 365..398, 145..155]
      [18, 370, 145], [50, 370, 145], [18, 398, 155],
      // Screw pin strictly inside side-left bore [13.5..16, 383, 150]
      [14, 383, 149.5], [16, 383, 150.5], [14, 383.5, 150]
    ]
  }];
  const brkCalc = bracket.bores.map(b => ({ ...b, fittingId: 'brk-1' }));
  assert.equal(verifyFittingEvidence([bracket], assemblies, brkActual, brkCalc)[0].physicalMeshVerified, true);

  // Cutting mating panel outside bores fails closed.
  const brkCutsSide = structuredClone(brkActual);
  brkCutsSide[0].vertices.push([8, 370, 145], [12, 370, 145], [10, 375, 155]);
  assert.throws(() => verifyFittingEvidence([bracket], assemblies, brkCutsSide, brkCalc), /outside bore/);

  // Cutting foreign bottom panel fails closed.
  const brkCutsForeign = structuredClone(brkActual);
  brkCutsForeign[0].vertices.push([30, 4, 145], [40, 4, 145], [35, 12, 155]);
  assert.throws(() => verifyFittingEvidence([bracket], assemblies, brkCutsForeign, brkCalc), /connector mesh cuts foreign panel/);
});

test('validateFittingLayout rejects bores intersecting rear grooves and accepts section shelves and parallelFaces', () => {
  const mkPanel = (panelId, worldMinMm, worldMaxMm) => ({ panelId, worldMinMm, worldMaxMm });
  const assemblies = [
    {
      id: 'm1/cab',
      panels: [
        {
          ...mkPanel('side-left', [0, 0, 0], [16, 800, 380]),
          identity: 'm1/cab/side-left',
          grooves: [{ worldMinMm: [8, 8, 16], worldMaxMm: [16, 792, 20] }]
        },
        { ...mkPanel('side-right', [584, 0, 0], [600, 800, 380]), identity: 'm1/cab/side-right' },
        { ...mkPanel('bottom', [16, 0, 0], [584, 16, 380]), identity: 'm1/cab/bottom' },
        { ...mkPanel('section-left-shelf-1', [16, 350, 20], [292, 366, 380]), identity: 'm1/cab/section-left-shelf-1' }
      ]
    },
    {
      id: 'm2/cab',
      panels: [
        { ...mkPanel('side-left', [600, 0, 0], [616, 800, 380]), identity: 'm2/cab/side-left' }
      ]
    }
  ];

  // Clear bore away from Z=[16..20] groove passes.
  const clearConn = {
    id: 'pad-clear',
    catalogId: 'pad',
    sha256: 'a'.repeat(64),
    kind: 'connector',
    assembly: 'rigid',
    meshPolicy: 'drilling-only',
    datumMode: 'face',
    rotationAngle: 0,
    panelIds: ['m1/cab/side-left', 'm1/cab/bottom'],
    position: [16, 8, 60],
    bores: [
      { panelId: 'm1/cab/side-left', at: [16, 8, 60], axis: [-1, 0, 0], d: 5, t: 11.5, drillMode: 2 },
      { panelId: 'm1/cab/bottom', at: [16, 8, 60], axis: [1, 0, 0], d: 8, t: 30, drillMode: 2 }
    ]
  };
  assert.equal(validateFittingLayout([clearConn], assemblies, { frontFacing: '+Z' }), 2);

  // Bore at Z=18 drills directly through rear groove [8..16, 8..792, 16..20] -> MUST fail closed!
  const hitGroove = structuredClone(clearConn);
  hitGroove.position = [16, 10, 18];
  hitGroove.bores[0].at = [16, 10, 18];
  hitGroove.bores[1].at = [16, 10, 18];
  assert.throws(() => validateFittingLayout([hitGroove], assemblies, { frontFacing: '+Z' }), /bore intersects panel groove/);

  // Shelf support on section-<id>-shelf-<j> passes cleanly.
  const secSupport = {
    id: 'sup-sec-1',
    catalogId: 'd5',
    sha256: 'b'.repeat(64),
    kind: 'shelfSupport',
    meshPolicy: 'required',
    datumMode: 'faceFace',
    panelIds: ['m1/cab/side-left', 'm1/cab/section-left-shelf-1'],
    position: [16, 350, 80],
    bores: [
      { panelId: 'm1/cab/side-left', at: [16, 345, 80], axis: [-1, 0, 0], d: 5, t: 9, drillMode: 2 }
    ]
  };
  assert.equal(validateFittingLayout([secSupport], assemblies, { frontFacing: '+Z' }), 1);

  // Inter-module parallelFaces connector between m1/cab/side-right and m2/cab/side-left passes cleanly.
  const tie = {
    id: 'tie-1',
    catalogId: 'tie',
    sha256: 'c'.repeat(64),
    kind: 'connector',
    assembly: 'rigid',
    meshPolicy: 'drilling-only',
    datumMode: 'parallelFaces',
    panelIds: ['m1/cab/side-right', 'm2/cab/side-left'],
    position: [600, 120, 80],
    bores: [
      { panelId: 'm1/cab/side-right', at: [584, 120, 80], axis: [1, 0, 0], d: 5, t: 16, drillMode: 1 },
      { panelId: 'm2/cab/side-left', at: [600, 120, 80], axis: [1, 0, 0], d: 5, t: 16, drillMode: 1 }
    ]
  };
  assert.equal(validateFittingLayout([tie], assemblies, { frontFacing: '+Z' }), 2);
});
