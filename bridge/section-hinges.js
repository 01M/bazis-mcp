// Native outer-overlay hinges, using the accepted root mount + ReTransform.
// The caller owns the private document grant, commit, save and recovery.
function hingedSectionBasePlan(plan){
 const {frontSides,hingeCatalogId,fronts,hinges,carcassPanels,carcassHoles,...p}=plan;
 return {...p,schemaVersion:4,panels:carcassPanels,calculatedHoles:carcassHoles};
}
// Independent geometry and bore admission. Never trust a prepared recipe
// merely because its counts or source hash agree.
function validateHingedSectionRecipe(plan,layout,joints,calibration,frontRecipe,catalog){
 try{
  const eq=productPlanner.equivalent,base=hingedSectionBasePlan(plan),s=base.spec;
  if(plan.schemaVersion!==5||!validateJoinedSectionRecipe(base,layout,joints,calibration)||
    !/^[a-f0-9]{64}$/.test(plan.hingeCatalogId)||catalog?.file?.sha256!==plan.hingeCatalogId||catalog.datumMode!==2||
    !Array.isArray(plan.frontSides)||plan.frontSides.length<1||plan.frontSides.length>2||
    plan.frontSides.some(x=>x!=='left'&&x!=='right')||new Set(plan.frontSides).size!==plan.frontSides.length||
    plan.fronts!==plan.frontSides.length||plan.hinges!==plan.fronts*2||
    plan.panels!==base.panels+plan.fronts||plan.calculatedHoles!==base.calculatedHoles+plan.hinges*5||
    s.heightMm<400)return false;
  const placements=[],sites=[];
  for(const side of plan.frontSides){
   const left=side==='left',sec=s.sections[left?0:s.sections.length-1],sign=left?1:-1;
   const x0=left?2:s.widthMm-16-sec.openingWidthMm-8+1,
    x1=left?16+sec.openingWidthMm+8-1:s.widthMm-2;
   if(x1-x0<=2)return false;
   const id='front-'+sec.id,h=s.heightMm-4,w=x1-x0;
   placements.push({panelId:id,faceSizeMm:[w,h,16],ownerOriginMm:[x0,2,-18],localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],
    vertical:true,worldMinMm:[x0,2,-18],worldMaxMm:[x1,s.heightMm-2,-2],frontPlaneZ:-18,
    bands:['left','right','bottom','top'].map(edge=>({edge,lengthMm:edge==='left'||edge==='right'?h:w,thicknessMm:1,widthMm:16,clipPanel:true}))});
   const x=left?16:s.widthMm-16,support='side-'+side;
   for(const [i,y] of [100,s.heightMm-100].entries()){
    const fid=id+'-hinge-'+(i+1),hole=(panelId,position,direction,diameterMm,depthMm)=>({panelId,fittingId:fid,position,direction,diameterMm,depthMm,drillMode:2});
    sites.push({id:fid,side,panelId:id,supportPanelId:support,position:[x,y,-2],bores:[
     hole(id,[x+sign*6.5,y,-2],[0,0,-1],35,13),
     ...[-22.5,22.5].map(d=>hole(id,[x+sign*16,y+d,-2],[0,0,-1],2,10)),
     ...[-16,16].map(d=>hole(support,[x,y+d,35],[-sign,0,0],2,10))]});
   }
  }
  if(!eq({placements,sites},frontRecipe))return false;
  const panels=[...layout.placements.map(p=>({id:p.panelId,min:[p.worldMinMm[0]-1000,...p.worldMinMm.slice(1)],
   max:[p.worldMaxMm[0]-1000,...p.worldMaxMm.slice(1)]})),...placements.map(p=>({id:p.panelId,min:p.worldMinMm,max:p.worldMaxMm}))],volumes=[];
  const overlap=(a,b)=>a.min.every((x,i)=>Math.min(a.max[i],b.max[i])-Math.max(x,b.min[i])>0.001);
  for(const h of [...joints.bores,...sites.flatMap(s=>s.bores)]){
   const p=panels.find(p=>p.id===h.panelId),tip=h.position.map((x,i)=>x+h.depthMm*h.direction[i]),r=h.diameterMm/2,
    v={id:h.panelId,min:h.position.map((x,i)=>Math.min(x,tip[i])-(h.direction[i]===0?r:0)),
     max:h.position.map((x,i)=>Math.max(x,tip[i])+(h.direction[i]===0?r:0))};
   if(!p||v.min.some((x,i)=>x<p.min[i]-0.001||v.max[i]>p.max[i]+0.001)||
     panels.some(q=>q.id!==p.id&&overlap(v,q))||volumes.some(q=>q.id===v.id&&overlap(v,q)))return false;
   volumes.push(v);
  }
  return true;
 }catch{return false;}
}
function createNativeSectionHinges(recipe,jointBores,catalog,hash){
 const check=(v,m)=>{if(!v)throw Error(m);},eq=productPlanner.equivalent;
 const v=p=>[p.x,p.y,p.z].map(x=>{check(Number.isFinite(x),'Invalid hinge vector.');return x;});
 const vec=a=>geometry3d.VectorMake(...a),uid=o=>String(o.UID),key='bazis-mcp.section.identity';
 const identity=o=>objectData.GetObjectUserProperties(o).get(key);
 const hole=h=>({position:v(h.Position),direction:v(h.Direction),diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode});
 const pose=o=>[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(p=>v(o.ToGlobal(vec(p))));
 function rows(root,site){
  const out=[],seen=new Set(),carriers=[];
  function walk(o,parentIndex){
   check(out.length<14&&!seen.has(uid(o))&&!objectTypeChecker.ObjectIsPanel(o),'Unexpected hinge tree or panel.');
   seen.add(uid(o));const i=out.length,fastener=objectTypeChecker.ObjectIsFastener(o);
   const item={parentIndex,name:o.Name,kind:fastener?'fastener':o.List?'assembly':'other',pose:pose(o),
    boundsMin:v(o.GabMin),boundsMax:v(o.GabMax),articlePosition:o.ArtPos??null,designation:o.Designation??null};
   if(!o.List){
    item.mesh=compositionMeshEvidence(o,hash);
    check(item.mesh.triangles>0||fastener,'Empty hinge geometry without drilling: '+o.Name);
   }
   if(fastener){
    check(!o.List&&o.Holes.Count===1,'Wrong calibrated hinge carrier.');
    item.holes=[hole(o.Holes.Items[0])];carriers.push(o);
   }
   out.push(item);
   if(o.List)for(let k=0;k<o.Count;k++)walk(o.Objects[k],i);
  }
  walk(root,null);
  check(root.List&&identity(root)===site.id&&eq(out[0].pose[0],site.position)&&out.length===14&&carriers.length===5&&
   out.filter(r=>/\b71B3550\b/.test(r.name)).length===1&&out.filter(r=>/\b173L6100\b/.test(r.name)).length===1,
   'Wrong calibrated hinge hierarchy or root pose.');
  return {rows:out,carriers,ids:seen};
 }
 function calculate(objects,roots){
  const panels=objects.filter(o=>objectTypeChecker.ObjectIsPanel(o)),fasteners=new Map(),ids=new Set();
  for(const p of panels){check(!ids.has(uid(p)),'Duplicate body.');ids.add(uid(p));}
  for(const o of objects.filter(o=>objectTypeChecker.ObjectIsFastener(o))){
   check(typeof identity(o)==='string'&&!ids.has(uid(o)),'Invalid dowel identity.');ids.add(uid(o));fasteners.set(uid(o),{o,id:identity(o)});
  }
  const hingeEvidence=[];
  for(const {root,site} of roots){
   const r=rows(root,site);for(const id of r.ids){check(!ids.has(id),'Duplicate native hinge member.');ids.add(id);}
   for(const o of r.carriers)fasteners.set(uid(o),{o,id:site.id});
   hingeEvidence.push({id:site.id,rows:r.rows});
  }
  const calc=fastenerOperations.NewHoleDrilling();
  panels.forEach(o=>calc.AddBody(o));for(const {o} of fasteners.values())calc.AddFastener(o);calc.DrillHoles();
  const actual=[];
  for(const o of panels){
   const info=calc.Bodies.FindBodyInfo(o);if(!info)continue;
   check(info.Holes.Count<=256,'Unexpected calculated hole count.');
   for(let i=0;i<info.Holes.Count;i++){
    const h=info.Holes.Items[i],f=fasteners.get(uid(h.Fastener));
    check(f&&uid(h.Body)===uid(o),'Unknown native hinge/body association.');
    actual.push({panelId:identity(o),fittingId:f.id,...hole(h)});
   }
  }
  const expected=[...jointBores,...roots.flatMap(r=>r.site.bores)];
  check(actual.length===expected.length&&expected.every(h=>actual.filter(a=>eq(a,h)).length===1)&&
   actual.every(a=>expected.filter(h=>eq(a,h)).length===1),'Combined native hinge/dowel drilling differs.');
  return {bores:expected.map(h=>actual.find(a=>eq(a,h))),hingeEvidence};
 }
 function rootsFor(objects,sites){
  return sites.map(site=>{
   const found=objects.filter(o=>identity(o)===site.id);
   check(found.length===1,'Missing or ambiguous native hinge root.');
   return {root:found[0],site};
  });
 }
 function inspect(r){
  const roots=rootsFor(r.objects,recipe.sites),rootIds=new Set(roots.map(x=>uid(x.root)));
  const base=r.objects.filter(o=>!rootIds.has(uid(o)));
  check(base.every(o=>!o.List&&(objectTypeChecker.ObjectIsPanel(o)||objectTypeChecker.ObjectIsFastener(o))),
   'Unexpected native furniture member.');
  return calculate(base,roots);
 }
 function mount(model,block,byId,verifyInput){
  // No chooser inside a resident worker. Exact calibrated catalog must load
  // by filename; failure stays a failed private job, not a GUI prompt.
  verifyInput();
  const info=fastenerOperations.CreateFurnitureInfo(catalog.filename);
  check(info&&typeof info.FileName==='string'&&info.FileName.toLowerCase()===catalog.filename.toLowerCase()&&
   info.FindDatumMode()===catalog.datumMode,'Calibrated catalog could not be loaded by filename.');
  const members=()=>Array.from({length:block.Count},(_,i)=>block.Objects[i]);
  const original=members(),originalIds=new Set(original.map(uid)),done=[];
  calculate(original,[]);
  for(const site of recipe.sites){
   verifyInput();
   const before=calculate(original,done),support=byId.get(site.supportPanelId),panel=byId.get(site.panelId);
   check(support&&panel&&objectTypeChecker.ObjectIsPanel(support)&&objectTypeChecker.ObjectIsPanel(panel),'Hinge target missing.');
   const mounted=fastenerOperations.MountFurniture(info,{panel1:support,panel2:panel,position:vec(site.position),furnOwner:model});
   check(mounted&&model.Count===2&&Array.from({length:model.Count},(_,i)=>model.Objects[i]).some(o=>uid(o)===uid(mounted))&&
    members().length===original.length+done.length,'Unexpected root mount ownership.');
   objectData.AddObjectUserProperties(mounted,new Map([[key,site.id]]));
   const root={root:mounted,site},atRoot=calculate(original,[...done,root]);
   const oldOwner=mounted.Owner;check(oldOwner,'Missing original hinge owner.');
   historyOperations.RegisterObjectChanging(mounted);mounted.Owner=block;mounted.ReTransform(oldOwner,block);
   const afterMembers=members(),expectedIds=new Set([...originalIds,...done.map(d=>uid(d.root)),uid(mounted)]);
   check(model.Count===1&&afterMembers.length===expectedIds.size&&afterMembers.every(o=>expectedIds.has(uid(o))),
    'Native hinge ownership transfer changed object inventory.');
   done.push(root);
   const after=calculate(original,done);
   check(eq(atRoot,after)&&eq(before.hingeEvidence,after.hingeEvidence.slice(0,-1)),
    'Native hinge reparenting changed geometry, definitions or drilling.');
  }
  verifyInput();return inspect({objects:members()});
 }
 return {mount,inspect};
}
