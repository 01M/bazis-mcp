import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {property} from '../fixtures/property.mjs';
import {catalogBytes,fittingSite,localVertices} from '../fixtures/measured-fittings.mjs';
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
