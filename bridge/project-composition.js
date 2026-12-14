/* Native composition of immutable accepted modules in an isolated scratch model.
 * First supported scope: two independent, non-contact modules, no new joints.
 * All drilling is recalculated jointly; cross-module drilling is forbidden.
 */
function compositionLayout(bounds,gapMm){
  if(!Array.isArray(bounds)||bounds.length!==2||!Number.isFinite(gapMm)||gapMm<10||gapMm>100)
    throw Error('Unsupported composition layout.');
  const sizes=bounds.map(b=>{
    if(!b||!Array.isArray(b.min)||!Array.isArray(b.max)||b.min.length!==3||b.max.length!==3||
      ![...b.min,...b.max].every(Number.isFinite)||!b.max.every((x,i)=>x>b.min[i]))throw Error('Invalid component envelope.');
    return b.max.map((x,i)=>x-b.min[i]);
  });
  const targets=[[0,0,0],[sizes[0][0]+gapMm,0,0]];
  return {shifts:targets.map((p,j)=>p.map((x,i)=>x-bounds[j].min[i])),
    size:[sizes[0][0]+gapMm+sizes[1][0],Math.max(sizes[0][1],sizes[1][1]),Math.max(sizes[0][2],sizes[1][2])]};
}

function runNativeComposition(g,io){
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const eq=productPlanner.equivalent,same=(a,b)=>a.toLowerCase()===b.toLowerCase();
  const v=p=>[p.x,p.y,p.z].map(x=>{check(Number.isFinite(x),'Invalid native vector.');return x;});
  const p2=p=>[p.x,p.y],vec=p=>geometry3d.VectorMake(...p),add=(a,b)=>a.map((x,i)=>x+b[i]);
  const list=(n,f)=>{check(Number.isInteger(n)&&n>=0&&n<=50000,'Invalid native list.');return Array.from({length:n},(_,i)=>f(i));};
  const props=(o,keys)=>Object.fromEntries(keys.map(k=>{const x=o[k];check(x!==undefined&&(x===null||['number','string','boolean'].includes(typeof x)),'Unavailable native property: '+k);return [k,x];}));
  const flags=['IsAssemblyUnit','UseInDocs','UseInCutting','UseInCNC','UseInEstimate'];
  const type=o=>objectTypeChecker.ObjectIsPanel(o)?'panel':objectTypeChecker.ObjectIsFastener(o)?'fastener':
    objectTypeChecker.ObjectIsFurnAsm(o)?'purchasedAssembly':objectTypeChecker.ObjectIsLimits(o)?'frame':objectTypeChecker.ObjectIsBlock(o)?'block':'other';
  const bounds=o=>({min:v(o.GabMin),max:v(o.GabMax)});
  const pose=o=>[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(p=>v(o.ToGlobal(vec(p))));
  const hole=h=>({position:v(h.Position),direction:v(h.Direction),diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode});
  function contour(c){return list(c.Count,i=>{
    const e=c.Objects[i];
    if(e.IsLine()){const a=e.AsLine();return {type:'line',start:p2(a.Pos1),end:p2(a.Pos2)};}
    if(e.IsArc()){const a=e.AsArc();return {type:'arc',start:p2(a.Pos1),end:p2(a.Pos2),center:p2(a.Center),ccw:a.ArcDir};}
    if(e.IsCircle()){const a=e.AsCircle();return {type:'circle',center:p2(a.Center),radius:a.CirRadius};}
    throw Error('Unsupported native contour.');
  });}
  function capture(owners,shifts,numbered){
    const entries=[],seen=new Set(),byUid=new Map(),components=[];
    for(let j=0;j<owners.length;j++){
      const rows=[],delta=shifts[j],shift=p=>add(p,delta);
      function walk(owner,parent,depth){
        check(depth<=100,'Native tree depth exceeded.');
        for(let i=0;i<owner.Count;i++){
          const o=owner.Objects[i],uid=String(o.UID),id=parent===null?String(i):parent+'/'+i;
          check(!seen.has(uid)&&entries.length<50000,'Invalid native tree identity.');seen.add(uid);
          const kind=type(o),b=bounds(o),r={id,parent,kind,name:o.Name,list:Boolean(o.List),
            size:v(o.GSize),bounds:{min:shift(b.min),max:shift(b.max)},pose:pose(o).map(shift),
            flags:props(o,flags),additional:objectData.GetObjectAdditionalMaterials(o).map(x=>props(x,['art','name','count','measure']))};
          if(kind==='panel'){
            r.panel={material:o.MaterialName,thickness:o.Thickness,texture:o.TextureOrientation,face:o.FrontFace,bent:o.Bent,
              contour:contour(o.Contour),
              bands:list(o.Butts.Count,k=>props(o.Butts.Butts[k],['Material','Thickness','Width','ElemIndex','CutIndex','ClipPanel','Allowance','Overhung','Sign'])),
              plastics:list(o.Plastics.Count,k=>props(o.Plastics.Plastics[k],['Material','MaterialWidth','Side','TextureOrientation','Thickness'])),
              cuts:list(o.Cuts.Count,k=>{const c=o.Cuts.Cuts[k];return {
                attributes:props(c,['Name','Sign','CutType','FrontSide','Thickness']),contour:contour(c.Contour),trajectory:contour(c.Trajectory),
                params:c.Params?props(c.Params,['Name','Sign','CutType','Depth','Width','Offset','Offset2','Angle','Radius']):null};})};
            check(r.panel.bent===false,'Bent panel composition not supported by this snapshot.');
          }
          if(kind==='fastener'){r.datumMode=o.DatumMode;r.holes=list(o.Holes.Count,k=>hole(o.Holes.Items[k]));}
          if(kind==='block'||kind==='purchasedAssembly'){
            r.datumMode=o.DatumMode;
            if(elasticTransformation.ObjectIsElasticBlock(o)){
              const e=elasticTransformation.LoadElasticParameters(o,false);check(e,'Missing elastic metadata.');
              r.elastic={size:v(elasticTransformation.GetObjectLocalSize(o)),min:v(e.sizeMin),max:v(e.sizeMax),step:v(e.sizeStep),
                planes:e.planes.map(p=>({axis:p.axis,position:p.position,weight:p.weight}))};
            }
          }
          if(kind==='panel'||kind==='fastener'||kind==='block'||kind==='purchasedAssembly'){
            const p=objectData.GetObjectUserProperties(o);
            r.identity=['bazis-mcp.identity','bazis-mcp.hinged.identity'].map(k=>p.get(k)??null);
            if(numbered){
              r.numbering=props(o,['Designation','ArtPos','MakeAssemblyDrawing','MakeExplodedView']);
              if(kind==='panel')check(typeof r.numbering.ArtPos==='string'&&r.numbering.ArtPos.trim(),'Unnumbered panel.');
            }
          }
          const e={o,j,id,r,shift};entries.push(e);byUid.set(uid,e);rows.push(r);
          if(o.List)walk(o,id,depth+1);
        }
      }
      walk(owners[j],null,0);check(rows.length,'Empty composition component.');
      const roots=rows.filter(r=>r.parent===null),envelope={min:[0,1,2].map(i=>Math.min(...roots.map(r=>r.bounds.min[i]))),
        max:[0,1,2].map(i=>Math.max(...roots.map(r=>r.bounds.max[i])))};
      components.push({rows,envelope,bores:[],panels:rows.filter(r=>r.kind==='panel').length});
    }
    const panels=entries.filter(e=>e.r.kind==='panel'),fasteners=entries.filter(e=>e.r.kind==='fastener');
    const calc=fastenerOperations.NewHoleDrilling();
    panels.forEach(e=>calc.AddBody(e.o));fasteners.forEach(e=>calc.AddFastener(e.o));calc.DrillHoles();
    for(const e of panels){
      const info=calc.Bodies.FindBodyInfo(e.o);
      if(!info)continue;
      for(let i=0;i<info.Holes.Count;i++){
        const h=info.Holes.Items[i],f=byUid.get(String(h.Fastener.UID));
        check(f&&String(h.Body.UID)===String(e.o.UID)&&f.j===e.j,'Unexpected cross-component drilling.');
        const b=hole(h);b.position=e.shift(b.position);
        components[e.j].bores.push({panel:e.id,fitting:f.id,...b,localEntry:v(e.o.ToObject(h.Position)),localDirection:v(e.o.NToObject(h.Direction))});
      }
    }
    for(const c of components)c.bores.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
    return components;
  }
  function shiftSnapshot(c,delta){
    const shift=p=>add(p,delta);
    return {...c,envelope:{min:shift(c.envelope.min),max:shift(c.envelope.max)},
      rows:c.rows.map(r=>({...r,bounds:{min:shift(r.bounds.min),max:shift(r.bounds.max)},pose:r.pose.map(shift)})),
      bores:c.bores.map(h=>({...h,position:shift(h.position)})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))};
  }
  const dir=path.dirname(g.filename),report=(name,data)=>io.write(path.join(dir,name),data);
  let stage='preflight',committing=false;
  function verify(expected,file){
    check(process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9&&
      globalThis[Symbol.for('bazis-mcp.bridge')]===Symbol.for('bazis-mcp.product-worker')&&
      /^project-[a-f0-9]{32}$/i.test(path.basename(dir))&&
      same(path.dirname(dir),path.join(process.env.LOCALAPPDATA,'BazisMcpLab'))&&
      same(g.output,path.join(dir,'export','result.b3d'))&&same(currentFileData.filename,expected)&&Date.now()<g.expiresAt,
      'Wrong composition document or expired grant.');
    io.canonical(dir);io.verifyInput();io.bytes(expected,file);
  }
  const zero=[0,0,0];
  verify(g.filename,g.sources[0].file);
  check(g.sources.length===2&&!fs.existsSync(path.join(dir,'attempted'))&&!fs.existsSync(path.dirname(g.output)),'Composition already consumed.');
  fs.writeFileSync(path.join(dir,'attempted'),'1',{flag:'wx'});
  try{
    stage='source-snapshots';
    const originals=[];
    for(const s of g.sources){
      check(modelIOOperations.LoadModelFromFile(s.copy)&&same(currentFileData.filename,s.copy),'Cannot load verified component copy.');
      verify(s.copy,s.file);
      const model=currentFileData.model;
      nativeMoventoArrange(arrangePositions,model,'check');
      const c=capture([model],[zero],false)[0];
      check(c.panels===s.panels&&c.bores.length===s.calculatedHoles&&c.rows.filter(r=>r.parent===null).length===s.roots,
        'Accepted source inventory differs: '+s.family);
      originals.push(c);
    }
    const layout=compositionLayout(originals.map(c=>c.envelope),g.plan.gapMm);
    const expected=originals.map((c,i)=>shiftSnapshot(c,layout.shifts[i]));
    report('composition-plan.json',{schemaVersion:1,projectId:g.plan.projectId,layout,expected});
    stage='import';
    check(modelIOOperations.LoadModelFromFile(g.filename)&&same(currentFileData.filename,g.filename),'Cannot reload first scratch component.');
    verify(g.filename,g.sources[0].file);
    let model=currentFileData.model;
    const roots=list(model.Count,i=>model.Objects[i]);
    const wrappers=g.sources.map(s=>{const b=objects3d.NewBlock('Project section '+s.family,model);b.Position=vec(zero);b.IsAssemblyUnit=false;return b;});
    for(const o of roots){historyOperations.RegisterObjectChanging(o,true);const old=o.Owner;o.Owner=wrappers[0];o.ReTransform(old,wrappers[0]);}
    check(modelIOOperations.LoadFileIntoCurrentModel(g.sources[1].copy,wrappers[1]),'Native component import failed.');
    check(model.Count===2,'Unexpected composition root inventory.');
    const imported=wrappers.map(o=>capture([o],[zero],false)[0]);
    check(eq(imported,originals),'Native transfer/import changed source semantics.');
    stage='placement';
    wrappers.forEach((o,i)=>{historyOperations.RegisterObjectChanging(o,true);o.Position=vec(layout.shifts[i]);});
    const actual=capture(wrappers,[zero,zero],false);
    check(eq(actual,expected),'Placed native sections differ from translated oracle.');
    check(actual[1].envelope.min[0]-actual[0].envelope.max[0]>=g.plan.gapMm-0.001,'Sections overlap.');
    stage='numbering';
    nativeMoventoArrange(arrangePositions,model,'allObjects');nativeMoventoArrange(arrangePositions,model,'check');
    check(eq(capture(wrappers,[zero,zero],false),expected),'Native numbering changed engineering semantics.');
    const numbered=capture(wrappers,[zero,zero],true);
    verify(g.filename,g.sources[0].file);
    stage='commit';committing=true;historyOperations.CommitCurrentChanges('Native two-section project draft');
    check(eq(capture(wrappers,[zero,zero],true),numbered),'Commit changed composition.');
    stage='save';verify(g.filename,g.sources[0].file);
    fs.writeFileSync(path.join(dir,'save-attempted'),'1',{flag:'wx'});
    const folder=path.dirname(g.output);fs.mkdirSync(folder);io.canonical(folder);
    const pending=path.join(folder,'pending.b3d');modelIOOperations.SaveModelToFile(pending);
    const file={bytes:fs.statSync(pending).size,sha256:crypto.createHash('sha256').update(fs.readFileSync(pending)).digest('hex')};
    io.bytes(pending,file);io.verifyInput();
    check(eq(capture(wrappers,[zero,zero],true),numbered),'Save changed composition.');
    fs.linkSync(pending,g.output);fs.unlinkSync(pending);io.bytes(g.output,file);
    report('build-result.json',{status:'saved-draft',file,inspection:numbered});
    stage='reload';
    check(modelIOOperations.LoadModelFromFile(g.output),'Composition native reload failed.');verify(g.output,file);
    model=currentFileData.model;check(model.Count===2,'Reopened component count differs.');
    const reopened=g.sources.map(s=>{
      const a=list(model.Count,i=>model.Objects[i]).filter(o=>o.Name==='Project section '+s.family);
      check(a.length===1&&a[0].List&&!a[0].IsAssemblyUnit,'Reopened section identity differs.');return a[0];
    });
    check(eq(capture(reopened,[zero,zero],true),numbered),'Reopened project semantics differ.');
    nativeMoventoArrange(arrangePositions,model,'check');
    check(eq(capture(reopened,[zero,zero],true),numbered),'Reopened numbering changed.');
    verify(g.output,file);
    const inspection={components:2,panels:numbered.reduce((n,c)=>n+c.panels,0),
      calculatedHoles:numbered.reduce((n,c)=>n+c.bores.length,0),sizeMm:layout.size,
      fixtureFree:true,positionsVerified:true,interSectionJoinery:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
    report('reopen-result.json',{status:'reopened-draft',method:'native-reload',file,inspection,components:numbered});
    return {file,inspection};
  }catch(error){
    let rollback=null;
    if(!committing){try{historyOperations.RevertCurrentChanges();rollback='requested-not-independently-verified';}catch{rollback='failed';}}
    report('composition-failure.json',{stage,message:String(error.message),rollback,retryAllowed:false});
    throw error;
  }
}
