// One local library selection, four observed native mounts. No disk save.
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
  function verifyDisk(){
    check(grant&&process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9,'Prepare hardware laboratory first.');
    const filename=grant.filename,dir=path.dirname(filename),lab=path.join(process.env.LOCALAPPDATA||'','BazisMcpLab');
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
  const dir=verifyDisk(), marker=path.join(dir,'mount-attempted');
  check(Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>Date.now()&&grant.expiresAt<=Date.now()+900000&&
    !fs.existsSync(marker)&&!fs.existsSync(path.join(dir,'hardware-result.json'))&&
    !fs.existsSync(path.join(dir,'hardware-failure.json')),'Expired or consumed hardware grant.');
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
  const attempts=[];let selected=null,started=false,committing=false;
  try{
    const info=fastenerOperations.CreateFurnitureInfo();
    if(!fastenerOperations.ChooseFurnitureInfo(info,fastenerOperations.PARAM_FASTENER_FILTER_ALL,
      fastenerOperations.DATUM_MODE_FILTER_ALL)){
      report('hardware-result.json',{status:'selection-cancelled',saved:false,mounts:[]});return;
    }
    const mode=info.FindDatumMode(),dm=fastenerOperations.datumMode;
    const optional=fn=>{try{return fn()??null;}catch{return null;}};
    selected={filename:optional(()=>info.FileName),name:optional(()=>info.Params.Name),
      fastType:optional(()=>info.Params.FastType),datumMode:mode};
    check([dm.faceFace,dm.faceButt,dm.faceEdge,dm.parallelFaces].includes(mode),
      'Selected fitting does not support a two-panel position-based mount.');
    check(grant.expiresAt>Date.now()&&JSON.stringify(tree().map(e=>e.row))===beforeTree&&
      JSON.stringify(snapshot(solidEntries(tree())))===beforeSolid,'Baseline changed while selecting.');
    verifyDisk();
    const fd=fs.openSync(marker,'wx');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    started=true;
    const spec=grant.layout.spec,model=currentFileData.model;
    check(spec.heightMm>=400,'Test requires enough height for two separated hinges.');
    // Both observed nested-owner mounts failed: the global point gained an
    // extra owner offset; the local point also changed the face selection.
    // Mount in the model root using the global point, then transfer ownership
    // with ReTransform, as in the official API owner-change example.
    // Candidate points remain hypotheses, not an engineering prescription.
    const sites=['left','right'].flatMap(side=>[100,spec.heightMm-100].map(y=>{
      const position=[side==='left'?16:spec.widthMm-16,y,-2];
      const worldPosition=v(cabinet.object.ToGlobal(vec(position)));
      return {side,y,position:worldPosition,positionFrame:'global-root-mount',
        ownerPosition:position,worldPosition};
    }));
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
    verifyDisk();
    committing=true;
    historyOperations.CommitCurrentChanges('BAZIS Lab: catalog hinge calibration');
    check(JSON.stringify(tree().map(e=>e.row))===afterTree&&JSON.stringify(snapshot(solidEntries(tree())))===afterSnapshot&&
      JSON.stringify(calculate(tree()))===JSON.stringify(allHoles),'Commit changed hardware or drilling.');
    report('hardware-result.json',{status:'committed-in-memory',sourceUnchanged:true,saved:false,selected,mounts:attempts,
      newFasteners:after.filter(e=>e.row.kind==='fastener'&&!oldIds.has(e.row.uid)).length,
      newCalculatedHoles:newHoles.length,oldCalculatedHoles:beforeHoles.length,engineeringApproved:false,
      manufacturingBlankSizesVerified:false});
  }catch(error){
    let rollbackProjection=null;
    if(started&&!committing){
      try{historyOperations.RevertCurrentChanges();
        rollbackProjection=JSON.stringify(tree().map(e=>e.row))===beforeTree&&
          JSON.stringify(snapshot(solidEntries(tree())))===beforeSolid&&JSON.stringify(calculate(tree()))===JSON.stringify(beforeHoles);
      }catch{rollbackProjection=false;}
    }
    try{report('hardware-failure.json',{status:committing?'commit-outcome-unknown':'failed',
      message:String(error.message),selected,mounts:attempts,rollbackProjection,saved:false,retryAllowed:false});}
    catch(reportError){console.error('[HARDWARE REPORT ERROR]',reportError.message);}
    console.error('[HARDWARE ERROR]',error.message);
  }
})();
