// Diagnostic only. Uses the exact production snapshot/comparator, no waivers.
// Save only a fully matched diagnostic candidate in the private probe folder.
function runMeshCompositionProbe(g){
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
  const check=(v,m)=>{if(!v)throw Error(m);};
  const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
  const verify=s=>{const b=fs.readFileSync(s.path);check(b.length===s.file.bytes&&hash(b)===s.file.sha256,'Probe copy changed.');};
  const zero=[0,0,0],vec=p=>geometry3d.VectorMake(...p),eq=productPlanner.equivalent;
  const {capture,shiftSnapshot}=makeProbeCapture();
  const load=s=>{verify(s);check(modelIOOperations.LoadModelFromFile(s.path)&&same(currentFileData.filename,s.path),'Cannot load probe copy.');return currentFileData.model;};
  const roots=o=>Array.from({length:o.Count},(_,i)=>o.Objects[i]);
  const accuracy=()=>currentFileData.model.DS.ModelAccuracy;
  const setAccuracy=a=>{currentFileData.model.DS.ModelAccuracy=a;check(Math.abs(accuracy()-a)<1e-8,'Accuracy write differs.');};
  const transfer=(objects,owner)=>{for(const o of objects){historyOperations.RegisterObjectChanging(o,true);const old=o.Owner;o.Owner=owner;o.ReTransform(old,owner);}};
  const inspect=(o,expected)=>{const actual=capture([o],[zero],false)[0];return compareCompositionComponent(expected,actual,eq);};
  const checked=(owners,expected,numbered=false)=>capture(owners,owners.map(()=>zero),numbered).map((c,i)=>compareCompositionComponent(expected[i],c,eq));
  const ok=r=>r.every(d=>d===null);
  const family=['hinged','movento'];
  check(process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9&&
    same(path.dirname(g.directory),path.join(process.env.LOCALAPPDATA,'BazisMcpLab'))&&/^mesh-probe-[a-f0-9]{32}$/.test(path.basename(g.directory))&&
    same(currentFileData.filename,g.movento.path)&&same(g.movento.path,path.join(g.directory,'movento.b3d'))&&
    same(g.hinged.path,path.join(g.directory,'hinged.b3d'))&&!globalThis[Symbol.for('bazis-mcp.resident-host')]&&
    !globalThis[Symbol.for('bazis-mcp.bridge')],'Wrong private probe context.');
  verify(g.movento);verify(g.hinged);
  fs.writeFileSync(path.join(g.directory,'attempted'),'1',{flag:'wx'});
  const report={status:'diagnostic',results:[],restored:false};
  let original,originals;
  try{
    original=accuracy();check(Number.isFinite(original)&&original>=0.001&&original<=1,'Invalid original accuracy.');
    report.originalAccuracy=original;report.fineAccuracy=Math.max(0.001,original/3);
    originals=family.map(f=>{
      const model=load(g[f]);nativeMoventoArrange(arrangePositions,model,'check');
      check(Math.abs(accuracy()-original)<1e-8,'Source load changed accuracy.');
      return capture([model],[zero],false)[0];
    });
    check(originals[0].panels===16&&originals[0].bores.length===184&&originals[1].panels===13&&originals[1].bores.length===174&&
      originals[1].rows.find(r=>r.id===g.row)?.mesh?.sha256===g.expectedMesh.sha256,'Original source evidence differs.');
    const layout=compositionLayout(originals.map(c=>c.envelope),20);
    const expected=originals.map((c,i)=>shiftSnapshot(c,layout.shifts[i]));
    for(const mode of ['root-baseline','direct-baseline','root-fine-before','root-fine-after','direct-fine-before','direct-fine-after']){
      const trial={mode};report.results.push(trial);
      try{
        if(Math.abs(accuracy()-original)>1e-8)setAccuracy(original);
        const model=load(g.movento);nativeMoventoArrange(arrangePositions,model,'check');
        check(inspect(model,originals[1])===null,'Reference full MOVENTO snapshot differs.');
        const baseRoots=roots(model);
        const wrappers=family.map(f=>{const b=objects3d.NewBlock('Probe '+f,model);b.Position=vec(zero);b.IsAssemblyUnit=false;return b;});
        transfer(baseRoots,wrappers[1]);check(inspect(wrappers[1],originals[1])===null,'Base transfer differs.');
        if(mode.endsWith('-before'))setAccuracy(report.fineAccuracy);
        const direct=mode.startsWith('direct-'),old=new Set(roots(model).map(o=>String(o.UID)));
        check(modelIOOperations.LoadFileIntoCurrentModel(g.hinged.path,direct?wrappers[0]:model),'Native root import failed.');
        if(!direct){
          const imported=roots(model).filter(o=>!old.has(String(o.UID)));
          check(imported.length===1,'Unexpected import roots.');transfer(imported,wrappers[0]);
        }
        check(model.Count===2&&wrappers[0].Count===1&&wrappers[1].Count===3,'Unexpected section roots.');
        // Independently inspect unplaced overlapping sections; joint drilling
        // is performed only after the actual non-contact placement.
        trial.afterImport=wrappers.map((w,i)=>inspect(w,originals[i]));
        if(mode.endsWith('-after'))setAccuracy(report.fineAccuracy);
        trial.adjusted=wrappers.map((w,i)=>inspect(w,originals[i]));
        wrappers.forEach((w,i)=>{historyOperations.RegisterObjectChanging(w,true);w.Position=vec(layout.shifts[i]);});
        trial.placed=checked(wrappers,expected);
        if(!ok(trial.placed)){trial.status='geometry-differs';continue;}
        nativeMoventoArrange(arrangePositions,model,'allObjects');nativeMoventoArrange(arrangePositions,model,'check');
        trial.numbered=checked(wrappers,expected);
        if(!ok(trial.numbered)){trial.status='numbering-differs';continue;}
        const numbered=capture(wrappers,[zero,zero],true);
        historyOperations.CommitCurrentChanges('Private mesh diagnostic');
        trial.committed=checked(wrappers,numbered,true);
        if(!ok(trial.committed)){trial.status='commit-differs';continue;}
        const candidate=path.join(g.directory,mode+'.b3d');
        check(!fs.existsSync(candidate),'Diagnostic candidate already exists.');
        modelIOOperations.SaveModelToFile(candidate);
        const data=fs.readFileSync(candidate),file={path:candidate,file:{bytes:data.length,sha256:hash(data)}};
        trial.savedFile=file.file;
        const reopen=()=>{
          const m=load(file);check(m.Count===2,'Reopened diagnostic roots differ.');
          return family.map(f=>{const a=roots(m).filter(o=>o.Name==='Probe '+f);check(a.length===1,'Reopened section missing.');return a[0];});
        };
        let reopened=reopen();
        trial.reopenedAccuracy=accuracy();trial.reopened=checked(reopened,numbered,true);
        setAccuracy(original);
        trial.restoredSetting=checked(reopened,numbered,true);
        reopened=reopen();
        trial.reopenedOriginalAccuracy=accuracy();trial.reopenedOriginal=checked(reopened,numbered,true);
        trial.status=ok(trial.reopened)&&ok(trial.reopenedOriginal)&&ok(trial.restoredSetting)&&Math.abs(accuracy()-original)<1e-8?'diagnostic-exact':'readback-or-setting-differs';
      }catch(e){trial.status='probe-error';trial.message=String(e.message).slice(0,300);}
      finally{if(Math.abs(accuracy()-original)>1e-8)setAccuracy(original);verify(g.hinged);verify(g.movento);}
    }
    report.status='ProbeCompleted';
  }catch(e){report.status='ProbeFailed';report.message=String(e.message);}
  finally{
    try{
      if(Number.isFinite(original)&&Math.abs(accuracy()-original)>1e-8)setAccuracy(original);
      const model=load(g.movento);nativeMoventoArrange(arrangePositions,model,'check');
      report.finalDifference=originals?inspect(model,originals[1]):'Original snapshot unavailable';
      report.restored=report.finalDifference===null&&Math.abs(accuracy()-original)<1e-8;
      verify(g.movento);verify(g.hinged);
    }catch(e){report.recoveryError=String(e.message);}
    fs.writeFileSync(path.join(g.directory,'report.json'),JSON.stringify(report,null,2),{flag:'wx'});
    console.log(JSON.stringify({status:report.status,restored:report.restored,report:path.join(g.directory,'report.json')}));
  }
}
