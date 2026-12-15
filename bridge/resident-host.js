// Explicitly launched in a dedicated private anchor model, once per revision.
// Local JSON requests only. No eval, remote launch RPC, or arbitrary script loading.
function startResidentHost(config){
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const io=nativeWorkerIO(fs,path,crypto),{check,same,canonical,bytes,write}=io;
  const dir=config.directory,lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),request=path.join(dir,'request.json');
  const symbol=Symbol.for('bazis-mcp.resident-host');
  const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
  function read(f,max){
    canonical(f);const st=fs.statSync(f);
    check(st.isFile()&&st.nlink===1&&st.size>0&&st.size<=max,'Invalid host input file.');
    const data=fs.readFileSync(f);check(data.length===st.size,'Host input changed.');return data;
  }
  const json=f=>JSON.parse(read(f,128*1024*1024).toString('utf8'));
  check(process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9&&
    same(path.dirname(dir),lab)&&/^host-[a-f0-9]{32}$/.test(path.basename(dir))&&
    same(config.anchor,path.join(dir,'anchor.b3d'))&&
    !globalThis[symbol]&&!globalThis[Symbol.for('bazis-mcp.bridge')],'Wrong private host context.');
  canonical(dir);bytes(config.anchor,config.file);
  const manifest=json(path.join(dir,'host.json'));
  check(manifest.Revision===config.revision,'Host manifest revision differs.');
  check(same(manifest.ModelPath,config.anchor)&&same(manifest.RunDirectory,dir)&&
    same(manifest.ScriptPath,path.join(dir,'host.js')),'Host manifest paths differ.');
  const scriptHash=digest(read(manifest.ScriptPath,16*1024*1024));
  const exactPrepared=Array.isArray(manifest.EditorScriptSha256)&&manifest.EditorScriptSha256.includes(manifest.ScriptSha256)&&
    manifest.EditorScriptSha256.includes(scriptHash);
  const initial=currentFileData.filename,anchored=typeof initial==='string'&&same(initial,config.anchor);
  // A reformatted script can only wait on an already-open private anchor.
  // Never load a model or dispatch a job until the external controller has
  // independently checked the original source and bound this exact digest.
  check(anchored||(exactPrepared&&config.allowEmptyStartup===true&&manifest.LaunchEmptyAuthorized===true&&
    (initial===undefined||initial===null||initial==='')&&currentFileData.model?.Count===0),
    'Automatic launch requires an empty unsaved native document or the exact private anchor.');
  fs.writeFileSync(path.join(dir,'host-attempted'),'1',{flag:'wx'});
  if(!anchored){
    check(modelIOOperations.LoadModelFromFile(config.anchor)&&same(currentFileData.filename,config.anchor),'Cannot open the private host anchor.');
    bytes(config.anchor,config.file);
  }
  let active=false,stopped=false,timer;
  function stop(){
    stopped=true;clearInterval(timer);delete globalThis[symbol];execution.CancelExecution();
  }
  function failed(error,workerDir){
    if(stopped)return;
    const failure={status:'host-failed',message:String(error.message).slice(0,500),retryAllowed:false};
    try{write(path.join(workerDir??dir,'host-failure.json'),failure);}catch{}
    try{write(path.join(dir,'host-stopped.json'),failure);}catch{}
    console.error('[RESIDENT HOST]',failure.message);stop();
  }
  function tick(){
    if(active||stopped)return;
    let workerDir;
    try{
      check(same(currentFileData.filename,config.anchor),'Host anchor changed.');
      if(fs.existsSync(path.join(dir,'stop.json'))){
        check(!fs.existsSync(request),'Cannot stop with a pending request.');
        write(path.join(dir,'host-stopped.json'),{status:'stopped'});stop();return;
      }
      if(!fs.existsSync(request))return;
      // The publisher links a complete request then removes its staging name.
      // Do not observe a transient two-link request as a consumed grant.
      canonical(request);if(fs.statSync(request).nlink===2)return;
      bytes(config.anchor,config.file);
      const r=json(request);
      check(Object.keys(r).length===2&&typeof r.workerId==='string'&&/^movento-worker-[a-f0-9]{32}$/.test(r.workerId)&&
        r.hostScriptSha256===scriptHash&&digest(read(manifest.ScriptPath,16*1024*1024))===scriptHash,
        'Host source verification or request identity differs.');
      workerDir=path.join(lab,r.workerId);canonical(workerDir);
      const session=json(path.join(workerDir,'session.json')),grantData=read(path.join(workerDir,'grant.json'),128*1024*1024);
      const grant=JSON.parse(grantData.toString('utf8'));
      const family=grant.mode==='project'?'project':grant.family??'movento';
      check(Object.hasOwn(config.fingerprints,family)&&
        session.Revision===config.revision&&grant.provenance?.revision===config.revision&&
        session.ImplementationSha256===config.fingerprints[family]&&grant.provenance.implementationSha256===config.fingerprints[family]&&
        digest(grantData)===session.GrantSha256&&
        same(session.RunDirectory,workerDir)&&same(grant.directory,workerDir)&&
        same(grant.initialModel,path.join(workerDir,'model.b3d'))&&same(session.ModelPath,grant.initialModel)&&
        same(session.ScriptPath,path.join(workerDir,'worker.js'))&&digest(read(session.ScriptPath,16*1024*1024))===session.ScriptSha256&&
        Number.isFinite(grant.expiresAt)&&grant.expiresAt>Date.now()&&grant.expiresAt<=Date.now()+3600000&&
        !fs.existsSync(path.join(workerDir,'worker-attempted')),'Prepared grant identity, revision or expiry differs.');
      const initial=grant.mode==='project'&&grant.construction===undefined?grant.sources[productPlanner.projectBaseIndex(grant.sources)].file:grant.file;
      bytes(grant.initialModel,initial);
      fs.writeFileSync(path.join(workerDir,'host-claimed'),'1',{flag:'wx'});
      active=true;
      check(modelIOOperations.LoadModelFromFile(grant.initialModel)&&same(currentFileData.filename,grant.initialModel),'Cannot open prepared worker model.');
      startBazisBridge({grant,
        onReady(){
          try{write(path.join(workerDir,'host-started.json'),{workerId:r.workerId,revision:config.revision});}
          catch(error){failed(error,workerDir);}
        },
        onError:error=>failed(error,workerDir),
        onClosed(worker){
          try{
            worker.reuseDocument();
            const receipt=json(path.join(workerDir,'host-acceptance.json'));
            check(receipt.workerId===r.workerId&&receipt.revision===config.revision&&Array.isArray(receipt.jobs)&&
              receipt.jobs.length===2&&new Set(receipt.jobs.map(j=>j.jobId)).size===2&&receipt.jobs.every(j=>{
                const actual=worker.dispatch('productJob',{jobId:j.jobId});
                return actual.state==='verified'&&actual.sha256===j.sha256&&actual.fixtureFree===true&&actual.positionsVerified===true;
              })&&worker.dispatch('productWorker',{}).remainingJobs===grant.maxJobs-2,
              'Independent acceptance not completed; host reuse forbidden.');
            bytes(config.anchor,config.file);
            check(modelIOOperations.LoadModelFromFile(config.anchor)&&same(currentFileData.filename,config.anchor),'Cannot restore private host anchor.');
            bytes(config.anchor,config.file);
            const receiptRequest=json(request);
            check(receiptRequest.workerId===r.workerId&&receiptRequest.hostScriptSha256===scriptHash,'Host request changed during execution.');
            write(path.join(workerDir,'host-complete.json'),{workerId:r.workerId,revision:config.revision,anchorRestored:true});
            fs.unlinkSync(request);active=false;
          }catch(error){failed(error,workerDir);}
        }
      });
    }catch(error){failed(error,workerDir);}
  }
  globalThis[symbol]=true;
  execution.ContinueExecution();
  write(path.join(dir,'host-ready.json'),{revision:config.revision,scriptSha256:scriptHash,sourceVerificationRequired:true});
  timer=setInterval(tick,500);
}
