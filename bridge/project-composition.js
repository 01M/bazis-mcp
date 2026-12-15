/* Native composition of immutable accepted modules in an isolated scratch model.
 * Bounded row of 2–4 independent, non-contact modules, no new joints.
 * All drilling is recalculated jointly; cross-module drilling is forbidden.
 */
function compositionLayout(bounds,gapMm){
  if(!Array.isArray(bounds)||(bounds.length<2||bounds.length>4)||!Number.isFinite(gapMm)||gapMm<10||gapMm>100)
    throw Error('Unsupported composition layout.');
  const sizes=bounds.map(b=>{
    if(!b||!Array.isArray(b.min)||!Array.isArray(b.max)||b.min.length!==3||b.max.length!==3||
      ![...b.min,...b.max].every(Number.isFinite)||!b.max.every((x,i)=>x>b.min[i]))throw Error('Invalid component envelope.');
    return b.max.map((x,i)=>x-b.min[i]);
  });
  let x=0;
  const targets=sizes.map(s=>{const p=[x,0,0];x+=s[0]+gapMm;return p;});
  return {shifts:targets.map((p,j)=>p.map((x,i)=>x-bounds[j].min[i])),
    size:[x-gapMm,Math.max(...sizes.map(s=>s[1])),Math.max(...sizes.map(s=>s[2]))]};
}

// Structural order is not native object identity. Require a bijection of
// complete row payloads under the already matched parent, then compare the
// complete multiset of bores with their panel/fitting identities remapped.
// Ambiguous non-identical tree mappings fail closed; no geometry is ignored.
function compositionDifference(expected,actual,eq,field='snapshot'){
  if(eq(expected,actual))return null;
  const compact=x=>x===undefined?'<missing>':Array.isArray(x)?{arrayLength:x.length}:
    x&&typeof x==='object'?{keys:Object.keys(x).slice(0,24)}:typeof x==='string'?x.slice(0,160):x;
  if(expected&&actual&&typeof expected==='object'&&typeof actual==='object'&&Array.isArray(expected)===Array.isArray(actual)){
    if(Array.isArray(expected)&&expected.length!==actual.length)return {field:field+'.length',expected:expected.length,actual:actual.length};
    for(const k of new Set([...Object.keys(expected),...Object.keys(actual)])){
      if(!Object.hasOwn(expected,k)||!Object.hasOwn(actual,k))
        return {field:field+'.'+k,expected:compact(expected[k]),actual:compact(actual[k])};
      const d=compositionDifference(expected[k],actual[k],eq,field+'.'+k);
      if(d)return d;
    }
  }
  return {field,expected:compact(expected),actual:compact(actual)};
}

// Analytic local/world envelopes from native extrusion section, not tessellation.
// Limited to complete, finite line/arc/circle contours and orthonormal,
// axis-aligned poses. Refuse to infer geometry for any unknown solid.
function compositionExtrusionBounds(row,eq){
  const e=row.extrusion;
  if(row.kind!=='other'||row.list!==false||row.parent===null||!e||
    typeof e.material!=='string'||!Number.isFinite(e.materialWidth)||
    !Number.isFinite(e.thickness)||Math.abs(e.thickness)<=0.001||
    !Array.isArray(e.contour)||!e.contour.length||
    !Array.isArray(row.pose)||row.pose.length!==4)return null;
  const finitePoint=(p,n)=>Array.isArray(p)&&p.length===n&&p.every(Number.isFinite);
  if(!row.pose.every(p=>finitePoint(p,3)))return null;
  const origin=row.pose[0],axes=row.pose.slice(1).map(p=>p.map((x,i)=>x-origin[i]));
  const indices=axes.map(a=>a.findIndex(x=>eq(Math.abs(x),1)));
  if(indices.some((k,i)=>k<0||axes[i].some((x,j)=>j!==k&&!eq(x,0)))||new Set(indices).size!==3)return null;
  const points=[],tau=2*Math.PI,mod=x=>(x%tau+tau)%tau;
  for(const c of e.contour){
    if(c.type==='line'){
      if(!finitePoint(c.start,2)||!finitePoint(c.end,2))return null;
      points.push(c.start,c.end);
    }else if(c.type==='circle'){
      if(!finitePoint(c.center,2)||!Number.isFinite(c.radius)||c.radius<=0)return null;
      for(const a of [0,Math.PI/2,Math.PI,3*Math.PI/2])points.push([c.center[0]+c.radius*Math.cos(a),c.center[1]+c.radius*Math.sin(a)]);
    }else if(c.type==='arc'){
      if(!finitePoint(c.start,2)||!finitePoint(c.end,2)||!finitePoint(c.center,2)||typeof c.ccw!=='boolean')return null;
      const x=c.start[0]-c.center[0],y=c.start[1]-c.center[1],u=c.end[0]-c.center[0],v=c.end[1]-c.center[1];
      const r=Math.hypot(x,y),a=Math.atan2(y,x),b=Math.atan2(v,u);
      if(r<=0||!eq(r,Math.hypot(u,v)))return null;
      const sweep=mod(c.ccw?b-a:a-b);
      // A coincident-end arc is ambiguous; use a circle representation instead.
      if(sweep<1e-10)return null;
      points.push(c.start,c.end);
      for(const t of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
        if(mod(c.ccw?t-a:a-t)<=sweep+1e-10)points.push([c.center[0]+r*Math.cos(t),c.center[1]+r*Math.sin(t)]);
      }
    }else return null;
  }
  if(!points.length||!points.every(p=>finitePoint(p,2)))return null;
  const min=[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.min(0,e.thickness)];
  const max=[Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1])),Math.max(0,e.thickness)];
  if(!max.every((x,i)=>x-min[i]>0.001))return null;
  const worldMin=origin.slice(),worldMax=origin.slice();
  for(let i=0;i<3;i++){
    const j=indices[i],a=axes[i][j]*min[i],b=axes[i][j]*max[i];
    worldMin[j]+=Math.min(a,b);worldMax[j]+=Math.max(a,b);
  }
  return {size:max.map((x,i)=>x-min[i]),bounds:{min:worldMin,max:worldMax},longitudinalAxis:indices[2]};
}

// Diagnostic only: a derived cross-section envelope may change when BAZIS regenerates a mesh.
// Describe it only after comparing the complete native section, extrusion depth,
// material, pose, flags and identity are unchanged. Require both reported
// boxes to lie inside the independent analytic shape and exact axial extent.
// This evidence NEVER authorizes a mismatch. Rendered solid equivalence is unproven.
function compositionExtrusionEquivalence(a,b,eq){
  const {id:aid,parent:ap,size:as,bounds:ab,...ar}=a;
  const {id:bid,parent:bp,size:bs,bounds:bb,...br}=b;
  if(!eq(ar,br))return null;
  const analytic=compositionExtrusionBounds(a,eq),other=compositionExtrusionBounds(b,eq);
  if(!analytic||!other||!eq(analytic,other))return null;
  const k=analytic.longitudinalAxis,within=(x,lo,hi)=>Number.isFinite(x)&&(x>=lo||eq(x,lo))&&(x<=hi||eq(x,hi));
  function valid(r){
    const {size,bounds}=r;
    if(!Array.isArray(size)||size.length!==3||!bounds||!Array.isArray(bounds.min)||!Array.isArray(bounds.max)||
      bounds.min.length!==3||bounds.max.length!==3)return false;
    return size.every((n,i)=>n>0&&within(n,0,analytic.size[i]))&&eq(size[2],analytic.size[2])&&
      bounds.min.every((x,i)=>within(x,analytic.bounds.min[i],analytic.bounds.max[i])&&
        within(bounds.max[i],analytic.bounds.min[i],analytic.bounds.max[i])&&bounds.max[i]>x)&&
      eq(bounds.min[k],analytic.bounds.min[k])&&eq(bounds.max[k],analytic.bounds.max[k]);
  }
  if(!valid(a)||!valid(b))return null;
  return {row:a.id,actualRow:b.id,kind:'analytic-extrusion-vs-native-envelope',analytic,
    expectedNative:{size:as,bounds:ab},actualNative:{size:bs,bounds:bb}};
}

function compareCompositionComponent(expected,actual,eq,onDerived){
  if(!expected||!actual||!Array.isArray(expected.rows)||!Array.isArray(actual.rows)||
    !expected.rows.length||!actual.rows.length||!Array.isArray(expected.bores)||!Array.isArray(actual.bores)||
    !Number.isInteger(expected.panels)||expected.panels<1||!Number.isInteger(actual.panels)||actual.panels<1)
    return {field:'snapshot',reason:'Empty or incomplete component'};
  for(const c of [expected,actual]){
    const ids=new Map();
    for(const r of c.rows){
      if(typeof r.id!=='string'||ids.has(r.id)||(r.parent!==null&&!ids.has(r.parent)))return {field:'rowIdentity'};
      ids.set(r.id,r.kind);
    }
    if(c.panels!==c.rows.filter(r=>r.kind==='panel').length||
      c.bores.some(h=>ids.get(h.panel)!=='panel'||ids.get(h.fitting)!=='fastener'))return {field:'inventory'};
  }
  if(eq(expected,actual))return null;
  for(const key of ['panels','envelope']){
    const d=compositionDifference(expected[key],actual[key],eq,key);if(d)return d;
  }
  if(expected.rows.length!==actual.rows.length)return {field:'rows.length',expected:expected.rows.length,actual:actual.rows.length};
  const payload=({id,parent,...rest})=>rest;
  const byParent=new Map(),used=new Set(),mapped=new Map();
  for(const r of actual.rows){
    if(!byParent.has(r.parent))byParent.set(r.parent,[]);
    byParent.get(r.parent).push(r);
  }
  for(const row of expected.rows){
    if(row.parent!==null&&!mapped.has(row.parent))return {field:'parent',row:row.id,reason:'Parent not mapped'};
    const parent=row.parent===null?null:mapped.get(row.parent);
    const candidates=(byParent.get(parent)??[]).filter(r=>!used.has(r.id));
    const matches=candidates.map(r=>({r,exact:eq(payload(row),payload(r))})).filter(x=>x.exact);
    if(matches.length!==1){
      if(matches.length>1)return {field:'rowIdentity',row:row.id,reason:'Ambiguous identical sibling payloads',matches:matches.length};
      const named=candidates.filter(r=>r.kind===row.kind&&r.name===row.name);
      const ranked=named.map(r=>({r,score:Object.keys(payload(row)).filter(k=>eq(row[k],r[k])).length}))
        .sort((a,b)=>b.score-a.score);
      const best=ranked[0]?.r;
      if(best&&onDerived){const d=compositionExtrusionEquivalence(row,best,eq);if(d)onDerived({...d,accepted:false});}
      const shapeDifference=best&&row.extrusion&&best.extrusion?
        compositionDifference(row.extrusion,best.extrusion,eq,'row.extrusion'):null;
      const meshDifference=best&&(row.mesh||best.mesh)?compositionDifference(row.mesh,best.mesh,eq,'row.mesh'):null;
      return {row:row.id,kind:row.kind,reason:'No matching native row',
        ...(best?{actualRow:best.id,...(shapeDifference??meshDifference??compositionDifference(payload(row),payload(best),eq,'row'))}:
          {field:'hierarchy',expectedKind:row.kind,matchingSiblings:named.length,availableSiblings:candidates.length})};
    }
    const match=matches[0];
    mapped.set(row.id,match.r.id);used.add(match.r.id);
  }
  if(expected.bores.length!==actual.bores.length)
    return {field:'bores.length',expected:expected.bores.length,actual:actual.bores.length};
  const remaining=actual.bores.slice();
  for(const h of expected.bores){
    const remapped={...h,panel:mapped.get(h.panel),fitting:mapped.get(h.fitting)};
    if(remapped.panel===undefined||remapped.fitting===undefined)return {field:'boreIdentity',panel:h.panel,fitting:h.fitting};
    const i=remaining.findIndex(b=>eq(b,remapped));
    if(i<0){
      const other=remaining.find(b=>b.panel===remapped.panel&&b.fitting===remapped.fitting);
      return {panel:h.panel,fitting:h.fitting,reason:'No matching calculated bore',
        ...(other?compositionDifference(remapped,other,eq,'bore'):{field:'boreAssociation'})};
    }
    remaining.splice(i,1);
  }
  return null;
}

// API 9 TTriMesh.TriLists, TTriangleList.Triangles, T3DTriangle.Vertex1..3.
// Preserve winding and duplicate triangles; tolerate enumeration and cyclic vertex
// permutations only. Hash quantized raw native coordinates at 0.0001 mm.
// This is a conservative tessellation fingerprint, NOT a proof of solid equivalence.
// The API documentation does not specify the vertex coordinate frame; never
// assume a transform or waive an envelope mismatch based on this fingerprint.
function compositionMeshEvidence(o,hash){
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const count=o.TriListsCount,total=o.TriCount();
  check(Number.isSafeInteger(count)&&count>=0&&count<=10000&&Number.isSafeInteger(total)&&total>=0&&total<=250000,
    'Invalid or unsupported native mesh inventory.');
  const q=n=>{check(Number.isFinite(n)&&Math.abs(n)<=1000000,'Invalid native mesh coordinate.');return Math.round(n*10000);};
  const point=p=>[q(p.x),q(p.y),q(p.z)];
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity],surfaces=[];
  let observed=0;
  for(let i=0;i<count;i++){
    const surface=o.TriLists[i],n=surface.Count,material=surface.Material;
    check(Number.isSafeInteger(n)&&n>=0&&observed+n<=total,'Invalid native mesh surface count.');
    check(material&&typeof material.MaterialName==='string'&&Number.isFinite(material.DiffuseColor)&&typeof material.Path==='string',
      'Incomplete native mesh surface material.');
    const triangles=[];
    for(let k=0;k<n;k++){
      const t=surface.Triangles[k],vertices=[point(t.Vertex1),point(t.Vertex2),point(t.Vertex3)];
      for(const p of vertices)for(let a=0;a<3;a++){min[a]=Math.min(min[a],p[a]);max[a]=Math.max(max[a],p[a]);}
      const variants=[0,1,2].map(j=>JSON.stringify([vertices[j],vertices[(j+1)%3],vertices[(j+2)%3]]));
      triangles.push(variants.sort()[0]);
    }
    observed+=n;
    surfaces.push(JSON.stringify({material:{name:material.MaterialName,color:material.DiffuseColor,path:material.Path},triangles:triangles.sort()}));
  }
  check(observed===total,'Native mesh triangle total differs.');
  return {method:'native-triangle-vertices-v1',triangles:total,surfaces:count,
    rawBounds:total?{min:min.map(n=>n/10000),max:max.map(n=>n/10000)}:null,sha256:hash(JSON.stringify(surfaces.sort()))};
}

// Shared strict native snapshot, including optional section identities for extensions.
function createCompositionCapture(crypto,sectionIdentity=false){
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const v=p=>[p.x,p.y,p.z].map(x=>{check(Number.isFinite(x),'Invalid native vector.');return x;});
  const p2=p=>[p.x,p.y].map(x=>{check(Number.isFinite(x),'Invalid native contour point.');return x;}),vec=p=>geometry3d.VectorMake(...p),add=(a,b)=>a.map((x,i)=>x+b[i]);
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
  function capture(owners,shifts,numbered,allowUnnumbered=false){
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
          if(kind==='other'&&objectTypeChecker.ObjectIsExtrusionBody(o)){
            r.extrusion={material:o.MaterialName,materialWidth:o.MaterialWidth,thickness:o.Thickness,contour:contour(o.Contour)};
            check(typeof r.extrusion.material==='string'&&Number.isFinite(r.extrusion.materialWidth)&&
              Number.isFinite(r.extrusion.thickness)&&Math.abs(r.extrusion.thickness)>0&&r.extrusion.contour.length>0,
              'Incomplete native extrusion geometry.');
          }
          if(kind==='fastener'){r.datumMode=o.DatumMode;r.holes=list(o.Holes.Count,k=>hole(o.Holes.Items[k]));}
          if(kind==='fastener'||(kind==='other'&&!o.List)){
            check(typeof o.TriCount==='function','Unsupported native solid/mesh geometry: '+o.Name);
            r.mesh=compositionMeshEvidence(o,s=>crypto.createHash('sha256').update(s).digest('hex'));
            check(r.mesh.triangles>0||(kind==='fastener'&&r.holes.length>0),'Empty native mesh without drilling geometry: '+o.Name);
          }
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
            if(sectionIdentity)r.sectionId=p.get('bazis-mcp.section.identity')??null;
            if(numbered){
              r.numbering=props(o,['Designation','ArtPos','MakeAssemblyDrawing','MakeExplodedView']);
              if(kind==='panel'&&!allowUnnumbered)check(typeof r.numbering.ArtPos==='string'&&r.numbering.ArtPos.trim(),'Unnumbered panel.');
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
  return {capture,shiftSnapshot,vec,list};
}

function runNativeComposition(g,io){
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const eq=productPlanner.equivalent,same=(a,b)=>a.toLowerCase()===b.toLowerCase();
  const {capture,shiftSnapshot,vec,list}=createCompositionCapture(crypto);
  const dir=path.dirname(g.filename),report=(name,data)=>io.write(path.join(dir,name),data);
  let stage='preflight',committing=false,diagnostic=null,envelopeReported=false;
  const candidate=path.join(dir,'candidate.b3d');
  const originals=[],derivedEnvelopeDifferences=[];
  // Explicit local opt-in, limited to the calibrated two-family route. Never infer
  // a setting from a triangle count or silently extend calibration to other profiles.
  const fine=g.plan.qualityPolicy==='calibrated-fine-v1';
  check(g.plan.qualityPolicy===undefined||(fine&&g.sources.length===2&&new Set(g.sources.map(s=>s.family)).size===2),'Unsupported composition quality policy.');
  const originalAccuracy=fine?currentFileData.model.DS.ModelAccuracy:null;
  const verificationAccuracy=0.00903754619260629;
  const accuracyMatches=a=>Number.isFinite(currentFileData.model.DS.ModelAccuracy)&&Math.abs(currentFileData.model.DS.ModelAccuracy-a)<1e-8;
  function assertAccuracy(a){if(fine)check(accuracyMatches(a),'Native model accuracy differs from declared profile.');}
  function setAccuracy(a){if(!accuracyMatches(a))currentFileData.model.DS.ModelAccuracy=a;assertAccuracy(a);}
  if(fine)check(Number.isFinite(originalAccuracy)&&Math.abs(originalAccuracy-0.02711263857781887)<1e-8,'Unsupported original accuracy for calibrated composition.');
  function compare(actual,expected,components=g.sources){
    check(actual.length===expected.length,'Component count differs.');
    for(let i=0;i<expected.length;i++){
      const difference=compareCompositionComponent(expected[i],actual[i],eq,d=>derivedEnvelopeDifferences.push({stage,component:components[i].family,...d}));
      if(difference){
        diagnostic={component:components[i].family,sectionId:components[i].id,...difference};
        report('composition-mismatch.json',{stage,diagnostic,expected:expected[i],actual:actual[i]});
        throw Error('Native composition mismatch: '+diagnostic.component+' '+diagnostic.field);
      }
    }
  }
  function verify(expected,file){
    check(process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9&&
      globalThis[Symbol.for('bazis-mcp.bridge')]===Symbol.for('bazis-mcp.product-worker')&&
      /^project-[a-f0-9]{32}$/i.test(path.basename(dir))&&
      same(path.dirname(dir),path.join(process.env.LOCALAPPDATA,'BazisMcpLab'))&&
      same(g.output,path.join(dir,'export','result.b3d'))&&same(currentFileData.filename,expected)&&Date.now()<g.expiresAt,
      'Wrong composition document or expired grant.');
    io.canonical(dir);io.verifyInput();io.bytes(expected,file);
  }
  const zero=[0,0,0],baseIndex=g.baseIndex,count=g.sources.length;
  check(count>=2&&count<=4&&baseIndex===productPlanner.projectBaseIndex(g.sources)&&
    g.sources[baseIndex].copy===g.filename&&new Set(g.sources.map(s=>s.copy)).size===count&&
    g.plan.components.length===count&&g.sources.every((s,i)=>s.id===g.plan.components[i].id&&s.family===g.plan.components[i].family&&s.file.sha256===g.plan.components[i].componentId),
    'Wrong native composition source roles.');
  verify(g.filename,g.sources[baseIndex].file);
  check(!fs.existsSync(path.join(dir,'attempted'))&&!fs.existsSync(path.dirname(g.output)),'Composition already consumed.');
  function recoverBase(){
    // Do not call history rollback across document loads/imports. The failed
    // worker remains faulted. Reopen a new immutable base copy, never retry.
    let recovery={status:'not-attempted'};
    try{
      const current=currentFileData.filename;
      check(typeof current==='string'&&[...g.sources.map(s=>s.copy),candidate,g.output].some(p=>same(p,current)),
        'Document outside failed job scope; do not replace it.');
      if(fine)setAccuracy(originalAccuracy);
      check(originals[baseIndex],'Base snapshot unavailable for independent recovery.');
      io.verifyInput();
      const f=path.join(dir,'recovery.b3d'),data=io.bytes(g.filename,g.sources[baseIndex].file);
      fs.writeFileSync(f,data,{flag:'wx'});io.bytes(f,g.sources[baseIndex].file);
      check(modelIOOperations.LoadModelFromFile(f)&&same(currentFileData.filename,f),'Native recovery load failed.');
      const model=currentFileData.model;
      assertAccuracy(originalAccuracy);
      const restored=capture([model],[zero],false)[0];
      check(!compareCompositionComponent(originals[baseIndex],restored,eq),'Recovered base semantics differ.');
      nativeMoventoArrange(arrangePositions,model,'check');
      check(!compareCompositionComponent(originals[baseIndex],capture([model],[zero],false)[0],eq),'Recovered base numbering check changed semantics.');
      io.bytes(f,g.sources[baseIndex].file);io.verifyInput();
      recovery={status:'reopened-base-verified',file:'recovery.b3d',rootObjects:model.Count,panels:restored.panels,calculatedHoles:restored.bores.length};
    }catch(recoveryError){recovery={status:'not-verified',message:String(recoveryError.message).slice(0,256)};}
    return recovery;
  }
  function reportEnvelope(){
    if(envelopeReported)return;
    report('composition-envelope-evidence.json',{schemaVersion:1,method:'native-extrusion-contour-depth-pose-and-analytic-bounds',differences:derivedEnvelopeDifferences,
      renderedMeshEquivalenceVerified:false});
    envelopeReported=true;
  }
  fs.writeFileSync(path.join(dir,'attempted'),'1',{flag:'wx'});
  try{
    stage='source-snapshots';
    for(const s of g.sources){
      check(modelIOOperations.LoadModelFromFile(s.copy)&&same(currentFileData.filename,s.copy),'Cannot load verified component copy.');
      verify(s.copy,s.file);
      assertAccuracy(originalAccuracy);
      const model=currentFileData.model;
      nativeMoventoArrange(arrangePositions,model,'check');
      const c=capture([model],[zero],false)[0];
      check(c.panels===s.panels&&c.bores.length===s.calculatedHoles&&c.rows.filter(r=>r.parent===null).length===s.roots,
        'Accepted source inventory differs: '+s.family);
      productPlanner.verifyCompositionSource(c,s);
      originals.push(c);
    }
    const layout=compositionLayout(originals.map(c=>c.envelope),g.plan.gapMm);
    const expected=originals.map((c,i)=>shiftSnapshot(c,layout.shifts[i]));
    report('composition-plan.json',{schemaVersion:1,projectId:g.plan.projectId,layout,expected});
    // Prefer MOVENTO as the physical base if present; never infer that
    // changing import order fixes native shape changes. Logical row order is independent.
    stage='reload-base';
    check(modelIOOperations.LoadModelFromFile(g.filename)&&same(currentFileData.filename,g.filename),'Cannot reload base scratch component.');
    verify(g.filename,g.sources[baseIndex].file);
    assertAccuracy(originalAccuracy);
    let model=currentFileData.model;
    compare(capture([model],[zero],false),[originals[baseIndex]],[g.sources[baseIndex]]);
    const roots=list(model.Count,i=>model.Objects[i]);
    const wrappers=g.sources.map(s=>{const b=objects3d.NewBlock('Project section '+s.id,model);b.Position=vec(zero);b.IsAssemblyUnit=false;return b;});
    function transfer(objects,wrapper){
      for(const o of objects){
        historyOperations.RegisterObjectChanging(o,true);
        const old=o.Owner;o.Owner=wrapper;o.ReTransform(old,wrapper);
      }
    }
    const installed=[baseIndex];
    function verifyInstalled(){
      for(const i of installed)compare(capture([wrappers[i]],[zero],false),[originals[i]],[g.sources[i]]);
    }
    stage='base-owner-transfer';
    transfer(roots,wrappers[baseIndex]);
    check(model.Count===count,'Unexpected roots after base transfer.');verifyInstalled();
    for(let importIndex=0;importIndex<count;importIndex++){
      if(importIndex===baseIndex)continue;
      const source=g.sources[importIndex];
      stage=source.id+'-root-import';
      const oldRoots=new Set(list(model.Count,i=>String(model.Objects[i].UID)));
      check(modelIOOperations.LoadFileIntoCurrentModel(g.sources[importIndex].copy,model),'Native component root import failed.');
      const importedRoots=list(model.Count,i=>model.Objects[i]).filter(o=>!oldRoots.has(String(o.UID)));
      check(importedRoots.length===source.roots&&model.Count===oldRoots.size+importedRoots.length,'Unexpected imported root inventory.');
      // Normal route retains immediate independent import checks. The opted-in
      // root-fine-after route is verified after the demonstrated owner transfer
      // and calibrated detail change; no mismatch is waived by the comparator.
      if(!fine){
        verifyInstalled();
        compare(capture([{Count:importedRoots.length,Objects:importedRoots}],[zero],false),[originals[importIndex]],[source]);
      }
      stage=source.id+'-owner-transfer';
      transfer(importedRoots,wrappers[importIndex]);installed.push(importIndex);
      check(model.Count===count,'Unexpected composition root inventory.');
      if(fine){stage='calibrated-fine-verification';setAccuracy(verificationAccuracy);}
      verifyInstalled();
    }
    assertAccuracy(verificationAccuracy);
    stage='placement';
    wrappers.forEach((o,i)=>{historyOperations.RegisterObjectChanging(o,true);o.Position=vec(layout.shifts[i]);});
    const shifts=wrappers.map(()=>zero),actual=capture(wrappers,shifts,false);
    compare(actual,expected);
    check(actual.every((r,i)=>i===0||eq(r.envelope.min[0]-actual[i-1].envelope.max[0],g.plan.gapMm)),'Sections overlap or gap differs.');
    stage='numbering';
    nativeMoventoArrange(arrangePositions,model,'allObjects');nativeMoventoArrange(arrangePositions,model,'check');
    compare(capture(wrappers,shifts,false),expected);
    const numbered=capture(wrappers,shifts,true);
    verify(g.filename,g.sources[baseIndex].file);
    stage='commit';committing=true;historyOperations.CommitCurrentChanges('Native independent-section project draft');
    compare(capture(wrappers,shifts,true),numbered);
    stage='save';verify(g.filename,g.sources[baseIndex].file);
    assertAccuracy(verificationAccuracy);
    fs.writeFileSync(path.join(dir,'save-attempted'),'1',{flag:'wx'});
    check(!fs.existsSync(candidate),'Candidate already exists.');
    modelIOOperations.SaveModelToFile(candidate);
    const file={bytes:fs.statSync(candidate).size,sha256:crypto.createHash('sha256').update(fs.readFileSync(candidate)).digest('hex')};
    io.bytes(candidate,file);io.verifyInput();
    compare(capture(wrappers,shifts,true),numbered);
    function reopenedOwners(){
      model=currentFileData.model;check(model.Count===count,'Reopened component count differs.');
      return g.sources.map(s=>{
        const a=list(model.Count,i=>model.Objects[i]).filter(o=>o.Name==='Project section '+s.id);
        check(a.length===1&&a[0].List&&!a[0].IsAssemblyUnit,'Reopened section identity differs.');return a[0];
      });
    }
    function reopenAndInspect(filename){
      check(modelIOOperations.LoadModelFromFile(filename),'Composition native reload failed.');verify(filename,file);
      assertAccuracy(verificationAccuracy);
      const reopened=reopenedOwners(),readback=capture(reopened,shifts,true);
      compare(readback,numbered);
      nativeMoventoArrange(arrangePositions,model,'check');
      compare(capture(reopened,shifts,true),numbered);
      verify(filename,file);assertAccuracy(verificationAccuracy);
      return readback;
    }
    return nativeCandidatePublication(candidate,g.output,file,{
      canonical:io.canonical,bytes:io.bytes,recover:recoverBase,
      reopen(filename){
        stage=filename===candidate?'candidate-reload':'published-reload';
        const actual=reopenAndInspect(filename);
        if(filename===candidate)stage='publication';
        return actual;
      },
      complete(readback){
        let geometryQuality;
        if(fine){
          // Publication is not complete until the operator's original setting
          // is restored and the unchanged output is reopened at that setting.
          // This second representation is diagnostic, NOT certified against the
          // accepted source. Record its full snapshot and strict first differences.
          stage='original-accuracy-restoration';
          setAccuracy(originalAccuracy);
          assertAccuracy(originalAccuracy);
          const restored=capture(reopenedOwners(),shifts,true);
          stage='original-accuracy-reload';
          check(modelIOOperations.LoadModelFromFile(g.output)&&same(currentFileData.filename,g.output),'Original-accuracy output reload failed.');
          verify(g.output,file);assertAccuracy(originalAccuracy);
          const coarse=capture(reopenedOwners(),shifts,true);
          compare(coarse,restored);
          nativeMoventoArrange(arrangePositions,model,'check');
          compare(capture(reopenedOwners(),shifts,true),coarse);
          verify(g.output,file);assertAccuracy(originalAccuracy);
          geometryQuality={policy:'calibrated-fine-v1',originalAccuracy,verificationAccuracy,
            originalAccuracyRestored:true,originalAccuracyGeometryVerified:false};
          report('composition-quality.json',{schemaVersion:1,projectId:g.plan.projectId,file,geometryQuality,
            originalAccuracyReadback:coarse,originalAccuracyDifferences:coarse.map((c,i)=>compareCompositionComponent(readback[i],c,eq))});
        }
        const inspection={components:count,panels:readback.reduce((n,c)=>n+c.panels,0),
          calculatedHoles:readback.reduce((n,c)=>n+c.bores.length,0),sizeMm:layout.size,
          fixtureFree:true,positionsVerified:true,interSectionJoinery:false,engineeringApproved:false,manufacturingBlankSizesVerified:false,
          ...(geometryQuality?{geometryQuality}:{})};
        check(inspection.panels===g.plan.panels&&inspection.calculatedHoles===g.plan.calculatedHoles,'Final project inventory differs from plan.');
        const identified=rows=>rows.map((r,i)=>({...r,sectionId:g.sources[i].id,componentId:g.sources[i].file.sha256}));
        report('build-result.json',{status:'saved-draft',file,inspection:identified(numbered),...(geometryQuality?{geometryQuality}:{})});
        reportEnvelope();
        report('reopen-result.json',{status:'reopened-draft',method:'native-reload',file,inspection,components:identified(readback)});
        return {file,inspection};
      }
    });
  }catch(error){
    const recovery=error.recovery??recoverBase();
    reportEnvelope();
    report('composition-failure.json',{stage,message:String(error.message),diagnostic,committing,recovery,
      ...(fine?{originalAccuracy,verificationAccuracy,originalAccuracyRestored:accuracyMatches(originalAccuracy)}:{}),
      publication:error.publication??'not-published',retryAllowed:false});
    throw error;
  }
}
