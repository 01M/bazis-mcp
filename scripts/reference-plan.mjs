// Compile a local reference into a cabinet + catalog section recipe.
// Customer names, paths, geometry and reports stay out of Git.
const near=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<0.001;
const sub=(a,b)=>a.map((n,i)=>n-b[i]);
const add=(a,b)=>a.map((n,i)=>n+b[i]);
const scale=(a,k)=>a.map(n=>n*k);
const equal=(a,b)=>a.length===b.length&&a.every((n,i)=>near(n,b[i]));
const check=(ok,message)=>{if(!ok)throw new Error(message);};
const round=n=>Math.round(n*1000)/1000;
const size=r=>sub(r.bounds.max,r.bounds.min);
const inside=(n,lo,hi)=>n>=lo-0.001&&n<=hi+0.001;

export function indexReference(ref){
  check(ref?.schemaVersion===1&&ref.purpose==='read-only-order-reference'&&ref.apiVersion===9&&
    ref.sourceUnchanged===true&&Array.isArray(ref.rows)&&Array.isArray(ref.calculatedDrilling)&&
    Array.isArray(ref.readIssues)&&ref.readIssues.length===0,'Expected complete native reference.');
  check(ref.rows.length>0&&ref.rows.length<=50000,'Invalid reference size.');
  const byId=new Map(),children=new Map();
  for(const r of ref.rows){
    check(typeof r.uid==='string'&&!byId.has(r.uid),'Duplicate object identity.');
    check(r.parentUid===null||byId.has(r.parentUid),'Invalid parent order.');
    byId.set(r.uid,r);
    if(!children.has(r.parentUid))children.set(r.parentUid,[]);
    children.get(r.parentUid).push(r);
  }
  const direct=r=>children.get(r.uid)??[];
  const descendants=r=>direct(r).flatMap(c=>[c,...descendants(c)]);
  const holes=new Map();
  for(const h of ref.calculatedDrilling){
    check(byId.get(h.panelUid)?.kind==='panel'&&!holes.has(h.panelUid)&&Array.isArray(h.holes)&&
      h.holes.every(b=>byId.get(b.fastenerUid)?.kind==='fastener'),'Invalid drilling identity.');
    holes.set(h.panelUid,h.holes);
  }
  const panels=ref.rows.filter(r=>r.kind==='panel');
  check(panels.every(r=>holes.has(r.uid)&&r.bands.length===r.bandCount&&r.cuts.length===r.cutCount&&
    r.plastics.length===r.plasticCount),'Incomplete panel inventory.');
  return {byId,direct,descendants,holes,panels};
}

function count(values){
  const m=new Map();for(const key of values)m.set(key,(m.get(key)??0)+1);
  return [...m].map(([name,quantity])=>({name,quantity})).sort((a,b)=>b.quantity-a.quantity||a.name.localeCompare(b.name));
}
export function summarizeReference(ref){
  const i=indexReference(ref),p=i.panels;
  const summary={objects:ref.rows.length,panels:p.length,
    fasteners:ref.rows.filter(r=>r.kind==='fastener').length,
    purchasedAssemblies:ref.rows.filter(r=>r.kind==='purchasedAssembly').length,
    bands:p.reduce((n,r)=>n+r.bandCount,0),cuts:p.reduce((n,r)=>n+r.cutCount,0),
    calculatedHoles:[...i.holes.values()].reduce((n,r)=>n+r.length,0),readIssues:ref.readIssues.length};
  check(Object.entries(summary).every(([k,n])=>ref.summary[k]===n),'Reference summary mismatch.');
  return {summary,materials:count(p.map(r=>r.material)),
    veneers:count(p.flatMap(r=>r.plastics.map(f=>f.Material))),
    edgeMaterials:count(p.flatMap(r=>r.bands.map(f=>f.Material))),
    fastenerObjects:count(ref.rows.filter(r=>r.kind==='fastener').map(r=>r.name)),
    cutOperations:count(p.flatMap(r=>r.cuts.map(c=>c.attributes.Name))),
    bentPanels:p.filter(r=>r.bent).length,
    contourElements:count(p.flatMap(r=>r.contour.map(c=>c.type))),
    assemblies:ref.rows.filter(r=>r.productionFlags?.IsAssemblyUnit&&r.list).map(r=>({
      uid:r.uid,name:r.name,sizeMm:size(r).map(round),panels:i.descendants(r).filter(c=>c.kind==='panel').length
    })),
    // Counts describe the native object tree, NOT an orderable bill of materials.
    bomApproved:false,manufacturingBlankSizesVerified:false};
}

function rect(r){
  check(!r.bent&&r.cutCount===0&&r.contour.length===4&&r.contour.every(c=>c.type==='line'),
    'Only rectangular, uncut panels supported in the first module builder.');
  const points=r.contour.flatMap(c=>[c.start,c.end]);
  const min=[0,1].map(i=>Math.min(...points.map(p=>p[i])));
  const max=[0,1].map(i=>Math.max(...points.map(p=>p[i])));
  const corners=[[min[0],min[1]],[max[0],min[1]],[max[0],max[1]],[min[0],max[1]]];
  const edges=new Set(['0:1','1:2','2:3','0:3']);
  for(const c of r.contour){
    const a=corners.findIndex(p=>equal(p,c.start)),b=corners.findIndex(p=>equal(p,c.end));
    check(a>=0&&b>=0&&edges.delete([a,b].sort().join(':')),'Nonrectangular contour.');
  }
  check(edges.size===0&&max.every((n,i)=>n>min[i]),'Invalid rectangle.');
  return {min,max,width:max[0]-min[0],height:max[1]-min[1]};
}
function axes(r){
  const p=r.worldPose;
  check(Array.isArray(p)&&p.length===4&&p.every(a=>a.length===3&&a.every(Number.isFinite)),'Invalid pose.');
  const [x,y,z]=p.slice(1).map(a=>sub(a,p[0]));
  const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
  check([x,y,z].every(a=>near(dot(a,a),1))&&near(dot(x,y),0)&&near(dot(y,z),0)&&near(dot(x,z),0),'Nonrigid panel pose.');
  return {origin:p[0],x,y,z};
}
function normalizedPanel(r,shift){
  const a=axes(r),b=rect(r);
  const position=add(add(add(a.origin,scale(a.x,b.min[0])),scale(a.y,b.min[1])),shift);
  return {id:r.uid,name:r.name,material:r.material,thickness:r.thickness,
    width:b.width,height:b.height,position,localY:a.y,localZ:a.z,
    textureOrientation:r.textureOrientation,frontFace:r.frontFace,
    bands:r.bands.map(band=>{
      check(band.CutIndex===-1&&r.contour[band.ElemIndex],'Unsupported cut band.');
      const edge=r.contour[band.ElemIndex];
      return {...band,start:sub(edge.start,b.min),end:sub(edge.end,b.min)};
    }),plastics:r.plastics,
    expectedBounds:{min:add(r.bounds.min,shift),max:add(r.bounds.max,shift)},expectedSize:r.localSize};
}
const nameOnly=p=>p.split(/[\\/]/).at(-1);
function catalogFile(ref,name){
  const found=ref.catalogCandidates.filter(p=>p.split(/[\\/]/)[0]==='MOVENTO'&&nameOnly(p)===name+'.fr3d');
  check(found.length===1,'Missing or ambiguous local catalog fragment: '+name);
  return found[0];
}

/** Select a complete matched drawer / runner / carcass unit, not by hard-coded UID. */
export function compileMoventoUnit(ref,index=0){
  const i=indexReference(ref);
  check(Number.isSafeInteger(index)&&index>=0,'Invalid module index.');
  const drawers=ref.rows.filter(r=>r.kind==='block'&&r.datumMode===6&&
    /^Ящик, \(фальш\., дно-ДВП\)_\d+ мм\.$/u.test(r.name));
  const candidates=[];
  for(const drawer of drawers){
    const sameOwner=ref.rows.filter(r=>r.parentUid===drawer.parentUid);
    const frame=i.direct(drawer).find(r=>r.kind==='frame');
    const parts=i.direct(drawer).filter(r=>r.kind==='panel');
    const sides=parts.filter(r=>r.name==='Боковина ящика');
    const front=parts.find(r=>r.name==='Фасад ящика');
    if(!frame||sides.length!==2||!front||parts.length!==6)continue;
    const origin=drawer.worldPose[0];
    const runners=sameOwner.filter(r=>r.kind==='block'&&r.datumMode===6&&
      /^Направляющая_MOVENTO, L=\d+, TIP-ON_BLUMOTION, 40 кг\.\r/u.test(r.name)&&
      near(r.worldPose[0][0],origin[0]));
    const cabinet=sameOwner.filter(r=>r.kind==='block'&&r.productionFlags.IsAssemblyUnit&&r.uid!==drawer.uid&&
      i.direct(r).filter(p=>p.kind==='panel').length===7&&
      inside(origin[0],r.bounds.min[0],r.bounds.max[0])&&
      inside(origin[0]+frame.localSize[0],r.bounds.min[0],r.bounds.max[0])&&
      inside(origin[1],r.bounds.min[1],r.bounds.max[1])&&
      inside(origin[2],r.bounds.min[2],r.bounds.max[2]));
    if(runners.length===1&&cabinet.length===1)candidates.push({drawer,runner:runners[0],cabinet:cabinet[0],frame,parts,front,sides});
  }
  check(index<candidates.length,'No matching MOVENTO drawer unit at requested index.');
  const {drawer,runner,cabinet,frame,parts,front,sides}=candidates[index];
  const runnerFrame=i.direct(runner).find(r=>r.kind==='frame');
  check(runnerFrame&&near(frame.localSize[0],runnerFrame.localSize[0]),'Runner section width mismatch.');
  const nominal=Number(drawer.name.match(/_(\d+) мм\./u)[1]);
  check(runner.name.includes('L='+nominal+',')&&sides.every(r=>near(r.localSize[0],nominal-10)),
    'Drawer/runner length mismatch.');
  const shift=sub([1000,0,0],cabinet.bounds.min);
  const section=(r,f)=>({name:r.name,relativeCatalogFile:catalogFile(ref,r.name.split('\r')[0]),
    position:add(r.worldPose[0],shift),boxSize:f.localSize,expectedFrameSize:f.localSize});
  const runnerSection=section(runner,runnerFrame);
  const drawerSection={name:drawer.name,position:add(drawer.worldPose[0],shift),boxSize:frame.localSize,
    panels:parts.map(r=>normalizedPanel(r,shift))};
  const walls=i.direct(cabinet).filter(r=>r.kind==='panel').map(r=>normalizedPanel(r,shift));
  const article=runner.name.split('\r')[1];
  const targetFasteners=new Set(i.descendants(runner).filter(r=>r.kind==='fastener').map(r=>r.uid));
  // Preserve actual native hardware, not newly invented drilling carriers.
  // Import the hash-matched reference into a private staging block and clone
  // only these fittings. Native identities can be regenerated on import.
  const joinery=[cabinet,drawer].flatMap((owner,j)=>i.descendants(owner).filter(r=>r.kind==='fastener').map(r=>{
    const a=axes(r);
    check(!r.list&&r.holeDefinitions.length>0,'Unsupported reference fitting.');
    return {id:r.uid,name:r.name,group:j===0?'carcass':'drawer',
      sourcePose:r.worldPose,sourceBounds:r.bounds,size:r.localSize,
      position:add(a.origin,shift),localY:a.y,localZ:a.z,
      expectedBounds:{min:add(r.bounds.min,shift),max:add(r.bounds.max,shift)},holeDefinitions:r.holeDefinitions};
  }));
  const panelIds=new Set([...walls,...drawerSection.panels].map(r=>r.id));
  const joiningIds=new Set(joinery.map(r=>r.id));
  check(joinery.length>0,'No reference joinery.');
  const expectedJoineryHoles=[];
  for(const [panelId,holes] of i.holes){
    for(const h of holes){
      const inUnit=panelIds.has(panelId),isJoinery=joiningIds.has(h.fastenerUid),isRunner=targetFasteners.has(h.fastenerUid);
      check(inUnit===(isJoinery||isRunner),'Selected unit has drilling crossing its boundaries.');
      if(isJoinery)expectedJoineryHoles.push({panelId,fittingId:h.fastenerUid,position:add(h.position,shift),
        direction:h.direction,diameterMm:h.diameterMm,depthMm:h.depthMm,drillMode:h.drillMode});
    }
  }
  const runnerHoles=[...walls,...drawerSection.panels].flatMap(p=>i.holes.get(p.id).filter(h=>targetFasteners.has(h.fastenerUid)).map(h=>({
    panelId:p.id,position:add(h.position,shift),direction:h.direction,diameterMm:h.diameterMm,depthMm:h.depthMm,drillMode:h.drillMode
  })));
  check(runnerHoles.length>0,'Missing observed runner drilling.');
  return {schemaVersion:1,purpose:'reference-derived-movento-module-draft',unitCount:candidates.length,
    openingWidthMm:round(frame.localSize[0]),nominalLengthMm:nominal,
    carcassSizeMm:size(cabinet).map(round),walls,drawer:drawerSection,runner:runnerSection,
    referenceDrawerParts:parts.map(r=>({name:r.name,sizeMm:r.localSize.map(round),thickness:r.thickness,
      bands:r.bandCount,veneers:r.plasticCount,holes:i.holes.get(r.uid).length})),
    referenceJoinery:count(joinery.map(r=>r.name)),joinery,expectedJoineryHoles,
    source:ref.source,
    expectedRunnerArticle:article,expectedRunnerHoles:runnerHoles,
    // Native clones retain the actual fitting geometry and local bore definitions.
    // This is a fixed reference reconstruction, not generalized joinery rules.
    exclusions:['parametric adaptation to other dimensions','engineering approval','production documents']};
}


/** Independent width oracle. The initial 80–100% range is a draft scope,
 * not a manufacturer limit. All fittings are rigid; only panels spanning
 * both elastic planes change size. Reference poses remain available for import.
 */
export function resizeMoventoWidth(base,targetWidthMm,planeOverride){
  const original=base.carcassSizeMm[0];
  check(Number.isFinite(targetWidthMm)&&near(targetWidthMm*10,Math.round(targetWidthMm*10)),
    'Width must be a finite number in 0.1 mm increments.');
  const draft=JSON.parse(JSON.stringify(base));
  if(near(original,targetWidthMm))return draft;
  check(targetWidthMm>=original*0.8-0.001&&targetWidthMm<original,
    'Width outside initial narrowing draft scope (80–100% of reference).');
  const left=Math.min(...base.walls.map(p=>p.expectedBounds.min[0]));
  const right=Math.max(...base.walls.map(p=>p.expectedBounds.max[0]));
  check(near(right-left,original),'Carcass width inconsistent with reference bounds.');
  const delta=targetWidthMm-original,planes=planeOverride??[left+original/4,left+3*original/4];
  check(Array.isArray(planes)&&planes.length===2&&planes.every(Number.isFinite)&&
    left<planes[0]&&planes[0]<planes[1]&&planes[1]<right,'Invalid elastic plane positions.');
  const move=(a,d)=>[a[0]+d,a[1],a[2]];
  const zone=x=>x<planes[0]?0:x>planes[1]?1:0.5;
  const rigid=(b,a)=>{
    check(planes.every(x=>x<=b.min[0]+0.001||x>=b.max[0]-0.001),'A rigid object crosses an elastic plane.');
    check(zone((b.min[0]+b.max[0])/2)===a,'Rigid origin and bounds have different anchors.');
    return {min:move(b.min,delta*a),max:move(b.max,delta*a)};
  };
  const roles={left:0,right:0,span:0};
  for(const p of [...draft.walls,...draft.drawer.panels]){
    const b=p.expectedBounds;
    const x=[p.localY[1]*p.localZ[2]-p.localY[2]*p.localZ[1],
      p.localY[2]*p.localZ[0]-p.localY[0]*p.localZ[2],
      p.localY[0]*p.localZ[1]-p.localY[1]*p.localZ[0]];
    if(equal(x,[1,0,0])&&b.min[0]<planes[0]&&b.max[0]>planes[1]){
      check(near(b.max[0]-b.min[0],p.width)&&near(p.expectedSize[0],p.width)&&p.width+delta>0,
        'Spanning panel has inconsistent contour or width.');
      const edge=point=>{
        check(near(point[0],0)||near(point[0],p.width),'Unsupported band endpoint.');
        return [near(point[0],p.width)?point[0]+delta:point[0],point[1]];
      };
      p.bands=p.bands.map(b=>({...b,start:edge(b.start),end:edge(b.end)}));
      p.width+=delta;p.expectedSize[0]+=delta;p.expectedBounds.max[0]+=delta;roles.span++;
    }else{
      check(near(Math.abs(p.localZ[0]),1)&&near(x[0],0)&&near(p.localY[0],0),'Unsupported side panel orientation.');
      const a=zone((b.min[0]+b.max[0])/2);
      check(a===0||a===1,'Unsupported middle side panel.');
      p.expectedBounds=rigid(b,a);p.position=move(p.position,delta*a);roles[a===0?'left':'right']++;
    }
  }
  check(roles.span===9&&roles.left===2&&roles.right===2,'Unsupported panel topology.');
  const anchors=new Map(),anchorCounts=[0,0,0];
  for(const f of draft.joinery){
    const a=zone(f.position[0]);f.expectedBounds=rigid(f.expectedBounds,a);
    f.position=move(f.position,delta*a);anchors.set(f.id,a);anchorCounts[a*2]++;
  }
  for(const h of draft.expectedJoineryHoles){
    check(anchors.has(h.fittingId),'Unknown fitting in bore recipe.');
    h.position=move(h.position,delta*anchors.get(h.fittingId));
  }
  const panelMap=new Map([...draft.walls,...draft.drawer.panels].map(p=>[p.id,p]));
  for(const h of draft.expectedRunnerHoles){
    const a=zone(h.position[0]);check(a!==0.5,'Unsupported centre runner bore.');
    h.position=move(h.position,delta*a);
  }
  for(const h of [...draft.expectedJoineryHoles,...draft.expectedRunnerHoles]){
    const b=panelMap.get(h.panelId)?.expectedBounds;
    check(b,'Unknown target panel.');
    const end=h.position[0]+h.direction[0]*h.depthMm;
    check([h.position[0],end].every(x=>inside(x,b.min[0],b.max[0])),'Adapted bore axis leaves panel along X.');
  }
  const opening=base.openingWidthMm+delta;
  // Screening envelope for standard round synchronization linkage T60.1125W
  // (Blum catalogue 2027/28, p.520). Not verification of load/accessories.
  check(opening>=314&&opening<=1392,'Opening outside screened MOVENTO synchronization envelope.');
  check(near(base.runner.boxSize[0],base.openingWidthMm)&&near(base.drawer.boxSize[0],base.openingWidthMm)&&
    near(base.runner.expectedFrameSize[0],base.openingWidthMm),'Inconsistent section width.');
  draft.carcassSizeMm[0]=targetWidthMm;draft.openingWidthMm=round(opening);
  draft.runner.boxSize[0]+=delta;draft.runner.expectedFrameSize[0]+=delta;draft.drawer.boxSize[0]+=delta;
  draft.widthAdaptation={originalWidthMm:original,targetWidthMm,deltaMm:delta,planesWorldX:planes,roles,anchorCounts};
  draft.exclusions=draft.exclusions.filter(x=>x!=='parametric adaptation to other dimensions');
  draft.exclusions.push('height/depth adaptation','new hardware counts and load/clearance approval');
  return draft;
}


// Compare incremental template adaptation with the absolute reference oracle.
export function planTemplateBatch(base,seed,widths){
  check(Array.isArray(widths)&&widths.length>=2&&widths.length<=8&&
    new Set(widths).size===widths.length,'Batch requires 2–8 distinct widths.');
  return planTemplateWidths(base,seed,widths);
}

export function planTemplateWidth(base,seed,width){
  return planTemplateWidths(base,seed,[width])[0];
}

function planTemplateWidths(base,seed,widths){
  const seedWidth=seed.carcassSizeMm[0];
  check(seed.widthAdaptation&&seedWidth<base.carcassSizeMm[0],'Expected a resized elastic template.');
  check(equivalent(seed,resizeMoventoWidth(base,seedWidth)),'Template recipe differs from reference oracle.');
  const geometry=p=>({walls:p.walls,drawer:p.drawer,runner:p.runner,joinery:p.joinery,
    expectedJoineryHoles:p.expectedJoineryHoles,expectedRunnerHoles:p.expectedRunnerHoles,
    carcassSizeMm:p.carcassSizeMm,openingWidthMm:p.openingWidthMm,source:p.source});
  return widths.map(width=>{
    check(Number.isFinite(width)&&width<seedWidth,'Batch width must be smaller than the accepted template.');
    const plan=resizeMoventoWidth(base,width);
    // Do not reclassify fittings using the narrower carcass quartiles.
    // The left and right planes are carried with their rigid edge zones.
    // The full independent absolute oracle still decides equivalence.
    const originalPlanes=seed.widthAdaptation.planesWorldX;
    const transitionPlanes=[originalPlanes[0],originalPlanes[1]+seed.widthAdaptation.deltaMm];
    const incremental=resizeMoventoWidth(seed,width,transitionPlanes);
    check(equivalent(geometry(plan),geometry(incremental)),'Incremental template anchors differ from absolute oracle.');
    return {plan,transition:incremental.widthAdaptation};
  });
}

export function equivalent(a,b){
  if(typeof a==='number'||typeof b==='number')return typeof a==='number'&&typeof b==='number'&&near(a,b);
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  if(Array.isArray(a)){
    if(a.length!==b.length)return false;
    // Reject coordinate mismatches before allocating keys. Equal coordinates
    // alone cannot prove that sparse slots or named array fields agree.
    let checked=0;
    while(checked<a.length&&typeof a[checked]==='number'&&typeof b[checked]==='number'){
      if(!near(a[checked],b[checked]))return false;
      checked++;
    }
    const left=Object.keys(a),right=Object.keys(b);
    if(left.length!==right.length)return false;
    // Object.keys lists array indices first in increasing order. The prefix
    // is dense only if the last checked index occupies its own key position.
    const last=String(checked-1);
    if(checked&&(left[checked-1]!==last||right[checked-1]!==last))checked=0;
    for(let i=checked;i<left.length;i++){
      const k=left[i];
      if(k!==right[i]&&!Object.prototype.propertyIsEnumerable.call(b,k))return false;
      if(!equivalent(a[k],b[k]))return false;
    }
    return true;
  }
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equivalent(a[k],b[k]));
}


// Keep this independent of the geometry recipe so previously accepted
// template plans remain valid without a migration or historical B3D import.
export function compileProductionProfile(ref,recipe){
  const i=indexReference(ref),keys=['IsAssemblyUnit','UseInDocs','UseInCutting','UseInCNC','UseInEstimate'];
  const flags=r=>{
    check(r&&keys.every(k=>typeof r.productionFlags?.[k]==='boolean'),'Missing reference production flags.');
    return Object.fromEntries(keys.map(k=>[k,r.productionFlags[k]]));
  };
  const walls=recipe.walls,drawer=recipe.drawer.panels;
  const owner=parts=>{
    const owners=new Set(parts.map(p=>i.byId.get(p.id)?.parentUid));
    check(owners.size===1,'Ambiguous reference assembly owner.');
    const r=i.byId.get([...owners][0]);
    check(r?.kind==='block','Expected reference assembly block.');
    return flags(r);
  };
  return {groups:{carcass:owner(walls),drawer:owner(drawer)},
    panels:Object.fromEntries([...walls,...drawer].map(p=>[p.id,flags(i.byId.get(p.id))])),
    joinery:Object.fromEntries(recipe.joinery.map(p=>[p.id,flags(i.byId.get(p.id))]))};
}


// Second family: an intact, closed, rectangular two-door reference subtree.
export function compileHingedUnit(ref,index=0){
  const i=indexReference(ref);
  check(Number.isSafeInteger(index)&&index>=0,'Invalid hinged module index.');
  const candidates=ref.rows.filter(r=>r.kind==='block'&&r.productionFlags?.IsAssemblyUnit&&
    /^Шкаф(?:\s|$)/u.test(r.name)&&i.direct(r).some(p=>p.kind==='panel'&&p.name==='Боковина левая')&&
    i.direct(r).some(p=>p.kind==='panel'&&p.name==='Боковина правая')&&
    i.descendants(r).filter(p=>p.kind==='panel'&&/^Фасад(?:\s|$)/u.test(p.name)).length===2);
  check(index<candidates.length,'No matching hinged storage module.');
  const root=candidates[index],sourceRows=[root,...i.descendants(root)],ids=new Set(sourceRows.map(r=>r.uid));
  const panels=sourceRows.filter(r=>r.kind==='panel'),fasteners=sourceRows.filter(r=>r.kind==='fastener');
  const a=axes(root);
  check(equal(a.x,[1,0,0])&&equal(a.y,[0,1,0])&&equal(a.z,[0,0,1]),'Hinged root must have aligned axes.');
  check(root.datumMode===0&&sourceRows.every(r=>['panel','fastener','block'].includes(r.kind)),
    'Unsupported hinged subtree geometry.');
  for(const r of panels)rect(r);
  const doors=panels.filter(r=>/^Фасад(?:\s|$)/u.test(r.name)),shelves=panels.filter(r=>r.name==='Полка');
  const hinges=fasteners.filter(r=>r.name.includes('71B3550'));
  check(shelves.length>0&&hinges.length>=4&&hinges.length%2===0,'Incomplete hinged assembly.');
  const sourceHoles=[];
  for(const [panelId,holes] of i.holes)for(const h of holes){
    const panel=ids.has(panelId),fitting=ids.has(h.fastenerUid);
    check(panel===fitting,'Hinged module has cross-boundary drilling.');
    if(panel)sourceHoles.push({panelId,fittingId:h.fastenerUid,position:h.position,direction:h.direction,
      diameterMm:h.diameterMm,depthMm:h.depthMm,drillMode:h.drillMode});
  }
  check(sourceHoles.length>0,'Missing hinged drilling evidence.');
  const carcassSizeMm=size(root).map(round);
  check(carcassSizeMm.every(x=>x>0)&&equal(root.localSize,carcassSizeMm),'Hinged assembly size mismatch.');
  const sideWidths=i.direct(root).filter(r=>r.kind==='panel'&&/^Боковина (левая|правая)$/u.test(r.name))
    .map(r=>r.bounds.max[0]-r.bounds.min[0]);
  check(sideWidths.length===2,'Missing side geometry.');
  return {family:'hinged',schemaVersion:1,source:ref.source,unitCount:candidates.length,rootId:root.uid,
    carcassSizeMm,openingWidthMm:round(carcassSizeMm[0]-sideWidths[0]-sideWidths[1]),sourceRows,sourceHoles,
    summary:{panels:panels.length,joinery:fasteners.length,calculatedHoles:sourceHoles.length,
      bands:panels.reduce((s,r)=>s+r.bandCount,0),veneers:panels.reduce((s,r)=>s+r.plasticCount,0),
      doors:doors.length,shelves:shelves.length,hinges:hinges.length}};
}

export function resizeHingedWidth(base,widthMm){
  check(base.family==='hinged','Wrong construction family.');
  const root=base.sourceRows[0],original=base.carcassSizeMm[0];
  check(Number.isFinite(widthMm)&&near(widthMm*10,Math.round(widthMm*10))&&widthMm>=original*0.8-0.001&&widthMm<=original,
    'Hinged width outside initial narrowing scope.');
  const delta=widthMm-original,lo=root.bounds.min,planes=[original/4,original*3/4];
  const relative=p=>sub(p,lo);
  const zone=x=>x<planes[0]?0:x>planes[1]?1:0.5;
  const transform=p=>{const q=relative(p);return [q[0]+delta*zone(q[0]),q[1],q[2]];};
  const move=(p,a)=>{const q=relative(p);return [q[0]+delta*a,q[1],q[2]];};
  const anchors=new Map();
  const rows=base.sourceRows.map(r=>{
    const xmin=r.bounds.min[0]-lo[0],xmax=r.bounds.max[0]-lo[0],a=zone((xmin+xmax)/2);
    const crossings=planes.filter(x=>x>xmin+0.001&&x<xmax-0.001).length;
    const bounds={min:transform(r.bounds.min),max:transform(r.bounds.max)};
    const row={id:r.uid,parentId:r.uid===base.rootId?null:r.parentUid,kind:r.kind,name:r.name,
      flags:r.productionFlags,additionalMaterials:r.additionalMaterials,bounds};
    if(r.kind==='fastener'){
      check(crossings===0&&zone(xmin)===zone(xmax),'Rigid hardware crosses hinged elastic plane.');
      anchors.set(r.uid,a);
      Object.assign(row,{size:r.localSize,pose:r.worldPose.map(p=>move(p,a)),holeDefinitions:r.holeDefinitions,datumMode:r.datumMode});
    }else if(r.kind==='panel'){
      const v=axes(r),b=rect(r);
      check(near(Math.abs(v.x[0]),1)||near(Math.abs(v.z[0]),1),'Unsupported angled hinged panel.');
      check(near(v.y[0],0)&&(!crossings||near(v.x[0],1)),'Unsupported panel deformation axis.');
      const world=p=>add(add(v.origin,scale(v.x,p[0])),scale(v.y,p[1]));
      const edges=r.contour.map(c=>[transform(world(c.start)),transform(world(c.end))]);
      const sz=r.localSize.slice();if(crossings)sz[0]+=delta*crossings/2;
      check(sz.every(n=>n>0)&&b.width+delta*crossings/2>0,'Collapsed hinged panel.');
      Object.assign(row,{size:sz,axes:[v.x,v.y,v.z],edges,material:r.material,thickness:r.thickness,
        frontFace:r.frontFace,textureOrientation:r.textureOrientation,plastics:r.plastics,
        bands:r.bands.map(b=>{const {ElemIndex,...attrs}=b;check(b.CutIndex===-1&&edges[ElemIndex],'Unsupported hinged band.');
          return {edge:edges[ElemIndex],attrs};})});
    }else row.datumMode=r.datumMode;
    return row;
  });
  const panels=new Map(rows.filter(r=>r.kind==='panel').map(r=>[r.id,r]));
  const bores=base.sourceHoles.map(h=>{
    check(anchors.has(h.fittingId),'Unknown hinged fitting.');
    const position=move(h.position,anchors.get(h.fittingId)),b=panels.get(h.panelId)?.bounds;
    check(b&&[position[0],position[0]+h.direction[0]*h.depthMm].every(x=>inside(x,b.min[0],b.max[0])),
      'Hinged bore axis leaves panel along X.');
    return {...h,position};
  });
  const draft={family:'hinged',source:base.source,rootId:base.rootId,carcassSizeMm:[widthMm,...base.carcassSizeMm.slice(1)],
    openingWidthMm:round(base.openingWidthMm+delta),originalWidthMm:original,delta,planes,
    sourceRoot:{name:root.name,pose:root.worldPose,bounds:root.bounds},
    normalizedRootPose:root.worldPose.map(relative),rows,bores,summary:base.summary};
  validateHingedDraft(draft);return draft;
}


// Independently validate the bounded axis-aligned hinged draft before and after
// deformation. This is not a load, tool-access or manufacturing approval.
export function validateHingedDraft(plan){
  const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
  const rows=new Map(),panels=[];
  check(vector(plan.carcassSizeMm)&&plan.carcassSizeMm.every(x=>x>0)&&
    Number.isFinite(plan.openingWidthMm)&&plan.openingWidthMm>0&&plan.openingWidthMm<plan.carcassSizeMm[0]&&
    Array.isArray(plan.rows)&&Array.isArray(plan.bores),'Invalid hinged draft');
  for(const r of plan.rows){
    check(typeof r.id==='string'&&!rows.has(r.id)&&['panel','fastener','block'].includes(r.kind)&&
      vector(r.bounds?.min)&&vector(r.bounds?.max)&&r.bounds.max.every((x,i)=>x>=r.bounds.min[i]),'Invalid hinged draft row');
    check(r.bounds.min.every((x,i)=>inside(x,0,plan.carcassSizeMm[i]))&&
      r.bounds.max.every((x,i)=>inside(x,0,plan.carcassSizeMm[i])),'Hinged object outside carcass envelope');
    if(plan.rootId)check(r.id===plan.rootId?r.parentId===null:rows.get(r.parentId)?.kind==='block','Invalid hinged hierarchy');
    rows.set(r.id,r);
    if(r.kind==='panel'){
      check(vector(r.size)&&r.size.every(x=>x>0)&&Array.isArray(r.axes)&&r.axes.length===3&&r.axes.every(vector),
        'Invalid hinged panel dimensions or axes');
      const [x,y,z]=r.axes,indices=r.axes.map(a=>a.findIndex(v=>near(Math.abs(v),1)));
      const cross=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
      check(new Set(indices).size===3&&indices.every((k,i)=>k>=0&&r.axes[i].every((v,j)=>j===k||near(v,0)))&&
        equal(cross,z),'Hinged panel is not a right-handed axis-aligned rectangle');
      check(r.size.every((n,i)=>near(n,r.bounds.max[indices[i]]-r.bounds.min[indices[i]])),'Panel local dimensions differ from world bounds');
      check(Array.isArray(r.edges)&&r.edges.length===4&&r.edges.every(e=>Array.isArray(e)&&e.length===2&&e.every(vector)),'Invalid panel contour');
      const points=r.edges.flat(),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0),project=v=>[dot(v,x),dot(v,y)];
      const local=points.map(project),lo=[0,1].map(i=>Math.min(...local.map(v=>v[i]))),hi=[0,1].map(i=>Math.max(...local.map(v=>v[i])));
      const corners=[[lo[0],lo[1]],[hi[0],lo[1]],[hi[0],hi[1]],[lo[0],hi[1]]],remaining=new Set(['0:1','1:2','2:3','0:3']);
      check(near(hi[0]-lo[0],r.size[0])&&near(hi[1]-lo[1],r.size[1])&&
        points.every(v=>near(dot(v,z),dot(points[0],z))&&v.every((n,i)=>inside(n,r.bounds.min[i],r.bounds.max[i]))),'Panel contour extent or plane differs');
      for(const e of r.edges){const [a,b]=e.map(v=>corners.findIndex(c=>equal(c,project(v))));
        check(a>=0&&b>=0&&remaining.delete([a,b].sort().join(':')),'Invalid rectangle edge topology');}
      check(!remaining.size,'Incomplete rectangular contour');
      check(Array.isArray(r.bands)&&r.bands.every(b=>r.edges.some(e=>equivalent(e,b.edge)||equivalent(e,[b.edge[1],b.edge[0]]))),
        'Edge treatment detached from contour');
      check(!panels.some(p=>[0,1,2].every(i=>Math.min(p.bounds.max[i],r.bounds.max[i])-Math.max(p.bounds.min[i],r.bounds.min[i])>0.001)),
        'Overlapping hinged panel volumes');
      panels.push(r);
    }
    if(r.kind==='fastener')axes({worldPose:r.pose});
  }
  if(plan.rootId)check(rows.get(plan.rootId)?.kind==='block'&&equivalent(rows.get(plan.rootId).bounds,{min:[0,0,0],max:plan.carcassSizeMm}),'Root envelope differs from requested dimensions');
  check(plan.summary&&plan.summary.panels===panels.length&&plan.summary.calculatedHoles===plan.bores.length&&
    plan.summary.joinery===[...rows.values()].filter(r=>r.kind==='fastener').length,'Hinged summary differs from inventory');
  const seen=[];
  for(const h of plan.bores){
    const p=rows.get(h.panelId),f=rows.get(h.fittingId);
    check(p?.kind==='panel'&&f?.kind==='fastener'&&vector(h.position)&&vector(h.direction)&&
      near(Math.hypot(...h.direction),1)&&Number.isFinite(h.diameterMm)&&h.diameterMm>0&&
      Number.isFinite(h.depthMm)&&h.depthMm>0&&[1,2].includes(h.drillMode),'Invalid hinged bore definition');
    const unitDirection=scale(h.direction,1/Math.hypot(...h.direction));
    const tip=add(h.position,scale(unitDirection,h.depthMm));
    check(h.position.every((x,i)=>inside(x,p.bounds.min[i],p.bounds.max[i]))&&
      (h.drillMode===1||tip.every((x,i)=>inside(x,p.bounds.min[i],p.bounds.max[i]))),'Hinged bore axis leaves panel in 3D');
    if(h.drillMode===2){
      // A blind tip must stop before the first opposing boundary along the
      // actual unit drilling ray, including non-cardinal axes. A tangent
      // coordinate alone is not an exit boundary.
      const exit=Math.min(...unitDirection.map((d,i)=>Math.abs(d)<1e-9?Infinity:
        ((d>0?p.bounds.max[i]:p.bounds.min[i])-h.position[i])/d));
      check(Number.isFinite(exit)&&exit-h.depthMm>0.001,'Hinged blind bore reaches opposite face');
    }
    check(!seen.some(b=>equivalent(b,h)),'Duplicate hinged bore');seen.push(h);
  }
}

/** Fixed-width clean seed depth oracle; never stretch rigid fittings. */
export function resizeHingedDepth(seed,depthMm){
  check(seed.family==='hinged'&&!seed.depthAdaptation,'Expected a width-only hinged seed.');
  validateHingedDraft(seed);
  const original=seed.carcassSizeMm[2],delta=depthMm-original,plane=original/2;
  check(Number.isFinite(depthMm)&&near(depthMm*10,Math.round(depthMm*10))&&
    depthMm>=original*0.8-0.001&&depthMm<=original,'Hinged depth outside initial narrowing scope.');
  const zone=z=>z>plane?1:0,onPlane=z=>Math.abs(z-plane)<=0.001;
  const move=(p,a)=>[p[0],p[1],p[2]+a*delta],transform=p=>move(p,zone(p[2]));
  const anchors=new Map();
  const rows=seed.rows.map(r=>{
    const lo=r.bounds.min[2],hi=r.bounds.max[2];
    check(!onPlane(lo)&&!onPlane(hi),'Object touches hinged depth elastic plane.');
    const crossing=zone(lo)!==zone(hi);
    const bounds={min:transform(r.bounds.min),max:transform(r.bounds.max)};
    check(bounds.max.every((n,i)=>n>=bounds.min[i]-0.001),'Collapsed depth bounds.');
    const result={...r,bounds};
    if(r.kind==='fastener'){
      check(!crossing,'Rigid hardware crosses hinged depth elastic plane.');
      const a=zone(lo);anchors.set(r.id,a);result.pose=r.pose.map(p=>move(p,a));
    }else if(r.kind==='panel'){
      const dimension=r.axes.findIndex(a=>near(Math.abs(a[2]),1));
      check(dimension>=0&&r.axes.every((a,i)=>i===dimension||near(a[2],0)),'Unsupported angled hinged depth panel.');
      check(!crossing||dimension<2,'Depth plane crosses panel thickness.');
      check(r.edges.every(edge=>edge.every(p=>!onPlane(p[2]))),'Panel contour touches depth plane.');
      result.size=r.size.slice();
      if(crossing)result.size[dimension]+=delta;
      check(result.size.every(n=>n>0),'Collapsed hinged depth panel.');
      result.edges=r.edges.map(e=>e.map(transform));
      result.bands=r.bands.map(b=>({...b,edge:b.edge.map(transform)}));
      if(crossing){
        const zs=result.edges.flat().map(p=>p[2]);
        check(near(Math.max(...zs)-Math.min(...zs),result.size[dimension]),'Depth contour extent differs from expected local size.');
      }
    }else check(r.kind==='block','Unsupported depth object.');
    return result;
  });
  const panels=new Map(rows.filter(r=>r.kind==='panel').map(r=>[r.id,r]));
  const bores=seed.bores.map(h=>{
    check(anchors.has(h.fittingId),'Unknown hinged depth fitting.');
    const a=anchors.get(h.fittingId),end=add(h.position,scale(h.direction,h.depthMm));
    check(!onPlane(h.position[2])&&!onPlane(end[2])&&zone(h.position[2])===a&&zone(end[2])===a,
      'Bore crosses hinged depth elastic plane or differs from rigid anchor.');
    const position=move(h.position,a),b=panels.get(h.panelId)?.bounds,tip=add(position,scale(h.direction,h.depthMm));
    check(b&&[position[2],tip[2]].every(z=>inside(z,b.min[2],b.max[2])),'Hinged bore axis leaves panel along depth.');
    return {...h,position};
  });
  const draft={...seed,carcassSizeMm:[seed.carcassSizeMm[0],seed.carcassSizeMm[1],depthMm],rows,bores,
    depthAdaptation:{axis:'z',planeMm:plane,originalDepthMm:original,deltaMm:delta}};
  validateHingedDraft(draft);return draft;
}


/** Absolute reference width oracle plus a checked incremental transition from a clean seed.
 * The old quarter planes belong to the ORIGINAL reference, not the narrower seed.
 * Verify every transformed native expectation against the absolute target before authorizing.
 */
export function planHingedSeedWidth(base,seed,widthMm){
  const from=seed.carcassSizeMm[0],original=base.carcassSizeMm[0];
  check(seed.family==='hinged'&&!seed.depthAdaptation&&!seed.widthTransition&&
    equivalent(seed,resizeHingedWidth(base,from)),'Expected independently matched width-only seed.');
  check(Number.isFinite(widthMm)&&widthMm<=from,'Target width exceeds clean seed.');
  const target=resizeHingedWidth(base,widthMm);
  if(widthMm===from)return target;
  const delta=widthMm-from,previousDelta=from-original;
  const planes=[seed.planes[0],seed.planes[1]+previousDelta/2];
  check(planes[0]>0&&planes[1]>planes[0]&&planes[1]<from,'Invalid incremental width planes.');
  const zone=x=>x<planes[0]?0:x>planes[1]?1:0.5;
  const onPlane=x=>planes.some(p=>near(x,p));
  const move=(p,a)=>[p[0]+delta*a,p[1],p[2]],transform=p=>move(p,zone(p[0]));
  const anchors=new Map();
  const expected=seed.rows.map(r=>{
    const lo=r.bounds.min[0],hi=r.bounds.max[0];
    check(!onPlane(lo)&&!onPlane(hi),'Seed object touches incremental width plane.');
    const bounds={min:transform(r.bounds.min),max:transform(r.bounds.max)};
    const row={...r,bounds};
    if(r.kind==='fastener'){
      check(zone(lo)===zone(hi),'Rigid fitting crosses incremental width plane.');
      const a=zone(lo);anchors.set(r.id,a);row.pose=r.pose.map(p=>move(p,a));
    }else if(r.kind==='panel'){
      const crossings=planes.filter(p=>p>lo&&p<hi).length;
      check(!crossings||near(r.axes[0][0],1),'Unsupported incremental panel deformation axis.');
      row.size=r.size.slice();row.size[0]+=delta*crossings/2;
      check(row.size.every(n=>n>0),'Collapsed incremental panel.');
      check(r.edges.every(e=>e.every(p=>!onPlane(p[0]))),'Panel contour touches incremental width plane.');
      row.edges=r.edges.map(e=>e.map(transform));
      row.bands=r.bands.map(b=>({...b,edge:b.edge.map(transform)}));
    }else check(r.kind==='block','Unexpected incremental width object.');
    return row;
  });
  const bores=seed.bores.map(h=>{
    check(anchors.has(h.fittingId),'Unknown incremental width fitting.');
    return {...h,position:move(h.position,anchors.get(h.fittingId))};
  });
  check(equivalent(expected,target.rows)&&equivalent(bores,target.bores),
    'Incremental width transformation differs from absolute reference oracle.');
  return {...target,widthTransition:{fromWidthMm:from,deltaMm:delta,planes}};
}

export function planHingedSeedDimensions(base,seed,widthMm,depthMm){
  return resizeHingedDepth(planHingedSeedWidth(base,seed,widthMm),depthMm);
}


// Resolve a versioned layout against the immutable local asset catalogue.
// No remote input can select a filesystem path or introduce a new asset.
export function projectBaseIndex(sources){
  check(Array.isArray(sources)&&sources.length>0,'Missing project assets.');
  const i=sources.findIndex(s=>s.family==='movento');return i<0?0:i;
}
export function resolveProjectPlan(p,sources){
  const keys=['schemaVersion','projectId','gapMm','components','panels','calculatedHoles','interSectionJoinery','engineeringApproved','manufacturingBlankSizesVerified'];
  if(p&&Object.hasOwn(p,'qualityPolicy'))keys.push('qualityPolicy');
  check(p&&Object.keys(p).length===keys.length&&keys.every(k=>Object.hasOwn(p,k))&&
    (!Object.hasOwn(p,'qualityPolicy')||(p.qualityPolicy==='calibrated-fine-v1'&&Array.isArray(p.components)&&p.components.length===2&&new Set(p.components.map(c=>c?.family)).size===2))&&
    [1,2].includes(p.schemaVersion)&&/^layout-[a-f0-9]{32}$/.test(p.projectId)&&
    Number.isFinite(p.gapMm)&&p.gapMm>=10&&p.gapMm<=100&&
    Array.isArray(p.components)&&p.components.length>=2&&p.components.length<=(p.schemaVersion===1?2:4)&&
    p.interSectionJoinery===false&&p.engineeringApproved===false&&p.manufacturingBlankSizesVerified===false,
    'Invalid prepared project plan.');
  const selected=p.components.map((c,i)=>{
    const family=p.schemaVersion===1?['hinged','movento'][i]:c?.family;
    check(c&&Object.keys(c).length===3&&['hinged','movento'].includes(family)&&c.family===family&&
      c.id===(p.schemaVersion===1?family:'section-'+(i+1))&&/^[a-f0-9]{64}$/.test(c.componentId),'Invalid project section identity.');
    const matches=sources.filter(s=>s.family===c.family&&s.file?.sha256===c.componentId);
    check(matches.length===1,'Unknown or ambiguous registered project asset.');
    const asset=matches[0];
    check(Number.isSafeInteger(asset.panels)&&asset.panels>0&&Number.isSafeInteger(asset.calculatedHoles)&&asset.calculatedHoles>0,'Invalid registered project inventory.');
    return {...asset,id:c.id};
  });
  check(Number.isSafeInteger(p.panels)&&Number.isSafeInteger(p.calculatedHoles)&&
    p.panels===selected.reduce((n,s)=>n+s.panels,0)&&p.calculatedHoles===selected.reduce((n,s)=>n+s.calculatedHoles,0),'Project inventory differs from registered assets.');
  return selected;
}

// Independent source-plan gate for native composition. Snapshot equality after
// import is a separate requirement; a consistently wrong source is not valid.
// Only the fields established by the original product recipe/inspection are
// projected here. Native mesh/hierarchy/other metadata still use the full
// strict composition comparator before and after each native operation.
export function verifyCompositionSource(snapshot,source){
  const fail=(ok,field)=>check(ok,'Registered '+source.family+' source differs: '+field);
  const proof=source.sourceEvidence,plan=proof?.plan,inspection=proof?.inspection;
  fail(plan&&inspection&&inspection.fixtureFree===true&&inspection.positionsVerified===true,'missing accepted plan/readback');
  fail(Array.isArray(snapshot?.rows)&&Array.isArray(snapshot.bores)&&snapshot.panels===source.panels&&
    snapshot.bores.length===source.calculatedHoles&&snapshot.rows.length===inspection.objects,'inventory');
  const rows=snapshot.rows,byId=new Map(rows.map(r=>[r.id,r]));
  fail(byId.size===rows.length&&rows.filter(r=>r.parent===null).length===source.roots,'hierarchy');
  const multi=(a,b,eq=equivalent)=>{
    if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length)return false;
    const left=b.slice();
    for(const x of a){const i=left.findIndex(y=>eq(x,y));if(i<0)return false;left.splice(i,1);}
    return !left.length;
  };
  const edgeEq=(a,b)=>equivalent(a,b)||(Array.isArray(b)&&b.length===2&&equivalent(a,[b[1],b[0]]));
  const select=(predicate,field)=>{const a=rows.filter(predicate);fail(a.length===1,field);return a[0];};
  const axes=r=>r.pose.slice(1).map(p=>sub(p,r.pose[0]));
  const world=(r,p)=>{const [x,y]=axes(r);return add(add(r.pose[0],scale(x,p[0])),scale(y,p[1]));};
  const edges=r=>{
    fail(Array.isArray(r.panel?.contour)&&r.panel.contour.length===4&&r.panel.contour.every(e=>e.type==='line'),'rectangular contour '+r.id);
    return r.panel.contour.map(e=>[e.start,e.end]);
  };
  const selectFields=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]));
  const bandFields=['Material','Thickness','Width','CutIndex','ClipPanel','Allowance','Overhung','Sign'];
  const veneerFields=['Material','Thickness','Side','TextureOrientation'];
  const panelBase=(r,p)=>{
    fail(r.kind==='panel'&&r.name===p.name&&r.panel&&!r.panel.bent&&Array.isArray(r.panel.cuts)&&!r.panel.cuts.length&&
      r.panel.material===p.material&&equivalent(r.panel.thickness,p.thickness)&&
      r.panel.face===p.frontFace&&r.panel.texture===p.textureOrientation,'panel material/finish '+p.id);
  };
  const boreFields=['position','direction','diameterMm','depthMm','drillMode'];
  const boreBase=h=>selectFields(h,boreFields);
  const isBlock=r=>r.kind==='block'||r.kind==='purchasedAssembly';
  const actualKind=r=>isBlock(r)?'block':r.kind;
  const panelIds=new Map(),fittingIds=new Map();
  if(source.family==='hinged'){
    validateHingedDraft(plan);
    fail(equivalent(inspection.carcassSizeMm,plan.carcassSizeMm),'accepted dimensions');
    const normal=rows.filter(r=>r.kind!=='frame'),semantic=new Map();
    fail(normal.length===plan.rows.length,'hinged row count');
    for(const r of normal){
      const id=r.identity?.[1];
      fail(typeof id==='string'&&!semantic.has(id),'hinged semantic identity');
      semantic.set(id,r);
    }
    const root=semantic.get(plan.rootId);
    fail(root&&root.parent===null&&equivalent(root.elastic,inspection.elastic),'hinged root/elastic evidence');
    const frames=rows.filter(r=>r.kind==='frame');
    fail(frames.length===1&&frames[0].parent===root.id&&frames[0].name==='Hinged elastic frame','hinged elastic frame');
    for(const p of plan.rows){
      const r=semantic.get(p.id);
      fail(r&&actualKind(r)===p.kind&&r.name===p.name&&
        (r.parent===null?null:byId.get(r.parent)?.identity?.[1])===p.parentId&&
        equivalent(r.bounds,p.bounds)&&equivalent(r.flags,p.flags)&&equivalent(r.additional,p.additionalMaterials),'hinged object '+p.id);
      if(p.kind==='panel'){
        panelIds.set(r.id,p.id);panelBase(r,p);
        const c=edges(r).map(e=>e.map(v=>world(r,v)));
        const bands=r.panel.bands.map(b=>({edge:c[b.ElemIndex],attrs:selectFields(b,bandFields)}));
        fail(equivalent(r.size,p.size)&&equivalent(axes(r),p.axes)&&multi(c,p.edges,edgeEq)&&
          multi(bands,p.bands,(a,b)=>edgeEq(a.edge,b.edge)&&equivalent(a.attrs,b.attrs))&&
          multi(r.panel.plastics,p.plastics),'hinged panel geometry/edge/veneer '+p.id);
      }else if(p.kind==='fastener'){
        fittingIds.set(r.id,p.id);
        fail(equivalent(r.size,p.size)&&equivalent(r.pose,p.pose)&&equivalent(r.holes,p.holeDefinitions)&&r.datumMode===p.datumMode,'hinged fitting '+p.id);
      }else fail(r.datumMode===p.datumMode,'hinged datum '+p.id);
    }
    const bores=snapshot.bores.map(h=>({panelId:panelIds.get(h.panel),fittingId:fittingIds.get(h.fitting),...boreBase(h)}));
    fail(bores.every(h=>h.panelId!==undefined&&h.fittingId!==undefined)&&multi(bores,plan.bores),'hinged calculated bores');
  }else{
    fail(source.family==='movento'&&plan.purpose==='reference-derived-movento-module-draft'&&
      Array.isArray(plan.walls)&&Array.isArray(plan.drawer?.panels)&&Array.isArray(plan.joinery),'MOVENTO plan');
    const carcass=select(r=>r.parent===null&&isBlock(r)&&r.name==='MOVENTO reference carcass','carcass root');
    const drawer=select(r=>r.parent===null&&isBlock(r)&&r.name===plan.drawer.name,'drawer root');
    const runner=select(r=>r.parent===null&&isBlock(r)&&r.identity?.[0]==='DRAFT.MOVENTO.RUNNER','runner root');
    fail(equivalent(runner.pose[0],plan.runner.position)&&equivalent([carcass.elastic,drawer.elastic],inspection.elastic),'MOVENTO runner position/elastic evidence');
    const identified=(key,kind,owner)=>select(r=>r.identity?.[0]===key&&r.kind===kind&&r.parent===owner.id,key);
    for(const [ps,owner] of [[plan.walls,carcass],[plan.drawer.panels,drawer]])for(const p of ps){
      const r=identified('DRAFT.WALL.'+p.id,'panel',owner);panelIds.set(r.id,p.id);panelBase(r,p);
      const c=edges(r),expected=[[[0,0],[p.width,0]],[[p.width,0],[p.width,p.height]],[[p.width,p.height],[0,p.height]],[[0,p.height],[0,0]]];
      fail(equivalent(r.pose[0],p.position)&&equivalent(r.bounds,p.expectedBounds)&&equivalent(r.size,p.expectedSize)&&
        equivalent(axes(r).slice(1),[p.localY,p.localZ])&&multi(c,expected,edgeEq),'MOVENTO panel geometry '+p.id);
      const bands=r.panel.bands.map(b=>({edge:c[b.ElemIndex],attrs:selectFields(b,bandFields)}));
      fail(multi(bands,p.bands.map(b=>({edge:[b.start,b.end],attrs:selectFields(b,bandFields)})),
        (a,b)=>edgeEq(a.edge,b.edge)&&equivalent(a.attrs,b.attrs))&&
        multi(r.panel.plastics.map(v=>selectFields(v,veneerFields)),p.plastics.map(v=>selectFields(v,veneerFields))),'MOVENTO edge/veneer '+p.id);
      // The v2 accepted readback additionally contains native veneer width,
      // which was not an independent construction rule in the original plan.
      if(inspection.evidenceVersion===2){
        const prev=inspection.panels.find(a=>a.id===p.id);
        fail(prev&&multi(r.panel.plastics,prev.veneerDetails),'MOVENTO accepted veneer width '+p.id);
      }
    }
    for(const p of plan.joinery){
      const r=identified('DRAFT.FITTING.'+p.id,'fastener',p.group==='carcass'?carcass:drawer);
      fittingIds.set(r.id,p.id);
      fail(r.name===p.name&&equivalent(r.pose[0],p.position)&&equivalent(axes(r).slice(1),[p.localY,p.localZ])&&
        equivalent(r.size,p.size)&&equivalent(r.bounds,p.expectedBounds)&&equivalent(r.holes,p.holeDefinitions),'MOVENTO fitting '+p.id);
    }
    const runnerRows=new Set();
    for(const r of rows)if(r.parent===runner.id||runnerRows.has(r.parent))runnerRows.add(r.id);
    const geometry=rows.filter(r=>runnerRows.has(r.id)).map(r=>({name:r.name,kind:['panel','fastener','frame'].includes(r.kind)?r.kind:'other',pose:r.pose,bounds:r.bounds}));
    fail(multi(geometry,inspection.runnerGeometry)&&multi(geometry.filter(r=>r.name.includes('\r')).map(r=>r.name),inspection.runnerArticles),'MOVENTO accepted runner geometry');
    const groupFrames=rows.filter(r=>r.kind==='frame'&&(r.parent===carcass.id||r.parent===drawer.id));
    fail(groupFrames.length===2&&groupFrames.every(r=>r.name==='DRAFT elastic frame')&&
      new Set(groupFrames.map(r=>r.parent)).size===2,'MOVENTO elastic frames');
    const accounted=new Set([carcass.id,drawer.id,runner.id,...panelIds.keys(),...fittingIds.keys(),...runnerRows,...groupFrames.map(r=>r.id)]);
    fail(accounted.size===rows.length&&rows.every(r=>accounted.has(r.id)),'unexpected MOVENTO object');
    const joinery=[],runnerBores=[];
    for(const h of snapshot.bores){
      const panelId=panelIds.get(h.panel),fittingId=fittingIds.get(h.fitting);
      fail(panelId!==undefined,'MOVENTO bore panel identity');
      if(fittingId!==undefined)joinery.push({panelId,fittingId,...boreBase(h)});
      else{fail(runnerRows.has(h.fitting)&&byId.get(h.fitting)?.kind==='fastener','MOVENTO bore fitting identity');runnerBores.push({panelId,...boreBase(h)});}
    }
    fail(multi(joinery,plan.expectedJoineryHoles)&&multi(runnerBores,plan.expectedRunnerHoles),'MOVENTO calculated bores');
  }
  fail(panelIds.size===source.panels,'semantic panel inventory');
  return true;
}
