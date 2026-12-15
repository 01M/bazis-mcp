import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {equivalent} from '../scripts/reference-plan.mjs';
import {moventoOpeningFixture} from '../fixtures/movento-opening-transfer.mjs';
import {compileMoventoOpeningTransfer} from '../scripts/movento-opening-transfer.mjs';
const sandbox={};
vm.runInNewContext(fs.readFileSync(new URL('../bridge/section-extension.js',import.meta.url),'utf8')+'\n'+
 fs.readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8'),sandbox);
const tools=sandbox.extensionSnapshotTools(equivalent),copy=x=>JSON.parse(JSON.stringify(x));
const pose=p=>[p,[p[0]+1,p[1],p[2]],[p[0],p[1]+1,p[2]],[p[0],p[1],p[2]+1]];
function witness(){
 const {request,asset,target}=moventoOpeningFixture(),transfer=compileMoventoOpeningTransfer(request,asset,target),p=asset.sourceEvidence.plan;
 const root=(id,name,bounds,position,identity)=>({id,parent:null,kind:'block',name,bounds,pose:pose(position),identity:[identity,null]});
 const panel=(id,parent,p,sectionId=null)=>({id,parent,kind:'panel',name:p.name,identity:['DRAFT.WALL.'+p.id,null],sectionId,
  bounds:p.expectedBounds,pose:[p.position,...p.localY.map(()=>null)].slice(0,1).concat([
   p.position.map((n,i)=>n+[0,0,1][i]),p.position.map((n,i)=>n+p.localY[i]),p.position.map((n,i)=>n+p.localZ[i])])});
 const sourceRows=[root('0','MOVENTO reference carcass',{min:[984,0,0],max:[1416,500,500]},[0,0,0],'carcass'),
  panel('0/0','0',p.walls[0]),panel('0/1','0',p.walls[1]),
  root('1','Drawer',{min:[1010,110,60],max:[1026,210,410]},p.drawer.position,'drawer'),
  panel('1/0','1',p.drawer.panels[0]),{id:'1/1',parent:'1',kind:'fastener',identity:['DRAFT.FITTING.F',null],name:'Connector',
   bounds:p.joinery[0].expectedBounds,pose:pose(p.joinery[0].position)},
  root('2','Runner',{min:p.runner.position,max:[1400,250,400]},p.runner.position,'DRAFT.MOVENTO.RUNNER'),
  {id:'2/0',parent:'2',kind:'fastener',identity:[null,null],name:'Rail carriers',bounds:{min:p.runner.position,max:[1400,250,400]},pose:pose(p.runner.position)}];
 asset.sourceEvidence.plan.drawer.name='Drawer';
 const body={L:'0/0',R:'0/1',D:'1/0'},sourceBores=[...p.expectedRunnerHoles.map(h=>({...h,panel:body[h.panelId],fitting:'2/0'})),
  ...p.expectedJoineryHoles.map(h=>({...h,panel:body[h.panelId],fitting:'1/1'}))].map(({panelId,fittingId,...h})=>h);
 const source=tools.snapshot(sourceRows,sourceBores);
 const baseRows=[root('0','Shared carcass',{min:[0,0,0],max:[432,500,450]},[0,0,0],'carcass'),
  ...target.inspection.panelEvidence.map((p,i)=>({id:'0/'+i,parent:'0',kind:'panel',name:p.panelId,sectionId:p.panelId,
   bounds:{min:p.boundsMin,max:p.boundsMax},pose:pose(p.boundsMin)}))];
 const base=tools.snapshot(baseRows,[]);
 return {base,source,asset,transfer};
}
test('native extension selects only drawer and runner subtrees and remaps every source carrier to the actual target body',()=>{
 const {base,source,asset,transfer}=witness(),out=copy(tools.extend(base,source,asset,transfer,null,null));
 assert.equal(out.panels,3);assert.equal(out.rows.filter(r=>r.parent===null).length,3);
 assert.ok(!out.rows.some(r=>r.name==='MOVENTO reference carcass'));
 assert.equal(out.bores.length,4);assert.deepEqual(out.bores[0].position,[16,46,50]);
 assert.equal(out.bores[0].panel,'base/0/0');assert.equal(out.bores[1].panel,'base/0/1');
 assert.equal(out.bores[0].fitting,'movento/2/0');
 assert.equal(out.bores[3].fitting,'movento/1/1');
 assert.deepEqual(out.bores[0].localEntry,[16,46,50]);
 assert.equal(sandbox.compareCompositionComponent(out,copy(out),equivalent),null);
 const bad=copy(out);bad.bores[0].fitting='movento/1/1';
 assert.ok(sandbox.compareCompositionComponent(out,bad,equivalent));
});
test('native extension rejects wrong source association, changed source drilling and unsupported root inventory',()=>{
 for(const patch of [
  f=>{f.source.bores[0].panel='1/0';},f=>{f.source.bores[0].depthMm++;},
  f=>{delete f.transfer.supportMap.L;},f=>{f.asset.sourceEvidence.plan.drawer.name='Other';},
  f=>{f.source.rows.push({...f.source.rows[0],id:'3'});}
 ]){
  const f=witness();patch(f);assert.throws(()=>tools.extend(f.base,f.source,f.asset,f.transfer,null,null));
 }
});
test('extension numbering projection preserves native drawing flags but not mutable part labels',()=>{
 const s={rows:[{id:'1',numbering:{ArtPos:'1',Designation:'A',MakeAssemblyDrawing:false,MakeExplodedView:false}}]};
 const a=copy(s);a.rows[0].numbering.ArtPos='2';a.rows[0].numbering.Designation='';
 assert.deepEqual(copy(tools.numberingGeometry(a)),copy(tools.numberingGeometry(s)));
 a.rows[0].numbering.MakeAssemblyDrawing=true;
 assert.notDeepEqual(copy(tools.numberingGeometry(a)),copy(tools.numberingGeometry(s)));
});

test('native MOVENTO clone adapter imports full source privately but transfers only the two exact selected roots',()=>{
 const f=witness(),events=[],p=f.asset.sourceEvidence.plan;
 let uid=10;
 const root=(name,identity)=>({Name:name,UID:++uid,List:true,Objects:[],identity,
  Orient(z,y){this.axes=[z,y];},Position:null});
 const model={Objects:[root('Shared carcass','carcass')],get Count(){return this.Objects.length;}};
 const original=model.Objects[0],file='private-movento.b3d';
 const setup=fault=>{
  model.Objects=[original];events.length=0;
  sandbox.geometry3d={VectorMake:(x,y,z)=>[x,y,z]};
  sandbox.objectData={GetObjectUserProperties:o=>new Map([['bazis-mcp.identity',o.identity]])};
  sandbox.modelIOOperations={LoadFileIntoCurrentModel(filename,owner){
   assert.equal(filename,file);events.push('import');
   owner.Objects.push(root('MOVENTO reference carcass','carcass'),root(p.drawer.name,'drawer'),root('Runner','DRAFT.MOVENTO.RUNNER'));
   return fault!=='import';
  }};
  sandbox.objects3d={
   NewBlock(name,owner){const o=root(name,'staging');Object.defineProperty(o,'Count',{get(){return o.Objects.length;}});owner.Objects.push(o);return o;},
   CloneObject(o,owner){events.push('clone:'+o.Name);const c=root(o.Name,o.identity);if(fault==='bad-clone')c.List=false;owner.Objects.push(c);return c;},
   DeleteObject(o){events.push('delete:'+o.Name);model.Objects.splice(model.Objects.indexOf(o),1);}
  };
  return ()=>sandbox.mountNativeMoventoSubtrees(model,f.source,f.asset,f.transfer,file,tools,
   (expected,actual)=>{assert.equal(actual,expected);events.push('verify-import');if(fault==='corrupt')throw Error('import differs');},
   (_numbered,owner)=>{assert.equal(owner.Objects.length,3);return f.source;});
 };
 setup('')();
 assert.deepEqual(events,['import','verify-import','clone:Drawer','clone:Runner','delete:Private MOVENTO source staging']);
 assert.equal(model.Count,3);assert.equal(model.Objects[0],original);
 assert.deepEqual(model.Objects.slice(1).map(o=>o.Name),['Drawer','Runner']);
 assert.deepEqual(model.Objects[1].Position,[16,16,20]);assert.deepEqual(model.Objects[2].Position,[16,16,20]);
 for(const fault of ['import','corrupt','bad-clone'])assert.throws(setup(fault));
});
