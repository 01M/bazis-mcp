import assert from 'node:assert/strict';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {equivalent} from '../scripts/reference-plan.mjs';
const p=path.win32,vec=(x,y,z)=>({x,y,z}),arr=v=>[v.x,v.y,v.z],add=(a,b)=>a.map((x,i)=>x+b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// Recompute observations on each read, including after reparenting and reload.
// Each world point is needed once per bound, not once per component.
function extremum(points,select){
 return vec(...[0,1,2].map(i=>select(...points.map(c=>c[i]))));
}
function translate(p,v){return vec(p.x+v.x,p.y+v.y,p.z+v.z);}
function toGlobal(v){
 const [x,y,z]=this.axes;
 const rotate=i=>v.x*x[i]+v.y*y[i]+v.z*z[i];
 return this.Owner.ToGlobal(translate(this.Position,vec(rotate(0),rotate(1),rotate(2))));
}
// Share only the compiled code within this test process. Every fixture still
// gets a new realm, native objects, file bytes and independent reloads.
const bridge=name=>readFileSync(new URL('../bridge/'+name+'.js',import.meta.url),'utf8');
let cabinetScript,joinedScript,extensionScript;
function cabinetRuntime(){
 const source=bridge('build-reference-movento').replace(/\r\n/g,'\n');
 const core=source.slice(0,source.lastIndexOf('(() => {\n  const grant=null; // BAZIS_MOVENTO_GRANT'));
 return new vm.Script(core+'\n'+bridge('cabinet-runtime'));
}
function joinedRuntime(){
 const source=bridge('project-composition');
 return new vm.Script(source.slice(source.indexOf('function compositionMeshEvidence'),source.indexOf('function runNativeComposition'))+'\n'+
  bridge('dowel-calibration-probe')+'\n'+bridge('section-hinges'));
}
export function draftFixtureLayout(w1=400,w2=552,h=800,d=400,count=2,inset=20){
 const spec={widthMm:w1+w2+48,heightMm:h,depthMm:d,panelThicknessMm:16,frontEdgeBandThicknessMm:1,
  sections:[{id:'left',openingWidthMm:w1,shelfCount:count,shelfFrontInsetMm:count?inset:0},{id:'right',openingWidthMm:w2,shelfCount:1}]};
 const placements=[],addPanel=(panelId,x,y,z,dx,dy,dz,side)=>{
  placements.push({panelId,faceSizeMm:side?[dz,dy,dx]:[dx,dz,dy],
   ownerOriginMm:side?[x+dx,y,z]:[x,y,z+dz],localX:side?[0,0,1]:[1,0,0],
   localY:side?[0,1,0]:[0,0,-1],localZ:side?[-1,0,0]:[0,1,0],
   worldMinMm:[1000+x,y,z],worldMaxMm:[1000+x+dx,y+dy,z+dz],frontPlaneZ:z,
   band:{thicknessMm:1,widthMm:16,lengthMm:side?dy:dx,clipPanel:true}});
 };
 const W=spec.widthMm;
 addPanel('side-left',0,0,0,16,h,d,true);addPanel('side-right',W-16,0,0,16,h,d,true);
 addPanel('bottom',16,0,0,W-32,16,d,false);addPanel('top',16,h-16,0,W-32,16,d,false);
 addPanel('partition-1',16+w1,16,0,16,h-32,d,true);
 let x=16;
 for(const s of spec.sections){
  const n=s.shelfCount+1,clear=h-32-16*s.shelfCount,step=Math.floor(clear/n);
  let y=16;
  for(let i=0;i<s.shelfCount;i++){
   y+=step+Number(i<clear%n);
   const z=s.shelfFrontInsetMm??0;
   addPanel('section-'+s.id+'-shelf-'+(i+1),x,y,z,s.openingWidthMm,16,d-z,false);y+=16;
  }
  x+=s.openingWidthMm+16;
 }
 const plan={schemaVersion:3,projectId:'layout-'+'a'.repeat(32),construction:'shared-carcass-open-sections',
  spec,panels:placements.length,calculatedHoles:0,attachmentVerified:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
 return {plan,layout:{spec,stage:'sectioned-draft',blockOriginMm:[1000,0,0],placements}};
}
export function nativeSectionFixture(recipe=draftFixtureLayout(),fault=''){
 const lab='C:\\Lab\\BazisMcpLab',dir=p.join(lab,'project-'+'b'.repeat(32)),filename=p.join(dir,'model.b3d'),
  output=p.join(dir,'export','result.b3d'),candidate=p.join(dir,'candidate.b3d');
 const files=new Map(),reports=new Map(),folders=new Set([dir]),events=[];
 const hinged=recipe.plan.schemaVersion===5,joined=hinged||recipe.plan.schemaVersion===4,donorPath=p.join(dir,'calibration.b3d'),donorData=Buffer.from('BZ85 synthetic accepted dowel calibration');
 let nextUid=200,active={name:'МДФ тестовый 16 мм\rLAB-MDF16',t:16};
 const material=active.name;
 const list=(kind,Name,UID,parent)=>({
  kind,Name,UID,Owner:parent,List:true,Objects:[],Position:vec(0,0,0),properties:new Map(),
  get Count(){return this.Objects.length;},ToGlobal(v){const local=translate(this.Position,v);return this.Owner?this.Owner.ToGlobal(local):local;}});
 function attach(parent,o){parent.Objects.push(o);return o;}
 function makePanel(w,h,t,parent,uid=nextUid++){
  const o={kind:'panel',Name:'',UID:uid,Owner:parent,List:false,Position:vec(0,0,0),properties:new Map(),
   Designation:'',ArtPos:'',MaterialName:active.name,Thickness:t,TextureOrientation:0,FrontFace:0,Bent:false,IsAssemblyUnit:false,
   GSize:vec(w,h,t),Cuts:{Count:0},Plastics:{Count:0},Butts:{Butts:[],get Count(){return this.Butts.length;}},
   axes:[[1,0,0],[0,1,0],[0,0,1]],
   Orient(z,y){this.axes=[cross(arr(y),arr(z)),arr(y),arr(z)];},Build(){},
   ToGlobal:toGlobal,
   get GabMin(){return extremum(this.corners(),Math.min);},
   get GabMax(){return extremum(this.corners(),Math.max);},
   corners(){return [0,w].flatMap(x=>[0,h].flatMap(y=>[0,t].map(z=>arr(this.ToGlobal(vec(x,y,z))))));}
  };
  const corners=[[0,0],[w,0],[w,h],[0,h]];
  o.Contour={Count:4,Objects:corners.map((a,i)=>({IsLine:()=>true,AsLine:()=>({Pos1:{x:a[0],y:a[1]},Pos2:{x:corners[(i+1)%4][0],y:corners[(i+1)%4][1]}})}))};
  return attach(parent,o);
 }
 function makeDowel(a,parent){
  const o={kind:'fastener',Name:'Шкант 8х30',UID:nextUid++,Owner:parent,List:false,Position:vec(...a.pose[0]),properties:new Map(),
   ArtPos:a.articlePosition??'',GSize:vec(32,8,8),DatumMode:3,TriListsCount:0,TriCount:()=>0,TriLists:[],
   axes:a.pose.slice(1).map(v=>v.map((x,i)=>x-a.pose[0][i])),
   Holes:{Count:a.holeDefinitions.length,Items:a.holeDefinitions.map(h=>({Position:vec(...h.position),Direction:vec(...h.direction),Diameter:h.diameterMm,Depth:h.depthMm,DrillMode:h.drillMode}))},
   Orient(z,y){this.axes=[cross(arr(y),arr(z)),arr(y),arr(z)];},
   ToGlobal:toGlobal,
   get GabMin(){return extremum(this.corners(),Math.min);},
   get GabMax(){return extremum(this.corners(),Math.max);},
   corners(){return [6.5,38.5].flatMap(x=>[-4,4].flatMap(y=>[-4,4].map(z=>arr(this.ToGlobal(vec(x,y,z))))));}
  };
  if(a.id)o.properties.set('bazis-mcp.section.identity',a.id);
  return attach(parent,o);
 }
 function dowelSnapshot(o){
  return {id:o.properties.get('bazis-mcp.section.identity'),articlePosition:o.ArtPos,
   pose:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(v=>arr(o.ToGlobal(vec(...v)))),
   holeDefinitions:o.Holes.Items.map(h=>({position:arr(h.Position),direction:arr(h.Direction),diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode}))};
 }
 function donor(owner){
  const block=attach(owner,list('block','Synthetic calibration',nextUid++,owner));
  for(const d of recipe.jointRecipe.donors)makeDowel({id:d.id,...d.fitting,articlePosition:'12'},block);
  return owner;
 }
 function makeHinge(owner,position,side,id,art=''){
  // The fake catalog derives local holes from the requested mount point,
  // independently of the prepared expected bore inventory.
  const sign=side==='left'?1:-1,root=list('hinge','Synthetic hinge assembly',nextUid++,owner);
  root.Position=vec(...position);root.ArtPos=art;root.Designation='';
  let parent=owner;
  Object.defineProperty(root,'Owner',{get:()=>parent,set:o=>{parent.Objects.splice(parent.Objects.indexOf(root),1);parent=o;o.Objects.push(root);}});
  root.ReTransform=()=>{if(fault==='hinge-reparent')root.Objects[0].Position.x+=1;};
  attach(owner,root);if(id)root.properties.set('bazis-mcp.section.identity',id);
  function leaf(name,origin,definition){
   const o={kind:definition?'fastener':'other',Name:name,UID:nextUid++,Owner:root,List:false,Position:vec(...origin),properties:new Map(),
    ArtPos:null,Designation:'',TriListsCount:0,TriCount:()=>0,TriLists:[],
    ToGlobal(v){return this.Owner.ToGlobal(translate(this.Position,v));},
    get GabMin(){return this.ToGlobal(vec(0,0,0));},get GabMax(){return this.ToGlobal(vec(1,1,1));}};
   if(!definition){
    const point=(x,y,z)=>vec(x,y,z);
    o.TriListsCount=1;o.TriCount=()=>1;o.TriLists=[{Count:1,Material:{MaterialName:'Synthetic metal',DiffuseColor:0,Path:''},
     Triangles:[{Vertex1:point(0,0,0),Vertex2:point(1,0,0),Vertex3:point(0,1,0)}]}];
   }
   if(definition)o.Holes={Count:1,Items:[{Position:vec(0,0,0),Direction:vec(...definition.direction),Diameter:definition.diameter,Depth:definition.depth,DrillMode:2}]};
   return attach(root,o);
  }
  leaf('Blum 71B3550',[0,0,0]);leaf('Blum 173L6100',[0,0,0]);
  leaf('Cup',[sign*6.5,0,0],{direction:[0,0,-1],diameter:35,depth:13});
  for(const d of [-22.5,22.5])leaf('Cup screw',[sign*16,d,0],{direction:[0,0,-1],diameter:2,depth:10});
  for(const d of [-16,16])leaf('Plate screw',[0,d,37],{direction:[-sign,0,0],diameter:2,depth:10});
  for(let i=0;i<6;i++)leaf('Auxiliary '+i,[0,i,0]);
  Object.defineProperties(root,{GabMin:{get:()=>extremum(root.Objects.map(o=>arr(o.GabMin)),Math.min)},
   GabMax:{get:()=>extremum(root.Objects.map(o=>arr(o.GabMax)),Math.max)}});
  return root;
 }
 function hingeSnapshot(o){
  return {id:o.properties.get('bazis-mcp.section.identity'),position:arr(o.Position),side:o.Position.x===16?'left':'right',art:o.ArtPos};
 }
 function fixture(){
  const root=list('model','model',0,null);
  attach(root,{kind:'frame',Name:'Габаритная рамка',UID:105,List:false,Owner:root});
  const block=attach(root,list('block','BAZIS Lab',106,root)),panel=makePanel(600,400,16,block,107);
  panel.Name='Тестовая панель';panel.Designation='LAB.01.001';panel.GSize=vec(600,400,16.5);
  Object.defineProperty(panel,'GabMax',{value:vec(600,400,16.5)});panel.Plastics={Count:1};
  return root;
 }
 const native={filename,model:fixture()};
 let extensionMode=false,extensionFault='',extensionDir=null,extensionBase=null,extensionDowel=null,extensionCandidate=null;
 function snapshot(block=native.model.Objects[0]){
  return {name:block.Name,properties:[...block.properties],panels:block.Objects.filter(o=>o.kind==='panel').map(o=>({name:o.Name,
   size:arr(o.GSize),position:arr(o.Position),axes:o.axes,properties:[...o.properties],designation:o.Designation,art:o.ArtPos,
   bands:o.Butts.Butts,material:o.MaterialName,texture:o.TextureOrientation,front:o.FrontFace})),
   dowels:block.Objects.filter(o=>o.kind==='fastener').map(dowelSnapshot),hinges:block.Objects.filter(o=>o.kind==='hinge').map(hingeSnapshot)};
 }
 function reopen(data){
  const root=list('model','model',0,null),block=attach(root,list('block',data.name,nextUid++,root));
  block.properties=new Map(data.properties);
  for(const a of data.panels){
   active={name:a.material,t:a.size[2]};
   const o=makePanel(...a.size,block);
   o.Name=a.name;o.Position=vec(...a.position);o.axes=a.axes;o.properties=new Map(a.properties);o.Designation=a.designation;o.ArtPos=a.art;
   o.TextureOrientation=a.texture;o.FrontFace=a.front;o.Butts.Butts=a.bands;
  }
  for(const a of data.dowels??[])makeDowel(a,block);
  for(const a of data.hinges??[])makeHinge(block,a.position,a.side,a.id,a.art);
  return root;
 }
 const put=(f,b)=>files.set(f,Buffer.from(b)),hash=f=>({bytes:files.get(f).length,sha256:crypto.createHash('sha256').update(files.get(f)).digest('hex')});
 put(filename,'BZ85 synthetic pinned fixture double');const original=hash(filename);
 if(joined)put(donorPath,donorData);const calibration=joined?{path:donorPath,file:hash(donorPath)}:undefined;
 const fs={
  lstatSync:()=>({isSymbolicLink:()=>false}),realpathSync:f=>f,
  statSync:f=>({isFile:()=>files.has(f),size:files.get(f)?.length,nlink:1}),
  existsSync:f=>files.has(f)||folders.has(f),
  readFileSync:f=>{assert.ok(files.has(f),'Missing '+f);return files.get(f);},
  writeFileSync(f,b,opts){assert.equal(opts.flag,'wx');assert.ok(!files.has(f));put(f,b);},
  mkdirSync:f=>{assert.ok(!folders.has(f));folders.add(f);},
  linkSync:(a,b)=>{assert.ok(!files.has(b));put(b,files.get(a));},unlinkSync:f=>files.delete(f)
 };
 const io={canonical:()=>{},bytes(f,e){assert.deepEqual(hash(f),JSON.parse(JSON.stringify(e)));return files.get(f);},
  verifyInput(){assert.deepEqual(hash(filename),original);if(joined)assert.deepEqual(hash(donorPath),calibration.file);},
  write(f,r){if(fault==='report'&&p.basename(f)==='reopen-result.json')throw Error('report failure');
    const bytes=JSON.stringify(r);
    fs.writeFileSync(f,bytes,{flag:'wx'});reports.set(p.basename(f),JSON.parse(bytes));}};
 const api={NewArranger(){
  const parameters={options:{LoadFromSettings(){}}};
  return {parameters,errors:[],ArrangeObjects(){
    events.push(parameters.arrangeMode===1?'number':'check');
    if(parameters.arrangeMode===1){
     if(fault==='numbering')return false;
     (extensionMode?native.model.Objects.flatMap(b=>b.Objects):native.model.Objects[0].Objects).forEach((o,i)=>{
      o.ArtPos=String(i+1);
      if(extensionMode&&extensionFault==='drawing-flag'&&o.Name==='rear-overlay16')o.MakeAssemblyDrawing=true;
      if(joined&&o.kind==='panel'){
       if(fault==='numbering-clears-designation')o.Designation='';
       if(fault==='numbering-assigns-designation')o.Designation='N.'+String(i+1);
       if(fault==='numbering-changes-texture')o.TextureOrientation=1;
       if(fault==='numbering-changes-face')o.FrontFace=1;
      }
     });
    }else if(joined&&fault==='check-changes-designation'){
     native.model.Objects[0].Objects[0].Designation='UNEXPECTED';
    }
    return true;
  }};
 },ArrangeMode:{allObjects:1,check:2},ArrangeAccuarcy:{thousandth:3}};
 function decorate(o){
  for(const [k,v] of Object.entries({IsAssemblyUnit:false,UseInDocs:true,UseInCutting:true,UseInCNC:true,UseInEstimate:true,
   MakeAssemblyDrawing:false,MakeExplodedView:false,Designation:'',ArtPos:'',DatumMode:0})){
   if(o[k]===undefined)o[k]=v;
  }
  if(o.List&&o.kind!=='model'&&!Object.getOwnPropertyDescriptor(o,'GabMin')){
   Object.defineProperties(o,{GabMin:{get:()=>extremum(o.Objects.map(c=>arr(c.GabMin)),Math.min)},
    GabMax:{get:()=>extremum(o.Objects.map(c=>arr(c.GabMax)),Math.max)}});
  }
  if(o.kind!=='model'&&!('GSize' in o))Object.defineProperty(o,'GSize',{get:()=>{
   const lo=arr(o.GabMin);return vec(...arr(o.GabMax).map((n,i)=>n-lo[i]));
  }});
  if(!o.List){
   if(!o.ToObject)o.ToObject=q=>{
    const origin=arr(o.ToGlobal(vec(0,0,0))),d=arr(q).map((n,i)=>n-origin[i]);
    return vec(...[vec(1,0,0),vec(0,1,0),vec(0,0,1)].map(a=>arr(o.ToGlobal(a)).reduce((n,x,i)=>n+(x-origin[i])*d[i],0)));
   };
   if(!o.NToObject)o.NToObject=q=>{const origin=arr(o.ToGlobal(vec(0,0,0)));return o.ToObject(vec(...add(origin,arr(q))));};
  }
  if(o.List)for(const child of o.Objects)decorate(child);
  return o;
 }
 const ctx={require:n=>n==='fs'?fs:n==='path'?path:n==='crypto'?crypto:null,
  process:{platform:'win32',env:{LOCALAPPDATA:'C:\\Lab'}},currentFileData:native,productPlanner:{equivalent},
  apiVersion:{GetRealScriptApiVersion:()=>9},geometry3d:{VectorMake:vec},
  objectTypeChecker:{ObjectIsPanel:o=>o.kind==='panel',ObjectIsBlock:o=>o.kind==='block',
   ObjectIsLimits:o=>o.kind==='frame',ObjectIsFastener:o=>o.kind==='fastener',ObjectIsFurnAsm:o=>o.kind==='hinge',ObjectIsExtrusionBody:()=>false},
  elasticTransformation:{ObjectIsElasticBlock:()=>false},
  objects3d:{PanelOrientation:{front:1},
   DeleteObject(o){events.push('delete:'+o.UID);o.Owner.Objects.splice(o.Owner.Objects.indexOf(o),1);},
   NewBlock:(n,parent)=>{const o=attach(parent,list('block',n,nextUid++,parent));return extensionMode?decorate(o):o;},
   NewPanel(w,h,_orientation,parent){events.push('panel');const o=makePanel(w,h,active.t,parent);return extensionMode?decorate(o):o;},
   CloneObject(o,parent){events.push('clone');const copy=makeDowel(dowelSnapshot(o),parent);if(fault==='clone-hole')copy.Holes.Items[0].Depth+=1;if(fault==='mount-changes-designation')parent.Objects[0].Designation='UNEXPECTED';if(extensionMode&&extensionFault==='clone-hole')copy.Holes.Items[0].Depth+=1;return extensionMode?decorate(copy):copy;}},
  materialData:{SetupActiveMaterial(name,t){active={name,t};},
   CreateButtMaterialData(Material,Thickness,Width,_a,Sign,Overhung,ClipPanel,Allowance){return {Material,Thickness,Width,Sign,Overhung,ClipPanel,Allowance};}},
  panelOperations:{AddButt(o,ElemIndex,b){o.Butts.Butts.push({...b,ElemIndex,CutIndex:-1});}},
  objectData:{GetObjectAdditionalMaterials:()=>[],GetObjectUserProperties:o=>o.properties,AddObjectUserProperties(o,m){for(const [k,v] of m)o.properties.set(k,v);}},
  fastenerOperations:{
   CreateFurnitureInfo(filename){return {FileName:fault==='catalog-mismatch'?'wrong.fr3d':filename,FindDatumMode:()=>2};},
   MountFurniture(info,args){
    assert.equal(args.furnOwner,native.model);events.push('hinge-mount');
    assert.equal(args.panel1.kind,'panel');assert.equal(args.panel2.kind,'panel');
    const side=args.panel1.Name==='side-left'?'left':'right',o=makeHinge(args.furnOwner,arr(args.position),side);
    if(fault==='hinge-bore')o.Objects.find(o=>o.kind==='fastener').Holes.Items[0].Depth+=1;
    if(fault==='hinge-identity')o.Objects[0].Name='Wrong hinge';
    if(fault==='hinge-mutates-dowel')args.panel1.Owner.Objects.find(o=>o.kind==='fastener').Holes.Items[0].Depth+=1;
    return o;
   },
   NewHoleDrilling(){
   const bodies=[],fasteners=[];
   let rays,drilled=false;
   return {AddBody:o=>bodies.push(o),AddFastener:o=>fasteners.push(o),DrillHoles(){
    events.push('drill');
    // All bodies in this calculation intersect the same transformed rays.
    rays=[];
    for(const f of fasteners)for(const h of f.Holes.Items){
     const start=arr(f.ToGlobal(h.Position)),tip=arr(f.ToGlobal(translate(h.Position,h.Direction))),
      d=tip.map((x,i)=>x-start[i]),axis=d.findIndex(x=>Math.abs(x)>0.9);
     rays.push({f,h,start,d,axis});
    }
    drilled=true;
   },
    Bodies:{FindBodyInfo(o){
     assert.equal(drilled,true);assert.ok(bodies.includes(o));
     if(!joined)return {Holes:{Count:fault==='unexpected-hole'?1:0}};
     const holes=[],min=arr(o.GabMin),max=arr(o.GabMax);
     // Independent line/box intersection from the cloned object's actual
     // pose and local hole definitions; not the recipe's expected bore list.
     for(const {f,h,start,d,axis} of rays){
      if(axis<0||start.some((x,i)=>i!==axis&&(x<min[i]-0.001||x>max[i]+0.001)))continue;
      const t=[(min[axis]-start[axis])/d[axis],(max[axis]-start[axis])/d[axis]].sort((a,b)=>a-b);
      const entry=Math.max(0,t[0]),end=Math.min(h.Depth,t[1]);
      if(end-entry<=0.001)continue;
      holes.push({Position:vec(...start.map((x,i)=>x+d[i]*entry)),Direction:vec(...d),Diameter:h.Diameter,Depth:end-entry,
       DrillMode:h.DrillMode,Fastener:f,Body:fault==='wrong-body'?bodies.find(b=>b!==o):o});
     }
     if(fault==='missing-bore'&&holes.length)holes.pop();
     return {Holes:{Count:holes.length,Items:holes}};
    }}};
  }},
  arrangePositions:api,historyOperations:{RegisterObjectChanging(){},CommitCurrentChanges(){events.push('commit');if(fault==='commit')throw Error('commit failure');}},
  modelIOOperations:{LoadFileIntoCurrentModel(f,staging){assert.equal(f,extensionMode?extensionDowel:donorPath);events.push('import-donor');donor(staging);if(extensionMode)decorate(staging);if(fault==='import-mesh'||extensionMode&&extensionFault==='import-mesh')staging.Objects[0].Objects[0].TriCount=()=>1;return true;},
   SaveModelToFile(f){events.push('save');if(fault==='save'||extensionMode&&extensionFault==='save')throw Error('save failure');put(f,'BZ85'+JSON.stringify(extensionMode?{roots:native.model.Objects.map(snapshot)}:snapshot()));},
   LoadModelFromFile(f){events.push('load:'+p.basename(f));if(!files.has(f)||fault==='candidate-load'&&f===candidate)return false;
    if(extensionMode){
     if(f===extensionCandidate&&extensionFault==='candidate-load')return false;
     native.filename=f;
     if(f===extensionDowel)native.model=donor(list('model','model',0,null));
     else{
      const data=JSON.parse(files.get(f).toString().slice(4));
      native.model=list('model','model',0,null);
      for(const row of data.roots??[data]){
       const block=reopen(row).Objects[0];block.Owner=native.model;native.model.Objects.push(block);
      }
     }
     decorate(native.model);
     if(f===extensionCandidate&&extensionFault==='reopen-geometry')native.model.Objects[1].Objects[0].Position.x+=1;
     return true;
    }
    native.filename=f;native.model=f===filename?fixture():f===donorPath?donor(list('model','model',0,null)):reopen(JSON.parse(files.get(f).toString().slice(4)));
    if(fault==='donor-geometry'&&f===donorPath)native.model.Objects[0].Objects[0].Position.x+=1;
    if(fault==='published-corrupt'&&f===output)native.model.Objects[0].Objects[0].Position.x+=1;
    if(joined&&fault==='reopen-changes-designation'&&f===output)native.model.Objects[0].Objects[0].Designation='UNEXPECTED';
    if(hinged&&fault==='hinge-reopen'&&f===output)native.model.Objects[0].Objects.find(o=>o.kind==='hinge').Objects[2].Position.x+=1;
    return true;}}
 };
 vm.createContext(ctx);
 vm.runInContext("globalThis[Symbol.for('bazis-mcp.bridge')]=Symbol.for('bazis-mcp.product-worker')",ctx);
 (cabinetScript??=cabinetRuntime()).runInContext(ctx);
 if(joined)(joinedScript??=joinedRuntime()).runInContext(ctx);
 function runExtension(rear,inspection,extensionError=''){
  assert.equal(joined,true);assert.ok(files.has(output));
  extensionMode=true;extensionFault=extensionError;extensionDir=p.join(lab,'extension-probe-'+'e'.repeat(32));
  extensionBase=p.join(extensionDir,'base.b3d');extensionDowel=p.join(extensionDir,'dowel.b3d');extensionCandidate=p.join(extensionDir,'candidate.b3d');
  put(extensionBase,files.get(output));put(extensionDowel,donorData);
  ctx.modelIOOperations.LoadModelFromFile(extensionBase);
  vm.runInContext("delete globalThis[Symbol.for('bazis-mcp.bridge')]",ctx);
  (extensionScript??=new vm.Script(bridge('project-composition')+'\n'+bridge('section-extension'))).runInContext(ctx);
  ctx.runNativeSectionExtension({directory:extensionDir,base:{path:extensionBase,file:hash(extensionBase)},
   dowel:{path:extensionDowel,file:hash(extensionDowel)},expiresAt:Date.now()+60000,
   recipe:{plan:recipe.plan,layout:recipe.layout,inspection,frontRecipe:recipe.frontRecipe??null,baseBores:recipe.jointRecipe.bores,rear,transfer:null,asset:null}});
  const report=JSON.parse(files.get(p.join(extensionDir,'report.json')).toString());
  return {report,base:extensionBase,candidate:extensionCandidate};
 }
 return {files,reports,events,output,candidate,native,filename,recipe,runExtension,run:()=>ctx.runCleanSectionedCabinet({...recipe,...(joined?{calibration}:{}),filename,output,expiresAt:Date.now()+60000},io)};
}
