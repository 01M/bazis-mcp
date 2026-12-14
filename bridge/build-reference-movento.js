/* Build a real reference-derived drawer module in an authorized private fixture.
 * Rebuilds panels, mounts vendor MOVENTO, clones genuine reference fittings.
 */
// Only the original laboratory fixture is removable. The native elastic
// frames are nested in product groups and cannot satisfy this selection.
function selectMoventoLabFixture(rows){
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const equal=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((x,i)=>Number.isFinite(x)&&Math.abs(x-b[i])<0.001);
  const roots=rows.filter(r=>r.parent===null);
  const frames=roots.filter(r=>r.kind==='frame'&&r.name==='Габаритная рамка');
  const blocks=roots.filter(r=>r.kind==='other'&&r.name==='BAZIS Lab'&&r.isBlock===true);
  check(frames.length===1&&blocks.length===1,'Missing or ambiguous original lab fixture.');
  const frame=frames[0],block=blocks[0],children=rows.filter(r=>r.parent===block.uid);
  check(children.length===1&&!rows.some(r=>r.parent===frame.uid),'Unexpected lab fixture hierarchy.');
  const p=children[0];
  check(p.kind==='panel'&&p.name==='Тестовая панель'&&p.designation==='LAB.01.001'&&
    p.material==='МДФ тестовый 16 мм\rLAB-MDF16'&&p.thickness===16&&p.bands===0&&p.cuts===0&&p.veneers===1&&
    p.contour?.length===4&&equal(p.size,[600,400,16.5])&&equal(p.bounds?.min,[0,0,0])&&
    equal(p.bounds?.max,[600,400,16.5])&&!rows.some(r=>r.parent===p.uid),'Original test panel differs.');
  return {roots:[block.uid,frame.uid],all:[block.uid,frame.uid,p.uid]};
}

// Production position labels are deliberately independent of internal identity.
const moventoIdentityKey='bazis-mcp.identity';
function moventoDraftIdentity(o){
  const d=o.Designation;
  return typeof d==='string'&&/^DRAFT\.(?:WALL\.\d+|FITTING\.\d+|MOVENTO\.RUNNER)$/.test(d)?d:null;
}
function moventoIdentity(o,data,numbered){
  if(numbered){
    const value=data.GetObjectUserProperties(o).get(moventoIdentityKey);
    if(value!==undefined){
      if(typeof value!=='string'||!/^DRAFT\.(?:WALL\.\d+|FITTING\.\d+|MOVENTO\.RUNNER)$/.test(value))
        throw Error('Invalid internal product identity.');
      return value;
    }
  }
  return moventoDraftIdentity(o);
}
function nativeMoventoArrange(api,model,mode){
  const a=api.NewArranger(),p=a.parameters,o=p.options;
  p.list=model;p.selectedOnly=false;
  o.LoadFromSettings();
  // Preserve the installed numbering style, but require comparisons of
  // machining and finish. Unique internal IDs must not split identical parts.
  for(const k of ['arrangeAssemblies','arrangeFasteners','comparePanelButts','comparePanelButtOrder',
    'comparePanelCuts','comparePanelFaceType','comparePanelHoles','comparePanelNames',
    'comparePanelPlastics','comparePanelTexture','comparePanelThickness','compareThroughHolesDir',
    'compareMaterialAttendance'])o[k]=true;
  o.compareUserProperties=false;
  o.comparisonAccuracyType=api.ArrangeAccuarcy.thousandth;
  p.arrangeMode=api.ArrangeMode[mode];
  const ok=a.ArrangeObjects();
  if(ok!==true||!Array.isArray(a.errors)||a.errors.length)
    throw Error('Native position '+mode+' failed: '+(Array.isArray(a.errors)?a.errors.slice(0,5).map(e=>String(e.message)).join('; '):'missing errors'));
}

// Shared publication gate for worker adapters. The candidate must already be
// saved to its private path. Keep it even if publication or final readback fails.
function nativeCandidatePublication(candidate,output,file,io){
  const fs=require('fs'),path=require('path').win32;
  let published=false;
  try{
    io.bytes(candidate,file);io.reopen(candidate);io.bytes(candidate,file);
    const folder=path.dirname(output);fs.mkdirSync(folder);io.canonical(folder);
    const staging=path.join(folder,'pending.b3d');
    fs.writeFileSync(staging,io.bytes(candidate,file),{flag:'wx'});
    io.bytes(staging,file);
    fs.linkSync(staging,output);published=true;
    fs.unlinkSync(staging);io.bytes(output,file);
    const actual=io.reopen(output);io.bytes(output,file);
    return io.complete(actual);
  }catch(error){
    let recovery={status:'not-attempted'},publication=published?'unverified-output-retained':'not-published';
    try{recovery=io.recover();}catch(e){recovery={status:'not-verified',message:String(e.message).slice(0,256)};}
    if(published){
      try{io.bytes(output,file);fs.unlinkSync(output);publication='unverified-output-removed';}
      catch(e){publication='unverified-output-retained: '+String(e.message).slice(0,120);}
    }
    const failure=Error(String(error.message));failure.publication=publication;failure.recovery=recovery;throw failure;
  }
}

function runMovento(grant,inline){
  'use strict';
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
  const resultPath=path.join(dir,'export','result.b3d'),sourcePath=path.join(dir,'reference-source.b3d');
  let plan=grant.plan;
  const template=grant.template??null;
  let clean=verifying?grant.cleanProduct===true:template?.inspection?.fixtureFree===true;
  let numbered=template?.inspection?.positionsVerified===true;
  const identity=o=>moventoIdentity(o,objectData,numbered);
  function verifyDisk(expectedFilename=verifying?resultPath:grant.filename){
    check((!globalThis[Symbol.for('bazis-mcp.bridge')]||
      (inline&&grant.worker===true&&globalThis[Symbol.for('bazis-mcp.bridge')]===Symbol.for('bazis-mcp.product-worker')))&&
      same(path.dirname(dir),lab)&&/^movento-[a-f0-9]{32}$/i.test(path.basename(dir))&&
      path.basename(grant.filename)==='model.b3d'&&
      same(currentFileData.filename,expectedFilename),'Wrong laboratory document.');
    if(template){
      check(comparable(digest(grant.filename),template.file)&&
        comparable(digest(template.originalPath),template.file),'Template bytes changed.');
    }else{
      check(digest(grant.filename).sha256===fixtureHash,'Original fixture changed.');
      const source=digest(sourcePath);
      check(source.bytes===plan.source.bytes&&source.sha256===plan.source.sha256,'Reference source changed.');
    }
  }
  verifyDisk();
  check(plan?.purpose==='reference-derived-movento-module-draft'&&plan.walls.length===7&&
    plan.drawer.panels.length===6&&plan.joinery.length>0&&grant.catalog?.length===1,'Invalid module recipe.');
  const report=(name,data)=>fs.writeFileSync(path.join(dir,name),JSON.stringify(data,null,2),{flag:'wx'});
  let model=currentFileData.model;
  const diagnostics={};
  const productionKeys=['IsAssemblyUnit','UseInDocs','UseInCutting','UseInCNC','UseInEstimate'];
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
    diagnostics.panel={id:p.id,name:p.name,expected:{position:p.position,bounds:p.expectedBounds,size:p.expectedSize,bands:p.bands.length,veneers:p.plastics.length},actual:{position:v(o.Position),bounds,size:v(o.GSize),bands:o.Butts.Count,veneers:o.Plastics.Count,material:o.MaterialName,thickness:o.Thickness,frontFace:o.FrontFace,textureOrientation:o.TextureOrientation}};
    check(o.Name===p.name&&o.MaterialName===p.material&&near(o.Thickness,p.thickness)&&
      equal(v(o.Position),p.position)&&equal(bounds.min,p.expectedBounds.min)&&equal(bounds.max,p.expectedBounds.max)&&
      equal(v(o.GSize),p.expectedSize)&&o.Cuts.Count===0&&o.Butts.Count===p.bands.length&&
      o.Plastics.Count===p.plastics.length&&o.TextureOrientation===p.textureOrientation&&o.FrontFace===p.frontFace,
      'Wall geometry or finish differs: '+p.name);
    const expectedEdges=[[[0,0],[p.width,0]],[[p.width,0],[p.width,p.height]],
      [[p.width,p.height],[0,p.height]],[[0,p.height],[0,0]]];
    check(c.length===4&&expectedEdges.every(([a,b])=>c.filter(([x,y])=>undirected(a,b,x,y)).length===1)&&
      equal(v(o.NToGlobal(vec([0,1,0]))),p.localY)&&equal(v(o.NToGlobal(vec([0,0,1]))),p.localZ),
      'Wall full contour or axes differ: '+p.name);
    for(const b of p.bands){
      const idx=c.findIndex(([a,d])=>undirected(a,d,b.start,b.end));
      const matches=Array.from({length:o.Butts.Count},(_,i)=>o.Butts.Butts[i]).filter(x=>x.ElemIndex===idx&&
        x.Material===b.Material&&near(x.Thickness,b.Thickness)&&near(x.Width,b.Width)&&x.CutIndex===-1&&x.ClipPanel===b.ClipPanel&&
        near(x.Overhung,b.Overhung)&&near(x.Allowance,b.Allowance)&&x.Sign===b.Sign);
      check(idx>=0&&matches.length===1,'Wall band differs: '+p.name);
    }
    for(const f of p.plastics){
      const matches=Array.from({length:o.Plastics.Count},(_,i)=>o.Plastics.Plastics[i]).filter(x=>
        x.Material===f.Material&&near(x.Thickness,f.Thickness)&&x.Side===f.Side&&x.TextureOrientation===f.TextureOrientation);
      check(matches.length===1,'Wall veneer differs: '+p.name);
    }
    return {id:p.id,name:o.Name,bounds,size:v(o.GSize),material:o.MaterialName,thickness:o.Thickness,
      bands:o.Butts.Count,veneers:o.Plastics.Count,contour:c,
      axes:[v(o.NToGlobal(vec([1,0,0]))),v(o.NToGlobal(vec([0,1,0]))),v(o.NToGlobal(vec([0,0,1])))],
      bandDetails:Array.from({length:o.Butts.Count},(_,i)=>{const b=o.Butts.Butts[i];return {
        Material:b.Material,Thickness:b.Thickness,Width:b.Width,ClipPanel:b.ClipPanel,Allowance:b.Allowance,
        Overhung:b.Overhung,Sign:b.Sign,edge:c[b.ElemIndex]};}),
      veneerDetails:Array.from({length:o.Plastics.Count},(_,i)=>{const f=o.Plastics.Plastics[i];return {
        Material:f.Material,Thickness:f.Thickness,MaterialWidth:f.MaterialWidth,Side:f.Side,TextureOrientation:f.TextureOrientation};})};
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
      const data=f.MaterialWidth>0?materialData.CreateMaterialData(f.Material,f.Thickness,f.MaterialWidth):
        materialData.CreateMaterialData(f.Material,f.Thickness);
      const pl=panelOperations.AddPlastic(o,f.Side===panelOperations.faceType.front,data);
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
    const mounted=fastenerOperations.MountFurniture(info,{boxSize:vec(p.boxSize),position:vec(p.position),furnOwner:model});
    check(mounted&&mounted.List,'Section did not mount.');
    mounted.Position=vec(p.position);
    mounted.Designation='DRAFT.MOVENTO.RUNNER';
    return mounted;
  }
  const pose=o=>[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(p=>v(o.ToGlobal(vec(p))));
  const bounds=o=>({min:v(o.GabMin),max:v(o.GabMax)});
  function holeDefinitions(o){
    return Array.from({length:o.Holes.Count},(_,i)=>{
      const h=o.Holes.Items[i];
      return {position:v(h.Position),direction:v(h.Direction),diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode};
    });
  }
  function fittingEvidence(o,p){
    diagnostics.fitting={id:p.id,name:p.name,position:v(o.Position),expectedPosition:p.position,bounds:bounds(o),expectedBounds:p.expectedBounds};
    check(o.Name===p.name&&equal(v(o.Position),p.position)&&equal(v(o.GSize),p.size)&&
      comparable(bounds(o),p.expectedBounds)&&comparable(holeDefinitions(o),p.holeDefinitions)&&
      equal(v(o.NToGlobal(vec([0,1,0]))),p.localY)&&equal(v(o.NToGlobal(vec([0,0,1]))),p.localZ),
      'Reference fitting geometry mismatch: '+p.name);
    return {id:p.id,name:o.Name,size:v(o.GSize),bounds:bounds(o),pose:pose(o),holes:holeDefinitions(o)};
  }
  function cloneJoinery(carcass,drawer,stage,recipe=plan){
    const staging=objects3d.NewBlock('DRAFT reference import staging',model);
    staging.Position=vec([0,0,0]);
    check(modelIOOperations.LoadFileIntoCurrentModel(sourcePath,staging),'Reference import failed.');
    const imported=tree(staging).filter(e=>e.kind==='fastener');
    stage.push({importedFasteners:imported.length});
    const used=new Set();
    for(const p of recipe.joinery){
      const candidates=imported.filter(e=>e.name===p.name&&
        comparable(pose(e.object),p.sourcePose)&&comparable(bounds(e.object),p.sourceBounds)&&
        comparable(holeDefinitions(e.object),p.holeDefinitions));
      diagnostics.sourceFitting={id:p.id,name:p.name,matches:candidates.length,sourcePose:p.sourcePose,imported:imported.length};
      check(candidates.length===1&&!used.has(candidates[0].uid),'Missing or ambiguous source fitting: '+p.name);
      used.add(candidates[0].uid);
      const copy=objects3d.CloneObject(candidates[0].object,p.group==='carcass'?carcass:drawer);
      check(copy&&objectTypeChecker.ObjectIsFastener(copy),'Native fitting clone failed.');
      copy.Designation='DRAFT.FITTING.'+p.id;
      copy.Orient(vec(p.localZ),vec(p.localY));copy.Position=vec(p.position);
      fittingEvidence(copy,p);
    }
    objects3d.DeleteObject(staging);
    stage.push({clonedJoinery:used.size});
  }
  function drilling(entries,panels,runner,joinery){
    const rids=new Set(tree(runner).filter(e=>e.kind==='fastener').map(e=>e.uid));
    const jids=new Map(joinery.map(e=>[e.uid,e.id]));
    const calc=fastenerOperations.NewHoleDrilling();
    entries.filter(e=>e.kind==='panel').forEach(e=>calc.AddBody(e.object));
    entries.filter(e=>e.kind==='fastener').forEach(e=>calc.AddFastener(e.object));
    calc.DrillHoles();
    const runnerHoles=[],joineryHoles=[];
    for(const e of entries.filter(e=>e.kind==='panel')){
      const info=calc.Bodies.FindBodyInfo(e.object);
      if(!info)continue;
      for(let j=0;j<info.Holes.Count;j++){
        const h=info.Holes.Items[j],fid=String(h.Fastener.UID);
        check(String(h.Body.UID)===e.uid,'Drilled body mismatch.');
        check(rids.has(fid)||jids.has(fid),'Unexpected drilling carrier.');
        const panelId=panels.find(p=>p.uid===e.uid)?.id;
        check(panelId,'Hardware drilled unrelated panel.');
        const bore={panelId,position:v(h.Position),direction:v(h.Direction),
          localEntry:v(e.object.ToObject(h.Position)),localDirection:v(e.object.NToObject(h.Direction)),
          diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode};
        check([...bore.localEntry,...bore.localDirection].every(Number.isFinite),'Invalid local drilling coordinates.');
        if(rids.has(fid))runnerHoles.push(bore);
        else joineryHoles.push({...bore,fittingId:jids.get(fid)});
      }
    }
    const matches=(a,b)=>a.panelId===b.panelId&&a.fittingId===b.fittingId&&a.drillMode===b.drillMode&&
      near(a.diameterMm,b.diameterMm)&&near(a.depthMm,b.depthMm)&&equal(a.position,b.position)&&equal(a.direction,b.direction);
    function matched(actual,expected){
      return actual.length===expected.length&&actual.every(a=>expected.filter(b=>matches(a,b)).length===1)&&
        expected.every(b=>actual.filter(a=>matches(a,b)).length===1);
    }
    const difference=(actual,expected)=>({actual:actual.length,expected:expected.length,
      missing:expected.filter(b=>!actual.some(a=>matches(a,b))).slice(0,4),
      extra:actual.filter(a=>!expected.some(b=>matches(a,b))).slice(0,4)});
    diagnostics.drilling={runner:difference(runnerHoles,plan.expectedRunnerHoles),joinery:difference(joineryHoles,plan.expectedJoineryHoles)};
    check(matched(runnerHoles,plan.expectedRunnerHoles),'Runner drilling differs from reference.');
    check(matched(joineryHoles,plan.expectedJoineryHoles),'Joinery drilling differs from reference.');
    // Report deterministic reference order, not native enumeration order.
    return {runnerHoles:plan.expectedRunnerHoles.map(b=>runnerHoles.find(a=>matches(a,b))),
      joineryHoles:plan.expectedJoineryHoles.map(b=>joineryHoles.find(a=>matches(a,b)))};
  }
  function inspectGroups(){
    const entries=tree(model),roots=entries.filter(e=>e.parent===null);
    const named=n=>{const a=roots.filter(e=>e.name===n);check(a.length===1,'Missing or duplicate '+n);return a[0];};
    const carcass=named('MOVENTO reference carcass'),drawer=named(plan.drawer.name);
    const panels=[...plan.walls.map(p=>({p,owner:carcass})),...plan.drawer.panels.map(p=>({p,owner:drawer}))].map(({p,owner})=>{
      const matches=entries.filter(e=>e.parent===owner.uid&&e.kind==='panel'&&identity(e.object)==='DRAFT.WALL.'+p.id);
      check(matches.length===1,'Missing panel '+p.id);
      return {...wallEvidence(matches[0].object,p),uid:matches[0].uid};
    });
    check(entries.filter(e=>e.kind==='panel').length===panels.length+(clean?0:1),'Unexpected panel count.');
    const joinery=plan.joinery.map(p=>{
      const matches=entries.filter(e=>e.kind==='fastener'&&identity(e.object)==='DRAFT.FITTING.'+p.id&&
        e.parent===(p.group==='carcass'?carcass.uid:drawer.uid));
      check(matches.length===1,'Missing native fitting '+p.id);
      return {...fittingEvidence(matches[0].object,p),uid:matches[0].uid};
    });
    const elasticState=o=>{
      if(!plan.widthAdaptation||!elasticTransformation.ObjectIsElasticBlock(o))return null;
      const p=elasticTransformation.LoadElasticParameters(o,false);
      check(p&&Array.isArray(p.planes),'Missing elastic parameters.');
      return {planes:p.planes.map(x=>({axis:x.axis,position:x.position,weight:x.weight})),
        min:v(p.sizeMin),max:v(p.sizeMax),step:v(p.sizeStep),
        size:v(elasticTransformation.GetObjectLocalSize(o))};
    };
    return {entries,roots,panels,joinery,elastic:[elasticState(carcass.object),elasticState(drawer.object)]};
  }
  function inspect(){
    const {entries,roots,panels,joinery,elastic}=inspectGroups();
    const runners=roots.filter(e=>identity(e.object)==='DRAFT.MOVENTO.RUNNER');
    check(runners.length===1&&roots.length===(clean?3:5),'Unexpected root assembly tree.');
    const runner=runners[0];
    check(equal(v(runner.object.Position),plan.runner.position),'Runner position changed.');
    const rs=tree(runner.object),frames=rs.filter(x=>x.parent===null&&x.kind==='frame');
    diagnostics.runner={name:runner.name,position:v(runner.object.Position),size:v(runner.object.GSize),frames:frames.map(e=>v(e.object.GSize)),articles:rs.filter(e=>e.name.includes('\r')).map(e=>e.name)};
    check(frames.length===1&&equal(v(frames[0].object.GSize),plan.runner.expectedFrameSize),'Runner frame size mismatch.');
    const article=rs.filter(e=>e.name.includes('760H'+plan.nominalLengthMm+'0S'));
    check(article.length===1&&rs.filter(e=>e.name.includes('T51.7601')).length===2,'Runner article or locks missing.');
    check(entries.filter(e=>e.kind==='fastener').length===joinery.length+rs.filter(e=>e.kind==='fastener').length,
      'Unexpected fastener count.');
    const bores=drilling(entries,panels,runner.object,joinery);
    if(clean){
      check(!entries.some(e=>e.name==='BAZIS Lab'||e.object.Designation==='LAB.01.001'),'Lab object remains.');
      check(roots.every(e=>e.name==='MOVENTO reference carcass'||e.name===plan.drawer.name||e.uid===runner.uid),'Unexpected clean root.');
    }
    const metadata=clean?panels.map(p=>{
      const e=entries.find(x=>x.uid===p.uid),o=e.object;
      return {id:p.id,designation:o.Designation,articlePosition:o.ArtPos,
        isAssemblyUnit:o.IsAssemblyUnit,makeAssemblyDrawing:o.MakeAssemblyDrawing,makeExplodedView:o.MakeExplodedView};
    }):null;
    return {evidenceVersion:2,objects:entries.length,...(clean?{fixtureFree:true,productionMetadata:metadata}:{}),
      ...(numbered?{positionsVerified:true,positioning:positionSnapshot(entries)}:{}),elastic,panels:panels.map(({uid,...p})=>p),
      joinery:joinery.map(({uid,...p})=>p),runnerArticles:rs.filter(e=>e.name.includes('\r')).map(e=>e.name).sort(),
      runnerGeometry:rs.map(e=>({name:e.name,kind:e.kind,pose:pose(e.object),bounds:bounds(e.object)})),
      ...bores,runnerHolesMatched:true,joineryHolesMatched:true,
      engineeringApproved:false,manufacturingBlankSizesVerified:false,exclusions:plan.exclusions};
  }
  function comparable(a,b){
    if(typeof a==='number'||typeof b==='number')return typeof a==='number'&&typeof b==='number'&&near(a,b);
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&comparable(a[k],b[k]));
  }
  function verifySaved(method){
    try{
      verifyDisk(resultPath);model=currentFileData.model;
      const manifest=JSON.parse(fs.readFileSync(path.join(dir,'build-result.json'),'utf8'));
      clean=manifest.inspection.fixtureFree===true;
      numbered=manifest.inspection.positionsVerified===true;
      check(manifest.status==='saved-draft'&&comparable(manifest.file,digest(resultPath)),'Output changed.');
      const actual=inspect();
      check(comparable(manifest.inspection,actual),'Reopened module differs.');
      if(numbered){nativeMoventoArrange(arrangePositions,model,'check');check(comparable(actual,inspect()),'Position check changed saved model.');}
      verifyDisk(resultPath);check(comparable(manifest.file,digest(resultPath)),'Readback changed output.');
      report('reopen-result.json',{status:'reopened-draft',method,file:manifest.file,inspection:actual});
      console.log('[MOVENTO REOPEN VERIFIED]',method);
    }catch(error){report('reopen-failure.json',{message:String(error.message),method});console.error(error.message);}
  }
  if(verifying){verifySaved('operator-reopen');return;}
  function autoReopen(){
    verifyDisk();
    const manifest=JSON.parse(fs.readFileSync(path.join(dir,'build-result.json'),'utf8'));
    check(comparable(manifest.file,digest(resultPath)),'Published output changed before reload.');
    fs.writeFileSync(path.join(dir,'auto-reopen-attempted'),'1',{flag:'wx'});
    let loaded=false;
    try{loaded=modelIOOperations.LoadModelFromFile(resultPath);}catch(error){
      report('auto-reopen-result.json',{status:'manual-required',message:String(error.message)});return;
    }
    if(!loaded||!same(currentFileData.filename,resultPath)){
      report('auto-reopen-result.json',{status:'manual-required',message:'Native load did not bind script to saved document.'});return;
    }
    verifySaved('native-reload');
  }
  function makeGroups(recipe,stage){
    const carcass=objects3d.NewBlock('MOVENTO reference carcass',model);
    carcass.Position=vec([0,0,0]);
    for(const p of recipe.walls){makeWall(p,carcass);stage.push('wall:'+p.id);}
    const drawer=objects3d.NewBlock(recipe.drawer.name,model);
    drawer.Position=vec([0,0,0]);
    for(const p of recipe.drawer.panels){makeWall(p,drawer);stage.push('drawer:'+p.id);}
    cloneJoinery(carcass,drawer,stage,recipe);
    return [carcass,drawer];
  }
  function fixtureProjection(){
    return tree(model).map(e=>({uid:e.uid,parent:e.parent,name:e.name,kind:e.kind,
      pose:pose(e.object),bounds:bounds(e.object),designation:e.object.Designation,
      isBlock:objectTypeChecker.ObjectIsBlock(e.object),size:v(e.object.GSize),
      ...(e.kind==='panel'?{material:e.object.MaterialName,thickness:e.object.Thickness,
        contour:rect(e.object),bands:e.object.Butts.Count,cuts:e.object.Cuts.Count,veneers:e.object.Plastics.Count}:{})}));
  }
  function resizeGroups(groups,a=plan.widthAdaptation,reuse=false){
    for(const group of groups){
      const size=v(elasticTransformation.GetObjectLocalSize(group));
      const min=v(elasticTransformation.GetObjectMinLocalPoint(group));
      check(size[0]>-a.deltaMm&&size.every(n=>n>0),'Invalid elastic baseline size.');
      if(reuse){
        check(elasticTransformation.ObjectIsElasticBlock(group),'Saved group is not elastic.');
        historyOperations.RegisterObjectChanging(group,true);
      }else{
        const frame=objects3d.NewLimits('DRAFT elastic frame',vec(size),group);
        frame.Position=vec(min);frame.Build();
      }
      const p=elasticTransformation.LoadElasticParameters(group,!reuse);
      check(p,'Cannot initialize elastic parameters.');
      p.planes=a.planesWorldX.map(x=>({axis:elasticTransformation.ElasticAxis.x,
        position:group.ToObject(vec([x,0,0])).x,weight:1}));
      p.sizeMin=vec([size[0]+a.deltaMm,size[1],size[2]]);
      p.sizeMax=vec(size);p.sizeStep=vec([0,0,0]);
      elasticTransformation.SaveElasticParameters(group,p);
      check(elasticTransformation.ObjectIsElasticBlock(group),'Native block is not elastic.');
      elasticTransformation.ResizeObject(group,vec([size[0]+a.deltaMm,size[1],size[2]]));
      check(near(elasticTransformation.GetObjectLocalSize(group).x,size[0]+a.deltaMm),'Native elastic size mismatch.');
    }
    check(inspectGroups().elastic.every(Boolean),'Native elastic metadata missing.');
  }
  function inspectTemplate(){
    const target=plan,wasClean=clean,wasNumbered=numbered;
    try{
      plan=template.plan;clean=template.inspection.fixtureFree===true;numbered=template.inspection.positionsVerified===true;
      const actual=inspect();
      // Historical accepted templates lack local bore/contour detail. Validate
      // all new native reads and the independent plan above, then compare their
      // original evidence projection without inventing retrospective evidence.
      let comparison=actual;
      if(template.inspection.evidenceVersion===undefined){
        comparison=JSON.parse(JSON.stringify(actual));delete comparison.evidenceVersion;
        for(const p of comparison.panels){delete p.contour;delete p.axes;delete p.bandDetails;delete p.veneerDetails;}
        for(const h of [...comparison.runnerHoles,...comparison.joineryHoles]){delete h.localEntry;delete h.localDirection;}
      }
      check(comparable(comparison,template.inspection),'Saved template semantic mismatch.');
      check(actual.elastic.every(Boolean),'Template lacks elastic metadata.');
      return actual;
    }finally{plan=target;clean=wasClean;numbered=wasNumbered;}
  }
  function reuseTemplate(stage){
    const roots=tree(model).filter(e=>e.parent===null);
    const groups=['MOVENTO reference carcass',plan.drawer.name].map(name=>{
      const matches=roots.filter(e=>e.name===name);
      check(matches.length===1,'Missing template group.');
      return matches[0].object;
    });
    const runner=roots.filter(e=>identity(e.object)==='DRAFT.MOVENTO.RUNNER');
    check(runner.length===1,'Missing template runner.');
    objects3d.DeleteObject(runner[0].object);
    check(!tree(model).some(e=>identity(e.object)==='DRAFT.MOVENTO.RUNNER'),'Old runner not removed.');
    check(near(template.transition.deltaMm,plan.carcassSizeMm[0]-template.plan.carcassSizeMm[0]),
      'Invalid template transition.');
    resizeGroups(groups,template.transition,true);
    stage.push({templateReused:true,fromWidthMm:template.plan.carcassSizeMm[0]});
  }
  function removeLabFixture(stage){
    if(clean)return;
    const before=inspect(),rows=fixtureProjection();
    const selection=selectMoventoLabFixture(rows);
    const keep=rows.filter(r=>!selection.all.includes(r.uid));
    for(const id of selection.roots){
      const matches=tree(model).filter(r=>r.uid===id&&r.parent===null);
      check(matches.length===1,'Fixture root changed before deletion.');
      objects3d.DeleteObject(matches[0].object);
    }
    clean=true;
    check(comparable(keep,fixtureProjection()),'Fixture removal changed surviving objects.');
    const after=inspect(),{fixtureFree,productionMetadata,...semantic}=after;
    check(fixtureFree===true&&comparable({...before,objects:before.objects-3},semantic),
      'Fixture removal changed product geometry, finishes, elasticity or drilling.');
    stage.push({fixtureRemoved:3,productObjects:after.objects,productPanels:after.panels.length});
  }
  function productionFlags(o){
    return Object.fromEntries(productionKeys.map(k=>[k,o[k]]));
  }
  function positionSnapshot(entries){
    const rows=[];
    for(const e of entries){
      const o=e.object,id=identity(o);
      const group=e.parent===null&&(e.name==='MOVENTO reference carcass'?'carcass':e.name===plan.drawer.name?'drawer':null);
      if(!id&&!group)continue;
      rows.push({id:id||group,designation:o.Designation,position:o.ArtPos,flags:productionFlags(o),
        assemblyDrawing:o.MakeAssemblyDrawing,explodedView:o.MakeExplodedView,
        identityStored:id?objectData.GetObjectUserProperties(o).get(moventoIdentityKey)===id:null});
    }
    return rows.sort((a,b)=>a.id.localeCompare(b.id));
  }
  function arrangeProduct(stage){
    check(clean&&grant.production,'Expected a clean product with a local reference production profile.');
    const before=inspect();
    const geometry=({productionMetadata,positionsVerified,positioning,...rest})=>rest;
    const entries=tree(model),roots=entries.filter(e=>e.parent===null);
    const expected=new Map([
      ...[...plan.walls,...plan.drawer.panels].map(p=>['DRAFT.WALL.'+p.id,grant.production.panels[p.id]]),
      ...plan.joinery.map(p=>['DRAFT.FITTING.'+p.id,grant.production.joinery[p.id]]),
      ['DRAFT.MOVENTO.RUNNER',null]
    ]);
    const identified=entries.map(e=>({e,id:identity(e.object)})).filter(x=>x.id);
    check(identified.length===expected.size&&new Set(identified.map(x=>x.id)).size===expected.size&&
      identified.every(x=>expected.has(x.id)),'Unexpected internal identities before numbering.');
    const changes=[];
    for(const root of roots)historyOperations.RegisterObjectChanging(root.object,true);
    function apply(o,flags){
      check(flags&&productionKeys.every(k=>typeof flags[k]==='boolean'),'Incomplete production profile.');
      for(const k of productionKeys)o[k]=flags[k];
      check(comparable(productionFlags(o),flags),'Native production flags not applied.');
    }
    for(const {e,id} of identified){
      const o=e.object,properties=objectData.GetObjectUserProperties(o),old=properties.get(moventoIdentityKey);
      check(old===undefined||old===id,'Conflicting existing internal identity.');
      objectData.AddObjectUserProperties(o,new Map([[moventoIdentityKey,id]]));
      check(objectData.GetObjectUserProperties(o).get(moventoIdentityKey)===id,'Native identity property did not persist.');
      if(moventoDraftIdentity(o))o.Designation='';
      if(expected.get(id)){apply(o,expected.get(id));changes.push({id,flags:expected.get(id)});}
    }
    for(const [name,key] of [['MOVENTO reference carcass','carcass'],[plan.drawer.name,'drawer']]){
      const matches=roots.filter(e=>e.name===name);
      check(matches.length===1,'Missing production assembly.');
      const o=matches[0].object;apply(o,grant.production.groups[key]);
      // Request native assembly drawing and exploded view for reference assembly units.
      if(o.IsAssemblyUnit){o.MakeAssemblyDrawing=true;o.MakeExplodedView=true;}
      changes.push({id:key,flags:grant.production.groups[key]});
    }
    numbered=true;
    nativeMoventoArrange(arrangePositions,model,'allObjects');
    nativeMoventoArrange(arrangePositions,model,'check');
    const after=inspect();
    check(comparable(geometry(before),geometry(after)),'Position arrangement changed product semantics.');
    check(after.positioning.length===expected.size+2&&after.positioning.filter(r=>r.identityStored===true).length===expected.size&&
      after.positioning.every(r=>!moventoDraftIdentity({Designation:r.designation})),'Internal identities or designations invalid after arrangement.');
    for(const r of after.positioning.filter(r=>r.id.startsWith('DRAFT.WALL.')))
      check(typeof r.position==='string'&&r.position.trim().length>0,'Missing native panel position.');
    for(const c of changes){
      const r=after.positioning.find(x=>x.id===c.id);
      check(r&&comparable(r.flags,c.flags),'Position arrangement changed production flags.');
      if((c.id==='carcass'||c.id==='drawer')&&c.flags.IsAssemblyUnit)
        check(r.assemblyDrawing===true&&r.explodedView===true,'Native drawing flags did not persist.');
    }
    stage.push({positionsVerified:true,assemblyUnits:after.positioning.filter(r=>r.flags.IsAssemblyUnit).length,
      numberedPanels:after.positioning.filter(r=>r.id.startsWith('DRAFT.WALL.')).length});
  }
  check(grant.mode==='build'&&grant.authorizeSave===true&&grant.expiresAt>Date.now()&&grant.expiresAt<=Date.now()+900000,
    'Wrong or expired authorization.');
  function run(){
    let started=false,committing=false,saving=false;
    const stage=[];let buildMethod='explicit-reference',elasticDiagnostic=null,recovery=null;
    const candidate=path.join(dir,'candidate.b3d');
    function checkedBytes(f,file){check(comparable(digest(f),file),'Native file evidence mismatch.');return fs.readFileSync(f);}
    function recoverTemplate(){
      if(recovery)return recovery;
      try{
        check(grant.worker===true&&template&&[grant.filename,candidate,resultPath].some(f=>same(currentFileData.filename,f)),
          'Document outside recoverable worker scope.');
        const bytes=checkedBytes(grant.filename,template.file);checkedBytes(template.originalPath,template.file);
        const f=path.join(dir,'recovery.b3d');fs.writeFileSync(f,bytes,{flag:'wx'});checkedBytes(f,template.file);
        check(modelIOOperations.LoadModelFromFile(f)&&same(currentFileData.filename,f),'Native template recovery load failed.');
        verifyDisk(f);model=currentFileData.model;const actual=inspectTemplate();nativeMoventoArrange(arrangePositions,model,'check');inspectTemplate();
        checkedBytes(f,template.file);recovery={status:'reopened-template-verified',file:'recovery.b3d',panels:actual.panels.length,objects:actual.objects};
      }catch(error){recovery={status:'not-verified',message:String(error.message).slice(0,256)};}
      return recovery;
    }
    try{
      verifyDisk();
      check(!fs.existsSync(path.join(dir,'attempted'))&&!fs.existsSync(path.join(dir,'export')),'Already attempted.');
      check(Date.now()<grant.expiresAt,'Authorization expired.');
      if(template)inspectTemplate();
      else{
        const before=tree(model);
        check(before.length===3&&before.some(e=>e.uid==='107'&&e.kind==='panel')&&
          before.some(e=>e.uid==='106'&&e.name==='BAZIS Lab')&&before.some(e=>e.uid==='105'&&e.kind==='frame'),
          'Wrong original fixture tree.');
      }
      catalogInfo(0);
      fs.writeFileSync(path.join(dir,'attempted'),'1',{flag:'wx'});started=true;
      if(template){
        reuseTemplate(stage);buildMethod='native-elastic-template';
      }else if(plan.widthAdaptation&&grant.nativeElastic){
        const baseline=fixtureProjection();
        check(grant.basePlan&&grant.basePlan.carcassSizeMm[0]===plan.widthAdaptation.originalWidthMm,'Missing elastic baseline.');
        try{
          const groups=makeGroups(grant.basePlan,stage);
          resizeGroups(groups);
          buildMethod='native-elastic';
        }catch(error){
          elasticDiagnostic=String(error.message);
          // Abandon an uncommitted candidate, not an uncertain save/commit.
          historyOperations.RevertCurrentChanges();
          check(comparable(fixtureProjection(),baseline),'Elastic candidate rollback mismatch.');
          verifyDisk();stage.push({elasticRejected:elasticDiagnostic,rollbackVerified:true});
          makeGroups(plan,stage);buildMethod='explicit-width-fallback';
        }
      }else{
        makeGroups(plan,stage);
        if(plan.widthAdaptation)buildMethod='explicit-width';
      }
      const runner=mount(0,plan.runner);
      stage.push({runner:runner.Name,position:v(runner.Position),size:v(runner.GSize)});
      if(grant.cleanProduct===true)removeLabFixture(stage);
      if(grant.production)arrangeProduct(stage);
      const inspection=inspect();
      verifyDisk();committing=true;
      historyOperations.CommitCurrentChanges('Reference-derived MOVENTO module draft');
      check(comparable(inspection,inspect()),'Commit changed module.');
      verifyDisk();check(Date.now()<grant.expiresAt,'Save authorization expired.');
      fs.writeFileSync(path.join(dir,'save-attempted'),'1',{flag:'wx'});saving=true;
      if(grant.worker===true){
        check(template&&grant.autoReopen===true&&!fs.existsSync(candidate),'Worker requires private candidate reload.');
        modelIOOperations.SaveModelToFile(candidate);
        const file=digest(candidate);check(file.sha256!==template.file.sha256,'Output equals template.');
        verifyDisk();check(comparable(inspection,inspect()),'Candidate save changed module.');
        return nativeCandidatePublication(candidate,resultPath,file,{
          canonical,bytes:checkedBytes,recover:recoverTemplate,
          reopen(filename){
            check(Date.now()<grant.expiresAt&&modelIOOperations.LoadModelFromFile(filename),'Native candidate/output reload failed.');
            verifyDisk(filename);model=currentFileData.model;
            const readback=inspect();check(comparable(inspection,readback),'Reopened module differs.');
            nativeMoventoArrange(arrangePositions,model,'check');check(comparable(readback,inspect()),'Position check changed saved module.');
            verifyDisk(filename);return readback;
          },
          complete(actual){
            report('build-result.json',{status:'saved-draft',file,inspection,buildMethod,elasticDiagnostic});
            report('reopen-result.json',{status:'reopened-draft',method:'native-reload',file,inspection:actual});
            return true;
          }
        });
      }
      // Legacy operator-reopen lab path remains an explicitly unaccepted draft.
      const folder=path.dirname(resultPath);fs.mkdirSync(folder);canonical(folder);
      const pending=path.join(folder,'pending.b3d');
      modelIOOperations.SaveModelToFile(pending);
      const file=digest(pending);check(file.sha256!==fixtureHash,'Output equals source.');
      verifyDisk();check(comparable(inspection,inspect()),'Save changed module.');
      fs.linkSync(pending,resultPath);fs.unlinkSync(pending);
      check(comparable(file,digest(resultPath)),'Publication mismatch.');
      report('build-result.json',{status:'saved-draft',file,inspection,buildMethod,elasticDiagnostic});
      console.log('[MOVENTO DRAFT SAVED]',resultPath);
    }catch(error){
      let rollback=null;
      if(started&&grant.worker===true)recovery=error.recovery??recoverTemplate();
      else if(started&&!committing){try{
        historyOperations.RevertCurrentChanges();
        if(template){inspectTemplate();rollback=true;}else rollback=tree(model).length===3;
      }catch{rollback=false;}}
      report('build-failure.json',{status:saving?'save-outcome-unknown':committing?'commit-outcome-unknown':'failed',
        message:String(error.message),stage,diagnostics,rollbackTree:rollback,recovery,publication:error.publication??null,retryAllowed:false});
      console.error('[MOVENTO ERROR]',error.message);
      return false;
    }
    if(grant.autoReopen&&fs.existsSync(path.join(dir,'build-result.json'))){
      try{autoReopen();}catch(error){console.error('[AUTO REOPEN]',String(error.message));}
    }
    return fs.existsSync(path.join(dir,'reopen-result.json'))&&
      !fs.existsSync(path.join(dir,'reopen-failure.json'));
  }
  if(inline)return run();
  execution.ContinueExecution();
  setTimeout(()=>{try{run();}finally{execution.CancelExecution();}},50);
}

// The dispatcher holds only plain data, never native wrappers.
function dispatchMoventoBatch(jobs,ops){
  const done=[];
  for(let i=0;i<jobs.length;i++){
    const job=jobs[i];
    try{
      if(i>0)ops.load(job,done[i-1]);
      if(!ops.run(job))throw Error('Job did not reach verified reload.');
      done.push(ops.result(job));
    }catch(error){return {status:'stopped',completed:done,failedIndex:i,message:String(error.message)};}
  }
  return {status:'reopened-batch',completed:done};
}
function runMoventoBatch(grant){
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
  const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),dir=grant.directory;
  function canonical(f){
    check(path.isAbsolute(f)&&same(path.resolve(f),f),'Noncanonical batch path.');
    for(let p=f;;p=path.dirname(p)){
      check(!fs.lstatSync(p).isSymbolicLink(),'Link in batch path.');
      if(path.dirname(p)===p)break;
    }
    check(same(fs.realpathSync(f),f),'Noncanonical batch path.');
  }
  function verifyFile(f,e){
    canonical(f);const st=fs.statSync(f);
    check(st.isFile()&&st.nlink===1&&st.size===e.bytes&&st.size<=64*1024*1024,'Batch file size mismatch.');
    check(crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')===e.sha256,'Batch file hash mismatch.');
  }
  check(process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9&&
    !globalThis[Symbol.for('bazis-mcp.bridge')]&&same(path.dirname(dir),lab)&&
    /^movento-batch-[a-f0-9]{32}$/i.test(path.basename(dir))&&
    grant.expiresAt>Date.now()&&grant.expiresAt<=Date.now()+900000&&
    Array.isArray(grant.jobs)&&grant.jobs.length>=2&&grant.jobs.length<=8,'Invalid batch scope.');
  canonical(dir);
  const seen=new Set();
  for(const j of grant.jobs){
    const d=path.dirname(j.filename);
    check(j.mode==='build'&&j.authorizeSave===true&&j.autoReopen===true&&j.expiresAt===grant.expiresAt&&
      same(path.dirname(d),lab)&&/^movento-[a-f0-9]{32}$/i.test(path.basename(d))&&
      path.basename(j.filename)==='model.b3d'&&!seen.has(d.toLowerCase())&&
      j.template&&same(j.template.originalPath,grant.templatePath),'Invalid batch job scope.');
    seen.add(d.toLowerCase());verifyFile(j.filename,j.template.file);
    check(!fs.existsSync(path.join(d,'attempted'))&&!fs.existsSync(path.join(d,'export')),'Batch job already attempted.');
  }
  check(same(currentFileData.filename,grant.jobs[0].filename),'Open the first prepared batch model.');
  verifyFile(grant.templatePath,grant.jobs[0].template.file);
  fs.writeFileSync(path.join(dir,'batch-attempted'),'1',{flag:'wx'});
  execution.ContinueExecution();
  setTimeout(()=>{
    try{
      const result=dispatchMoventoBatch(grant.jobs,{
        load(job,prior){
          check(Date.now()<grant.expiresAt,'Batch authorization expired.');
          check(same(currentFileData.filename,prior.output),'Previous job document changed.');
          verifyFile(prior.output,prior.file);verifyFile(job.filename,job.template.file);
          check(modelIOOperations.LoadModelFromFile(job.filename)&&same(currentFileData.filename,job.filename),
            'Native load did not bind the next batch document.');
        },
        run:job=>runMovento(job,true),
        result(job){
          const d=path.dirname(job.filename),output=path.join(d,'export','result.b3d');
          const build=JSON.parse(fs.readFileSync(path.join(d,'build-result.json'),'utf8'));
          const reopened=JSON.parse(fs.readFileSync(path.join(d,'reopen-result.json'),'utf8'));
          check(build.status==='saved-draft'&&build.buildMethod==='native-elastic-template'&&
            reopened.status==='reopened-draft'&&reopened.method==='native-reload'&&
            build.file.sha256===reopened.file.sha256&&build.file.bytes===reopened.file.bytes&&
            same(currentFileData.filename,output),'Batch job did not verify.');
          verifyFile(output,build.file);
          return {widthMm:job.plan.carcassSizeMm[0],directory:d,output,file:build.file};
        }
      });
      fs.writeFileSync(path.join(dir,'batch-result.json'),JSON.stringify(result,null,2),{flag:'wx'});
      console.log('[MOVENTO BATCH]',result.status,result.completed.length+'/'+grant.jobs.length);
    }finally{execution.CancelExecution();}
  },50);
}
(() => {
  const grant=null; // BAZIS_MOVENTO_GRANT
  if(grant?.mode==='batch')runMoventoBatch(grant);
  else runMovento(grant,false);
})();
