/* Read-only native reference capture. Open a saved COPY of a completed order.
 * No model mutations, no save, no network. Output is local and opt-in to share.
 */
(() => {
  'use strict';
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  if(process.platform!=='win32'||apiVersion.GetRealScriptApiVersion()!==9)throw Error('Requires native Script API 9.');
  if(globalThis[Symbol.for('bazis-mcp.bridge')])throw Error('Stop bridge first.');
  const catalogCandidates = []; // BAZIS_REFERENCE_CATALOG
  const filename=currentFileData.filename,model=currentFileData.model;
  if(!filename||!path.isAbsolute(filename)||path.extname(filename).toLowerCase()!=='.b3d')
    throw Error('Open a saved B3D reference copy first.');
  function digest(){
    const st=fs.statSync(filename);
    if(!st.isFile()||st.size<5||st.size>512*1024*1024)throw Error('Invalid reference file.');
    const data=fs.readFileSync(filename);
    if(data.length!==st.size)throw Error('Reference file changed during read.');
    return {bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')};
  }
  const initial=digest(),issues=[],entries=[],ids=new Set();
  let remainingTriangles=500000;
  const v=p=>[p.x,p.y,p.z].map(n=>{if(!Number.isFinite(n))throw Error('Invalid vector.');return n;});
  const p2=p=>[p.x,p.y].map(n=>{if(!Number.isFinite(n))throw Error('Invalid point.');return n;});
  function read(uid,field,fn){
    try{
      const value=fn();
      if(value===undefined||typeof value==='number'&&!Number.isFinite(value))throw Error('Unavailable');
      return value;
    }catch{issues.push({uid,field});return null;}
  }
  const type=o=>objectTypeChecker.ObjectIsPanel(o)?'panel':
    objectTypeChecker.ObjectIsFastener(o)?'fastener':
    objectTypeChecker.ObjectIsFurnAsm(o)?'purchasedAssembly':
    objectTypeChecker.ObjectIsBlock(o)?'block':
    objectTypeChecker.ObjectIsLimits(o)?'frame':'other';
  function list(n,fn){
    if(!Number.isInteger(n)||n<0||n>50000)throw Error('Invalid list count.');
    return Array.from({length:n},(_,i)=>fn(i));
  }
  function contour(c){
    return list(c.Count,i=>{
      const e=c.Objects[i];
      if(e.IsLine()){const a=e.AsLine();return {type:'line',start:p2(a.Pos1),end:p2(a.Pos2)};}
      if(e.IsArc()){const a=e.AsArc();return {type:'arc',start:p2(a.Pos1),end:p2(a.Pos2),center:p2(a.Center),ccw:a.ArcDir};}
      if(e.IsCircle()){const a=e.AsCircle();return {type:'circle',center:p2(a.Center),radius:a.CirRadius};}
      throw Error('Unsupported contour element.');
    });
  }
  function hole(h){
    const r={position:v(h.Position),direction:v(h.Direction),diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode};
    if(![r.diameterMm,r.depthMm,r.drillMode].every(Number.isFinite)||r.diameterMm<=0||r.depthMm<0)throw Error('Invalid hole.');
    return r;
  }
  // Independent readback of cut and curved panel triangles, in native panel
  // coordinates as in a measured receipt. Never request a rebuild.
  function mesh(panel){
    const triangles=panel.TriCount(),surfaces=panel.TriListsCount,vertices=[];
    if(!Number.isSafeInteger(triangles)||triangles<1||triangles>remainingTriangles||
      !Number.isSafeInteger(surfaces)||surfaces<1||surfaces>10000)throw Error('Invalid panel mesh.');
    remainingTriangles-=triangles;
    for(let i=0;i<surfaces;i++){
      const s=panel.TriLists[i],n=s.Count;
      if(!Number.isSafeInteger(n)||n<0||vertices.length/3+n>triangles)throw Error('Invalid surface.');
      for(let j=0;j<n;j++){
        const t=s.Triangles[j];
        vertices.push(v(t.Vertex1),v(t.Vertex2),v(t.Vertex3));
      }
    }
    if(vertices.length!==3*triangles)throw Error('Incomplete panel mesh.');
    return {triangles,vertices};
  }
  const props=(o,keys)=>Object.fromEntries(keys.map(k=>{
    const a=o[k]; if(a===undefined||typeof a==='number'&&!Number.isFinite(a))throw Error('Unavailable property.');
    if(a!==null&&!['number','string','boolean'].includes(typeof a))throw Error('Non-scalar property.');
    return [k,a];
  }));
  function walk(owner,parentUid,depth){
    if(depth>100)throw Error('Tree depth limit.');
    const count=owner.Count;
    if(!Number.isSafeInteger(count)||count<0||count>50000)throw Error('Invalid tree count.');
    for(let i=0;i<count;i++){
      const o=owner.Objects[i],uid=String(o.UID??'');
      if(!uid.trim()||ids.has(uid)||entries.length>=50000)throw Error('Invalid tree identity or size.');
      ids.add(uid);
      const kind=type(o),r={uid,parentUid,kind,name:o.Name,list:Boolean(o.List)};
      const get=(k,fn)=>read(uid,k,fn);
      // Preserve absent and copied keys. UID and ArtPos are observations only.
      r.semanticId=get('semanticId',()=>{
        const key=objectData.GetObjectUserProperties(o).get('bazis-mcp.measured.identity');
        if(key==null)return null;
        if(typeof key!=='string'||!key.trim())throw Error('Invalid measured identity.');
        return key;
      });
      r.designation=get('designation',()=>o.Designation);
      r.articlePosition=get('articlePosition',()=>o.ArtPos);
      r.productionFlags=get('productionFlags',()=>props(o,
        ['IsAssemblyUnit','UseInDocs','UseInCutting','UseInCNC','UseInEstimate']));
      r.additionalMaterials=get('additionalMaterials',()=>objectData.GetObjectAdditionalMaterials(o).map(m=>
        props(m,['art','name','count','measure'])));
      r.position=get('position',()=>v(o.Position));
      r.localSize=get('localSize',()=>v(o.GSize));
      r.bounds=get('bounds',()=>({min:v(o.GabMin),max:v(o.GabMax)}));
      r.worldPose=get('worldPose',()=>[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(a=>v(o.ToGlobal(geometry3d.VectorMake(...a)))));
      if(kind==='panel'){
        if(r.semanticId)r.frameMm=get('frameMm',()=>[[0,0,0],[100,0,0],[0,100,0],[0,0,100]]
          .map(a=>v(o.ToGlobal(geometry3d.VectorMake(...a)))));
        r.material=get('material',()=>o.MaterialName);
        r.thickness=get('thickness',()=>o.Thickness);
        r.textureOrientation=get('textureOrientation',()=>o.TextureOrientation);
        r.frontFace=get('frontFace',()=>o.FrontFace);
        r.bent=get('bent',()=>o.Bent);
        if(r.bent===true){
          r.bend=get('bend',()=>{
            const path=contour(o.BentContour),direction=o.BentDirection;
            if(!path.length||!Number.isInteger(direction))throw Error('Missing native bend trajectory or direction.');
            return {path,direction};
          });
        }
        r.contour=get('contour',()=>contour(o.Contour));
        r.bandCount=get('bandCount',()=>o.Butts.Count);
        r.bands=get('bands',()=>list(o.Butts.Count,i=>props(o.Butts.Butts[i],
          ['Material','Thickness','Width','ElemIndex','CutIndex','ClipPanel','Allowance','Overhung','Sign'])));
        r.cutCount=get('cutCount',()=>o.Cuts.Count);
        if(r.semanticId&&(r.cutCount>0||r.bent||r.contour?.some(e=>e.type!=='line')))
          r.mesh=get('mesh',()=>mesh(o));
        r.cuts=get('cuts',()=>list(o.Cuts.Count,i=>{
          const c=o.Cuts.Cuts[i];
          return {attributes:props(c,['Name','Sign','CutType','FrontSide','Thickness']),
            contour:contour(c.Contour),trajectory:contour(c.Trajectory),
            params:read(uid,'cuts.'+i+'.params',()=>c.Params?props(c.Params,
              ['Name','Sign','CutType','Depth','Width','Offset','Offset2','Angle','Radius']):null)};
        }));
        r.plasticCount=get('plasticCount',()=>o.Plastics.Count);
        r.plastics=get('plastics',()=>list(o.Plastics.Count,i=>props(o.Plastics.Plastics[i],
          ['Material','MaterialWidth','Side','TextureOrientation','Thickness'])));
      }
      if(kind==='fastener'){
        r.datumMode=get('datumMode',()=>o.DatumMode);
        r.holeDefinitions=get('holeDefinitions',()=>list(o.Holes.Count,i=>hole(o.Holes.Items[i])));
      } else if(kind==='block')r.datumMode=get('datumMode',()=>o.DatumMode);
      entries.push({object:o,row:r});
      if(r.list)walk(o,uid,depth+1);
    }
    if(count!==owner.Count)throw Error('Tree changed during capture.');
  }
  walk(model,null,0);
  const panels=entries.filter(e=>e.row.kind==='panel'),fasteners=entries.filter(e=>e.row.kind==='fastener');
  const drilling=read(null,'calculatedDrilling',()=>{
    const calc=fastenerOperations.NewHoleDrilling();
    panels.forEach(e=>calc.AddBody(e.object));
    fasteners.forEach(e=>calc.AddFastener(e.object));
    calc.DrillHoles();
    return panels.map(e=>{
      const info=calc.Bodies.FindBodyInfo(e.object);
      return {panelUid:e.row.uid,holes:read(e.row.uid,'calculatedHoles',()=>info?list(info.Holes.Count,i=>{
        const h=info.Holes.Items[i],bodyUid=String(h.Body.UID),fastenerUid=String(h.Fastener.UID);
        if(bodyUid!==e.row.uid||!ids.has(fastenerUid))throw Error('Unknown drilling identity.');
        return {...hole(h),fastenerUid,localEntry:v(e.object.ToObject(h.Position)),
          localDirection:v(e.object.NToObject(h.Direction))};
      }):[])};
    });
  });
  const result={schemaVersion:1,purpose:'read-only-order-reference',units:'mm',
    coordinateFrames:{position:'owner-local',localSize:'object-local',bounds:'global',
      worldPose:'global origin and unit-axis endpoints',calculatedDrilling:'native result (observed global in synthetic cases)',
      localEntry:'native global-to-panel transform'},
    source:initial,sourceUnchanged:true,apiVersion:9,rows:entries.map(e=>e.row),
    calculatedDrilling:drilling,readIssues:issues,catalogCandidates,
    summary:{objects:entries.length,panels:panels.length,fasteners:fasteners.length,
      purchasedAssemblies:entries.filter(e=>e.row.kind==='purchasedAssembly').length,
      bands:panels.every(e=>Number.isInteger(e.row.bandCount))?panels.reduce((s,e)=>s+e.row.bandCount,0):null,
      cuts:panels.every(e=>Number.isInteger(e.row.cutCount))?panels.reduce((s,e)=>s+e.row.cutCount,0):null,
      calculatedHoles:drilling&&drilling.every(e=>Array.isArray(e.holes))?drilling.reduce((s,e)=>s+e.holes.length,0):null,
      readIssues:issues.length},engineeringApproved:false,productionApproved:false,
    attachmentVerified:false,manufacturingBlankSizesVerified:false};
  if(currentFileData.filename!==filename||JSON.stringify(initial)!==JSON.stringify(digest()))
    throw Error('Reference file changed during capture.');
  const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');
  fs.mkdirSync(lab,{recursive:true});
  const dir=path.join(lab,'reference-'+crypto.randomUUID().replaceAll('-',''));
  fs.mkdirSync(dir);
  const output=path.join(dir,'reference.json');
  fs.writeFileSync(output,JSON.stringify(result,null,2),{flag:'wx'});
  console.log('[REFERENCE SUMMARY]',JSON.stringify(result.summary));
  console.log('[REFERENCE FILE]',output);
})();
