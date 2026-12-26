import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {readOrderSnapshot} from '../scripts/order-snapshot.mjs';
import {inspectReference} from '../scripts/reference-audit.mjs';
import {property} from '../fixtures/property.mjs';

const marker='const catalogCandidates = []; // BAZIS_REFERENCE_CATALOG';
const template=readFileSync(new URL('../bridge/inspect-order-reference.js',import.meta.url),'utf8');
assert.ok(template.includes(marker));
const script=template.replace(marker,'const catalogCandidates = ["synthetic.fr3d"];');
const vec=(x,y,z)=>({x,y,z});
const filename='C:\\scratch\\example.b3d';
const line=(Pos1,Pos2)=>({IsLine:()=>true,AsLine:()=>({Pos1,Pos2})});
const list=Objects=>({Count:Objects.length,Objects});
const entry=(UID,kind,key,Objects)=>({UID,kind,key,Name:kind,Designation:'sample',ArtPos:'27',
  List:!!Objects,...(Objects?list(Objects):{}),ToGlobal:p=>p,Position:vec(0,0,0),GSize:vec(1,1,1),
  GabMin:vec(0,0,0),GabMax:vec(1,1,1),DatumMode:1,IsAssemblyUnit:false,
  UseInDocs:true,UseInCutting:true,UseInCNC:true,UseInEstimate:true});

// Independent wrapper observations. One rotated cut panel and one calculated
// bore of a nested carrier. No builder, disk model or writable APIs.
function capture({setup=()=>{},version=9,changed=false,active=false}={}){
  const corners=[vec(0,0),vec(400,0),vec(400,200),vec(0,200)];
  const contour=list(corners.map((p,i)=>line(p,corners[(i+1)%4])));
  const panel={...entry(10,'panel','unit/shelf-1'),MaterialName:'core',Thickness:16,
    GSize:vec(400,200,17),Position:vec(8,0,0),GabMin:vec(100,20,3),GabMax:vec(300,420,20),
    ToGlobal:({x,y,z})=>vec(300-y,20+x,3+z),ToObject:({x,y,z})=>vec(y-20,300-x,z-3),
    NToObject:({x,y,z})=>vec(y,-x,z),Contour:contour,TextureOrientation:2,FrontFace:1,Bent:false,
    Butts:{Count:1,Butts:[{Material:'edge',Thickness:1,Width:17,ElemIndex:2,CutIndex:-1,
      ClipPanel:true,Allowance:0,Overhung:0,Sign:'E1'}]},
    Plastics:{Count:1,Plastics:[{Material:'oak',MaterialWidth:800,Side:1,TextureOrientation:0,Thickness:1}]},
    Cuts:{Count:1,Cuts:[{Name:'groove',Sign:'G',CutType:2,FrontSide:false,Thickness:5,
      Trajectory:list([line(vec(0,2),vec(400,2))]),Contour:contour}]},
    TriCount:()=>1,TriListsCount:1,TriLists:[{Count:1,Triangles:[
      {Vertex1:vec(0,2,4),Vertex2:vec(400,2,4),Vertex3:vec(0,8,4)}]}]};
  const hole={Position:vec(255,21,3),Direction:vec(0,0,1),Diameter:5,Depth:8,DrillMode:2};
  const bolt={...entry(22,'fastener'),Holes:{Count:1,Items:[hole]}};
  const root=entry(5,'block','assembly:unit',[entry(6,'block','subblock:face',[panel])]);
  const model=list([root,entry(20,'purchasedAssembly','kit',[bolt])]);
  const calc={AddBody:o=>assert.equal(o,panel),AddFastener:o=>assert.equal(o,bolt),
    DrillHoles(){},Bodies:{FindBodyInfo:()=>({Holes:{Count:1,Items:[{...hole,Fastener:bolt,Body:panel}]}})}};
  setup({panel,bolt,root,model,calc});
  let reads=0,output;
  const fs={
    statSync:()=>({isFile:()=>true,size:5}),
    readFileSync:file=>{
      assert.equal(file,filename);
      return Buffer.from(++reads===2&&changed?'other':'start');
    },
    mkdirSync(){},
    writeFileSync:(file,data,opts)=>{
      assert.equal(reads,2);
      assert.equal(output,undefined);
      assert.equal(opts.flag,'wx');
      assert.match(file,/^C:\\local\\BazisMcpLab\\reference-[a-f0-9]{32}\\reference.json$/);
      output=JSON.parse(data);
    }
  };
  runInNewContext(script,{
    [Symbol.for('bazis-mcp.bridge')]:active,
    process:{platform:'win32',env:{LOCALAPPDATA:'C:\\local'}},
    apiVersion:{GetRealScriptApiVersion:()=>version},require:k=>({fs,path,crypto})[k],
    currentFileData:{filename,model},geometry3d:{VectorMake:vec},
    fastenerOperations:{NewHoleDrilling:()=>calc},
    objectTypeChecker:{ObjectIsPanel:o=>o.kind==='panel',ObjectIsFastener:o=>o.kind==='fastener',
      ObjectIsBlock:o=>o.kind==='block',ObjectIsLimits:()=>false,ObjectIsFurnAsm:o=>o.kind==='purchasedAssembly'},
    objectData:{GetObjectAdditionalMaterials:()=>[],GetObjectUserProperties:o=>
      new Map([['bazis-mcp.measured.identity',o.key]])}
  });
  assert.deepEqual(output.catalogCandidates,['synthetic.fr3d']);
  return output;
}

test('private reference capture preserves measured keys, rotated frame, finish, cuts and carrier',()=>{
  const s=capture();
  assert.deepEqual(s.readIssues,[]);
  for(const key of ['engineeringApproved','productionApproved','attachmentVerified','manufacturingBlankSizesVerified'])
    assert.equal(s[key],false);
  const copy=structuredClone(s);
  const [p]=readOrderSnapshot(s);
  assert.deepEqual(copy,s);
  assert.deepEqual(p.missing,[]);
  assert.deepEqual([p.uid,p.semanticId,p.ownerId,p.articlePosition],['10','unit/shelf-1','unit','27']);
  assert.deepEqual(p.frameMm,[[300,20,3],[300,120,3],[200,20,3],[300,20,103]]);
  assert.deepEqual(p.outlineMm[2],[[400,200],[0,200]]);
  assert.deepEqual(p.bores,[{at:[255,21,3],axis:[0,0,1],d:5,t:8,drillMode:2,fittingId:'kit'}]);
  assert.deepEqual(p.bands,[{material:'edge',elemIndex:2,cutIndex:-1,clipPanel:true,sign:'E1',thicknessMm:1,widthMm:17}]);
  assert.deepEqual(p.veneers,[{material:'oak',side:1,thicknessMm:1,textureOrientation:0,materialWidthMm:800}]);
  assert.deepEqual(p.cutDetails,[{cutType:2,name:'groove',sign:'G',contourSegments:4,trajectorySegments:1}]);
  assert.deepEqual(p.bevelVertices,[[0,2,4],[400,2,4],[0,8,4]]);
});

test('private reference capture refuses unstable bytes, invalid trees and concurrent bridges',()=>{
  assert.throws(()=>capture({active:true}),/Stop bridge/);
  assert.throws(()=>capture({version:8}),/API 9/);
  assert.throws(()=>capture({changed:true}),/changed during capture/);
  assert.throws(()=>capture({setup:({model})=>model.Count=NaN}),/tree count/);
  for(const uid of [null,5,''])assert.throws(()=>capture({setup:({panel})=>panel.UID=uid}),/tree identity/);
});

test('copy capture separates absent keys, unknown drill bodies and unreadable measured meshes',()=>{
  const s=capture({setup:({panel})=>{delete panel.key;delete panel.TriCount;}});
  assert.equal(readOrderSnapshot(s)[0].semanticId,null);
  assert.deepEqual(inspectReference(s).issues,[]);
  for(const setup of [({panel})=>panel.TriCount=()=>500001,({panel})=>panel.TriCount=()=>2,
    ({panel})=>panel.TriLists[0].Triangles[0].Vertex2.x=Infinity]){
    const bad=capture({setup});
    assert.deepEqual(bad.readIssues,[{uid:'10',field:'mesh'}]);
    assert.ok(readOrderSnapshot(bad)[0].missing.includes('mesh'));
  }
  const unknown=capture({setup:({calc})=>calc.Bodies.FindBodyInfo=()=>({Holes:{Count:null}})});
  assert.equal(unknown.summary.calculatedHoles,null);
  assert.equal(readOrderSnapshot(unknown)[0].bores,null);
  const none=capture({setup:({calc})=>calc.Bodies.FindBodyInfo=()=>null});
  assert.deepEqual(readOrderSnapshot(none)[0].bores,[]);
});

test('order snapshot rejects incomplete inventories and duplicate drilling before inferring absence',()=>{
  const s=capture();
  for(const edit of [
    r=>r.units='cm',r=>r.sourceUnchanged=false,r=>r.source.bytes=0,r=>r.source.sha256='?',
    r=>r.rows[0].uid=r.rows[1].uid,r=>r.rows[1].parentUid='6',r=>r.rows[2].parentUid='missing',
    r=>r.rows[2].mesh.triangles=500001,r=>r.calculatedDrilling.pop(),
    r=>r.calculatedDrilling[0].panelUid='22',r=>r.readIssues.push({uid:'10',field:'bent'}),
    ...Object.keys(s.summary).map(k=>r=>r.summary[k]++)
  ]){
    const r=structuredClone(s);
    edit(r);
    assert.throws(()=>readOrderSnapshot(r),/Invalid order snapshot/);
  }
  const r=structuredClone(s);
  r.rows.push({...r.rows[2],uid:'33'});
  for(const k of ['objects','panels','bands','cuts','calculatedHoles'])r.summary[k]++;
  r.calculatedDrilling.push(r.calculatedDrilling[0]);
  assert.throws(()=>readOrderSnapshot(r),/drilling body/);
});

test('evidence gaps survive matching totals and valid labels',()=>{
  const s=capture();
  for(const [code,edit] of [
    ['ownerId',r=>r.rows[1].semanticId='assembly:other'],
    ['fittingId',r=>r.rows[4].semanticId='other'],
    ['fittingId',r=>r.rows[3].semanticId=null],
    ['fittingId',r=>r.rows[1].semanticId='kit'],
    ['bores',r=>r.calculatedDrilling[0].holes[0].localEntry[0]++],
    ['bores',r=>r.calculatedDrilling[0].holes[0].fastenerUid='10'],
    ['mesh',r=>r.rows[2].mesh.vertices.pop()],
    ['mesh',r=>r.rows[2].mesh.vertices[0][0]=NaN],
    ['frameMm',r=>r.rows[2].frameMm[1][1]+=0.01],
    ['cutDetails',r=>r.rows[2].cuts[0].trajectory[0].start[1]=Infinity],
    ['bands',r=>r.rows[2].bands[0].ElemIndex=null],
    ['veneers',r=>r.rows[2].plastics[0].MaterialWidth=null],
    ['localSize',r=>r.rows[2].localSize[0]=NaN],
    ['material',r=>{r.readIssues.push({field:'material',uid:'10'});r.summary.readIssues++;}]
  ]){
    const r=structuredClone(s);
    edit(r);
    assert.ok(readOrderSnapshot(r)[0].missing.includes(code),code);
  }
});

test('property: order snapshot keeps semantic identity through independent renumbering and permutations',()=>{
  const s=capture();
  property('copy-renumber',48,({int,shuffle,pick})=>{
    const r=structuredClone(s),p=r.rows[2],f=r.rows[4],d=r.calculatedDrilling[0];
    p.uid=d.panelUid=String(int(100,999));
    f.uid=d.holes[0].fastenerUid=String(int(1000,9999));
    p.articlePosition=String(int(1,500));
    r.rows=shuffle(r.rows);
    const [actual]=readOrderSnapshot(r);
    assert.deepEqual(actual.missing,[]);
    assert.deepEqual([actual.semanticId,actual.uid,actual.articlePosition,actual.bores[0].fittingId],
      ['unit/shelf-1',p.uid,p.articlePosition,'kit']);
    pick([p.frameMm[1],p.mesh.vertices[0],d.holes[0].position])[int(0,2)]=pick([null,Infinity,NaN]);
    assert.ok(readOrderSnapshot(r)[0].missing.length);
  });
});

test('an arc without cuts still records curve vertices and developed contour',()=>{
  const r=capture({setup:({panel})=>{
    panel.Cuts={Count:0,Cuts:[]};
    panel.Contour.Objects[0]={IsLine:()=>false,IsArc:()=>true,AsArc:()=>({
      Pos1:vec(0,0),Pos2:vec(400,0),Center:vec(200,0),ArcDir:true})};
  }});
  const [p]=readOrderSnapshot(r);
  assert.deepEqual(p.missing,[]);
  assert.deepEqual(p.curveEvidence.contour[0],{type:'arc',start:[0,0],end:[400,0],center:[200,0],ccw:true});
  assert.deepEqual(p.curveVertices,[[0,2,4],[400,2,4],[0,8,4]]);
  assert.equal(p.curveEvidence.triangles,1);
  assert.equal(p.bevelVertices,undefined);
});
