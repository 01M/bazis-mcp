import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyCompositionSource} from '../scripts/reference-plan.mjs';
const pose=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],bounds={min:[0,0,0],max:[100,100,16]},flags={IsAssemblyUnit:false,UseInDocs:true,UseInCutting:true,UseInCNC:true,UseInEstimate:true};
const edges=[[[0,0],[100,0]],[[100,0],[100,100]],[[100,100],[0,100]],[[0,100],[0,0]]];
const worldEdges=edges.map(e=>e.map(p=>[...p,0]));
const attrs={Material:'ABS',Thickness:1,Width:20,CutIndex:-1,ClipPanel:true,Allowance:0,Overhung:0,Sign:''};
const plastic={Material:'Veneer',Thickness:0.5,MaterialWidth:-1,Side:0,TextureOrientation:0};
const elastic={size:[100,100,16],min:[100,100,16],max:[120,100,16],step:[0,0,0],planes:[{axis:0,position:30,weight:1}]};
const hole={position:[10,10,0],direction:[0,0,1],diameterMm:5,depthMm:10,drillMode:2};
const fitBounds={min:[10,10,0],max:[12,12,2]},fitPose=[[10,10,0],[11,10,0],[10,11,0],[10,10,1]];
const panel={id:'0/0',parent:'0',kind:'panel',name:'Panel',identity:[null,'p'],flags,additional:[],bounds,size:[100,100,16],pose,
 panel:{material:'MDF',thickness:16,face:0,texture:0,bent:false,cuts:[],contour:edges.map(([start,end])=>({type:'line',start,end})),bands:[{ElemIndex:0,...attrs}],plastics:[plastic]}};
const fitting={id:'0/1',parent:'0',kind:'fastener',name:'Fitting',identity:[null,'f'],flags,additional:[],bounds:fitBounds,size:[2,2,2],pose:fitPose,holes:[hole],datumMode:0};
// Match actual JSON evidence: no shared mutable references between records,
// including between native fittings in the same snapshot. structuredClone
// preserves aliases within its argument, which masks or spreads mutations.
const independent=({snapshot,source})=>({snapshot:JSON.parse(JSON.stringify(snapshot)),source:JSON.parse(JSON.stringify(source))});
function hinged(){
 const rows=[{id:'0',parent:null,kind:'block',name:'Cabinet',identity:[null,'r'],flags,additional:[],bounds,datumMode:0,elastic},
  panel,fitting,{id:'0/2',parent:'0',kind:'frame',name:'Hinged elastic frame'}];
 const bores=[{panel:'0/0',fitting:'0/1',...hole}];
 const plan={family:'hinged',rootId:'r',carcassSizeMm:[100,100,16],openingWidthMm:68,summary:{panels:1,joinery:1,calculatedHoles:1},
 rows:[{id:'r',parentId:null,kind:'block',name:'Cabinet',flags,additionalMaterials:[],bounds,datumMode:0},
  {id:'p',parentId:'r',kind:'panel',name:'Panel',flags,additionalMaterials:[],bounds,size:[100,100,16],axes:pose.slice(1),edges:worldEdges,
    material:'MDF',thickness:16,frontFace:0,textureOrientation:0,bands:[{edge:worldEdges[0],attrs}],plastics:[plastic]},
  {id:'f',parentId:'r',kind:'fastener',name:'Fitting',flags,additionalMaterials:[],bounds:fitBounds,size:[2,2,2],pose:fitPose,holeDefinitions:[hole],datumMode:0}],
 bores:[{panelId:'p',fittingId:'f',...hole}]};
 return independent({snapshot:{rows,bores,panels:1},source:{family:'hinged',panels:1,calculatedHoles:1,roots:1,sourceEvidence:{plan,inspection:{objects:4,carcassSizeMm:plan.carcassSizeMm,elastic,fixtureFree:true,positionsVerified:true}}}});
}
function movento(){
 const p={...panel,identity:['DRAFT.WALL.p',null]},f={...fitting,identity:['DRAFT.FITTING.f',null]};
 const d={...panel,id:'1/0',parent:'1',identity:['DRAFT.WALL.d',null]};
 const runnerFit={...fitting,id:'2/0',parent:'2',identity:[null,null],name:'Runner\r760H'};
 const rows=[{id:'0',parent:null,kind:'block',name:'MOVENTO reference carcass',elastic},p,f,{id:'0/2',parent:'0',kind:'frame',name:'DRAFT elastic frame'},
  {id:'1',parent:null,kind:'block',name:'Drawer',elastic},d,{id:'1/1',parent:'1',kind:'frame',name:'DRAFT elastic frame'},
  {id:'2',parent:null,kind:'purchasedAssembly',name:'Runner',identity:['DRAFT.MOVENTO.RUNNER',null],pose},runnerFit];
 const wall=id=>({id,name:'Panel',position:[0,0,0],expectedBounds:bounds,expectedSize:[100,100,16],localY:[0,1,0],localZ:[0,0,1],width:100,height:100,
   material:'MDF',thickness:16,frontFace:0,textureOrientation:0,bands:[{...attrs,start:edges[0][0],end:edges[0][1]}],plastics:[plastic]});
 const plan={purpose:'reference-derived-movento-module-draft',walls:[wall('p')],drawer:{name:'Drawer',panels:[wall('d')]},runner:{position:[0,0,0]},
 joinery:[{id:'f',group:'carcass',name:'Fitting',position:fitPose[0],localY:[0,1,0],localZ:[0,0,1],expectedBounds:fitBounds,size:[2,2,2],holeDefinitions:[hole]}],
 expectedJoineryHoles:[{panelId:'p',fittingId:'f',...hole}],expectedRunnerHoles:[{panelId:'d',...hole}]};
 const inspection={objects:9,elastic:[elastic,elastic],fixtureFree:true,positionsVerified:true,evidenceVersion:2,
   panels:[{id:'p',veneerDetails:[plastic]},{id:'d',veneerDetails:[plastic]}],runnerArticles:[runnerFit.name],runnerGeometry:[{name:runnerFit.name,kind:'fastener',pose:fitPose,bounds:fitBounds}]};
 return independent({snapshot:{rows,panels:2,bores:[{panel:'0/0',fitting:'0/1',...hole},{panel:'1/0',fitting:'2/0',...hole}]},
 source:{family:'movento',panels:2,calculatedHoles:2,roots:3,sourceEvidence:{plan,inspection}}});
}
test('source oracle validates both families independently of subsequent snapshot equality',()=>{
 for(const make of [hinged,movento]){
  const {snapshot,source}=make();assert.equal(verifyCompositionSource(snapshot,source),true);
  // Native enumeration can change; semantic identities remain stable.
  snapshot.rows.reverse();snapshot.bores.reverse();assert.equal(verifyCompositionSource(snapshot,source),true);
 }
});
test('source oracle rejects unchanged-count material, contour, band, identity, pose, drilling and elastic corruption',()=>{
 for(const make of [hinged,movento])for(const change of [
  c=>{c.rows.find(r=>r.kind==='panel').panel.material='Other';},
  c=>{c.rows.find(r=>r.kind==='panel').panel.contour[0].end=[99,0];},
  c=>{c.rows.find(r=>r.kind==='panel').panel.bands[0].ElemIndex=1;},
  c=>{c.rows.find(r=>r.kind==='panel').panel.plastics[0].MaterialWidth=99;},
  c=>{c.rows.find(r=>r.kind==='panel').identity=[null,null];},
  c=>{c.rows.find(r=>r.kind==='fastener').pose[0][0]+=1;},
  c=>{c.bores[0].diameterMm=6;},
  c=>{c.rows.find(r=>r.elastic).elastic.planes[0].weight=2;}
 ]){
  const {snapshot,source}=make();change(snapshot);
  assert.throws(()=>verifyCompositionSource(snapshot,source),/Registered/);
 }
});
test('source oracle rejects absent accepted evidence and changed runner geometry',()=>{
 const {snapshot,source}=movento();delete source.sourceEvidence;
 assert.throws(()=>verifyCompositionSource(snapshot,source),/missing accepted/);
 const m=movento();assert.equal(verifyCompositionSource(m.snapshot,m.source),true);
 const fitting=m.snapshot.rows.find(r=>r.id==='0/1'),before=structuredClone(fitting),oracle=structuredClone(m.source);
 m.snapshot.rows.find(r=>r.id==='2/0').bounds.max[0]+=1;
 assert.deepEqual(fitting,before,'runner mutation must not affect joinery');
 assert.deepEqual(m.source,oracle,'runner mutation must not affect registered evidence');
 assert.throws(()=>verifyCompositionSource(m.snapshot,m.source),/runner geometry/);
});

test('property: source oracle rejects independent randomized bore, material, contour, finish and elastic mutations',()=>{
  property('source-oracle',96,r=>{
    const {snapshot,source}=r.pick([hinged,movento])(),before=structuredClone(source);
    assert.equal(verifyCompositionSource(snapshot,source),true);
    const p=snapshot.rows.find(x=>x.kind==='panel'),f=snapshot.rows.find(x=>x.kind==='fastener');
    const changes=[()=>{p.panel.material='Other-'+r.int(1,10000);},
      ()=>{p.panel.contour[0].end=[r.int(1,95),0];},
      ()=>{p.panel.bands[0].ElemIndex=r.int(1,3);},
      ()=>{p.panel.plastics[0].MaterialWidth=r.int(1,100);},
      ()=>{f.pose[0][0]+=r.int(1,100);},
      ()=>{snapshot.bores[0].diameterMm+=r.int(1,20);},
      ()=>{snapshot.rows.find(x=>x.elastic).elastic.planes[0].weight+=r.int(1,20);}];
    // Exercise every fault in its own fresh source/native pair, with independent data.
    r.pick(changes)();
    assert.deepEqual(source,before);assert.throws(()=>verifyCompositionSource(snapshot,source),/Registered/);
  });
});
