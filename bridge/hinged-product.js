/* Native hinged cabinet adapter. Source and output are private worker copies.
 * Shared queue/transport/position arranger; no arbitrary script or path input.
 */
// Associate the existing source subtree before moving it. Reference UIDs
// are recipe identities, not assumed to be the runtime's imported UIDs.
function associateHingedSource(rows,recipe,sourceRootUid,sourceMin,eq){
  const shift=p=>p.map((x,i)=>x+sourceMin[i]);
  const assigned=new Map(),used=new Set();
  for(const r of recipe.rows){
    const parent=r.parentId===null?null:assigned.get(r.parentId);
    if(r.parentId!==null&&parent===undefined)throw Error('Missing source parent: '+r.id);
    const expected={min:shift(r.bounds.min),max:shift(r.bounds.max)};
    const matches=rows.filter(e=>(r.parentId===null?e.uid===sourceRootUid:e.parent===parent)&&
      e.kind===r.kind&&e.name===r.name&&eq(e.bounds,expected)&&!used.has(e.uid));
    if(matches.length!==1)throw Error('Missing or ambiguous source object: '+r.id+' '+r.name+' ('+matches.length+' matches)');
    assigned.set(r.id,matches[0].uid);used.add(matches[0].uid);
  }
  return assigned;
}

function runHingedProduct(g,io){
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const eq=productPlanner.equivalent,dir=path.dirname(g.filename);
  const v=p=>[p.x,p.y,p.z],vec=p=>geometry3d.VectorMake(...p);
  const key='bazis-mcp.hinged.identity',frameName='Hinged elastic frame';
  const props=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]));
  const flags=['IsAssemblyUnit','UseInDocs','UseInCutting','UseInCNC','UseInEstimate'];
  const pose=o=>[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(p=>v(o.ToGlobal(vec(p))));
  const bounds=o=>({min:v(o.GabMin),max:v(o.GabMax)});
  const type=o=>objectTypeChecker.ObjectIsPanel(o)?'panel':objectTypeChecker.ObjectIsFastener(o)?'fastener':
    objectTypeChecker.ObjectIsLimits(o)?'frame':objectTypeChecker.ObjectIsBlock(o)?'block':'other';
  const uid=o=>String(o.UID),id=o=>objectData.GetObjectUserProperties(o).get(key);
  function tree(owner){
    const rows=[],seen=new Set();
    function walk(o,parent){
      for(let j=0;j<o.Count;j++){
        const c=o.Objects[j],u=uid(c);check(!seen.has(u)&&rows.length<50000,'Invalid native tree.');seen.add(u);
        rows.push({o:c,uid:u,parent,kind:type(c),name:c.Name});if(c.List)walk(c,u);
      }
    }
    walk(owner,null);return rows;
  }
  const holes=o=>Array.from({length:o.Holes.Count},(_,i)=>{
    const h=o.Holes.Items[i];return {position:v(h.Position),direction:v(h.Direction),diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode};
  });
  const additional=o=>objectData.GetObjectAdditionalMaterials(o).map(m=>props(m,['art','name','count','measure']));
  const unordered=(a,b,cmp=eq)=>{
    if(a.length!==b.length)return false;
    const left=b.slice();
    for(const x of a){const i=left.findIndex(y=>cmp(x,y));if(i<0)return false;left.splice(i,1);}
    return !left.length;
  };
  const edgeEq=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&(eq(a,b)||eq(a,[b[1],b[0]]));
  function edges(o){
    return Array.from({length:o.Contour.Count},(_,i)=>{
      const e=o.Contour.Objects[i];check(e.IsLine(),'Nonrectangular native panel.');const l=e.AsLine();
      return [l.Pos1,l.Pos2].map(p=>v(o.ToGlobal(vec([p.x,p.y,0]))));
    });
  }
  let model=currentFileData.model,stage='preflight',committed=false,committing=false;
  const diagnostics={};
  const report=(name,data)=>io.write(path.join(dir,name),data);
  function verifyScope(expected=g.filename){
    check(process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9&&
      globalThis[Symbol.for('bazis-mcp.bridge')]===Symbol.for('bazis-mcp.product-worker')&&
      path.dirname(dir).toLowerCase()===path.join(process.env.LOCALAPPDATA,'BazisMcpLab').toLowerCase()&&
      /^hinged-[a-f0-9]{32}$/i.test(path.basename(dir))&&
      path.basename(g.filename)==='model.b3d'&&g.output===path.join(dir,'export','result.b3d')&&
      currentFileData.filename.toLowerCase()===expected.toLowerCase(),'Wrong hinged document scope.');
    io.canonical(dir);io.verifyInput();
  }
  function verifyRow(e,r){
    const o=e.o;
    diagnostics.row={id:r.id,name:r.name,expected:{kind:r.kind,bounds:r.bounds,size:r.size,flags:r.flags},
      actual:{uid:e.uid,name:e.name,kind:e.kind,bounds:bounds(o),size:v(o.GSize),pose:pose(o),flags:props(o,flags)}};
    check(e.kind===r.kind&&e.name===r.name&&eq(bounds(o),r.bounds)&&eq(props(o,flags),r.flags)&&eq(additional(o),r.additionalMaterials),
      'Native object or metadata mismatch: '+r.id+' '+r.name);
    if(r.kind==='panel'){
      const wp=pose(o),axes=wp.slice(1).map(p=>p.map((x,i)=>x-wp[0][i])),c=edges(o);
      const bands=Array.from({length:o.Butts.Count},(_,i)=>{
        const b=o.Butts.Butts[i];return {edge:c[b.ElemIndex],attrs:props(b,
          ['Material','Thickness','Width','CutIndex','ClipPanel','Allowance','Overhung','Sign'])};
      });
      const plastics=Array.from({length:o.Plastics.Count},(_,i)=>props(o.Plastics.Plastics[i],
        ['Material','MaterialWidth','Side','TextureOrientation','Thickness']));
      check(eq(v(o.GSize),r.size)&&eq(axes,r.axes)&&o.MaterialName===r.material&&eq(o.Thickness,r.thickness)&&
        !o.Bent&&o.Cuts.Count===0&&o.FrontFace===r.frontFace&&o.TextureOrientation===r.textureOrientation&&
        unordered(c,r.edges,edgeEq)&&unordered(bands,r.bands,(a,b)=>edgeEq(a.edge,b.edge)&&eq(a.attrs,b.attrs))&&unordered(plastics,r.plastics),
        'Native panel geometry/finish mismatch: '+r.id+' '+r.name);
    }else if(r.kind==='fastener'){
      check(eq(v(o.GSize),r.size)&&eq(pose(o),r.pose)&&eq(holes(o),r.holeDefinitions)&&o.DatumMode===r.datumMode,
        'Rigid fitting mismatch: '+r.id+' '+r.name);
    }else check(o.DatumMode===r.datumMode,'Block datum mismatch: '+r.id);
  }
  function inspect(plan,withFrame,numbered){
    const entries=tree(model),root=entries.filter(e=>e.parent===null);
    check(root.length===1&&id(root[0].o)===plan.rootId,'Hinged product is not an isolated assembly.');
    const frames=entries.filter(e=>e.kind==='frame');
    check(frames.length===(withFrame?1:0)&&frames.every(e=>e.parent===root[0].uid&&e.name===frameName),'Unexpected elastic frame.');
    const normal=entries.filter(e=>e.kind!=='frame'),byId=new Map(normal.map(e=>[id(e.o),e])),byUid=new Map(normal.map(e=>[e.uid,id(e.o)]));
    check(normal.length===plan.rows.length&&byId.size===normal.length,'Hinged subtree inventory mismatch.');
    const metadata=[];
    for(const r of plan.rows){
      const e=byId.get(r.id);
      check(e&&(e.parent===null?null:byUid.get(e.parent))===r.parentId,'Hinged hierarchy mismatch: '+r.id);
      verifyRow(e,r);
      if(numbered){
        const position=e.o.ArtPos;
        if(r.kind==='panel')check(typeof position==='string'&&position.trim().length>0,'Missing native panel position.');
        metadata.push({id:r.id,designation:e.o.Designation,position,flags:props(e.o,flags),
          drawing:e.o.MakeAssemblyDrawing,exploded:e.o.MakeExplodedView});
      }
    }
    const panels=normal.filter(e=>e.kind==='panel'),fasteners=normal.filter(e=>e.kind==='fastener');
    const calc=fastenerOperations.NewHoleDrilling();
    panels.forEach(e=>calc.AddBody(e.o));fasteners.forEach(e=>calc.AddFastener(e.o));calc.DrillHoles();
    const bores=[];
    for(const e of panels){
      const info=calc.Bodies.FindBodyInfo(e.o);if(!info)continue;
      for(let i=0;i<info.Holes.Count;i++){
        const h=info.Holes.Items[i],fittingId=byUid.get(uid(h.Fastener));
        check(uid(h.Body)===e.uid&&fittingId,'Unexpected drilling carrier.');
        bores.push({panelId:id(e.o),fittingId,position:v(h.Position),direction:v(h.Direction),
          diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode});
      }
    }
    check(unordered(bores,plan.bores),'Native hinged drilling differs from independent oracle.');
    const size=v(elasticTransformation.GetObjectLocalSize(root[0].o));
    let elastic=null;
    if(withFrame){
      check(elasticTransformation.ObjectIsElasticBlock(root[0].o)&&eq(size,plan.carcassSizeMm),'Hinged elastic size mismatch.');
      const p=elasticTransformation.LoadElasticParameters(root[0].o,false);
      check(p&&p.planes.length===(plan.depthAdaptation?3:2),'Hinged elastic parameters missing.');
      if(plan.depthAdaptation)check(p.planes.filter(x=>x.axis===elasticTransformation.ElasticAxis.z&&eq(x.weight,1)).length===1&&
        p.planes.filter(x=>x.axis===elasticTransformation.ElasticAxis.x).length===2,'Hinged depth plane metadata mismatch.');
      elastic={size,min:v(p.sizeMin),max:v(p.sizeMax),step:v(p.sizeStep),
        planes:p.planes.map(x=>({axis:x.axis,position:x.position,weight:x.weight}))};
    }
    return {family:'hinged',fixtureFree:true,positionsVerified:numbered,carcassSizeMm:plan.carcassSizeMm,
      ...plan.summary,objects:entries.length,elastic,positions:metadata,
      engineeringApproved:false,manufacturingBlankSizesVerified:false};
  }
  verifyScope();check(Date.now()<g.expiresAt&&!fs.existsSync(path.join(dir,'attempted'))&&!fs.existsSync(path.dirname(g.output)),'Hinged job consumed or expired.');
  const sourceInventory={roots:model.Count,objects:tree(model).length};
  const candidate=path.join(dir,'candidate.b3d');let recovery=null;
  function recoverBase(){
    if(recovery)return recovery;
    try{
      check([g.filename,candidate,g.output].some(p=>currentFileData.filename.toLowerCase()===p.toLowerCase()),'Document outside hinged recovery scope.');
      io.verifyInput();const data=fs.readFileSync(g.filename),file={bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')};
      const f=path.join(dir,'recovery.b3d');fs.writeFileSync(f,data,{flag:'wx'});io.bytes(f,file);
      check(modelIOOperations.LoadModelFromFile(f),'Native hinged recovery load failed.');verifyScope(f);
      model=currentFileData.model;const entries=tree(model);
      check(model.Count===sourceInventory.roots&&entries.length===sourceInventory.objects,'Recovered source inventory differs.');
      if(g.seedInspection)check(eq(inspect(g.baseline,true,true),g.seedInspection),'Recovered seed semantics differ.');
      else{
        const p=g.plan.sourceRoot;
        check(entries.filter(e=>e.kind==='block'&&e.name===p.name&&eq(bounds(e.o),p.bounds)&&eq(pose(e.o),p.pose)).length===1,
          'Recovered historical source assembly differs.');
      }
      io.bytes(f,file);io.verifyInput();recovery={status:g.seedInspection?'reopened-seed-verified':'reopened-source-inventory-verified',
        file:'recovery.b3d',...sourceInventory};
    }catch(error){recovery={status:'not-verified',message:String(error.message).slice(0,256)};}
    return recovery;
  }
  fs.writeFileSync(path.join(dir,'attempted'),'1',{flag:'wx'});
  try{
    if(g.seedInspection){
      stage='clean-seed';
      check(!g.baseline.depthAdaptation&&g.plan.depthAdaptation&&g.seedInspection.positionsVerified===true,
        'Expected numbered width-only seed and depth adaptation.');
      check(eq(inspect(g.baseline,true,true),g.seedInspection),'Clean hinged seed semantic evidence differs.');
      nativeMoventoArrange(arrangePositions,model,'check');
      check(eq(inspect(g.baseline,true,true),g.seedInspection),'Seed position check changed semantics.');
      const product=tree(model).find(e=>e.parent===null).o;
      stage=g.plan.widthTransition?'width-depth-elastic':'depth-elastic';
      historyOperations.RegisterObjectChanging(product,true);
      const size=v(elasticTransformation.GetObjectLocalSize(product));
      check(eq(size,g.baseline.carcassSizeMm),'Clean seed dimensions differ.');
      const e=elasticTransformation.LoadElasticParameters(product,false);
      check(e&&e.planes.length===2&&e.planes.every(p=>p.axis===elasticTransformation.ElasticAxis.x),'Seed width planes missing.');
      const existing=e.planes.map(p=>({axis:p.axis,position:p.position,weight:p.weight}));
      const width=g.plan.widthTransition;
      check(width?eq(width.fromWidthMm,size[0])&&eq(width.deltaMm,g.plan.carcassSizeMm[0]-size[0])&&width.planes.length===2:
        eq(g.plan.carcassSizeMm[0],size[0]),'Invalid seed width transition.');
      const widthPlanes=width?width.planes.map(x=>({axis:elasticTransformation.ElasticAxis.x,
        position:product.ToObject(vec([x,0,0])).x,weight:1})):existing;
      e.planes=[...widthPlanes,{axis:elasticTransformation.ElasticAxis.z,
        position:product.ToObject(vec([0,0,g.plan.depthAdaptation.planeMm])).z,weight:1}];
      e.sizeMin=vec(g.plan.carcassSizeMm);e.sizeMax=vec(size);e.sizeStep=vec([0,0,0]);
      elasticTransformation.SaveElasticParameters(product,e);
      elasticTransformation.ResizeObject(product,vec(g.plan.carcassSizeMm));
      const after=inspect(g.plan,true,false);
      const actualWidth=after.elastic.planes.filter(p=>p.axis===elasticTransformation.ElasticAxis.x);
      check(width?actualWidth.length===2&&actualWidth.every(p=>eq(p.weight,1)):
        eq(actualWidth,existing),'Unexpected width plane metadata after resize.');
    }else{
    stage='source-associate';
    const original=tree(model),p=g.plan.sourceRoot;
    const matches=original.filter(e=>e.kind==='block'&&e.name===p.name&&eq(bounds(e.o),p.bounds)&&eq(pose(e.o),p.pose));
    check(matches.length===1,'Missing or ambiguous source hinged assembly.');
    const source=matches[0],sourceMin=p.bounds.min;
    const selected=new Set([source.uid]);
    for(const e of original)if(selected.has(e.parent))selected.add(e.uid);
    const sourceRows=original.filter(e=>selected.has(e.uid));
    check(sourceRows.length===g.baseline.rows.length,'Unexpected source subtree inventory.');
    const assigned=associateHingedSource(sourceRows.map(e=>({uid:e.uid,parent:e.parent,kind:e.kind,name:e.name,bounds:bounds(e.o)})),
      g.baseline,source.uid,sourceMin,eq);
    const before=sourceRows.map(e=>({uid:e.uid,pose:pose(e.o),bounds:bounds(e.o)}));
    const roots=original.filter(e=>e.parent===null);
    const product=source.o,oldOwner=product.Owner;
    check(oldOwner&&source.parent!==null,'Expected nested source block.');
    // Work on the already hash-verified disposable document. Move, rather
    // than clone, the actual assembly to retain native block semantics.
    stage='transfer';
    historyOperations.RegisterObjectChanging(product,true);
    product.Owner=model;
    product.ReTransform(oldOwner,model);
    let entries=tree(model);
    check(entries.some(e=>e.uid===source.uid&&e.parent===null),'Source block not transferred to root.');
    for(const prior of before){
      const e=entries.find(x=>x.uid===prior.uid);
      diagnostics.transfer={uid:prior.uid,expected:prior,actual:e?{pose:pose(e.o),bounds:bounds(e.o)}:null};
      check(e&&eq(pose(e.o),prior.pose)&&eq(bounds(e.o),prior.bounds),'Owner transfer changed source geometry: '+prior.uid);
    }
    stage='isolate';
    for(const e of roots)if(e.uid!==source.uid)objects3d.DeleteObject(e.o);
    entries=tree(model);
    check(entries.length===sourceRows.length&&entries.every(e=>selected.has(e.uid))&&
      entries.filter(e=>e.parent===null).length===1,'Isolation changed selected subtree.');
    stage='normalize';
    product.Position=vec(g.plan.normalizedRootPose[0]);
    diagnostics.normalization={expected:g.plan.normalizedRootPose,actual:pose(product),bounds:bounds(product)};
    check(eq(pose(product),g.plan.normalizedRootPose),'Normalized root pose differs.');
    stage='associate';
    entries=tree(model);
    for(const r of g.baseline.rows){
      const e=entries.find(e=>e.uid===assigned.get(r.id));
      check(e&&(r.parentId===null?e.parent===null:e.parent===assigned.get(r.parentId)),'Source hierarchy changed: '+r.id);
      verifyRow(e,r);
      const old=id(e.o);check(old===undefined||old===r.id,'Conflicting hinged identity.');
      objectData.AddObjectUserProperties(e.o,new Map([[key,r.id]]));check(id(e.o)===r.id,'Failed to persist hinged identity.');
    }
    inspect(g.baseline,false,false);
    stage='elastic';
    const size=v(elasticTransformation.GetObjectLocalSize(product)),min=v(elasticTransformation.GetObjectMinLocalPoint(product));
    check(eq(size,g.baseline.carcassSizeMm)&&!elasticTransformation.ObjectIsElasticBlock(product),'Unexpected baseline elasticity.');
    const frame=objects3d.NewLimits(frameName,vec(size),product);frame.Position=vec(min);frame.Build();
    const e=elasticTransformation.LoadElasticParameters(product,true);
    e.planes=g.plan.planes.map(x=>({axis:elasticTransformation.ElasticAxis.x,
      position:product.ToObject(vec([x,0,0])).x,weight:1}));
    e.sizeMin=vec(g.plan.carcassSizeMm);e.sizeMax=vec(size);e.sizeStep=vec([0,0,0]);
    elasticTransformation.SaveElasticParameters(product,e);
    elasticTransformation.ResizeObject(product,vec(g.plan.carcassSizeMm));
    inspect(g.plan,true,false);
    }
    stage='positions';
    for(const r of tree(model).filter(x=>x.o.IsAssemblyUnit)){
      historyOperations.RegisterObjectChanging(r.o,true);r.o.MakeAssemblyDrawing=true;r.o.MakeExplodedView=true;
    }
    nativeMoventoArrange(arrangePositions,model,'allObjects');nativeMoventoArrange(arrangePositions,model,'check');
    const inspection=inspect(g.plan,true,true);
    verifyScope();check(Date.now()<g.expiresAt,'Hinged authorization expired.');
    stage='commit';committing=true;historyOperations.CommitCurrentChanges('Reference-derived hinged cabinet draft');committed=true;
    check(eq(inspection,inspect(g.plan,true,true)),'Commit changed hinged product.');
    stage='save';verifyScope();check(Date.now()<g.expiresAt,'Hinged save authorization expired.');
    fs.writeFileSync(path.join(dir,'save-attempted'),'1',{flag:'wx'});
    check(!fs.existsSync(candidate),'Candidate already exists.');
    modelIOOperations.SaveModelToFile(candidate);
    const st=fs.statSync(candidate),file={bytes:st.size,sha256:crypto.createHash('sha256').update(fs.readFileSync(candidate)).digest('hex')};
    io.bytes(candidate,file);verifyScope();check(eq(inspection,inspect(g.plan,true,true)),'Save changed hinged product.');
    stage='candidate-publication';
    return nativeCandidatePublication(candidate,g.output,file,{
      canonical:io.canonical,bytes:io.bytes,recover:recoverBase,
      reopen(filename){
        check(Date.now()<g.expiresAt&&modelIOOperations.LoadModelFromFile(filename),'Hinged native reload failed.');
        verifyScope(filename);model=currentFileData.model;io.bytes(filename,file);
        const actual=inspect(g.plan,true,true);check(eq(inspection,actual),'Hinged reopened semantics differ.');
        nativeMoventoArrange(arrangePositions,model,'check');check(eq(actual,inspect(g.plan,true,true)),'Reopened numbering changed.');
        io.bytes(filename,file);return actual;
      },
      complete(reopened){
        report('build-result.json',{status:'saved-draft',buildMethod:g.seedInspection?(g.plan.widthTransition?'native-elastic-hinged-seed-width-depth':'native-elastic-hinged-seed-depth'):'native-elastic-hinged',file,inspection});
        report('reopen-result.json',{status:'reopened-draft',method:'native-reload',file,inspection:reopened});
        return {file,inspection:reopened};
      }
    });
  }catch(error){
    recovery=error.recovery??recoverBase();
    report('hinged-failure.json',{stage,message:String(error.message),committed,committing,recovery,
      publication:error.publication??null,retryAllowed:false,diagnostics});
    throw error;
  }
}
