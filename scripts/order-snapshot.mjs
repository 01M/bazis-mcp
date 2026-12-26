// Project the read-only reference into the panel fields actually observed by
// a measured receipt. A broken inventory cannot establish a deletion. Local
// gaps remain attached to the panel, never synthesized from the recipe.
import {inspectReferencePanel,inspectReferenceBores,referenceContour,referenceSource} from './reference-audit.mjs';

const text=s=>typeof s==='string'&&s.trim().length>0;
const vec=(a,n=3)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=50000;
const check=(ok,what)=>{if(!ok)throw Error('Invalid order snapshot: '+what);};
const key=row=>text(row?.semanticId)?row.semanticId:null;
const reserved=id=>id.startsWith('assembly:')||id.startsWith('subblock:');
const validPath=path=>referenceContour(path)&&count(path.length)&&path.length>0;

function readPanel(p,missing,ownerId,bores){
  const issues=[];
  try{inspectReferencePanel(p,issues);}
  catch(error){missing.add(/^Incomplete panel evidence: (\w+)$/.exec(error.message)?.[1]??'panelEvidence');}
  for(const issue of issues)missing.add(issue.code);
  if(!text(p.name)||typeof p.designation!=='string'||typeof p.articlePosition!=='string')
    missing.add('labels');
  if(![0,1].includes(p.frontFace)||![0,1,2].includes(p.textureOrientation))missing.add('orientation');
  // Check both independent native transforms. inspectReferenceBores checks
  // that worldPose is right-handed and verifies local/global drilling.
  if(!vec(p.position)||!Array.isArray(p.frameMm)||p.frameMm.length!==4||
    !p.frameMm.every((point,i)=>vec(point)&&vec(p.worldPose?.[i])&&vec(p.worldPose[0])&&
      point.every((x,j)=>Math.abs(x-p.worldPose[0][j]-100*(p.worldPose[i][j]-p.worldPose[0][j]))<0.001)))
    missing.add('frameMm');
  const contour=validPath(p.contour)?p.contour:null;
  if(!contour)missing.add('contour');
  const curved=p.bent||contour?.some(e=>e.type!=='line');
  if(p.bent&&(!validPath(p.bend?.path)||!Number.isSafeInteger(p.bend.direction)))missing.add('bend');
  const bands=Array.isArray(p.bands)&&p.bands.every(b=>count(b?.ElemIndex)&&
    Number.isSafeInteger(b.CutIndex)&&typeof b.ClipPanel==='boolean'&&typeof b.Sign==='string')?
    p.bands.map(b=>({elemIndex:b.ElemIndex,cutIndex:b.CutIndex,clipPanel:b.ClipPanel,sign:b.Sign,
      material:b.Material,thicknessMm:b.Thickness,widthMm:b.Width})):null;
  if(!bands)missing.add('bands');
  const veneers=Array.isArray(p.plastics)&&p.plastics.every(v=>Number.isFinite(v?.MaterialWidth)&&
    v.MaterialWidth>=0&&[0,1,2].includes(v.TextureOrientation))?
    p.plastics.map(v=>({material:v.Material,side:v.Side,thicknessMm:v.Thickness,
      textureOrientation:v.TextureOrientation,materialWidthMm:v.MaterialWidth})):null;
  if(!veneers)missing.add('veneers');
  const cutDetails=Array.isArray(p.cuts)&&p.cuts.every(c=>validPath(c?.contour)&&validPath(c.trajectory)&&
    Number.isSafeInteger(c.attributes?.CutType)&&typeof c.attributes.Name==='string'&&
    typeof c.attributes.Sign==='string')?p.cuts.map(c=>({cutType:c.attributes.CutType,name:c.attributes.Name,
      sign:c.attributes.Sign,trajectorySegments:c.trajectory.length,contourSegments:c.contour.length})):null;
  if(!cutDetails)missing.add('cutDetails');
  const mesh=p.mesh;
  const vertices=Number.isSafeInteger(mesh?.triangles)&&mesh.triangles>0&&
    Array.isArray(mesh.vertices)&&mesh.vertices.length===3*mesh.triangles&&
    mesh.vertices.every(pt=>vec(pt))?mesh.vertices:null;
  if((p.cutCount>0||curved)&&!vertices)missing.add('mesh');
  return {uid:p.uid,semanticId:key(p),identity:key(p),ownerId,bores,missing:[...missing],
    name:p.name,designation:p.designation,articlePosition:p.articlePosition,material:p.material,
    coreThicknessMm:p.thickness,finishedSizeMm:p.localSize,positionMm:p.position,frameMm:p.frameMm,
    boundsMinMm:p.bounds?.min,boundsMaxMm:p.bounds?.max,textureOrientation:p.textureOrientation,
    frontFace:p.frontFace,bent:p.bent,bands,veneers,cuts:p.cutCount,contourSegments:contour?.length,
    ...(p.cutCount>0?{cutDetails,bevelVertices:vertices}:{}),
    ...(curved?{curveVertices:vertices,curveEvidence:{bent:p.bent,thicknessMm:p.thickness,
      triangles:mesh?.triangles,contour,bend:p.bend??null}}:{outlineMm:contour?.map(e=>[e.start,e.end])})};
}

export function readOrderSnapshot(s){
  const n=s?.summary;
  check(s?.purpose==='read-only-order-reference'&&s.schemaVersion===1&&s.apiVersion===9&&s.units==='mm'&&
    referenceSource(s),'source or version');
  check(Array.isArray(s.rows)&&count(s.rows.length)&&n?.objects===s.rows.length&&
    Array.isArray(s.readIssues)&&n.readIssues===s.readIssues.length,'object or issue inventory');
  const rows=new Map(),keys=new Map(),gaps=new Map();
  let triangles=0;
  for(const row of s.rows){
    check(text(row?.uid)&&!rows.has(row.uid)&&typeof row.list==='boolean'&&
      ['panel','fastener','block','purchasedAssembly','frame','other'].includes(row.kind),'object UID or kind');
    rows.set(row.uid,row);
    const id=key(row),missing=new Set();
    gaps.set(row.uid,missing);
    if(!id&&row.semanticId!==null)missing.add('semanticId');
    if(id)keys.set(id,(keys.get(id)??0)+1);
    if(row.mesh!=null){
      check(Number.isSafeInteger(row.mesh.triangles)&&row.mesh.triangles>0&&
        (triangles+=row.mesh.triangles)<=500000,'mesh budget');
    }
  }
  for(const issue of s.readIssues){
    check(text(issue?.field)&&rows.has(issue.uid),'unattributed read issue');
    gaps.get(issue.uid).add(issue.field);
  }
  const byKind=kind=>s.rows.filter(r=>r.kind===kind);
  const panels=byKind('panel');
  const sum=k=>panels.every(p=>count(p[k]))?panels.reduce((a,p)=>a+p[k],0):null;
  check(n.panels===panels.length&&n.fasteners===byKind('fastener').length&&
    n.purchasedAssemblies===byKind('purchasedAssembly').length&&n.bands===sum('bandCount')&&
    n.cuts===sum('cutCount'),'panel, finish or fitting totals');
  function parents(row){
    const ancestors=[];
    while(row.parentUid!==null){
      row=rows.get(row.parentUid);
      check(row?.list&&ancestors.length<100,'missing or cyclic parent');
      ancestors.push(row);
    }
    return ancestors;
  }
  for(const row of s.rows)parents(row);
  check(Array.isArray(s.calculatedDrilling)&&s.calculatedDrilling.length===panels.length,'drilling inventory');
  const drilling=new Map();
  let total=0;
  for(const body of s.calculatedDrilling){
    check(rows.get(body?.panelUid)?.kind==='panel'&&!drilling.has(body.panelUid)&&
      (body.holes===null||Array.isArray(body.holes)&&count(body.holes.length)),'drilling body');
    drilling.set(body.panelUid,body.holes);
    total=total===null||body.holes===null?null:total+body.holes.length;
  }
  check(n.calculatedHoles===total,'calculated hole totals');
  return panels.map(p=>{
    const missing=gaps.get(p.uid);
    const chain=parents(p);
    const owners=chain.filter(a=>key(a)?.startsWith('assembly:'));
    const owner=owners[0],ownerId=owner?.semanticId.slice('assembly:'.length)??null;
    if(chain.some(a=>gaps.get(a.uid).has('semanticId'))||owners.length>1||
      (owner&&(owner.kind!=='block'||!text(ownerId)||keys.get(key(owner))!==1)))missing.add('ownerId');
    let bores=null;
    try{
      bores=inspectReferenceBores(p,drilling.get(p.uid),rows).map(h=>{
        const f=rows.get(h.fastenerUid);
        const carriers=[f,...parents(f)].filter(a=>key(a)&&!reserved(key(a)));
        const id=key(carriers[0]);
        const unique=carriers.length===1&&keys.get(id)===1&&!gaps.get(f.uid).size;
        if(!unique)missing.add('fittingId');
        return {at:h.position,axis:h.direction,d:h.diameterMm,t:h.depthMm,drillMode:h.drillMode,
          fittingId:unique?id:null};
      });
    }catch{missing.add('bores');}
    return readPanel(p,missing,ownerId,bores);
  });
}
