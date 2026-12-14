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
