import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {equivalent} from '../scripts/reference-plan.mjs';
import {nativeProjectFixture} from '../fixtures/native-project.mjs';
const sandbox={};vm.runInNewContext(fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8'),sandbox);
test('independent section placement uses actual envelopes and exact clearance',()=>{
  const b=[{min:[100,-10,-20],max:[900,2500,380]},{min:[-40,20,10],max:[800,700,460]}];
  const p=JSON.parse(JSON.stringify(sandbox.compositionLayout(b,20)));
  assert.deepEqual(p,{shifts:[[-100,10,20],[860,-20,-10]],size:[1660,2510,450]});
  assert.throws(()=>sandbox.compositionLayout(b,0),/scope|layout/i);
  assert.throws(()=>sandbox.compositionLayout([b[0],{min:[0,0,0],max:[0,10,10]}],20),/envelope/);
});

function snapshots(){
  const original={panels:1,envelope:{min:[0,0,0],max:[100,100,100]},rows:[
    {id:'0',parent:null,kind:'block',name:'A',identity:['assembly'],flags:{UseInDocs:true}},
    {id:'0/0',parent:'0',kind:'panel',name:'Side',identity:['panel'],size:[100,100,16]},
    {id:'0/1',parent:'0',kind:'fastener',name:'Fitting',identity:['fitting'],size:[10,10,10]},
    {id:'1',parent:null,kind:'block',name:'B',identity:['other']}
  ],bores:[{panel:'0/0',fitting:'0/1',position:[10,5,0],diameterMm:5,depthMm:10},
    {panel:'0/0',fitting:'0/1',position:[20,5,0],diameterMm:5,depthMm:10}]};
  const actual=structuredClone(original);
  const rename={'0':'1','0/0':'1/1','0/1':'1/0','1':'0'};
  actual.rows=actual.rows.map(r=>({...r,id:rename[r.id],parent:r.parent===null?null:rename[r.parent]})).sort((a,b)=>a.id.localeCompare(b.id));
  actual.bores=actual.bores.map(h=>({...h,panel:rename[h.panel],fitting:rename[h.fitting]})).reverse();
  return {original,actual};
}
test('composition comparison permits native sibling order and bore enumeration changes only',()=>{
  const {original,actual}=snapshots();
  assert.equal(sandbox.compareCompositionComponent(original,actual,equivalent),null);
  actual.bores[0].position[0]+=0.0002;
  assert.equal(sandbox.compareCompositionComponent(original,actual,equivalent),null);
  actual.bores[0].position[0]+=0.02;
  assert.match(sandbox.compareCompositionComponent(original,actual,equivalent).field,/^bore\./);
});
test('composition comparison detects geometry, identity, hierarchy and lost machining',()=>{
  for(const change of [
    c=>{c.rows.find(r=>r.kind==='panel').size[0]+=1;},
    c=>{c.rows.find(r=>r.kind==='fastener').identity[0]=null;},
    c=>{c.rows.find(r=>r.kind==='panel').parent='0';},
    c=>{c.bores.pop();},
    c=>{c.bores[0].fitting='0';}
  ]){
    const {original,actual}=snapshots();change(actual);
    assert.ok(sandbox.compareCompositionComponent(original,actual,equivalent));
  }
});

test('native composition supports ordered repeated assets and chooses MOVENTO base independently of row order',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  for(const families of [['hinged','hinged'],['movento','hinged','movento'],['hinged','movento','hinged','hinged']]){
    const f=nativeProjectFixture(runtime,'',families),r=f.run(),n=families.length;
    assert.equal(r.inspection.components,n);assert.equal(r.inspection.panels,n);assert.equal(r.inspection.calculatedHoles,n);
    assert.deepEqual(JSON.parse(JSON.stringify(r.inspection.sizeMm)),[100*n+20*(n-1),100,16]);
    const components=f.reports.get('reopen-result.json').components;
    assert.deepEqual(components.map(c=>c.sectionId),families.map((_,i)=>'section-'+(i+1)));
    assert.deepEqual(components.map(c=>c.componentId),f.sources.map(s=>s.file.sha256));
    assert.deepEqual(components.map(c=>c.envelope.min[0]),families.map((_,i)=>120*i));
    const baseIndex=families.includes('movento')?families.indexOf('movento'):0;
    assert.equal(f.sources[baseIndex].copy.endsWith('model.b3d'),true);
    assert.equal(f.events.filter(e=>e.startsWith('import:')).length,n-1);
  }
});
test('import mutation of an already-installed component is detected before transferring the imported roots',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  const f=nativeProjectFixture(runtime,'existing-corrupt',['hinged','movento','hinged']);
  assert.throws(()=>f.run());
  const r=f.reports.get('composition-failure.json');
  assert.equal(r.stage,'section-1-root-import');assert.equal(r.diagnostic.sectionId,'section-2');
  assert.equal(r.recovery.status,'reopened-base-verified');assert.equal(f.files.has(f.output),false);
});
test('analytic profile evidence is diagnostic only; all native envelope changes fail closed',()=>{
  const {original,actual}=snapshots();
  const profile={id:'0/2',parent:'0',kind:'other',name:'Profile',list:false,size:[7,7,500],
    bounds:{min:[0,-3.5,-3.5],max:[500,3.5,3.5]},
    pose:[[0,0,0],[0,0,1],[0,1,0],[1,0,0]],
    extrusion:{material:'Metal',materialWidth:0,thickness:500,contour:[{type:'circle',center:[0,0],radius:3.5}]}};
  const moved={...structuredClone(profile),id:'1/2',parent:'1',size:[6.65,6.82,500],
    bounds:{min:[0,-3.41,-3.325],max:[500,3.41,3.325]}};
  original.rows.splice(3,0,profile);actual.rows.push(moved);
  const notices=[];
  assert.ok(sandbox.compareCompositionComponent(original,actual,equivalent));
  assert.ok(sandbox.compareCompositionComponent(original,actual,equivalent,x=>notices.push(x)));
  assert.equal(notices.length,1);assert.equal(notices[0].accepted,false);assert.equal(notices[0].analytic.longitudinalAxis,0);
  for(const mutate of [
    p=>p.extrusion.contour[0].radius=3.4,p=>p.extrusion.thickness=499,p=>p.extrusion.material='Other',
    p=>p.pose[0][0]=1,p=>p.bounds.max[0]=499,p=>p.bounds.max[2]=3.8,p=>p.size[2]=499,
    p=>{delete p.extrusion;},p=>{p.size=[0.001,0.001,500];p.bounds={min:[0,0,0],max:[500,0.001,0.001]};}
  ]){
    const bad=structuredClone(actual);mutate(bad.rows.find(r=>r.name==='Profile'));
    assert.ok(sandbox.compareCompositionComponent(original,bad,equivalent,()=>{}));
  }
});
test('analytic profile arc bounds account for direction and axis permutation',()=>{
  const r={kind:'other',parent:'0',list:false,pose:[[10,20,30],[10,20,31],[10,21,30],[9,20,30]],
    extrusion:{material:'Metal',materialWidth:0,thickness:5,contour:[
      {type:'arc',start:[1,0],end:[-1,0],center:[0,0],ccw:true},
      {type:'line',start:[-1,0],end:[1,0]}
    ]}};
  const b=sandbox.compositionExtrusionBounds(r,equivalent);
  assert.deepEqual(JSON.parse(JSON.stringify(b)),{size:[2,1,5],bounds:{min:[5,20,29],max:[10,21,31]},longitudinalAxis:0});
  r.extrusion.contour[0].ccw=false;
  const c=sandbox.compositionExtrusionBounds(r,equivalent);
  assert.ok(Math.abs(c.bounds.min[1]-19)<1e-9);
});
test('composition failure uses a new hash-verified native recovery document, not history rollback',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  assert.doesNotMatch(runtime,/historyOperations\.RevertCurrentChanges\(/);
  assert.match(runtime,/path\.join\(dir,'recovery\.b3d'\)/);
  assert.match(runtime,/LoadModelFromFile\(f\)/);
  assert.match(runtime,/reopened-base-verified/);
  assert.match(runtime,/compareCompositionComponent\(originals\[baseIndex\],restored,eq\)/);
});

test('equal but empty, duplicate or invalid-identity snapshots are not accepted',()=>{
  assert.ok(sandbox.compareCompositionComponent({rows:[],bores:[],panels:0},{rows:[],bores:[],panels:0},equivalent));
  for(const change of [s=>s.rows.push({...s.rows[0]}),s=>s.panels=99,s=>s.bores[0].fitting='0']){
    const {original}=snapshots();change(original);
    assert.ok(sandbox.compareCompositionComponent(original,structuredClone(original),equivalent));
  }
});

test('native composition executes ownership, import, placement, drilling, numbering and independent candidate reload before publication',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  const f=nativeProjectFixture(runtime),result=f.run();
  assert.equal(result.inspection.panels,2);assert.equal(result.inspection.calculatedHoles,2);
  assert.deepEqual(JSON.parse(JSON.stringify(result.inspection.sizeMm)),[220,100,16]);
  assert.equal(f.native.filename,f.output);assert.equal(f.native.model.Count,2);
  assert.equal(f.facts().committed,true);assert.equal(f.facts().numbered,true);assert.equal(f.facts().importedOnce,true);
  assert.ok(f.facts().drills>=8);
  assert.ok(f.events.indexOf('load:candidate.b3d')>=0&&f.events.indexOf('load:candidate.b3d')<f.events.indexOf('publish'));
  assert.ok(f.events.indexOf('publish')<f.events.indexOf('load:result.b3d'));
  assert.equal(f.reports.get('reopen-result.json').inspection.panels,2);
  assert.equal(f.reports.get('composition-failure.json'),undefined);
  assert.ok(f.files.has(f.output));f.io.verifyInput();
});
test('native composition faults fail closed and recover a nonempty verified base; no failed output is published',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  for(const fault of ['import','import-corrupt','numbering','commit-corrupt','save','candidate-load','candidate-corrupt','mesh-corrupt','published-load','report']){
    const f=nativeProjectFixture(runtime,fault);
    assert.throws(()=>f.run(),undefined,fault);
    assert.equal(f.files.has(f.output),false,fault);
    assert.equal(f.reports.has('reopen-result.json'),false,fault);
    const r=f.reports.get('composition-failure.json');
    assert.equal(r.retryAllowed,false,fault);assert.equal(r.recovery.status,'reopened-base-verified',fault);
    assert.equal(f.facts().recovered,true,fault);assert.equal(f.native.model.Count,1,fault);
    assert.equal(f.native.model.Objects[0].Name,'MOVENTO',fault);f.io.verifyInput();
    if(!['published-load','report'].includes(fault))assert.equal(f.events.includes('publish'),false,fault);
    if(fault==='report')assert.equal(r.publication,'unverified-output-removed');
  }
});

test('native mesh fingerprint rejects changed vertices with identical envelope and preserves winding and multiplicity',()=>{
  const v=(x,y,z)=>({x,y,z}),a=v(0,0,0),b=v(2,0,0),c=v(0,2,0),d=v(2,2,0);
  const tri=(a,b,c)=>({Vertex1:a,Vertex2:b,Vertex3:c});
  const material={MaterialName:'Metal',DiffuseColor:0,Path:''};
  const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
  const read=(ts,m=material)=>sandbox.compositionMeshEvidence({TriListsCount:1,TriCount:()=>ts.length,
    TriLists:[{Count:ts.length,Material:m,Triangles:ts}]},digest);
  const first=read([tri(a,b,c),tri(b,d,c)]),reordered=read([tri(d,c,b),tri(c,a,b)]);
  assert.equal(first.sha256,reordered.sha256);
  const changed=read([tri(a,v(1,0,0),c),tri(b,d,c)]);
  assert.deepEqual(changed.rawBounds,first.rawBounds);
  assert.notEqual(changed.sha256,first.sha256);
  assert.notEqual(read([tri(a,c,b),tri(b,d,c)]).sha256,first.sha256);
  assert.notEqual(read([tri(a,b,c),tri(a,b,c)]).sha256,first.sha256);
  assert.notEqual(read([tri(a,b,c),tri(b,d,c)],{...material,DiffuseColor:1}).sha256,first.sha256);
  assert.throws(()=>read([tri(a,v(NaN,0,0),c)]),/coordinate/);
  assert.throws(()=>sandbox.compositionMeshEvidence({TriListsCount:1,TriCount:()=>2,TriLists:[{Count:1,Material:material,Triangles:[tri(a,b,c)]}]},digest),/total/);
});


test('native composition rejects a consistently wrong source before import or publication',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  const f=nativeProjectFixture(runtime,'source-corrupt');
  assert.throws(()=>f.run(),/source oracle/);
  assert.equal(f.reports.get('composition-failure.json').stage,'source-snapshots');
  assert.equal(f.events.some(e=>e.startsWith('import:')),false);
  assert.equal(f.files.has(f.output),false);
});

test('calibrated mixed composition verifies full fine snapshots and restores original accuracy before completion',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  const f=nativeProjectFixture(runtime,'',['hinged','movento'],true),r=f.run();
  const q=JSON.parse(JSON.stringify(r.inspection.geometryQuality));
  assert.deepEqual(q,{policy:'calibrated-fine-v1',originalAccuracy:0.02711263857781887,verificationAccuracy:0.00903754619260629,
    originalAccuracyRestored:true,originalAccuracyGeometryVerified:false});
  assert.equal(f.native.model.DS.ModelAccuracy,q.originalAccuracy);
  assert.deepEqual(f.reports.get('composition-quality.json').geometryQuality,q);
  const quality=f.reports.get('composition-quality.json');
  assert.equal(quality.originalAccuracyDifferences[0],null);
  assert.equal(quality.originalAccuracyDifferences[1]?.field,'row.mesh.rawBounds.max.0');
  const fineMesh=f.reports.get('reopen-result.json').components[1].rows.find(r=>r.kind==='fastener').mesh;
  const coarseMesh=quality.originalAccuracyReadback[1].rows.find(r=>r.kind==='fastener').mesh;
  assert.notEqual(fineMesh.sha256,coarseMesh.sha256);
  assert.deepEqual(fineMesh.rawBounds.max,[2,2,0]);
  assert.deepEqual(coarseMesh.rawBounds.max,[1,2,0]);
  assert.ok(f.events.indexOf('accuracy:'+q.verificationAccuracy)>f.events.findIndex(e=>e.startsWith('import:')));
  assert.ok(f.events.indexOf('accuracy:'+q.originalAccuracy)>f.events.indexOf('publish'));
  assert.equal(f.events.at(-1),'drill');
  assert.equal(f.files.has(f.output),true);
});
test('calibrated mixed composition rejects fine corruption and recovers original setting on failures',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  for(const fault of ['fine-mesh-corrupt','accuracy-write','accuracy-restore','candidate-load','published-load','report','source-corrupt']){
    const f=nativeProjectFixture(runtime,fault,['hinged','movento'],true);
    assert.throws(()=>f.run(),undefined,fault);
    assert.equal(f.native.model.DS.ModelAccuracy,0.02711263857781887,fault);
    assert.equal(f.files.has(f.output),false,fault);
    if(fault==='source-corrupt')assert.equal(f.events.some(e=>e.startsWith('accuracy:')),false);
  }
});

test('property: arbitrary bounded section envelopes translate to non-overlapping exact gaps',()=>{
  property('composition-layout',128,r=>{
    const n=r.int(2,4),gap=r.int(10,100),bounds=Array.from({length:n},()=>{
      const min=Array.from({length:3},()=>r.int(-1000,1000)),size=Array.from({length:3},()=>r.int(1,2000));
      return {min,max:min.map((x,i)=>x+size[i])};
    });
    const layout=sandbox.compositionLayout(bounds,gap);let next=0;
    for(let i=0;i<n;i++){
      const b=bounds[i],d=layout.shifts[i];
      assert.deepEqual(Array.from(b.min,(x,j)=>x+d[j]),[next,0,0]);next+=b.max[0]-b.min[0]+gap;
    }
    assert.deepEqual(Array.from(layout.size),[next-gap,...[1,2].map(j=>Math.max(...bounds.map(b=>b.max[j]-b.min[j])))]);
  });
});
test('property: mesh fingerprints preserve cyclic ordering only, reject same-envelope shape changes',()=>{
  const v=(x,y,z)=>({x,y,z}),tri=(a,b,c)=>({Vertex1:a,Vertex2:b,Vertex3:c});
  const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
  property('mesh-shape',96,r=>{
    const x=r.int(10,100),y=r.int(10,100),z=r.int(-100,100),a=v(0,0,z),b=v(x,0,z),c=v(0,y,z),d=v(x,y,z);
    const m={MaterialName:'Metal',DiffuseColor:r.int(0,100),Path:''};
    const read=(ts,mat=m)=>sandbox.compositionMeshEvidence({TriListsCount:1,TriCount:()=>ts.length,
      TriLists:[{Count:ts.length,Material:mat,Triangles:ts}]},digest);
    const first=read([tri(a,b,c),tri(b,d,c)]);
    const cycled=read(r.shuffle([[a,b,c],[b,d,c]].map(t=>{const k=r.int(0,2);return tri(t[k],t[(k+1)%3],t[(k+2)%3]);})));
    assert.equal(cycled.sha256,first.sha256);
    const changed=read([tri(a,v(r.int(1,x-1),0,z),c),tri(b,d,c)]);
    assert.deepEqual(changed.rawBounds,first.rawBounds);assert.notEqual(changed.sha256,first.sha256);
    assert.notEqual(read([tri(a,c,b),tri(b,d,c)]).sha256,first.sha256);
    assert.notEqual(read([tri(a,b,c),tri(a,b,c)]).sha256,first.sha256);
    assert.notEqual(read([tri(a,b,c),tri(b,d,c)],{...m,DiffuseColor:m.DiffuseColor+1}).sha256,first.sha256);
  });
});
test('property: native row composition handles repeated families and fails closed at lifecycle faults',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  property('native-composition',32,r=>{
    const families=Array.from({length:r.int(2,4)},()=>r.pick(['hinged','movento']));
    const f=nativeProjectFixture(runtime,'',families),result=f.run();
    assert.equal(result.inspection.panels,families.length);
    assert.equal(result.inspection.calculatedHoles,families.length);
    assert.deepEqual(f.reports.get('reopen-result.json').components.map(c=>c.envelope.min[0]),families.map((_,i)=>120*i));
    const fault=r.pick(['candidate-load','candidate-corrupt','published-load','numbering','commit-corrupt','report','import','source-corrupt']);
    const bad=nativeProjectFixture(runtime,fault,families);
    assert.throws(()=>bad.run());assert.equal(bad.files.has(bad.output),false);
  });
});

test('property: calibrated mixed layout preserves fine evidence regardless of section order and restores accuracy on failure',()=>{
  const runtime=fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  property('calibrated-lifecycle',24,r=>{
    const families=r.shuffle(['hinged','movento']),index=families.indexOf('movento');
    const f=nativeProjectFixture(runtime,'',families,true),result=f.run(),q=result.inspection.geometryQuality;
    assert.equal(q.originalAccuracyRestored,true);assert.equal(q.originalAccuracyGeometryVerified,false);
    assert.equal(f.native.model.DS.ModelAccuracy,q.originalAccuracy);
    const report=f.reports.get('composition-quality.json'),fine=f.reports.get('reopen-result.json').components[index];
    const coarse=report.originalAccuracyReadback[index];
    assert.notEqual(fine.rows.find(x=>x.kind==='fastener').mesh.sha256,coarse.rows.find(x=>x.kind==='fastener').mesh.sha256);
    assert.equal(report.originalAccuracyDifferences[1-index],null);
    const bad=nativeProjectFixture(runtime,r.pick(['fine-mesh-corrupt','accuracy-write','accuracy-restore','candidate-load','published-load','report']),families,true);
    assert.throws(()=>bad.run());assert.equal(bad.native.model.DS.ModelAccuracy,q.originalAccuracy);assert.equal(bad.files.has(bad.output),false);
  });
});
