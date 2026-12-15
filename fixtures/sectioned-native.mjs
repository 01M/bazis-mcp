import assert from 'node:assert/strict';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {equivalent} from '../scripts/reference-plan.mjs';
const p=path.win32,vec=(x,y,z)=>({x,y,z}),arr=v=>[v.x,v.y,v.z],add=(a,b)=>a.map((x,i)=>x+b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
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
 const joined=recipe.plan.schemaVersion===4,donorPath=p.join(dir,'calibration.b3d'),donorData=Buffer.from('BZ85 synthetic accepted dowel calibration');
 let nextUid=200,active={name:'МДФ тестовый 16 мм\rLAB-MDF16',t:16};
 const material=active.name;
 const list=(kind,Name,UID,parent)=>({
  kind,Name,UID,Owner:parent,List:true,Objects:[],Position:vec(0,0,0),properties:new Map(),
  get Count(){return this.Objects.length;},ToGlobal(v){return vec(...add(arr(this.Position),arr(v)));}});
 function attach(parent,o){parent.Objects.push(o);return o;}
 function makePanel(w,h,t,parent,uid=nextUid++){
  const o={kind:'panel',Name:'',UID:uid,Owner:parent,List:false,Position:vec(0,0,0),properties:new Map(),
   Designation:'',ArtPos:'',MaterialName:active.name,Thickness:t,TextureOrientation:0,FrontFace:0,Bent:false,IsAssemblyUnit:false,
   GSize:vec(w,h,t),Cuts:{Count:0},Plastics:{Count:0},Butts:{Butts:[],get Count(){return this.Butts.length;}},
   axes:[[1,0,0],[0,1,0],[0,0,1]],
   Orient(z,y){this.axes=[cross(arr(y),arr(z)),arr(y),arr(z)];},Build(){},
   ToGlobal(v){const c=arr(v),a=arr(this.Position);return this.Owner.ToGlobal(vec(...a.map((x,i)=>x+c.reduce((s,n,j)=>s+n*this.axes[j][i],0))));},
   get GabMin(){return vec(...[0,1,2].map(i=>Math.min(...this.corners().map(c=>c[i]))));},
   get GabMax(){return vec(...[0,1,2].map(i=>Math.max(...this.corners().map(c=>c[i]))));},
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
   ToGlobal(v){const c=arr(v),a=arr(this.Position);return this.Owner.ToGlobal(vec(...a.map((x,i)=>x+c.reduce((s,n,j)=>s+n*this.axes[j][i],0))));},
   get GabMin(){return vec(...[0,1,2].map(i=>Math.min(...this.corners().map(c=>c[i]))));},
   get GabMax(){return vec(...[0,1,2].map(i=>Math.max(...this.corners().map(c=>c[i]))));},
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
 function fixture(){
  const root=list('model','model',0,null);
  attach(root,{kind:'frame',Name:'Габаритная рамка',UID:105,List:false,Owner:root});
  const block=attach(root,list('block','BAZIS Lab',106,root)),panel=makePanel(600,400,16,block,107);
  panel.Name='Тестовая панель';panel.Designation='LAB.01.001';panel.GSize=vec(600,400,16.5);
  Object.defineProperty(panel,'GabMax',{value:vec(600,400,16.5)});panel.Plastics={Count:1};
  return root;
 }
 const native={filename,model:fixture()};
 function snapshot(){
  const block=native.model.Objects[0];
  return {name:block.Name,properties:[...block.properties],panels:block.Objects.filter(o=>o.kind==='panel').map(o=>({name:o.Name,
   size:arr(o.GSize),position:arr(o.Position),axes:o.axes,properties:[...o.properties],designation:o.Designation,art:o.ArtPos,
   bands:o.Butts.Butts,material:o.MaterialName,texture:o.TextureOrientation,front:o.FrontFace})),
   dowels:block.Objects.filter(o=>o.kind==='fastener').map(dowelSnapshot)};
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
    fs.writeFileSync(f,JSON.stringify(r),{flag:'wx'});reports.set(p.basename(f),JSON.parse(JSON.stringify(r)));}};
 const api={NewArranger(){
  const parameters={options:{LoadFromSettings(){}}};
  return {parameters,errors:[],ArrangeObjects(){
    events.push(parameters.arrangeMode===1?'number':'check');
    if(parameters.arrangeMode===1){
     if(fault==='numbering')return false;
     native.model.Objects[0].Objects.forEach((o,i)=>{
      o.ArtPos=String(i+1);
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
 const ctx={require:n=>n==='fs'?fs:n==='path'?path:n==='crypto'?crypto:null,
  process:{platform:'win32',env:{LOCALAPPDATA:'C:\\Lab'}},currentFileData:native,productPlanner:{equivalent},
  apiVersion:{GetRealScriptApiVersion:()=>9},geometry3d:{VectorMake:vec},
  objectTypeChecker:{ObjectIsPanel:o=>o.kind==='panel',ObjectIsBlock:o=>o.kind==='block',
   ObjectIsLimits:o=>o.kind==='frame',ObjectIsFastener:o=>o.kind==='fastener'},
  objects3d:{PanelOrientation:{front:1},
   DeleteObject(o){events.push('delete:'+o.UID);o.Owner.Objects.splice(o.Owner.Objects.indexOf(o),1);},
   NewBlock:(n,parent)=>attach(parent,list('block',n,nextUid++,parent)),
   NewPanel(w,h,_orientation,parent){events.push('panel');return makePanel(w,h,active.t,parent);},
   CloneObject(o,parent){events.push('clone');const copy=makeDowel(dowelSnapshot(o),parent);if(fault==='clone-hole')copy.Holes.Items[0].Depth+=1;if(fault==='mount-changes-designation')parent.Objects[0].Designation='UNEXPECTED';return copy;}},
  materialData:{SetupActiveMaterial(name,t){active={name,t};},
   CreateButtMaterialData(Material,Thickness,Width,_a,Sign,Overhung,ClipPanel,Allowance){return {Material,Thickness,Width,Sign,Overhung,ClipPanel,Allowance};}},
  panelOperations:{AddButt(o,ElemIndex,b){o.Butts.Butts.push({...b,ElemIndex,CutIndex:-1});}},
  objectData:{GetObjectUserProperties:o=>o.properties,AddObjectUserProperties(o,m){for(const [k,v] of m)o.properties.set(k,v);}},
  fastenerOperations:{NewHoleDrilling(){
   let bodies=[],fasteners=[],drilled=false;
   return {AddBody:o=>bodies.push(o),AddFastener:o=>fasteners.push(o),DrillHoles(){events.push('drill');drilled=true;},
    Bodies:{FindBodyInfo(o){
     assert.equal(drilled,true);assert.ok(bodies.includes(o));
     if(!joined)return {Holes:{Count:fault==='unexpected-hole'?1:0}};
     const holes=[],min=arr(o.GabMin),max=arr(o.GabMax);
     // Independent line/box intersection from the cloned object's actual
     // pose and local hole definitions; not the recipe's expected bore list.
     for(const f of fasteners)for(const h of f.Holes.Items){
      const start=arr(f.ToGlobal(h.Position)),tip=arr(f.ToGlobal(vec(...add(arr(h.Position),arr(h.Direction))))),
       d=tip.map((x,i)=>x-start[i]),axis=d.findIndex(x=>Math.abs(x)>0.9);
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
  arrangePositions:api,historyOperations:{CommitCurrentChanges(){events.push('commit');if(fault==='commit')throw Error('commit failure');}},
  modelIOOperations:{LoadFileIntoCurrentModel(f,staging){assert.equal(f,donorPath);events.push('import-donor');donor(staging);if(fault==='import-mesh')staging.Objects[0].Objects[0].TriCount=()=>1;return true;},
   SaveModelToFile(f){events.push('save');if(fault==='save')throw Error('save failure');put(f,'BZ85'+JSON.stringify(snapshot()));},
   LoadModelFromFile(f){events.push('load:'+p.basename(f));if(!files.has(f)||fault==='candidate-load'&&f===candidate)return false;
    native.filename=f;native.model=f===filename?fixture():f===donorPath?donor(list('model','model',0,null)):reopen(JSON.parse(files.get(f).toString().slice(4)));
    if(fault==='donor-geometry'&&f===donorPath)native.model.Objects[0].Objects[0].Position.x+=1;
    if(fault==='published-corrupt'&&f===output)native.model.Objects[0].Objects[0].Position.x+=1;
    if(joined&&fault==='reopen-changes-designation'&&f===output)native.model.Objects[0].Objects[0].Designation='UNEXPECTED';
    return true;}}
 };
 vm.createContext(ctx);
 vm.runInContext("globalThis[Symbol.for('bazis-mcp.bridge')]=Symbol.for('bazis-mcp.product-worker')",ctx);
 const source=readFileSync(new URL('../bridge/build-reference-movento.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
 const core=source.slice(0,source.lastIndexOf('(() => {\n  const grant=null; // BAZIS_MOVENTO_GRANT'));
 vm.runInContext(core+'\n'+readFileSync(new URL('../bridge/cabinet-runtime.js',import.meta.url),'utf8'),ctx);
 if(joined){
  const composition=readFileSync(new URL('../bridge/project-composition.js',import.meta.url),'utf8');
  vm.runInContext(composition.slice(composition.indexOf('function compositionMeshEvidence'),composition.indexOf('function runNativeComposition'))+'\n'+
   readFileSync(new URL('../bridge/dowel-calibration-probe.js',import.meta.url),'utf8'),ctx);
 }
 return {files,reports,events,output,candidate,native,filename,recipe,run:()=>ctx.runCleanSectionedCabinet({...recipe,...(joined?{calibration}:{}),filename,output,expiresAt:Date.now()+60000},io)};
}
