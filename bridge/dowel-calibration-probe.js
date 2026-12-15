// Native dowels may be drilling-only objects. Observe their representation,
// rather than demand a new solid that was never present in the pinned donor.
// The caller independently verifies the exact native local hole definitions,
// pose, size, bounds, datum and calculated bore/body associations.
function dowelNativeRepresentation(o,hash){
 const check=(v,m)=>{if(!v)throw Error(m);};
 check(o&&objectTypeChecker.ObjectIsFastener(o)&&!o.List&&o.Name==='Шкант 8х30'&&
  Number.isSafeInteger(o.Holes?.Count)&&o.Holes.Count>0&&o.Holes.Count<=64,
  'Expected native dowel with nonempty drilling definitions.');
 const mesh=compositionMeshEvidence(o,hash);
 return {kind:mesh.triangles===0?'native-drilling-only':'native-solid-mesh',
  holeDefinitionCount:o.Holes.Count,mesh};
}
function verifyDowelRepresentation(actual,expected){
 if(!productPlanner.equivalent(actual,expected))throw Error('Native dowel representation differs from pinned donor.');
 return actual;
}

// One mounting/readback implementation for the accepted diagnostic and worker.
// Both callers own document authorization, recovery and publication.
function createNativeDowelMount(recipe,hash,donorKey,report){
 const check=(v,m)=>{if(!v)throw Error(m);},eq=productPlanner.equivalent;
 const v=p=>[p.x,p.y,p.z],vec=p=>geometry3d.VectorMake(...p),sub=(a,b)=>a.map((x,i)=>x-b[i]);
 const key='bazis-mcp.section.identity',readIdentity=(o,k)=>objectData.GetObjectUserProperties(o).get(k);
 const representations=new Map();
 const hole=h=>({position:v(h.Position),direction:v(h.Direction),diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode});
 const pose=o=>[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(p=>v(o.ToGlobal(vec(p))));
 function fitting(o,p){
  check(o&&objectTypeChecker.ObjectIsFastener(o)&&!o.List,'Expected rigid native fastener.');
  const actual={name:o.Name,size:v(o.GSize),bounds:{min:v(o.GabMin),max:v(o.GabMax)},pose:pose(o),
   holeDefinitions:Array.from({length:o.Holes.Count},(_,i)=>hole(o.Holes.Items[i])),
   ...(p.datumMode!==undefined?{datumMode:o.DatumMode}:{})};
  check(eq(actual,p),'Native dowel identity, pose or definitions differ.');
  return actual;
 }
 function findDonor(owner,id){
  const found=[];let count=0;
  function walk(o,depth){
   check(depth<=100,'Donor hierarchy too deep.');
   for(let i=0;i<o.Count;i++){
    const c=o.Objects[i];check(++count<=50000,'Donor tree too large.');
    if(objectTypeChecker.ObjectIsFastener(c)&&readIdentity(c,donorKey)===id)found.push(c);
    if(c.List)walk(c,depth+1);
   }
  }
  walk(owner,0);check(found.length===1,'Missing or ambiguous native donor: '+id);return found[0];
 }
 const representation=o=>dowelNativeRepresentation(o,hash);
 function compareRepresentation(o,expected){
  const actual=representation(o);
  report.lastRepresentation={expected,actual};
  return verifyDowelRepresentation(actual,expected);
 }
 function calculate(r){
  const calc=fastenerOperations.NewHoleDrilling(),panels=r.objects.filter(o=>objectTypeChecker.ObjectIsPanel(o)),
   fasteners=r.objects.filter(o=>objectTypeChecker.ObjectIsFastener(o));
  check(panels.length===recipe.panelCount&&panels.length+fasteners.length===r.objects.length,'Unexpected joint probe object.');
  panels.forEach(o=>calc.AddBody(o));fasteners.forEach(o=>calc.AddFastener(o));calc.DrillHoles();
  const ids=new Map(fasteners.map(o=>[String(o.UID),readIdentity(o,key)])),bores=[];
  for(const o of panels){
   const info=calc.Bodies.FindBodyInfo(o);if(!info)continue;
   for(let i=0;i<info.Holes.Count;i++){
    const h=info.Holes.Items[i],fid=ids.get(String(h.Fastener.UID));
    check(fid&&String(h.Body.UID)===String(o.UID),'Unknown drilling association.');
    bores.push({panelId:readIdentity(o,key),fittingId:fid,...hole(h)});
   }
  }
  return bores;
 }
 function difference(actual,expected){
  const left=expected.slice(),extra=[];
  for(const h of actual){const matches=left.map((b,i)=>eq(h,b)?i:-1).filter(i=>i>=0);
   if(matches.length===1)left.splice(matches[0],1);else extra.push(h);}
  return {expected:expected.length,actual:actual.length,missing:left,extra};
 }
 function verifyBores(actual,expected){
  const d=difference(actual,expected);report.lastDrilling=d;
  check(!d.missing.length&&!d.extra.length,'Native calibrated dowel drilling differs.');
 }

 function capture(owner){
  check(representations.size===0,'Dowel donor already captured.');
  for(const d of recipe.donors){
   const o=findDonor(owner,d.id);fitting(o,d.fitting);
   const observed=representation(o);
   if(d.representation!==undefined)verifyDowelRepresentation(observed,d.representation);
   representations.set(d.id,observed);
   report.donorRepresentations.push({id:d.id,...observed});
  }
 }
 function mount(model,block,donorPath,onMount=()=>{}){
  check(representations.size===recipe.donors.length,'Dowel donor not captured.');
  const staging=objects3d.NewBlock('Private dowel donor staging',model);staging.Position=vec([0,0,0]);
  check(modelIOOperations.LoadFileIntoCurrentModel(donorPath,staging),'Native donor import failed.');
  for(const d of recipe.donors){const o=findDonor(staging,d.id);fitting(o,d.fitting);compareRepresentation(o,representations.get(d.id));}
  onMount();
  for(const p of recipe.recipes){
   const source=findDonor(staging,p.source.fittingId),o=objects3d.CloneObject(source,block);
   check(o&&objectTypeChecker.ObjectIsFastener(o),'Native dowel clone failed.');
   objectData.AddObjectUserProperties(o,new Map([[key,p.fittingId]]));
   const a=p.fitting.pose;o.Orient(vec(sub(a[3],a[0])),vec(sub(a[2],a[0])));o.Position=vec(a[0]);
   fitting(o,p.fitting);compareRepresentation(o,representations.get(p.source.fittingId));
  }
  objects3d.DeleteObject(staging);
 }
 function inspect(r,numbered){
  const fittingEvidence=recipe.recipes.map(p=>{
   const o=r.byId.get(p.fittingId),f=fitting(o,p.fitting);
   const observed=compareRepresentation(o,representations.get(p.source.fittingId));
   if(numbered)check(typeof o.ArtPos==='string'&&o.ArtPos.trim().length>0,'Missing native dowel position.');
   return {id:p.fittingId,...f,representation:observed,articlePosition:o.ArtPos};
  });
  const bores=calculate(r);verifyBores(bores,recipe.bores);
  return {panelEvidence:r.panelEvidence,fittingEvidence,bores:recipe.bores.map(h=>bores.find(a=>eq(a,h)))};
 }
 return {capture,mount,inspect,calculate,difference,verifyBores};
}

// Private diagnostic: clone actual native dowels onto the accepted open
// carcass, calculate every bore, then restore the immutable base. Never
// publishes a verified job or saves a model unless exact readback passed.
function runDowelCalibrationProbe(g){
 const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
 const check=(v,m)=>{if(!v)throw Error(m);},same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
 const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),eq=productPlanner.equivalent;
 const now=()=>Date.now(),dir=g.directory,recipe=g.recipe;
 const candidate=path.join(dir,'candidate.b3d'),marker=path.join(dir,'attempted');
 const donorKey='bazis-mcp.hinged.identity';
 function canonical(f){
  check(path.isAbsolute(f)&&same(path.resolve(f),f),'Noncanonical probe path.');
  for(let q=f;;q=path.dirname(q)){
   check(!fs.lstatSync(q).isSymbolicLink(),'Link in probe path.');
   if(path.dirname(q)===q)break;
  }
  check(same(fs.realpathSync(f),f),'Noncanonical probe path.');
 }
 function digest(f){
  canonical(f);const st=fs.statSync(f);check(st.isFile()&&st.nlink===1&&st.size>4&&st.size<=64*1024*1024,'Invalid probe file.');
  const b=fs.readFileSync(f);check(b.length===st.size&&b.subarray(0,4).toString('ascii')==='BZ85','Wrong probe file format.');
  return {bytes:b.length,sha256:hash(b)};
 }
 function verifyCopies(){
  for(const s of [g.base,g.donor])check(eq(digest(s.path),s.file),'Private probe input changed.');
 }
 const scope=(filename=g.base.path)=>{
  check(same(currentFileData.filename,filename)&&!globalThis[Symbol.for('bazis-mcp.resident-host')]&&
   !globalThis[Symbol.for('bazis-mcp.bridge')],'Unexpected probe document or active host.');
  verifyCopies();
 };
 function load(f){verifyCopies();check(modelIOOperations.LoadModelFromFile(f),'Private native load failed.');scope(f);}
 const runtime=()=>createCabinetRuntime({mode:'joint-calibration',layout:recipe.layout});
 const withoutPosition=a=>a.map(({articlePosition,...r})=>r);
 function readPanels(extra,numbered){
  const r=runtime().inspectSectionPanels(recipe.layout,numbered,extra);
  check(eq(withoutPosition(r.panelEvidence),withoutPosition(recipe.baseline)),'Accepted panel geometry or finish changed.');
  return r;
 }
 const report={status:'ProbeFailed',policy:'bare-mdf16-dowel8x30-v1',restored:false,
  contacts:recipe.contacts.length,plannedFittings:recipe.recipes.length,plannedHoles:recipe.bores.length,
  nativeMountVerified:false,physicalMeshVerified:false,donorRepresentations:[],engineeringApproved:false,manufacturingBlankSizesVerified:false,published:false};
 let stage='preflight';
 check(process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9&&
  same(path.dirname(dir),path.join(process.env.LOCALAPPDATA,'BazisMcpLab'))&&/^joint-probe-[a-f0-9]{32}$/.test(path.basename(dir))&&
  same(g.base.path,path.join(dir,'base.b3d'))&&same(g.donor.path,path.join(dir,'donor.b3d'))&&
  Number.isSafeInteger(g.expiresAt)&&g.expiresAt>now()&&g.expiresAt<=now()+3600000&&
  recipe.policy===report.policy&&recipe.nativeMountVerified===false&&recipe.engineeringApproved===false&&
  validateSectionedDraftPlan(recipe.plan,recipe.layout)&&recipe.recipes.length===24&&recipe.bores.length===48&&
  new Set(recipe.recipes.map(r=>r.fittingId)).size===24&&recipe.donors.length===2&&
  recipe.recipes.every(r=>r.calibration===recipe.policy&&r.source.family==='hinged'&&r.source.componentId===g.donor.file.sha256&&
    recipe.donors.some(d=>d.id===r.source.fittingId)&&r.fitting.name==='Шкант 8х30'&&
    r.bores.length===2&&r.bores.every(h=>h.fittingId===r.fittingId&&h.diameterMm>7.999&&h.diameterMm<8.001&&h.drillMode===2))&&
  eq(recipe.recipes.flatMap(r=>r.bores),recipe.bores),
  'Wrong joint calibration scope.');
 scope();check(!fs.existsSync(candidate),'Private candidate already exists.');
 fs.writeFileSync(marker,'1',{flag:'wx'});
 const nativeMount=createNativeDowelMount({...recipe,panelCount:recipe.plan.panels},hash,donorKey,report);
 const {calculate,difference,verifyBores}=nativeMount;
 function inspect(numbered){return nativeMount.inspect(readPanels(24,numbered),numbered);}
 try{
  stage='base';const base=readPanels(0,true);
  check(eq(base.panelEvidence,recipe.baseline),'Accepted baseline numbering differs.');
  verifyBores(calculate(base),[]);
  stage='donor';load(g.donor.path);
  nativeMount.capture(currentFileData.model);
  stage='import';load(g.base.path);const model=currentFileData.model,r=readPanels(0,true);
  nativeMount.mount(model,r.block,g.donor.path,()=>{stage='mount';});scope();
  stage='drilling';inspect(false);
  stage='numbering';nativeMoventoArrange(arrangePositions,model,'allObjects');nativeMoventoArrange(arrangePositions,model,'check');
  const numbered=inspect(true);
  stage='commit';scope();check(now()<g.expiresAt,'Probe authorization expired.');
  historyOperations.CommitCurrentChanges('Private dowel calibration');
  check(eq(inspect(true),numbered),'Native commit changed calibrated geometry.');
  stage='save';scope();check(now()<g.expiresAt&&!fs.existsSync(candidate),'Probe save scope expired or consumed.');
  fs.writeFileSync(path.join(dir,'save-attempted'),'1',{flag:'wx'});
  modelIOOperations.SaveModelToFile(candidate);const file=digest(candidate);scope();
  check(eq(inspect(true),numbered),'Native save changed calibrated geometry.');
  stage='reopen';load(candidate);nativeMoventoArrange(arrangePositions,currentFileData.model,'check');
  check(eq(inspect(true),numbered)&&eq(digest(candidate),file),'Private candidate native reload differs.');
  report.status='DowelCalibrationCompleted';report.nativeMountVerified=true;report.candidateFile=file;
  report.physicalMeshVerified=report.donorRepresentations.length===recipe.donors.length&&
   report.donorRepresentations.every(r=>r.kind==='native-solid-mesh');
  report.inspection=numbered;
 }catch(error){report.stage=stage;report.message=String(error.message).slice(0,400);}
 finally{
  try{load(g.base.path);const base=readPanels(0,true);
   check(eq(base.panelEvidence,recipe.baseline),'Recovered base differs.');
   const recoveryDrilling=difference(calculate(base),[]);check(!recoveryDrilling.actual,'Recovered base has drilling.');verifyCopies();report.restored=true;
  }catch(error){report.status='ProbeFailed';report.nativeMountVerified=false;report.physicalMeshVerified=false;report.recoveryError=String(error.message).slice(0,400);}
  // Full evidence stays private. Keep failure drilling before recovery
  // (restore verification has its own separate zero-bore calculation).
  fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2),{flag:'wx'});
  console.log(JSON.stringify({status:report.status,stage:report.stage??null,message:report.message??null,
   restored:report.restored,contacts:report.contacts,plannedFittings:report.plannedFittings,plannedHoles:report.plannedHoles,
   lastDrilling:report.lastDrilling?{expected:report.lastDrilling.expected,actual:report.lastDrilling.actual,
   missing:report.lastDrilling.missing.length,extra:report.lastDrilling.extra.length}:null,
   nativeMountVerified:report.nativeMountVerified,physicalMeshVerified:report.physicalMeshVerified,
   donorRepresentations:report.donorRepresentations.map(r=>({kind:r.kind,triangles:r.mesh.triangles,holeDefinitionCount:r.holeDefinitionCount})),
   engineeringApproved:false,published:false}));
 }
}
