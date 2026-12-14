/* Build a real reference-derived drawer module in an authorized private fixture.
 * Uses vendor parametric sections; no inferred machining holes or fake hardware.
 */
(() => {
  'use strict';
  const grant=null; // BAZIS_MOVENTO_GRANT
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
  const near=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<0.001;
  const equal=(a,b)=>a.length===b.length&&a.every((n,i)=>near(n,b[i]));
  const v=p=>[p.x,p.y,p.z],vec=p=>geometry3d.VectorMake(...p);
  const fixtureHash='fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b';
  function canonical(f){
    check(path.isAbsolute(f)&&same(path.resolve(f),f),'Noncanonical path.');
    for(let p=f;;p=path.dirname(p)){
      check(!fs.lstatSync(p).isSymbolicLink(),'Link in path.');
      if(path.dirname(p)===p)break;
    }
    check(same(fs.realpathSync(f),f),'Noncanonical path.');
  }
  function digest(f){
    canonical(f);
    const st=fs.statSync(f);
    check(st.isFile()&&st.nlink===1&&st.size>4&&st.size<=64*1024*1024,'Invalid local file.');
    const data=fs.readFileSync(f);check(data.length===st.size,'File changed.');
    return {bytes:st.size,sha256:crypto.createHash('sha256').update(data).digest('hex')};
  }
  check(grant&&process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9,'Prepare module first.');
  const dir=path.dirname(grant.filename),lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');
  const verifying=grant.mode==='verify';
  const resultPath=path.join(dir,'export','result.b3d');
  const plan=grant.plan;
  function verifyDisk(){
    check(!globalThis[Symbol.for('bazis-mcp.bridge')]&&
      same(path.dirname(dir),lab)&&/^movento-[a-f0-9]{32}$/i.test(path.basename(dir))&&
      path.basename(grant.filename)==='model.b3d'&&
      same(currentFileData.filename,verifying?resultPath:grant.filename),'Wrong laboratory document.');
    check(digest(grant.filename).sha256===fixtureHash,'Original fixture changed.');
  }
  verifyDisk();
  check(plan?.purpose==='reference-derived-movento-module-draft'&&plan.walls.length===7&&
    grant.catalog?.length===2,'Invalid module recipe.');
  const report=(name,data)=>fs.writeFileSync(path.join(dir,name),JSON.stringify(data,null,2),{flag:'wx'});
  const model=currentFileData.model;
  const tree=owner=>{
    const out=[];
    function walk(o,parent){
      for(let j=0;j<o.Count;j++){
        const c=o.Objects[j],uid=String(c.UID);
        check(out.length<1000&&!out.some(e=>e.uid===uid),'Unexpected native tree.');
        out.push({object:c,uid,parent,name:c.Name,kind:objectTypeChecker.ObjectIsPanel(c)?'panel':
          objectTypeChecker.ObjectIsFastener(c)?'fastener':objectTypeChecker.ObjectIsLimits(c)?'frame':'other'});
        if(c.List)walk(c,uid);
      }
    }
    walk(owner,null);return out;
  };
  const rect=o=>Array.from({length:o.Contour.Count},(_,i)=>{
    const e=o.Contour.Objects[i];check(e.IsLine(),'Nonrectangular wall.');
    const l=e.AsLine();return [[l.Pos1.x,l.Pos1.y],[l.Pos2.x,l.Pos2.y]];
  });
  const undirected=(a,b,c,d)=>(equal(a,c)&&equal(b,d))||(equal(a,d)&&equal(b,c));
  function wallEvidence(o,p){
    const c=rect(o),bounds={min:v(o.GabMin),max:v(o.GabMax)};
    check(o.Name===p.name&&o.MaterialName===p.material&&near(o.Thickness,p.thickness)&&
      equal(v(o.Position),p.position)&&equal(bounds.min,p.expectedBounds.min)&&equal(bounds.max,p.expectedBounds.max)&&
      equal(v(o.GSize),p.expectedSize)&&o.Cuts.Count===0&&o.Butts.Count===p.bands.length&&
      o.Plastics.Count===p.plastics.length&&o.TextureOrientation===p.textureOrientation&&o.FrontFace===p.frontFace,
      'Wall geometry or finish differs: '+p.name);
    for(const b of p.bands){
      const idx=c.findIndex(([a,d])=>undirected(a,d,b.start,b.end));
      const matches=Array.from({length:o.Butts.Count},(_,i)=>o.Butts.Butts[i]).filter(x=>x.ElemIndex===idx&&
        x.Material===b.Material&&near(x.Thickness,b.Thickness)&&near(x.Width,b.Width)&&x.ClipPanel===b.ClipPanel&&
        near(x.Overhung,b.Overhung)&&near(x.Allowance,b.Allowance)&&x.Sign===b.Sign);
      check(idx>=0&&matches.length===1,'Wall band differs: '+p.name);
    }
    for(const f of p.plastics){
      const matches=Array.from({length:o.Plastics.Count},(_,i)=>o.Plastics.Plastics[i]).filter(x=>
        x.Material===f.Material&&near(x.Thickness,f.Thickness)&&x.Side===f.Side&&x.TextureOrientation===f.TextureOrientation);
      check(matches.length===1,'Wall veneer differs: '+p.name);
    }
    return {id:p.id,name:o.Name,bounds,size:v(o.GSize),material:o.MaterialName,thickness:o.Thickness,
      bands:o.Butts.Count,veneers:o.Plastics.Count};
  }
  function makeWall(p,owner){
    materialData.SetupActiveMaterial(p.material,p.thickness,0);
    const o=objects3d.NewPanel(p.width,p.height,objects3d.PanelOrientation.front,owner);
    o.Name=p.name;o.Designation='DRAFT.WALL.'+p.id;
    o.Orient(vec(p.localZ),vec(p.localY));o.Position=vec(p.position);
    o.TextureOrientation=p.textureOrientation;o.FrontFace=p.frontFace;o.Build();
    for(const b of p.bands){
      const idx=rect(o).findIndex(([a,d])=>undirected(a,d,b.start,b.end));
      check(idx>=0,'Wall edge missing: '+p.name);
      const data=materialData.CreateButtMaterialData(b.Material,b.Thickness,b.Width,true,b.Sign,
        b.Overhung,b.ClipPanel,b.Allowance);
      panelOperations.AddButt(o,idx,data);o.Build();
    }
    for(const f of p.plastics){
      check([0,1].includes(f.Side),'Unsupported veneer side.');
      const data=materialData.CreateMaterialData(f.Material,f.Thickness,f.MaterialWidth);
      const pl=panelOperations.AddPlastic(o,f.Side===1,data);
      check(pl,'Native veneer failed.');
      pl.TextureOrientation=f.TextureOrientation;
      o.Build();
    }
    wallEvidence(o,p);return o;
  }
  function catalogInfo(i){
    const c=grant.catalog[i],d=digest(c.filename);
    check(d.bytes===c.bytes&&d.sha256===c.sha256,'Catalog file changed.');
    const info=fastenerOperations.CreateFurnitureInfo(c.filename);
    check(info&&same(info.FileName,c.filename)&&info.FindDatumMode()===fastenerOperations.datumMode.box,
      'Expected parametric catalog section.');
    return info;
  }
  function mount(i,p){
    const info=catalogInfo(i);
    const mounted=fastenerOperations.MountFurniture(info,{boxSize:vec(p.boxSize),furnOwner:model});
    check(mounted&&mounted.List,'Section did not mount.');
    mounted.Position=vec(p.position);
    return mounted;
  }
  function drilling(entries,walls,runner){
    const rids=new Set(tree(runner).filter(e=>e.kind==='fastener').map(e=>e.uid));
    const calc=fastenerOperations.NewHoleDrilling();
    entries.filter(e=>e.kind==='panel').forEach(e=>calc.AddBody(e.object));
    entries.filter(e=>e.kind==='fastener').forEach(e=>calc.AddFastener(e.object));
    calc.DrillHoles();
    const out=[];
    for(const e of entries.filter(e=>e.kind==='panel')){
      const info=calc.Bodies.FindBodyInfo(e.object);
      if(!info)continue;
      for(let j=0;j<info.Holes.Count;j++){
        const h=info.Holes.Items[j];
        check(String(h.Body.UID)===e.uid,'Drilled body mismatch.');
        if(!rids.has(String(h.Fastener.UID)))continue;
        out.push({panelId:walls.find(w=>w.uid===e.uid)?.id??null,
          panelName:e.name,position:v(h.Position),direction:v(h.Direction),
          diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode});
      }
    }
    return out;
  }
  function inspect(){
    const entries=tree(model),roots=entries.filter(e=>e.parent===null);
    const named=n=>{const a=roots.filter(e=>e.name===n);check(a.length===1,'Missing or duplicate '+n);return a[0];};
    const carcass=named('MOVENTO reference carcass'),drawer=named(plan.drawer.name),runner=named(plan.runner.name);
    const walls=plan.walls.map(p=>{
      const matches=entries.filter(e=>e.parent===carcass.uid&&e.object.Designation==='DRAFT.WALL.'+p.id&&e.kind==='panel');
      check(matches.length===1,'Missing wall '+p.id);
      return {...wallEvidence(matches[0].object,p),uid:matches[0].uid};
    });
    function section(e,p){
      check(equal(v(e.object.Position),p.position),'Section position changed.');
      const items=tree(e.object),frames=items.filter(x=>x.parent===null&&x.kind==='frame');
      check(frames.length===1&&equal(v(frames[0].object.GSize),p.expectedFrameSize),'Section frame size mismatch.');
      return items;
    }
    const ds=section(drawer,plan.drawer),rs=section(runner,plan.runner);
    check(rs.some(e=>e.name.includes('760H'+plan.nominalLengthMm+'0S'))&&
      rs.some(e=>e.name.includes('T51.7601')),'Runner article or locks missing.');
    const drawerPanels=ds.filter(e=>e.kind==='panel').map(e=>({name:e.name,material:e.object.MaterialName,
      thickness:e.object.Thickness,size:v(e.object.GSize),bounds:{min:v(e.object.GabMin),max:v(e.object.GabMax)},
      bands:e.object.Butts.Count,veneers:e.object.Plastics.Count}));
    check(drawerPanels.length>=5,'Drawer section did not produce a box.');
    const actualHoles=drilling(entries,walls,runner.object);
    const matches=(a,b)=>a.panelId===b.panelId&&a.drillMode===b.drillMode&&near(a.diameterMm,b.diameterMm)&&
      near(a.depthMm,b.depthMm)&&equal(a.position,b.position)&&equal(a.direction,b.direction);
    const wallHoles=actualHoles.filter(h=>h.panelId!==null);
    const runnerHolesMatched=wallHoles.length===plan.expectedRunnerHoles.length&&
      wallHoles.every(a=>plan.expectedRunnerHoles.filter(b=>matches(a,b)).length===1)&&
      plan.expectedRunnerHoles.every(b=>wallHoles.filter(a=>matches(a,b)).length===1);
    check(runnerHolesMatched,'Runner drilling differs from reference carcass.');
    const unknown=actualHoles.filter(h=>h.panelId===null&&!drawerPanels.some(p=>p.name===h.panelName));
    check(unknown.length===0,'Runner drilled unrelated body.');
    return {objects:entries.length,walls:walls.map(({uid,...w})=>w),drawerPanels,
      runnerArticles:rs.filter(e=>e.name.includes('\r')).map(e=>e.name).sort(),
      runnerHoles:actualHoles.map(({...h})=>h).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))),
      runnerHolesMatched:true,referenceDrawerParts:plan.referenceDrawerParts,engineeringApproved:false,
      manufacturingBlankSizesVerified:false,exclusions:plan.exclusions};
  }
  function comparable(a,b){
    if(typeof a==='number'||typeof b==='number')return typeof a==='number'&&typeof b==='number'&&near(a,b);
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&comparable(a[k],b[k]));
  }
  if(verifying){
    try{
      const manifest=JSON.parse(fs.readFileSync(path.join(dir,'build-result.json'),'utf8'));
      check(manifest.status==='saved-draft'&&comparable(manifest.file,digest(resultPath)),'Output changed.');
      const actual=inspect();
      check(comparable(manifest.inspection,actual),'Reopened module differs.');
      verifyDisk();check(comparable(manifest.file,digest(resultPath)),'Readback changed output.');
      report('reopen-result.json',{status:'reopened-draft',file:manifest.file,inspection:actual});
      console.log('[MOVENTO REOPEN VERIFIED]');
    }catch(error){report('reopen-failure.json',{message:String(error.message)});console.error(error.message);}
    return;
  }
  check(grant.mode==='build'&&grant.authorizeSave===true&&grant.expiresAt>Date.now()&&grant.expiresAt<=Date.now()+900000,
    'Wrong or expired authorization.');
  function run(){
    let started=false,committing=false,saving=false;
    const stage=[];
    try{
      verifyDisk();
      check(!fs.existsSync(path.join(dir,'attempted'))&&!fs.existsSync(path.join(dir,'export')),'Already attempted.');
      check(Date.now()<grant.expiresAt,'Authorization expired.');
      const before=tree(model);
      check(before.length===3&&before.some(e=>e.uid==='107'&&e.kind==='panel')&&
        before.some(e=>e.uid==='106'&&e.name==='BAZIS Lab')&&before.some(e=>e.uid==='105'&&e.kind==='frame'),
        'Wrong original fixture tree.');
      catalogInfo(0);catalogInfo(1);
      fs.writeFileSync(path.join(dir,'attempted'),'1',{flag:'wx'});started=true;
      const carcass=objects3d.NewBlock('MOVENTO reference carcass',model);
      carcass.Position=vec([0,0,0]);
      for(const p of plan.walls){makeWall(p,carcass);stage.push('wall:'+p.id);}
      const drawer=mount(0,plan.drawer);
      stage.push({drawer:drawer.Name,position:v(drawer.Position),size:v(drawer.GSize)});
      const runner=mount(1,plan.runner);
      stage.push({runner:runner.Name,position:v(runner.Position),size:v(runner.GSize)});
      const inspection=inspect();
      verifyDisk();committing=true;
      historyOperations.CommitCurrentChanges('Reference-derived MOVENTO module draft');
      check(comparable(inspection,inspect()),'Commit changed module.');
      verifyDisk();check(Date.now()<grant.expiresAt,'Save authorization expired.');
      fs.writeFileSync(path.join(dir,'save-attempted'),'1',{flag:'wx'});saving=true;
      const folder=path.dirname(resultPath);fs.mkdirSync(folder);canonical(folder);
      const pending=path.join(folder,'pending.b3d');
      modelIOOperations.SaveModelToFile(pending);
      const file=digest(pending);check(file.sha256!==fixtureHash,'Output equals source.');
      verifyDisk();check(comparable(inspection,inspect()),'Save changed module.');
      fs.linkSync(pending,resultPath);fs.unlinkSync(pending);
      check(comparable(file,digest(resultPath)),'Publication mismatch.');
      report('build-result.json',{status:'saved-draft',file,inspection});
      console.log('[MOVENTO DRAFT SAVED]',resultPath);
    }catch(error){
      let rollback=null;
      if(started&&!committing){try{historyOperations.RevertCurrentChanges();rollback=tree(model).length===3;}catch{rollback=false;}}
      report('build-failure.json',{status:saving?'save-outcome-unknown':committing?'commit-outcome-unknown':'failed',
        message:String(error.message),stage,rollbackTree:rollback,retryAllowed:false});
      console.error('[MOVENTO ERROR]',error.message);
    }
  }
  execution.ContinueExecution();
  setTimeout(()=>{try{run();}finally{execution.CancelExecution();}},50);
})();
