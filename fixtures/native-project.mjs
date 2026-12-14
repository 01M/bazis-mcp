// Stateful test double for the documented operations used by native composition.
// It models ownership, translations, drilling, serialization and reload independently
// of the implementation. It is not a native BAZIS runtime or mesh simulator.
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {equivalent,projectBaseIndex} from '../scripts/reference-plan.mjs';
const p=path.win32,vec=(x,y,z)=>({x,y,z}),arr=v=>[v.x,v.y,v.z],add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]);
export function nativeProjectFixture(source,fault='',families=['hinged','movento'],fine=false){
  const lab='C:\\Lab\\BazisMcpLab',dir=p.join(lab,'project-'+'a'.repeat(32)),base=p.join(dir,'model.b3d'),
    output=p.join(dir,'export','result.b3d'),candidate=p.join(dir,'candidate.b3d');
  const files=new Map(),folders=new Set([lab,dir]),events=[],reports=new Map();
  let uid=0,committed=false,importedOnce=false,numbered=false,recovered=false,drills=0;
  const originalAccuracy=0.02711263857781887,verificationAccuracy=0.00903754619260629;
  let accuracy=originalAccuracy,restoreFailed=false;
  const DS={get ModelAccuracy(){return accuracy;},set ModelAccuracy(a){
    events.push('accuracy:'+a);
    if(fault==='accuracy-write'&&a===verificationAccuracy)return;
    if(fault==='accuracy-restore'&&a===originalAccuracy&&!restoreFailed){restoreFailed=true;return;}
    accuracy=a;
  }};
  const contour={Count:4,Objects:[[[0,0],[100,0]],[[100,0],[100,100]],[[100,100],[0,100]],[[0,100],[0,0]]].map(([a,b])=>({
    IsLine:()=>true,AsLine:()=>({Pos1:{x:a[0],y:a[1]},Pos2:{x:b[0],y:b[1]}})}))};
  const bounds=o=>{
    if(o.List&&o.Count){const b=o.Objects.map(bounds);return {min:[0,1,2].map(i=>Math.min(...b.map(x=>x.min[i]))),max:[0,1,2].map(i=>Math.max(...b.map(x=>x.max[i])))};}
    const min=globalPos(o);return {min,max:add(min,o.size)};
  };
  const globalPos=o=>o.Owner?add(globalPos(o.Owner),o.pos):o.pos;
  function object(data,owner){
    const o={UID:++uid,kind:data.kind,Name:data.name,List:!!data.children,Objects:[],pos:data.pos.slice(),size:data.size.slice(),
      IsAssemblyUnit:false,UseInDocs:true,UseInCutting:true,UseInCNC:true,UseInEstimate:true,DatumMode:0,Designation:data.name,ArtPos:data.art??'1',
      MakeAssemblyDrawing:false,MakeExplodedView:false,MaterialName:'MDF',Thickness:16,TextureOrientation:0,FrontFace:0,Bent:false,
      Contour:contour,Butts:{Count:0,Butts:[]},Plastics:{Count:0,Plastics:[]},Cuts:{Count:0,Cuts:[]},Holes:{Count:0,Items:[]},
      ToGlobal(q){return vec(...add(globalPos(this),arr(q)));},ToObject(q){return vec(...sub(arr(q),globalPos(this)));},NToObject(q){return q;},
      ReTransform(old,next){this.pos=add(this.pos,sub(globalPos(old),globalPos(next)));events.push('transfer');}};
    if(data.kind==='fastener'){
      o.mesh=(data.mesh??[[0,0,0],[2,0,0],[0,2,0]]).map(v=>v.slice());
      o.TriListsCount=1;o.TriCount=()=>1;
      o.TriLists=[{Count:1,Material:{MaterialName:'Metal',DiffuseColor:0,Path:''},
        get Triangles(){
          // Model the observed setting-dependent fingerprint, not actual tessellation.
          let top=o;while(top.Owner)top=top.Owner;
          const coarse=fine&&importedOnce&&accuracy===originalAccuracy&&o.Name==='MOVENTO fitting'&&top.Count===2;
          return [{Vertex1:vec(...o.mesh[0]),Vertex2:vec(...(coarse?[1,0,0]:o.mesh[1])),Vertex3:vec(...o.mesh[2])}];
        }}];
    }
    let parent=owner??null;
    Object.defineProperties(o,{Count:{get:()=>o.Objects.length},Owner:{get:()=>parent,set(next){if(parent)parent.Objects.splice(parent.Objects.indexOf(o),1);parent=next;if(next)next.Objects.push(o);}},
      Position:{get:()=>vec(...o.pos),set(v){o.pos=arr(v);}},GabMin:{get:()=>vec(...bounds(o).min)},GabMax:{get:()=>vec(...bounds(o).max)},
      GSize:{get:()=>vec(...sub(bounds(o).max,bounds(o).min))}});
    if(owner)owner.Objects.push(o);
    for(const c of data.children??[])object(c,o);
    return o;
  }
  const root=children=>Object.assign(object({kind:'model',name:'Model',pos:[0,0,0],size:[0,0,0],children},null),{DS});
  const component=name=>[{kind:'block',name,pos:[0,0,0],size:[0,0,0],children:[
    {kind:'panel',name:name+' panel',pos:[0,0,0],size:[100,100,16]},
    {kind:'fastener',name:name+' fitting',pos:[10,10,0],size:[2,2,2]}]}];
  const snapshot=o=>({kind:o.kind,name:o.Name,pos:o.pos,size:o.size,art:o.ArtPos,...(o.mesh?{mesh:o.mesh}:{}),...(o.List?{children:o.Objects.map(snapshot)}:{})});
  const data=children=>Buffer.from(JSON.stringify(children));
  const digest=b=>({bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex')});
  const baseIndex=projectBaseIndex(families.map(family=>({family})));
  const label=family=>family==='movento'?'MOVENTO':'Hinged';
  const sources=families.map((family,i)=>{
    const copy=i===baseIndex?base:p.join(dir,'component-'+i+'.b3d');
    files.set(copy,data(component(label(family))));
    return {family,id:'section-'+(i+1),copy,file:digest(files.get(copy)),panels:1,calculatedHoles:1,roots:1,sourceEvidence:{panelSize:[100,100,16]}};
  });
  const native={filename:base,model:root(component(label(families[baseIndex])))};
  function bytes(f,e){const b=files.get(f);assert.ok(b,'missing '+f);assert.deepEqual(digest(b),JSON.parse(JSON.stringify(e)));return b;}
  const fs={existsSync:f=>files.has(f)||folders.has(f),writeFileSync(f,b,opts){assert.equal(opts?.flag,'wx');assert.ok(!files.has(f),'overwrite '+f);files.set(f,Buffer.from(b));},
    readFileSync:f=>{assert.ok(files.has(f),'missing '+f);return files.get(f);},statSync:f=>({size:files.get(f).length}),
    mkdirSync:f=>{assert.ok(!folders.has(f));folders.add(f);},linkSync(a,b){assert.ok(!files.has(b));files.set(b,files.get(a));events.push('publish');},
    unlinkSync:f=>{assert.ok(files.delete(f));}};
  const io={canonical:()=>{},bytes,verifyInput:()=>sources.forEach(s=>bytes(s.copy,s.file)),
    write(f,v){
      if(fault==='report'&&p.basename(f)==='reopen-result.json')throw Error('report write failed');
      assert.ok(!reports.has(p.basename(f)));reports.set(p.basename(f),JSON.parse(JSON.stringify(v)));
    }};
  const descendants=o=>[o,...o.Objects.flatMap(descendants)];
  function corrupt(model){const panel=descendants(model).find(x=>x.kind==='panel');panel.size[0]+=5;}
  const checker={ObjectIsPanel:o=>o.kind==='panel',ObjectIsFastener:o=>o.kind==='fastener',ObjectIsFurnAsm:()=>false,ObjectIsLimits:()=>false,
    ObjectIsBlock:o=>o.kind==='block',ObjectIsExtrusionBody:()=>false};
  const ctx={require:n=>n==='fs'?fs:n==='path'?path:n==='crypto'?crypto:null,process:{platform:'win32',env:{LOCALAPPDATA:'C:\\Lab'}},
    productPlanner:{equivalent,projectBaseIndex,verifyCompositionSource(snapshot,source){
      // Generic lifecycle double, not a family recipe. Verify the independently
      // specified source size before accepting the source baseline.
      assert.deepEqual(JSON.parse(JSON.stringify(snapshot.rows.find(r=>r.kind==='panel').size)),source.sourceEvidence.panelSize,'source oracle');
      return true;
    }},apiVersion:{GetRealScriptApiVersion:()=>9},currentFileData:native,
    geometry3d:{VectorMake:vec},objectTypeChecker:checker,objectData:{GetObjectAdditionalMaterials:()=>[],GetObjectUserProperties:()=>new Map()},
    elasticTransformation:{ObjectIsElasticBlock:()=>false},arrangePositions:{},
    nativeMoventoArrange(_api,model,mode){events.push('arrange:'+mode);if(mode==='allObjects'){numbered=true;for(const o of descendants(model))if(o.kind==='panel')o.ArtPos='P'+o.Name;}
      if(fault==='numbering'&&mode==='allObjects')throw Error('numbering failed');},
    objects3d:{NewBlock(name,owner){return object({kind:'block',name,pos:[0,0,0],size:[0,0,0],children:[]},owner);}},
    historyOperations:{RegisterObjectChanging(){},CommitCurrentChanges(){events.push('commit');committed=true;if(fault==='commit-corrupt')corrupt(native.model);}},
    fastenerOperations:{NewHoleDrilling(){const panels=[],fittings=[],found=new Map();return {
      AddBody:o=>panels.push(o),AddFastener:o=>fittings.push(o),
      DrillHoles(){drills++;events.push('drill');for(const o of panels){const b=bounds(o),holes=[];
        for(const f of fittings){const pos=globalPos(f);if(pos.every((x,i)=>x>=b.min[i]&&x<=b.max[i]))
          holes.push({Body:o,Fastener:f,Position:vec(...pos),Direction:vec(0,0,1),Diameter:5,Depth:10,DrillMode:2});}
        found.set(o,{Holes:{Count:holes.length,Items:holes}});}},
      Bodies:{FindBodyInfo:o=>found.get(o)}};}},
    modelIOOperations:{LoadModelFromFile(f){events.push('load:'+p.basename(f));if(f===candidate&&fault==='candidate-load')return false;
      if(f===output&&fault==='published-load')return false;
      native.filename=f;native.model=root(JSON.parse(files.get(f).toString()));
      if(f.endsWith('recovery.b3d'))recovered=true;
      if((f===candidate&&fault==='candidate-corrupt')||(f===base&&fault==='source-corrupt'&&!importedOnce))corrupt(native.model);
      if(f===candidate&&fault==='mesh-corrupt')descendants(native.model).find(o=>o.kind==='fastener').mesh[1][0]=1;
      return true;},
      LoadFileIntoCurrentModel(f,owner){events.push('import:'+p.basename(f));importedOnce=true;if(fault==='import')return false;
        for(const d of JSON.parse(files.get(f).toString()))object(d,owner);
        if(fault==='import-corrupt')corrupt(owner);
        if(fault==='fine-mesh-corrupt')descendants(owner).find(o=>o.Name==='MOVENTO fitting').mesh[1][0]=3;
      if(fault==='existing-corrupt')corrupt(owner.Objects.find(o=>o.Name==='Project section '+sources[baseIndex].id));return true;},
      SaveModelToFile(f){events.push('save:'+p.basename(f));if(fault==='save')throw Error('save failed');fs.writeFileSync(f,data(native.model.Objects.map(snapshot)),{flag:'wx'});}}
  };
  ctx[Symbol.for('bazis-mcp.bridge')]=Symbol.for('bazis-mcp.product-worker');
  const core=readFileSync(new URL('../bridge/build-reference-movento.js',import.meta.url),'utf8');
  const arranger=ctx.nativeMoventoArrange;
  vm.runInNewContext(core.slice(0,core.lastIndexOf('(() => {')),ctx);
  ctx.nativeMoventoArrange=arranger;
  vm.runInNewContext(source,ctx);
  const grant={filename:base,output,sources,baseIndex,plan:{projectId:'layout-'+'b'.repeat(32),gapMm:20,
    components:sources.map(s=>({id:s.id,family:s.family,componentId:s.file.sha256})),panels:sources.length,calculatedHoles:sources.length,
    ...(fine?{qualityPolicy:'calibrated-fine-v1'}:{})},expiresAt:Date.now()+60000};
  return {run:()=>ctx.runNativeComposition(grant,io),files,reports,events,output,candidate,native,sources,io,
    facts:()=>({committed,importedOnce,numbered,recovered,drills})};
}
