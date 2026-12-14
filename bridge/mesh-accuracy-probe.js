// One-shot diagnostic only. Never publishes a model or mutates a source file.
// Run on the explicitly prepared private copy, after the faulted host has stopped.
function runMeshAccuracyProbe(g){
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
  const check=(v,m)=>{if(!v)throw Error(m);};
  const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
  const verify=s=>{const b=fs.readFileSync(s.path);check(b.length===s.file.bytes&&hash(b)===s.file.sha256,'Probe copy changed.');};
  const vec=v=>[v.x,v.y,v.z];
  const row=owner=>{let o=owner;for(const i of g.row.split('/').map(Number)){check(i<o.Count,'Profile path missing.');o=o.Objects[i];}
    check(o.Name===g.name&&objectTypeChecker.ObjectIsExtrusionBody(o)&&o.MaterialName===g.material&&
      Math.abs(o.Thickness-g.thickness)<0.001&&o.Contour.Count===1&&o.Contour.Objects[0].IsCircle(),'Profile identity differs.');
    return o;};
  const accuracy=o=>o.DS.ModelAccuracy;
  const snapshot=o=>{const c=o.Contour.Objects[0].AsCircle();return {size:vec(o.GSize),center:[c.Center.x,c.Center.y],radius:c.CirRadius,
    depth:o.Thickness,modelAccuracy:accuracy(o),articleAccuracy:currentFileData.article.BuildAccuracy,
    mesh:compositionMeshEvidence(o,hash)};};
  const load=()=>{verify(g.movento);verify(g.hinged);
    check(modelIOOperations.LoadModelFromFile(g.movento.path)&&same(currentFileData.filename,g.movento.path),'Cannot reload probe copy.');
    return currentFileData.model;};
  check(process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9&&
    same(path.dirname(g.directory),path.join(process.env.LOCALAPPDATA,'BazisMcpLab'))&&/^mesh-probe-[a-f0-9]{32}$/.test(path.basename(g.directory))&&
    same(currentFileData.filename,g.movento.path)&&same(g.movento.path,path.join(g.directory,'movento.b3d'))&&
    same(g.hinged.path,path.join(g.directory,'hinged.b3d'))&&!globalThis[Symbol.for('bazis-mcp.resident-host')]&&
    !globalThis[Symbol.for('bazis-mcp.bridge')],'Wrong private probe context.');
  verify(g.movento);verify(g.hinged);
  fs.writeFileSync(path.join(g.directory,'attempted'),'1',{flag:'wx'});
  const results=[],report={status:'diagnostic',results,restored:false};
  let original;
  try{
    const initial=row(currentFileData.model);original=accuracy(initial);
    check(Number.isFinite(original)&&original>=0.001&&original<=1,'ModelAccuracy unavailable or invalid.');
    report.initialAccuracy=original;
    for(const requested of [null,0.1,0.12,0.05,0.2,0.3]){
      const model=load();nativeMoventoArrange(arrangePositions,model,'check');
      const p=row(model),trial={requested,before:snapshot(p)};results.push(trial);
      check(trial.before.mesh.sha256===g.expectedMesh.sha256,'Reference profile mesh differs before import.');
      const roots=Array.from({length:model.Count},(_,i)=>model.Objects[i]);
      const first=objects3d.NewBlock('Probe hinged',model),base=objects3d.NewBlock('Probe movento',model);
      first.Position=geometry3d.VectorMake(0,0,0);base.Position=geometry3d.VectorMake(0,0,0);
      first.IsAssemblyUnit=false;base.IsAssemblyUnit=false;
      for(const o of roots){historyOperations.RegisterObjectChanging(o,true);const old=o.Owner;o.Owner=base;o.ReTransform(old,base);}
      const profile=row(base);trial.afterTransfer=snapshot(profile);
      check(trial.afterTransfer.mesh.sha256===g.expectedMesh.sha256,'Base owner transfer changed profile.');
      try{
        if(requested!==null)profile.DS.ModelAccuracy=requested;
        trial.beforeImport=snapshot(profile);
        check(modelIOOperations.LoadFileIntoCurrentModel(g.hinged.path,model),'Native root import failed.');
        trial.afterImport=snapshot(row(base));
        trial.exactOriginalMesh=trial.afterImport.mesh.sha256===g.expectedMesh.sha256;
        // Observe native rebuild only when the import changed the mesh.
        if(!trial.exactOriginalMesh){const target=row(base);historyOperations.RegisterObjectChanging(target,true);target.Build();
          trial.afterBuild=snapshot(row(base));trial.rebuildExactOriginalMesh=trial.afterBuild.mesh.sha256===g.expectedMesh.sha256;}
      }finally{
        row(base).DS.ModelAccuracy=original;
        check(Math.abs(row(base).DS.ModelAccuracy-original)<1e-8,'Accuracy restoration differs.');
      }
    }
    report.status='ProbeCompleted';
  }catch(e){report.status='ProbeFailed';report.message=String(e.message);}
  finally{
    try{
      if(Number.isFinite(original))currentFileData.model.DS.ModelAccuracy=original;
      const model=load(),p=row(model);
      if(Number.isFinite(original))p.DS.ModelAccuracy=original;
      report.final=snapshot(p);
      report.restored=report.final.mesh.sha256===g.expectedMesh.sha256&&Math.abs(report.final.modelAccuracy-original)<1e-8;
      verify(g.movento);verify(g.hinged);
    }catch(e){report.recoveryError=String(e.message);}
    fs.writeFileSync(path.join(g.directory,'report.json'),JSON.stringify(report,null,2),{flag:'wx'});
    console.log(JSON.stringify({status:report.status,restored:report.restored,report:path.join(g.directory,'report.json')}));
  }
}
