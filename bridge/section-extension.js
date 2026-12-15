// Private native extension of an explicitly verified common carcass.
// No second carcass is imported into the final model. All original rows and
// native calculated carrier/body associations must survive exactly.
function extensionSnapshotTools(eq){
 const check=(v,m)=>{if(!v)throw Error(m);};
 const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
 const mapRows=s=>new Map(s.rows.map(r=>[r.id,r]));
 const descendants=(s,roots)=>{
  const keep=new Set(roots);
  for(const r of s.rows)if(keep.has(r.parent))keep.add(r.id);
  return keep;
 };
 function envelope(rows){
  const roots=rows.filter(r=>r.parent===null);
  check(roots.length>0,'Missing extension roots.');
  return {min:[0,1,2].map(i=>Math.min(...roots.map(r=>r.bounds.min[i]))),
   max:[0,1,2].map(i=>Math.max(...roots.map(r=>r.bounds.max[i])))};
 }
 function snapshot(rows,bores){return {rows,bores,panels:rows.filter(r=>r.kind==='panel').length,envelope:envelope(rows)};}
 function prefixed(s,namespace,keep=new Set(s.rows.map(r=>r.id)),delta=[0,0,0]){
  const id=x=>namespace+'/'+x;
  return s.rows.filter(r=>keep.has(r.id)).map(r=>({...r,id:id(r.id),parent:r.parent===null?null:id(r.parent),
   pose:r.pose.map(p=>add(p,delta)),bounds:{min:add(r.bounds.min,delta),max:add(r.bounds.max,delta)}}));
 }
 function localBore(h,p,f){
  const axes=p.pose.slice(1).map(a=>sub(a,p.pose[0])),v=sub(h.position,p.pose[0]);
  return {panel:p.id,fitting:f,...h,localEntry:axes.map(a=>dot(v,a)),localDirection:axes.map(a=>dot(h.direction,a))};
 }
 const fields=h=>({position:h.position,direction:h.direction,diameterMm:h.diameterMm,depthMm:h.depthMm,drillMode:h.drillMode});
 function sameSet(a,b){return a.length===b.length&&a.every(x=>b.filter(y=>eq(x,y)).length===1)&&b.every(x=>a.filter(y=>eq(x,y)).length===1);}
 function withoutNumbering(s){return {...s,rows:s.rows.map(({numbering,...r})=>r)};}
 function numberingGeometry(s){return {...s,rows:s.rows.map(({numbering,...r})=>({...r,...(numbering?{
  drawingFlags:{MakeAssemblyDrawing:numbering.MakeAssemblyDrawing,MakeExplodedView:numbering.MakeExplodedView}}:{})}))};}
 function groupedSectionBores(s){
  const by=mapRows(s);
  function section(r){
   for(let i=0;r&&i<=100;i++,r=by.get(r.parent))if(typeof r.sectionId==='string')return r.sectionId;
   return null;
  }
  return s.bores.map(h=>{
   const panel=by.get(h.panel),f=by.get(h.fitting),panelId=panel?.sectionId,fittingId=section(f);
   check(panel?.kind==='panel'&&f?.kind==='fastener'&&typeof panelId==='string'&&typeof fittingId==='string','Missing native section association.');
   return {panelId,fittingId,...fields(h)};
  });
 }
 function drawerSelection(source,asset){
  const p=asset.sourceEvidence.plan,roots=source.rows.filter(r=>r.parent===null);
  const drawer=roots.filter(r=>r.name===p.drawer.name),runner=roots.filter(r=>r.identity?.[0]==='DRAFT.MOVENTO.RUNNER');
  check(roots.length===3&&drawer.length===1&&runner.length===1&&drawer[0].id!==runner[0].id,
   'Wrong MOVENTO donor root selection.');
  return {drawer:drawer[0],runner:runner[0],keep:descendants(source,[drawer[0].id,runner[0].id]),runnerRows:descendants(source,[runner[0].id])};
 }
 function extend(base,source,asset,transfer,rearSnapshot,rearRecipe){
  const rows=prefixed(base,'base'),bores=base.bores.map(h=>({...h,panel:'base/'+h.panel,fitting:'base/'+h.fitting}));
  const baseBy=new Map(rows.filter(r=>r.kind==='panel').map(r=>[r.sectionId,r]));
  if(transfer){
   const selected=drawerSelection(source,asset),shift=transfer.translationMm;
   const moved=prefixed(source,'movento',selected.keep,shift),by=mapRows(source),movedBy=new Map(moved.map(r=>[r.id,r])),actual=[];
   const drawerIds=new Map(transfer.drawerPanels.map(p=>[p.sourceId,p.id]));
   const jointIds=new Map(transfer.drawerJoinery.map(p=>[p.sourceId,p.id]));
   for(const h of source.bores){
    if(!selected.keep.has(h.fitting))continue;
    const p=by.get(h.panel),f=by.get(h.fitting),sourcePanel=p?.identity?.[0]?.replace(/^DRAFT[.]WALL[.]/,''),
     supportId=transfer.supportMap[sourcePanel],panel=selected.keep.has(h.panel)?movedBy.get('movento/'+h.panel):baseBy.get(supportId);
    const panelId=selected.keep.has(h.panel)?drawerIds.get(sourcePanel):supportId;
    const fittingId=selected.runnerRows.has(h.fitting)?'runner:'+transfer.openingId:jointIds.get(f?.identity?.[0]?.replace(/^DRAFT[.]FITTING[.]/,''));
    check(panel&&panel.kind==='panel'&&typeof panelId==='string'&&typeof fittingId==='string','Unsupported transferred native bore association.');
    const translated={...fields(h),position:add(h.position,shift)};
    actual.push({panelId,fittingId,...translated});
    bores.push(localBore(translated,panel,'movento/'+h.fitting));
   }
   check(sameSet(actual,transfer.bores),'Native source carrier/body transfer differs from admitted drilling.');
   rows.push(...moved);
  }
  if(rearRecipe){
   const rearRows=prefixed(rearSnapshot,'rear'),rearBy=new Map(rearRows.map(r=>[r.sectionId,r]));
   const p=rearBy.get(rearRecipe.panel.id);
   check(p?.kind==='panel'&&rearRows.filter(r=>r.kind==='panel').length===1,'Missing rear body.');
   for(const h of rearRecipe.bores){
    const panel=h.panelId===rearRecipe.panel.id?p:baseBy.get(h.panelId),f=rearBy.get(h.fittingId);
    check(panel?.kind==='panel'&&f?.kind==='fastener','Unknown rear bore/body association.');
    bores.push(localBore(fields(h),panel,f.id));
   }
   rows.push(...rearRows);
  }
  return snapshot(rows,bores);
 }
 return {snapshot,prefixed,withoutNumbering,numberingGeometry,groupedSectionBores,drawerSelection,extend,sameSet};
}
function mountNativeMoventoSubtrees(model,source,asset,transfer,filename,tools,compare,observe){
  const check=(v,m)=>{if(!v)throw Error(m);},zero=[0,0,0],vec=p=>geometry3d.VectorMake(...p),
   add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
  const roots=tools.drawerSelection(source,asset);
  const staging=objects3d.NewBlock('Private MOVENTO source staging',model);staging.Position=vec(zero);
  check(modelIOOperations.LoadFileIntoCurrentModel(filename,staging),'Native MOVENTO donor import failed.');
  compare(source,observe(false,staging));
  const select=pred=>{const a=list(staging.Count,i=>staging.Objects[i]).filter(pred);check(a.length===1,'Ambiguous imported MOVENTO root.');return a[0];};
  const drawer=select(o=>o.Name===asset.sourceEvidence.plan.drawer.name),
   runner=select(o=>objectData.GetObjectUserProperties(o).get('bazis-mcp.identity')==='DRAFT.MOVENTO.RUNNER');
  const cloned=[],baseRoots=list(model.Count,i=>model.Objects[i]).filter(o=>String(o.UID)!==String(staging.UID)).map(o=>String(o.UID));
  check(baseRoots.length===1,'Expected one original shared carcass root.');
  for(const [object,row] of [[drawer,roots.drawer],[runner,roots.runner]]){
   const o=objects3d.CloneObject(object,model);check(o&&o.List,'Native MOVENTO subtree clone failed.');
   const [origin,,y,z]=row.pose;o.Orient(vec(sub(z,origin)),vec(sub(y,origin)));o.Position=vec(add(origin,transfer.translationMm));
   cloned.push(o);
  }
  objects3d.DeleteObject(staging);
  const expected=new Set([...baseRoots,...cloned.map(o=>String(o.UID))]);
  check(model.Count===3&&expected.size===3&&list(model.Count,i=>model.Objects[i]).every(o=>expected.has(String(o.UID))),'MOVENTO clone retained unwanted carcass or changed root inventory.');
 }

function runNativeSectionExtension(g,residentAuthorized=false){
 const fs=require('fs'),path=require('path').win32,crypto=require('crypto'),eq=productPlanner.equivalent;
 const check=(v,m)=>{if(!v)throw Error(m);},same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
 const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),zero=[0,0,0],dir=g.directory,recipe=g.recipe;
 const candidate=path.join(dir,'candidate.b3d'),captureTools=createCompositionCapture(crypto,true),tools=extensionSnapshotTools(eq);
 const {capture,vec,list}=captureTools,key='bazis-mcp.section.identity';
 const sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),v=p=>[p.x,p.y,p.z];
 const identity=o=>objectData.GetObjectUserProperties(o).get(key);
 function canonical(f){
  check(path.isAbsolute(f)&&same(path.resolve(f),f),'Noncanonical extension path.');
  for(let p=f;;p=path.dirname(p)){check(!fs.lstatSync(p).isSymbolicLink(),'Link in extension path.');if(path.dirname(p)===p)break;}
  check(same(fs.realpathSync(f),f),'Noncanonical extension path.');
 }
 function digest(f){
  canonical(f);const st=fs.statSync(f);check(st.isFile()&&st.nlink===1&&st.size>4&&st.size<=64*1024*1024,'Invalid extension file.');
  const b=fs.readFileSync(f);check(b.length===st.size&&b.subarray(0,4).toString('ascii')==='BZ85','Wrong extension file format.');
  return {bytes:b.length,sha256:hash(b)};
 }
 const inputs=[g.base,...(g.movento?[g.movento]:[]),...(g.dowel?[g.dowel]:[])];
 const copies=()=>{for(const x of inputs)check(eq(digest(x.path),x.file),'Pinned extension input changed.');};
 function scope(filename=g.base.path,recovery=false){
  check(same(currentFileData.filename,filename)&&Boolean(globalThis[Symbol.for('bazis-mcp.resident-host')])===residentAuthorized&&!globalThis[Symbol.for('bazis-mcp.bridge')]&&
   (recovery||Date.now()<g.expiresAt),'Wrong private extension document or expired scope.');
  copies();
 }
 function load(f,recovery=false){
  check(recovery||Date.now()<g.expiresAt,'Extension authorization expired.');
  copies();check(modelIOOperations.LoadModelFromFile(f),'Private extension load failed.');scope(f,recovery);
 }
 function observe(numbered=false,owner=currentFileData.model,allowUnnumbered=false){return capture([owner],[zero],numbered,allowUnnumbered)[0];}
 let stage='preflight',baseline=null,baselineNumbered=null,diagnostic=null;
 function compare(expected,actual){
  const d=compareCompositionComponent(expected,actual,eq);
  if(d){diagnostic={stage,...d};throw Error('Native section extension differs: '+d.field);}
 }
 const report={status:'SectionExtensionFailed',restored:false,published:false,nativeMountVerified:false,
  physicalMeshVerified:false,hardwareCollisionVerified:false,motionClearanceVerified:false,
  engineeringApproved:false,manufacturingBlankSizesVerified:false,productionDocumentsVerified:false};
 check(process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9&&
  same(path.dirname(dir),path.join(process.env.LOCALAPPDATA,'BazisMcpLab'))&&/^extension-probe-[a-f0-9]{32}$/.test(path.basename(dir))&&
  same(g.base.path,path.join(dir,'base.b3d'))&&(!g.movento||same(g.movento.path,path.join(dir,'movento.b3d')))&&
  (!g.dowel||same(g.dowel.path,path.join(dir,'dowel.b3d')))&&Number.isSafeInteger(g.expiresAt)&&g.expiresAt>Date.now()&&g.expiresAt<=Date.now()+3600000&&
  [4,5].includes(recipe.plan.schemaVersion)&&recipe.plan.attachmentVerified===false&&
  recipe.inspection.attachmentVerified===true&&recipe.inspection.engineeringApproved!==true&&
  Boolean(g.movento)===Boolean(recipe.transfer)&&Boolean(g.dowel)===Boolean(recipe.rear)&&
  (!g.movento||eq(g.movento.file,recipe.asset?.file)&&g.movento.file.sha256===recipe.transfer.sourceComponentId)&&
  (!g.dowel||g.dowel.file.sha256===recipe.plan.calibrationId&&g.dowel.file.sha256===recipe.rear.calibrationId)&&
  (recipe.rear||recipe.transfer)&&!fs.existsSync(candidate),'Wrong explicit section extension scope.');
 scope();fs.writeFileSync(path.join(dir,'attempted'),'1',{flag:'wx'});
 function verifyBase(){
  const p=recipe.plan,i=recipe.inspection,fronts=recipe.frontRecipe?.placements??[];
  const runtime=createCabinetRuntime({mode:'section-extension',layout:recipe.layout});
  const r=runtime.inspectSectionPanels(recipe.layout,true,p.fittings+(p.hinges??0),fronts);
  check(eq(r.panelEvidence,i.panelEvidence),'Accepted base panel readback differs.');
  for(const f of i.fittingEvidence){
   const o=r.byId.get(f.id);check(o&&objectTypeChecker.ObjectIsFastener(o)&&!o.List,'Missing accepted base dowel.');
   const {id,representation,articlePosition,...expected}=f;
   const actual={name:o.Name,size:v(o.GSize),bounds:{min:v(o.GabMin),max:v(o.GabMax)},
    pose:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(a=>v(o.ToGlobal(vec(a)))),
    holeDefinitions:list(o.Holes.Count,k=>{const h=o.Holes.Items[k];return {position:v(h.Position),direction:v(h.Direction),diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode};}),
    datumMode:o.DatumMode};
   check(eq(actual,expected)&&o.ArtPos===articlePosition,'Accepted base fitting changed.');
   verifyDowelRepresentation(dowelNativeRepresentation(o,hash),representation);
  }
  if(recipe.frontRecipe){
   const hinges=createNativeSectionHinges(recipe.frontRecipe,recipe.baseBores,null,hash),actual=hinges.inspect(r);
   check(eq(actual.hingeEvidence,i.hingeEvidence)&&eq(actual.bores,i.bores),'Accepted base hinge readback differs.');
  }
  const s=observe(true);
  check(s.panels===p.panels&&tools.sameSet(tools.groupedSectionBores(s),i.bores),'Accepted base drilling differs.');
  return s;
 }
 function mountRear(model,rear,mount){
  const root=objects3d.NewBlock('Rear overlay diagnostic',model);root.Position=vec(zero);root.IsAssemblyUnit=false;
  objectData.AddObjectUserProperties(root,new Map([[key,'rear-extension']]));
  const p=rear.panel,w=p.bounds.max[0],h=p.bounds.max[1],z=p.bounds.min[2];
  materialData.SetupActiveMaterial(p.material,16,0);
  const panel=objects3d.NewPanel(w,h,objects3d.PanelOrientation.front,root);
  panel.Name=p.id;panel.Designation='LAB.CAB.'+p.id;panel.Orient(vec([0,0,1]),vec([0,1,0]));panel.Position=vec([0,0,z]);panel.Build();
  objectData.AddObjectUserProperties(panel,new Map([[key,p.id]]));
  mount.mount(model,root,g.dowel.path);
  const snapshot=observe(false,{Count:1,Objects:[root]});
  const rows=snapshot.rows,body=rows.filter(r=>r.sectionId===p.id),parts=rows.filter(r=>r.kind==='fastener');
  check(rows.length===2+rear.recipes.length&&body.length===1&&parts.length===rear.recipes.length,'Wrong rear native inventory.');
  const b=body[0],segments=b.panel.contour,expected=[[[0,0],[w,0]],[[w,0],[w,h]],[[w,h],[0,h]],[[0,h],[0,0]]];
  check(eq(b.bounds,p.bounds)&&eq(b.size,[w,h,16])&&eq(b.pose,[[0,0,z],[1,0,z],[0,1,z],[0,0,z+1]])&&
   b.panel.material===p.material&&b.panel.thickness===16&&b.panel.bent===false&&
   b.panel.bands.length===0&&b.panel.plastics.length===0&&b.panel.cuts.length===0&&segments.length===4&&
   expected.every(([a,c])=>segments.filter(e=>e.type==='line'&&(eq([e.start,e.end],[a,c])||eq([e.end,e.start],[a,c]))).length===1),
   'Rear panel native geometry or finish differs.');
  // The actual mounting helper already checks each cloned fitting pose,
  // exact local definitions, native bounds and pinned mesh representation.
  check(rear.recipes.every(j=>parts.filter(r=>r.sectionId===j.fittingId).length===1),'Missing rear fitting.');
  return snapshot;
 }
 try{
  stage='base';baselineNumbered=verifyBase();baseline=tools.withoutNumbering(baselineNumbered);
  let source=null,rearMount=null,rearSnapshot=null;
  if(recipe.transfer){
   stage='movento-source';load(g.movento.path);source=observe(false);
   productPlanner.verifyCompositionSource(source,recipe.asset);
   // Exact accepted source must also account for the per-carrier rows
   // before a target model is touched.
   tools.drawerSelection(source,recipe.asset);
  }
  if(recipe.rear){
   stage='rear-donor';load(g.dowel.path);
   rearMount=createNativeDowelMount({...recipe.rear,panelCount:recipe.plan.panels+1},hash,key,report.rearRepresentation={donorRepresentations:[]});
   rearMount.capture(currentFileData.model);
  }
  stage='reload-base';load(g.base.path);compare(baselineNumbered,verifyBase());
  const model=currentFileData.model;
  if(recipe.transfer){stage='movento-clone';mountNativeMoventoSubtrees(model,source,recipe.asset,recipe.transfer,g.movento.path,tools,compare,observe);}
  if(recipe.rear){stage='rear-mount';rearSnapshot=mountRear(model,recipe.rear,rearMount);}
  stage='combined-drilling';
  const expected=tools.extend(baseline,source,recipe.asset,recipe.transfer,rearSnapshot,recipe.rear);
  compare(expected,observe(false));
  const beforeNumbering=observe(true,currentFileData.model,true);
  stage='numbering';nativeMoventoArrange(arrangePositions,model,'allObjects');
  const numbered=observe(true);compare(expected,tools.withoutNumbering(numbered));
  compare(tools.numberingGeometry(beforeNumbering),tools.numberingGeometry(numbered));
  nativeMoventoArrange(arrangePositions,model,'check');compare(numbered,observe(true));
  stage='commit';scope();historyOperations.CommitCurrentChanges('Private shared carcass extensions');compare(numbered,observe(true));
  stage='save';scope();check(!fs.existsSync(candidate),'Private candidate already exists.');
  fs.writeFileSync(path.join(dir,'save-attempted'),'1',{flag:'wx'});
  modelIOOperations.SaveModelToFile(candidate);const file=digest(candidate);scope();compare(numbered,observe(true));
  stage='reopen';load(candidate);nativeMoventoArrange(arrangePositions,currentFileData.model,'check');const reopened=observe(true);compare(numbered,reopened);
  check(eq(digest(candidate),file),'Private candidate bytes differ.');
  Object.assign(report,{status:'SectionExtensionCompleted',nativeMountVerified:true,drawerNativeMountVerified:Boolean(recipe.transfer),
   rearNativeMountVerified:Boolean(recipe.rear),panels:numbered.panels,calculatedHoles:numbered.bores.length,candidateFile:file,inspection:reopened,numberingTransition:{before:beforeNumbering,after:numbered},
   sourceEvidence:{base:baselineNumbered,movento:source,rear:rearSnapshot}});
 }catch(error){report.stage=stage;report.message=String(error.message).slice(0,500);report.diagnostic=diagnostic;}
 finally{
  try{
   check(baselineNumbered,'Base snapshot unavailable for recovery.');
   check([...inputs.map(x=>x.path),candidate].some(f=>same(currentFileData.filename,f)),'Document outside extension scope; do not replace it.');
   load(g.base.path,true);const restored=verifyBase();compare(baselineNumbered,restored);copies();report.restored=true;report.restoredInspection=restored;
  }catch(error){report.status='SectionExtensionFailed';report.nativeMountVerified=false;report.drawerNativeMountVerified=false;report.rearNativeMountVerified=false;
   report.recoveryError=String(error.message).slice(0,500);}
  fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2),{flag:'wx'});
  console.log(JSON.stringify({status:report.status,stage:report.stage??null,message:report.message??null,restored:report.restored,
   nativeMountVerified:report.nativeMountVerified,drawerNativeMountVerified:report.drawerNativeMountVerified??false,
   rearNativeMountVerified:report.rearNativeMountVerified??false,panels:report.panels??null,calculatedHoles:report.calculatedHoles??null,published:false}));
 }
}
