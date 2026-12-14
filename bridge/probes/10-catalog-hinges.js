// Pure geometry and semantic comparison contract, shared with offline tests.
function furnitureAcceptanceContract(blindMode){
  const near=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<0.001;
  const eqVec=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((n,i)=>near(n,b[i]));
  function expectedBores(site){
    const [x,y,z]=site.worldPosition, sign=site.side==='left'?1:-1;
    const hole=(panelId,position,direction,diameterMm,depthMm)=>({panelId,position,direction,
      diameterMm,depthMm,drillMode:blindMode});
    return [
      hole('door-'+site.side,[x+sign*6.5,y,z],[0,0,-1],35,13),
      ...[-22.5,22.5].map(d=>hole('door-'+site.side,[x+sign*16,y+d,z],[0,0,-1],2,10)),
      ...[-16,16].map(d=>hole('side-'+site.side,[x,y+d,z+37],[-sign,0,0],2,10))
    ];
  }
  function matchesBore(a,b){
    return a.panelId===b.panelId&&a.drillMode===b.drillMode&&near(a.diameterMm,b.diameterMm)&&
      near(a.depthMm,b.depthMm)&&eqVec(a.position,b.position)&&eqVec(a.direction,b.direction);
  }
  function exactBores(actual,expected){
    return actual.length===expected.length&&actual.every(a=>expected.filter(b=>matchesBore(a,b)).length===1)&&
      expected.every(b=>actual.filter(a=>matchesBore(a,b)).length===1);
  }
  function comparable(a,b){
    if(typeof a==='number'||typeof b==='number')return typeof a==='number'&&typeof b==='number'&&near(a,b);
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&comparable(a[k],b[k]));
  }
  return {expectedBores,matchesBore,exactBores,comparable};
}
// Preserve the measured exact article identities. Keep the predicate pure so the
// historical escaped-word-boundary regression is exercised independently.
function calibratedHingeArticlesMatch(names){
  return names.filter(name=>/\b71B3550\b/.test(name)).length===1&&
    names.filter(name=>/\b173L6100\b/.test(name)).length===1;
}
// Select only the locally verified catalog fragment in integrated mode.
// The filename attempt is optional; cancellation and errors are resolved
// before any native construction. Keep the final independent pin check.
function chooseCalibratedFurniture(api,verifyCatalog,same,log){
  let info=null,selectionMethod='chooser';
  if(verifyCatalog){
    const catalog=verifyCatalog();
    try{
      const candidate=api.CreateFurnitureInfo(catalog.filename);
      if(candidate&&same(candidate.FileName,catalog.filename)&&candidate.FindDatumMode()===catalog.datumMode){
        info=candidate;selectionMethod='filename';
      }
    }catch(error){log(String(error.message));}
  }
  if(!info){
    info=api.CreateFurnitureInfo();
    if(!api.ChooseFurnitureInfo(info,api.PARAM_FASTENER_FILTER_ALL,api.DATUM_MODE_FILTER_ALL))return null;
  }
  if(verifyCatalog){
    const catalog=verifyCatalog();
    if(!same(info.FileName,catalog.filename)||info.FindDatumMode()!==catalog.datumMode)
      throw Error('Select the previously calibrated Blum fragment, not a different fitting.');
  }
  return {info,selectionMethod};
}
// Shared catalog mounting laboratory and integrated furniture acceptance.
(() => {
  'use strict';
  const grant = null; // BAZIS_HARDWARE_GRANT
  const fs=require('fs'), path=require('path').win32, crypto=require('crypto');
  const check=(ok,message)=>{if(!ok)throw new Error(message);};
  const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
  const v=p=>[p.x,p.y,p.z];
  const vec=a=>geometry3d.VectorMake(...a);
  const uid=o=>String(o.UID);
  const near=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<0.001;
  const integrated=grant?.mode==='furniture-build'||grant?.mode==='furniture-verify';
  const verifying=grant?.mode==='furniture-verify';
  const fixtureHash='fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b';
  function canonical(f){
    check(path.isAbsolute(f)&&same(path.resolve(f),f),'Noncanonical path.');
    for(let q=f;;q=path.dirname(q)){
      check(!fs.lstatSync(q).isSymbolicLink(),'Link in path.');
      if(path.dirname(q)===q)break;
    }
    check(same(fs.realpathSync(f),f),'Noncanonical path.');
  }
  function diskDigest(f,limit=64*1024*1024,requireB3D=true){
    canonical(f);
    const st=fs.statSync(f);
    check(st.isFile()&&st.nlink===1&&st.size>4&&st.size<=limit,'Unexpected file.');
    const data=fs.readFileSync(f);
    check(data.length===st.size&&(!requireB3D||data.subarray(0,4).toString('ascii')==='BZ85'),'Wrong file contents.');
    return {bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')};
  }
  function verifyCatalog(){
    const c=grant.catalog;
    check(c&&typeof c.filename==='string'&&path.extname(c.filename).toLowerCase()==='.fr3d'&&
      c.datumMode===2,'Missing calibrated catalog grant.');
    const digest=diskDigest(c.filename,64*1024*1024,false);
    check(digest.bytes===c.bytes&&digest.sha256===c.sha256,'Calibrated catalog changed.');
    return c;
  }
  function readJson(f){
    canonical(f);
    const st=fs.statSync(f);
    check(st.isFile()&&st.nlink===1&&st.size>0&&st.size<=4*1024*1024,'Invalid manifest.');
    return JSON.parse(fs.readFileSync(f,'utf8'));
  }
  function verifyDisk(){
    check(grant&&process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9,'Prepare hardware laboratory first.');
    const filename=grant.filename,dir=path.dirname(filename),lab=path.join(process.env.LOCALAPPDATA||'','BazisMcpLab');
    if(integrated){
      check(!globalThis[Symbol.for('bazis-mcp.bridge')]&&path.isAbsolute(lab)&&
        same(path.dirname(dir),lab)&&/^cabinet-[a-f0-9]{32}$/i.test(path.basename(dir))&&
        path.basename(filename)==='model.b3d'&&same(path.resolve(filename),filename)&&
        grant.layout?.spec?.doors==='overlay-double16'&&
        (verifying?grant.authorizeSave===false:grant.authorizeSave===true),'Wrong furniture scope.');
      const current=verifying?path.join(dir,'furniture-export','result.b3d'):filename;
      check(same(currentFileData.filename,current),'Wrong furniture document.');
      const d=diskDigest(filename,31158,false);
      check(d.bytes===31158&&d.sha256===fixtureHash,'Original fixture changed.');
      return dir;
    }
    check(!globalThis[Symbol.for('bazis-mcp.bridge')]&&path.isAbsolute(lab)&&same(currentFileData.filename,filename)&&
      same(path.dirname(dir),lab)&&/^hardware-[a-f0-9]{32}$/i.test(path.basename(dir))&&
      path.basename(filename)==='model.b3d'&&same(path.resolve(filename),filename),'Wrong laboratory document.');
    check(same(path.dirname(path.dirname(path.dirname(grant.source))),lab)&&
      /^cabinet-[a-f0-9]{32}$/i.test(path.basename(path.dirname(path.dirname(grant.source))))&&
      path.basename(path.dirname(grant.source))==='export'&&path.basename(grant.source)==='result.b3d',
      'Wrong source provenance.');
    for(const f of [filename,grant.source]){
      for(let q=f;;q=path.dirname(q)){
        check(!fs.lstatSync(q).isSymbolicLink(),'Link in path.');
        if(path.dirname(q)===q)break;
      }
      check(same(fs.realpathSync(f),f),'Noncanonical path.');
      const st=fs.statSync(f);
      check(st.isFile()&&st.nlink===1&&st.size===grant.bytes&&st.size<=64*1024*1024&&
        crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')===grant.sha256,'Source or copy changed.');
    }
    return dir;
  }
  function report(name,data){
    const fd=fs.openSync(path.join(verifyDisk(),name),'wx');
    try{fs.writeFileSync(fd,JSON.stringify(data,null,2),'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  }
  function tree(){
    const rows=[],seen=new Set();
    function walk(list,parentUid){
      for(let i=0;i<list.Count;i++){
        const o=list.Objects[i],id=uid(o);
        check(rows.length<256&&!seen.has(id),'Unexpected tree size or UID.');
        seen.add(id);
        const row={uid:id,parentUid,name:o.Name,list:Boolean(o.List),
          kind:objectTypeChecker.ObjectIsPanel(o)?'panel':objectTypeChecker.ObjectIsFastener(o)?'fastener':'other'};
        rows.push({row,object:o});
        if(row.list)walk(o,id);
      }
    }
    walk(currentFileData.model,null);return rows;
  }
  function hole(h){
    const r={position:v(h.Position),direction:v(h.Direction),diameterMm:h.Diameter,depthMm:h.Depth,drillMode:h.DrillMode};
    check([...r.position,...r.direction,r.diameterMm,r.depthMm].every(Number.isFinite)&&r.diameterMm>0&&r.depthMm>=0,
      'Malformed native hole.');
    return r;
  }
  function snapshot(entries){
    return entries.map(({row,object:o})=>{
      const r={...row,designation:o.Designation,position:v(o.Position),boundsMin:v(o.GabMin),boundsMax:v(o.GabMax)};
      check([...r.position,...r.boundsMin,...r.boundsMax].every(Number.isFinite),'Malformed native bounds.');
      if(row.kind==='panel'){
        r.material=o.MaterialName;r.thickness=o.Thickness;r.cuts=o.Cuts.Count;r.plastics=o.Plastics.Count;
        r.bands=Array.from({length:o.Butts.Count},(_,i)=>{
          const b=o.Butts.Butts[i];return {material:b.Material,thickness:b.Thickness,width:b.Width,
            elemIndex:b.ElemIndex,cutIndex:b.CutIndex,clipPanel:b.ClipPanel,allowance:b.Allowance,overhung:b.Overhung,sign:b.Sign};
        });
        r.contour=Array.from({length:o.Contour.Count},(_,i)=>{
          const e=o.Contour.Objects[i];check(e.IsLine(),'Unexpected nonrectangular existing panel.');
          const l=e.AsLine();return [[l.Pos1.x,l.Pos1.y],[l.Pos2.x,l.Pos2.y]];
        });
      }
      if(row.kind==='fastener')r.holes=Array.from({length:o.Holes.Count},(_,i)=>hole(o.Holes.Items[i]));
      return r;
    });
  }
  function calculate(entries){
    const panels=entries.filter(e=>e.row.kind==='panel'),fasteners=entries.filter(e=>e.row.kind==='fastener');
    const calc=fastenerOperations.NewHoleDrilling();
    for(const e of panels)calc.AddBody(e.object);
    for(const e of fasteners)calc.AddFastener(e.object);
    calc.DrillHoles();
    const result=[];
    for(const e of panels){
      const info=calc.Bodies.FindBodyInfo(e.object);
      if(!info)continue;
      check(info.Holes.Count<=256,'Unexpected hole count.');
      for(let i=0;i<info.Holes.Count;i++){
        const h=info.Holes.Items[i];
        check(uid(h.Body)===e.row.uid,'Drilled body mismatch.');
        result.push({panelId:e.row.name,panelUid:e.row.uid,fastenerUid:uid(h.Fastener),
          fastenerName:h.Fastener.Name,...hole(h)});
      }
    }
    return result.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  // Geometry contract derived from the successful native 71B3550/173L6100
  // calibration. Deliberately specific to this hinge/plate and overlay layout.
  const eqVec=(a,b)=>a.length===b.length&&a.every((n,i)=>near(n,b[i]));
  function sitesFor(cabinet){
    const spec=grant.layout.spec;
    check(spec.heightMm>=400,'Test requires enough height for two separated hinges.');
    return ['left','right'].flatMap(side=>[100,spec.heightMm-100].map(y=>{
      const position=[side==='left'?16:spec.widthMm-16,y,-2];
      const worldPosition=v(cabinet.object.ToGlobal(vec(position)));
      return {side,y,position:worldPosition,positionFrame:'global-root-mount',
        ownerPosition:position,worldPosition};
    }));
  }
  // Evaluate the native blind-mode constant only after document authorization.
  const contract=()=>furnitureAcceptanceContract(fastenerOperations.holeDrillMode.blind);
  const expectedBores=site=>contract().expectedBores(site);
  const matchesBore=(a,b)=>contract().matchesBore(a,b);
  const exactBores=(a,b)=>contract().exactBores(a,b);
  const comparable=(a,b)=>furnitureAcceptanceContract(null).comparable(a,b);
  function inspectFurniture(){
    const entries=tree(), cabinet=entries.find(e=>e.row.name==='DRILLED_CABINET_PROBE'&&e.row.parentUid===null);
    check(cabinet&&cabinet.row.list,'Missing cabinet block.');
    const sites=sitesFor(cabinet), roots=[], used=new Set(), hardware=[];
    const descendants=id=>{
      const out=[];
      function walk(parent){
        for(const e of entries.filter(e=>e.row.parentUid===parent)){
          out.push(e);walk(e.row.uid);
        }
      }
      walk(id);return out;
    };
    const holes=calculate(entries);
    for(const site of sites){
      const matches=entries.filter(e=>e.row.parentUid===cabinet.row.uid&&e.row.list&&
        e.row.kind==='other'&&eqVec(v(e.object.Position),site.ownerPosition));
      check(matches.length===1&&!used.has(matches[0].row.uid),'Missing or duplicate hinge site.');
      const root=matches[0], subtree=[root,...descendants(root.row.uid)];
      roots.push(root.row.uid);subtree.forEach(e=>used.add(e.row.uid));
      const carriers=subtree.filter(e=>e.row.kind==='fastener');
      check(subtree.length===14&&carriers.length===5&&subtree.every(e=>e.row.kind!=='panel')&&
        calibratedHingeArticlesMatch(subtree.map(e=>e.row.name))&&
        carriers.every(e=>e.object.Holes.Count===1),'Wrong calibrated catalog identity or subtree.');
      const ids=new Set(carriers.map(e=>e.row.uid));
      const actual=holes.filter(h=>ids.has(h.fastenerUid));
      check(exactBores(actual,expectedBores(site)),'Catalog drilling geometry mismatch.');
      // UID-free hierarchy, pose and hole definitions. Child order is deliberately
      // compared conservatively: unexpected reorder is a failed acceptance.
      const indices=new Map(subtree.map((e,i)=>[e.row.uid,i]));
      const projection=snapshot(subtree).map((r,i)=>{
        const {uid,parentUid,...rest}=r;
        const o=subtree[i].object;
        return {...rest,parentIndex:i===0?null:indices.get(parentUid),
          worldPose:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].map(p=>v(o.ToGlobal(vec(p))))};
      });
      hardware.push({side:site.side,y:site.y,projection});
    }
    const base=createCabinetRuntime({layout:grant.layout,mode:'furniture-inspect'}).inspectCabinet(roots);
    const previous=holes.filter(h=>!used.has(h.fastenerUid));
    const expected=base.drilling.expected;
    check(previous.length===16&&expected.length===16&&previous.every(h=>expected.filter(e=>
      e.fastenerUid===h.fastenerUid&&matchesBore(h,e)).length===1)&&
      expected.every(e=>previous.filter(h=>e.fastenerUid===h.fastenerUid&&matchesBore(h,e)).length===1),
      'Carcass drilling changed with all hardware present.');
    check(entries.length===base.objects+56&&holes.length===36,'Unexpected complete furniture counts.');
    return {objects:entries.length,panels:base.panelCount,bands:base.bandsApplied,
      bandLengthMm:base.totalBandLengthMm,hinges:roots.length,newHoles:20,oldHoles:16,totalHoles:holes.length,
      holesByPanel:Object.fromEntries(entries.filter(e=>e.row.kind==='panel').map(e=>
        [e.row.name,holes.filter(h=>h.panelUid===e.row.uid).length])),hardware};
  }
  function verifyFurniture(){
    const dir=verifyDisk(), output=path.join(dir,'furniture-export','result.b3d');
    check(!fs.existsSync(path.join(dir,'furniture-reopen-result.json'))&&
      !fs.existsSync(path.join(dir,'furniture-reopen-failure.json'))&&
      !fs.existsSync(path.join(dir,'hardware-failure.json'))&&!fs.existsSync(path.join(dir,'probe-failure.json')),
      'Previous failure or verification exists.');
    try{
      const manifest=readJson(path.join(dir,'furniture-save-result.json'));
      const d=diskDigest(output);
      check(manifest.status==='saved-reopen-required'&&manifest.saved===true&&
        manifest.relativePath==='furniture-export/result.b3d'&&manifest.sha256===d.sha256&&manifest.bytes===d.bytes,
        'Saved furniture hash mismatch.');
      const build=readJson(path.join(dir,'furniture-build-result.json'));
      check(build.status==='committed-in-memory'&&build.sourceUnchanged===true,'Missing furniture build evidence.');
      const actual=inspectFurniture();
      check(comparable(actual,build.inspection),'Reopened furniture differs from committed projection.');
      verifyDisk();check(comparable(d,diskDigest(output)),'Readback changed output.');
      const {hardware,...summary}=actual;
      report('furniture-reopen-result.json',{status:'reopened-verified',sourceUnchanged:true,...d,...summary,
        engineeringApproved:false,manufacturingBlankSizesVerified:false});
      console.log('[FURNITURE REOPEN VERIFIED]',JSON.stringify(summary));
    }catch(error){
      report('furniture-reopen-failure.json',{status:'verification-failed',message:String(error.message)});
      throw error;
    }
  }
  function saveFurniture(dir,inspection){
    verifyDisk();
    check(integrated&&!verifying&&grant.authorizeSave===true&&Date.now()<grant.expiresAt&&
      comparable(inspection,inspectFurniture()),'Save scope expired or furniture changed.');
    const fd=fs.openSync(path.join(dir,'furniture-save-attempted'),'wx');
    try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    const folder=path.join(dir,'furniture-export');fs.mkdirSync(folder);canonical(folder);
    const pending=path.join(folder,'pending.b3d'),output=path.join(folder,'result.b3d');
    check(!fs.existsSync(pending)&&!fs.existsSync(output),'Output already exists.');
    modelIOOperations.SaveModelToFile(pending);
    const d=diskDigest(pending);
    check(d.sha256!==fixtureHash,'Output equals original fixture.');
    verifyDisk();check(comparable(inspection,inspectFurniture()),'Save changed furniture projection.');
    fs.linkSync(pending,output);fs.unlinkSync(pending);
    check(comparable(d,diskDigest(output)),'Published output changed.');
    report('furniture-save-result.json',{status:'saved-reopen-required',saved:true,sourceUnchanged:true,
      relativePath:'furniture-export/result.b3d',...d});
    console.log('[FURNITURE SAVED]',output);
  }
  function main(){
  const dir=verifyDisk(), marker=path.join(dir,'mount-attempted');
  check(Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>Date.now()&&grant.expiresAt<=Date.now()+900000&&
    !fs.existsSync(marker)&&!fs.existsSync(path.join(dir,'hardware-result.json'))&&
    !fs.existsSync(path.join(dir,'hardware-failure.json')),'Expired or consumed hardware grant.');
  if(integrated){
    for(const name of ['furniture-export','furniture-save-attempted','furniture-save-result.json',
      'furniture-build-result.json','furniture-reopen-result.json','furniture-reopen-failure.json'])
      check(!fs.existsSync(path.join(dir,name)),'Furniture acceptance already attempted.');
    verifyCatalog();
    createCabinetRuntime({...grant,mode:'furniture-build',authorizeSave:false}).buildForFurniture();
  }
  // Same native semantic checker that accepted the saved cabinet. It only reads.
  const baseline=createCabinetRuntime({layout:grant.layout,mode:'verify'}).inspectCabinet();
  check(baseline.drilling.matched&&baseline.nativeCalculatedHoles===16,'Baseline cabinet mismatch.');
  const before=tree(), oldIds=new Set(before.map(e=>e.row.uid)), beforeHoles=calculate(before);
  const cabinet=before.find(e=>e.row.name==='DRILLED_CABINET_PROBE'&&e.row.parentUid===null);
  check(cabinet&&cabinet.row.list,'Missing cabinet block.');
  const onePanel=name=>{
    const found=before.filter(e=>e.row.kind==='panel'&&e.row.name===name&&e.row.parentUid===cabinet.row.uid);
    check(found.length===1,'Missing target '+name);return found[0].object;
  };
  // Only panel and fastener snapshots; a root block/frame envelope can change
  // naturally when real hardware is added.
  const solidEntries=entries=>entries.filter(e=>e.row.kind==='panel'||e.row.kind==='fastener');
  const beforeSolid=JSON.stringify(snapshot(solidEntries(before)));
  const beforeTree=JSON.stringify(before.map(e=>e.row));
  const attempts=[];let selected=null,started=false,committing=false,saving=false;
  try{
    const choice=chooseCalibratedFurniture(fastenerOperations,integrated?verifyCatalog:null,same,
      message=>console.log('[CATALOG FILENAME LOAD UNAVAILABLE]',message));
    if(!choice){report('hardware-result.json',{status:'selection-cancelled',saved:false,mounts:[]});return;}
    const {info,selectionMethod}=choice;
    const mode=info.FindDatumMode(),dm=fastenerOperations.datumMode;
    const optional=fn=>{try{return fn()??null;}catch{return null;}};
    selected={filename:optional(()=>info.FileName),name:optional(()=>info.Params.Name),
      fastType:optional(()=>info.Params.FastType),datumMode:mode,selectionMethod};
    check([dm.faceFace,dm.faceButt,dm.faceEdge,dm.parallelFaces].includes(mode),
      'Selected fitting does not support a two-panel position-based mount.');
    check(grant.expiresAt>Date.now()&&JSON.stringify(tree().map(e=>e.row))===beforeTree&&
      JSON.stringify(snapshot(solidEntries(tree())))===beforeSolid,'Baseline changed while selecting.');
    verifyDisk();
    const fd=fs.openSync(marker,'wx');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    started=true;
    const model=currentFileData.model;
    // Both observed nested-owner mounts failed: the global point gained an
    // extra owner offset; the local point also changed the face selection.
    // Mount in the model root using the global point, then transfer ownership
    // with ReTransform, as in the official API owner-change example.
    // Candidate points remain hypotheses, not an engineering prescription.
    const sites=sitesFor(cabinet);
    for(const site of sites){
      const prior=tree(),priorIds=new Set(prior.map(e=>e.row.uid));
      const attempt={...site,targets:['side-'+site.side,'door-'+site.side],newObjects:[],holes:[]};
      attempts.push(attempt);
      const mounted=fastenerOperations.MountFurniture(info,{
        panel1:onePanel(attempt.targets[0]),panel2:onePanel(attempt.targets[1]),
        position:vec(site.worldPosition),furnOwner:model
      });
      const rootTree=tree(),rootAdded=rootTree.filter(e=>!priorIds.has(e.row.uid));
      attempt.returnedUid=mounted?uid(mounted):null;
      attempt.rootObjects=snapshot(rootAdded);
      const rootIds=new Set(rootAdded.map(e=>e.row.uid));
      const rootFasteners=new Set(rootAdded.filter(e=>e.row.kind==='fastener').map(e=>e.row.uid));
      attempt.rootHoles=calculate(rootTree).filter(h=>rootFasteners.has(h.fastenerUid));
      attempt.rootTargetCounts=Object.fromEntries(attempt.targets.map(p=>[p,attempt.rootHoles.filter(h=>h.panelId===p).length]));
      check(mounted&&rootIds.has(uid(mounted))&&rootFasteners.size>0&&
        rootAdded.filter(e=>e.row.parentUid===null).length===1&&
        rootAdded.some(e=>e.row.uid===uid(mounted)&&e.row.parentUid===null)&&
        rootAdded.every(e=>e.row.kind!=='panel'&&(e.row.parentUid===null||rootIds.has(e.row.parentUid))),
        'Unexpected root mounting ownership or created panel.');
      check(attempt.rootHoles.every(h=>attempt.targets.includes(h.panelId))&&
        Object.values(attempt.rootTargetCounts).every(n=>n>0),'Root fitting did not drill only both intended panels.');
      const worldPose=o=>[[0,0,0],[1,0,0],[0,1,0],[0,0,1]].flatMap(p=>v(o.ToGlobal(vec(p))));
      const worldGeometry=e=>[...worldPose(e.object),...v(e.object.GabMin),...v(e.object.GabMax)];
      const rootGeometry=new Map(rootAdded.map(e=>[e.row.uid,worldGeometry(e)]));
      const oldOwner=mounted.Owner;
      check(oldOwner,'Missing root owner.');
      historyOperations.RegisterObjectChanging(mounted);
      mounted.Owner=cabinet.object;
      mounted.ReTransform(oldOwner,cabinet.object);
      const now=tree(),added=now.filter(e=>!priorIds.has(e.row.uid));
      attempt.transferGeometryPreserved=added.length===rootAdded.length&&added.every(e=>{
        const expected=rootGeometry.get(e.row.uid),actual=worldGeometry(e);
        return expected&&actual.every((n,i)=>near(n,expected[i]));
      });
      attempt.returnedUid=mounted?uid(mounted):null;
      attempt.newObjects=snapshot(added);
      const newIds=new Set(added.map(e=>e.row.uid));
      const newFasteners=new Set(added.filter(e=>e.row.kind==='fastener').map(e=>e.row.uid));
      attempt.holes=calculate(now).filter(h=>newFasteners.has(h.fastenerUid));
      attempt.targetCounts=Object.fromEntries(attempt.targets.map(p=>[p,attempt.holes.filter(h=>h.panelId===p).length]));
      check(mounted&&newIds.has(uid(mounted))&&newFasteners.size>0,'Native mount returned no new fitting.');
      check(added.every(e=>e.row.parentUid===cabinet.row.uid||newIds.has(e.row.parentUid))&&
        added.every(e=>e.row.kind!=='panel'),'Unexpected mounting ownership or created panel.');
      const equalVec=(a,b)=>a.length===b.length&&a.every((n,i)=>near(n,b[i]));
      attempt.transferHolesPreserved=attempt.holes.length===attempt.rootHoles.length&&
        attempt.rootHoles.every(h=>attempt.holes.filter(k=>h.panelUid===k.panelUid&&
          h.fastenerUid===k.fastenerUid&&h.drillMode===k.drillMode&&near(h.depthMm,k.depthMm)&&
          near(h.diameterMm,k.diameterMm)&&equalVec(h.position,k.position)&&equalVec(h.direction,k.direction)).length===1);
      check(attempt.transferGeometryPreserved&&attempt.transferHolesPreserved,
        'Reparenting changed world geometry or drilling.');
      check(attempt.holes.every(h=>attempt.targets.includes(h.panelId))&&
        Object.values(attempt.targetCounts).every(n=>n>0),'Fitting did not drill only both intended panels.');
      check(JSON.stringify(snapshot(solidEntries(now).filter(e=>oldIds.has(e.row.uid))))===beforeSolid,
        'Existing panels or carriers changed.');
    }
    const after=tree(),allHoles=calculate(after);
    const newHoles=allHoles.filter(h=>!oldIds.has(h.fastenerUid));
    check(JSON.stringify(allHoles.filter(h=>oldIds.has(h.fastenerUid)))===JSON.stringify(beforeHoles),
      'Existing carcass drilling changed.');
    const afterSnapshot=JSON.stringify(snapshot(solidEntries(after)));
    const afterTree=JSON.stringify(after.map(e=>e.row));
    if(integrated)verifyCatalog();
    const inspection=integrated?inspectFurniture():null;
    verifyDisk();
    committing=true;
    historyOperations.CommitCurrentChanges('BAZIS Lab: catalog hinge calibration');
    check(JSON.stringify(tree().map(e=>e.row))===afterTree&&JSON.stringify(snapshot(solidEntries(tree())))===afterSnapshot&&
      JSON.stringify(calculate(tree()))===JSON.stringify(allHoles),'Commit changed hardware or drilling.');
    report('hardware-result.json',{status:'committed-in-memory',sourceUnchanged:true,saved:false,selected,mounts:attempts,
      newFasteners:after.filter(e=>e.row.kind==='fastener'&&!oldIds.has(e.row.uid)).length,
      newCalculatedHoles:newHoles.length,oldCalculatedHoles:beforeHoles.length,engineeringApproved:false,
      manufacturingBlankSizesVerified:false});
    if(integrated){
      check(comparable(inspection,inspectFurniture()),'Commit changed complete furniture.');
      report('furniture-build-result.json',{status:'committed-in-memory',sourceUnchanged:true,inspection});
      saving=true;saveFurniture(dir,inspection);
    }
  }catch(error){
    let rollbackProjection=null;
    if(started&&!committing){
      try{historyOperations.RevertCurrentChanges();
        rollbackProjection=JSON.stringify(tree().map(e=>e.row))===beforeTree&&
          JSON.stringify(snapshot(solidEntries(tree())))===beforeSolid&&JSON.stringify(calculate(tree()))===JSON.stringify(beforeHoles);
      }catch{rollbackProjection=false;}
    }
    try{report('hardware-failure.json',{status:saving?'save-outcome-unknown':committing?'commit-outcome-unknown':'failed',
      message:String(error.message),selected,mounts:attempts,rollbackProjection,saved:saving?null:false,retryAllowed:false});}
    catch(reportError){console.error('[HARDWARE REPORT ERROR]',reportError.message);}
    console.error('[HARDWARE ERROR]',error.message);
  }
  }
  if(verifying){verifyFurniture();return;}
  if(integrated){
    verifyDisk();
    execution.ContinueExecution();
    setTimeout(()=>{
      try{main();}catch(error){console.error('[FURNITURE ERROR]',error.message);}
      finally{execution.CancelExecution();}
    },50);
  }else main();
})();
