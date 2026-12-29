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
  const empty=config.anchorMode==='empty-seed';
  const base=process.env.LOCALAPPDATA;
  check(process.platform==='win32'&&apiVersion.GetRealScriptApiVersion()===9&&
    /^[a-z]:\\/i.test(base)&&!base.slice(2).includes(':')&&same(path.resolve(base),base)&&
    !base.split(/[/\\]/).some(part=>part.toLowerCase()==='.git')&&
    same(path.dirname(dir),lab)&&/^host-[a-f0-9]{32}$/.test(path.basename(dir))&&
    same(config.anchor,path.join(dir,'anchor.b3d'))&&
    !globalThis[symbol]&&!globalThis[Symbol.for('bazis-mcp.bridge')],'Wrong private host context.');
  canonical(dir);
  const manifest=json(path.join(dir,'host.json'));
  check(manifest.Revision===config.revision,'Host manifest revision differs.');
  check(same(manifest.ModelPath,config.anchor)&&same(manifest.RunDirectory,dir)&&
    same(manifest.ScriptPath,path.join(dir,'host.js')),'Host manifest paths differ.');
  function sameSeed(pin){
    return pin&&Object.keys(pin).length===2&&pin.bytes===config.file.bytes&&pin.sha256===config.file.sha256;
  }
  check((empty||!Object.hasOwn(config,'anchorMode'))&&manifest.AnchorMode===config.anchorMode&&
    sameSeed(manifest.AnchorFile),'Host anchor pin or mode differs.');
  function readPlan(){
    const file=path.join(dir,'measured-plan.js');
    check(same(fs.realpathSync.native(file),file)&&Number.isSafeInteger(config.plan?.bytes)&&
      config.plan.bytes<=16*1024*1024,'Invalid measured plan path or size.');
    return bytes(file,config.plan);
  }
  function measuredBuilder(){
    // The controller has checked the entrypoint and the complete plan against
    // its checkout. Compile the pinned bytes themselves, never reopen by path.
    const source=readPlan();
    const script=new (require('vm').Script)(source.toString('utf8'),{filename:'measured-plan.js'});
    const plan=script.runInThisContext()({
      VectorMake:(x,y)=>geometry2d.VectorMake(x,y),NewContour:()=>geometry2d.NewContour()
    });
    check(plan.PINNED_SYNTHETIC_FIXTURE.sha256===measuredDraftPlan.PINNED_SYNTHETIC_FIXTURE.sha256,
      'Measured plan fixture differs.');
    return withMeasuredPlan(plan);
  }
  function verifyAnchorFile(){
    const data=bytes(config.anchor,config.file);
    if(empty)check(same(fs.realpathSync.native(config.anchor),config.anchor)&&
      data.subarray(0,4).toString('latin1')==='BZ85'&&
      config.file.sha256!==measuredDraftPlan.PINNED_SYNTHETIC_FIXTURE.sha256,'Wrong empty anchor format.');
    if(empty)readPlan();
  }
  function verifyEmptyDocument(){
    if(empty)check(currentFileData.model?.Count===0,'Expected an empty native document.');
  }
  function loadAnchor(){
    verifyAnchorFile();
    check(modelIOOperations.LoadModelFromFile(config.anchor)&&same(currentFileData.filename,config.anchor),'Cannot load private host anchor.');
    verifyAnchorFile();
    verifyEmptyDocument();
  }
  verifyAnchorFile();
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
  if(!anchored)loadAnchor();
  else verifyEmptyDocument();
  let active=false,stopped=false,timer,pendingExtension=null,pendingMeasured=null,activeWorker=null,abortBridge=null;
  // A prepared grant does not authorize dispatch after the controller's deadline.
  function notRevoked(){
    check(!fs.existsSync(path.join(dir,'batch-stopped.json')),'Resident controller stopped; host reuse forbidden.');
  }
  function admissionOpen(r){
    notRevoked();
    const now=Date.now();
    check(Number.isSafeInteger(r.startBefore)&&r.startBefore>now&&r.startBefore<=now+30000,'Resident request admission expired or invalid.');
  }
  function claim(r,wd){
    admissionOpen(r);
    fs.writeFileSync(path.join(wd,'host-claimed'),'1',{flag:'wx'});
    admissionOpen(r);
  }
  function stop(){
    stopped=true;clearInterval(timer);delete globalThis[symbol];
    if(abortBridge){const abort=abortBridge;abortBridge=null;abort();}
    execution.CancelExecution();
  }
  function failed(error,workerDir){
    if(stopped)return;
    const failure={status:'host-failed',message:String(error.message).slice(0,500),retryAllowed:false};
    try{write(path.join(workerDir??dir,'host-failure.json'),failure);}catch{}
    try{write(path.join(dir,'host-stopped.json'),failure);}catch{}
    console.error('[RESIDENT HOST]',failure.message);stop();
  }
  // BAZIS_LEGACY_BEGIN
  // This route runs only compiled-in private extension code. The exact
  // data grant is reconstructed independently by the local controller.
  function startExtension(r,wd){
    const manifest=json(path.join(wd,'probe.json')),grantData=read(path.join(wd,'extension-grant.json'),128*1024*1024);
    const g=JSON.parse(grantData.toString('utf8')),reportPath=path.join(wd,'report.json'),candidate=path.join(wd,'candidate.b3d');
    check(manifest.Mode==='private-shared-carcass-extension'&&manifest.Revision===config.revision&&
      manifest.GrantSha256===r.grantSha256&&digest(grantData)===r.grantSha256&&
      same(manifest.RunDirectory,wd)&&same(g.directory,wd)&&same(manifest.ModelPath,path.join(wd,'base.b3d'))&&
      same(g.base?.path,manifest.ModelPath)&&same(manifest.ReportPath,reportPath)&&
      Number.isSafeInteger(g.expiresAt)&&manifest.ExpiresAt===g.expiresAt&&g.expiresAt>Date.now()&&g.expiresAt<=Date.now()+3600000&&
      Boolean(g.dowel)===manifest.Rear&&Boolean(g.movento)===manifest.Drawer&&(manifest.Rear||manifest.Drawer)&&
      !['attempted','save-attempted','host-claimed','host-native-complete.json','host-extension-acceptance.json','host-complete.json','host-extension-rejected.json','report.json','candidate.b3d'].some(n=>fs.existsSync(path.join(wd,n))),
      'Invalid or consumed private extension grant.');
    if(g.dowel)check(same(g.dowel.path,path.join(wd,'dowel.b3d')),'Wrong private dowel path.');
    if(g.movento)check(same(g.movento.path,path.join(wd,'movento.b3d')),'Wrong private MOVENTO path.');
    const verifyInputs=()=>{for(const x of [g.base,g.dowel,g.movento].filter(Boolean))check(bytes(x.path,x.file).subarray(0,4).toString('ascii')==='BZ85','Wrong private extension input format.');};
    verifyInputs();
    claim(r,wd);
    active=true;
    check(modelIOOperations.LoadModelFromFile(g.base.path)&&same(currentFileData.filename,g.base.path),'Cannot open private extension base.');
    admissionOpen(r);
    runNativeSectionExtension(g,true);
    notRevoked();
    const reportData=read(reportPath,128*1024*1024),report=JSON.parse(reportData.toString('utf8'));
    check(report.status==='SectionExtensionCompleted'&&report.restored===true&&report.nativeMountVerified===true&&report.published===false&&
      same(currentFileData.filename,g.base.path),'Private extension failed or uncertain.');
    verifyInputs();bytes(candidate,report.candidateFile);
    loadAnchor();
    const receipt={extensionId:r.extensionId,revision:config.revision,grantSha256:r.grantSha256,
      reportSha256:digest(reportData),candidateFile:report.candidateFile,anchorRestored:true};
    pendingExtension={directory:wd,request:r,receipt,deadline:Date.now()+180000,verifyInputs};
    notRevoked();
    write(path.join(wd,'host-native-complete.json'),receipt);
  }
  function completeExtension(){
    const p=pendingExtension,wd=p.directory,a=path.join(wd,'host-extension-acceptance.json');
    check(same(currentFileData.filename,config.anchor)&&Date.now()<p.deadline&&
      !fs.existsSync(path.join(wd,'host-extension-rejected.json'))&&!fs.existsSync(path.join(dir,'batch-stopped.json')),
      'Private extension acceptance unavailable; host reuse forbidden.');
    if(!fs.existsSync(a))return;
    if(fs.statSync(a).nlink===2)return;
    const receipt=json(a),r=json(request),expected=p.receipt;
    check(Object.keys(receipt).length===7&&receipt.extensionId===expected.extensionId&&receipt.revision===expected.revision&&
      receipt.grantSha256===expected.grantSha256&&receipt.reportSha256===expected.reportSha256&&
      receipt.candidateSha256===expected.candidateFile.sha256&&receipt.privateEvidenceVerified===true&&receipt.published===false&&
      Object.keys(r).length===4&&r.startBefore===p.request.startBefore&&r.extensionId===p.request.extensionId&&r.hostScriptSha256===scriptHash&&r.grantSha256===p.request.grantSha256&&
      digest(read(path.join(wd,'report.json'),128*1024*1024))===expected.reportSha256&&
      digest(read(path.join(wd,'extension-grant.json'),128*1024*1024))===expected.grantSha256,
      'Independent extension receipt differs; host reuse forbidden.');
    p.verifyInputs();bytes(path.join(wd,'candidate.b3d'),expected.candidateFile);verifyAnchorFile();
    verifyEmptyDocument();
    notRevoked();
    check(Date.now()<p.deadline&&!fs.existsSync(path.join(wd,'host-extension-rejected.json')),'Extension acceptance revoked before completion.');
    write(path.join(wd,'host-complete.json'),expected);
    fs.unlinkSync(request);pendingExtension=null;active=false;
  }
  // BAZIS_LEGACY_END
  // This route runs only compiled-in universal measured-draft code. The exact
  // data grant is verified independently by the local controller before and after.
  function startMeasuredDraft(r,wd){
    const m=json(path.join(wd,'manifest.json')),grantData=read(path.join(wd,'measured-grant.json'),128*1024*1024);
    const g=JSON.parse(grantData.toString('utf8')),receiptPath=path.join(wd,'receipt.json'),candidate=path.join(wd,'candidate.b3d'),exportDir=path.join(wd,'export');
    check(m.schemaVersion===1&&m.resident===true&&m.revision===config.revision&&m.projectId===r.measuredId&&
      Object.hasOwn(config.fingerprints,'measured')&&m.implementationSha256===config.fingerprints.measured&&
      m.grantSha256===r.grantSha256&&digest(grantData)===r.grantSha256&&
      m.engineeringApproved===false&&m.productionApproved===false&&m.manufacturingBlankSizesVerified===false&&m.attachmentVerified===false&&
      g.schemaVersion===1&&g.mode==='measured-carcass-draft'&&g.resident===true&&g.recipe?.projectId===r.measuredId&&
      same(m.runDirectory,wd)&&same(g.runDirectory,wd)&&
      same(m.startModelPath,path.join(wd,'Start-MeasuredDraft.b3d'))&&same(g.startModelPath,m.startModelPath)&&
      same(m.outputPath,path.join(exportDir,r.measuredId+'.b3d'))&&same(g.outputPath,m.outputPath)&&
      Number.isSafeInteger(g.expiresAt)&&m.expiresAt===g.expiresAt&&g.expiresAt>Date.now()&&g.expiresAt<=Date.now()+3600000&&
      !['worker-attempted','batch-stopped.json','host-measured-acceptance.pending',
        'draft-attempted','host-claimed','host-request.json','host-native-complete.json','host-measured-acceptance.json','host-measured-rejected.json','host-complete.json','host-failure.json','resident-result.json','receipt.json','failure.json','candidate.b3d','export'].some(n=>fs.existsSync(path.join(wd,n))),
      'Invalid or consumed measured draft grant.');
    check([m,g].every(o=>empty?!Object.hasOwn(o,'fixture')&&sameSeed(o.emptySeed):
      !Object.hasOwn(o,'emptySeed')&&Object.hasOwn(o,'fixture'))&&
      (!empty||g.revision===config.revision),'Measured seed or revision differs from host.');
    const verifyInputs=()=>{
      check(bytes(g.startModelPath,empty?g.emptySeed:g.fixture).subarray(0,4).toString('latin1')==='BZ85','Wrong measured draft start format.');
      if(Array.isArray(g.catalog)){
        for(const item of g.catalog)bytes(item.filename,{bytes:item.bytes,sha256:item.sha256});
      }
    };
    verifyInputs();
    const build=empty?measuredBuilder():runMeasuredDraftBuild;
    claim(r,wd);
    active=true;
    check(modelIOOperations.LoadModelFromFile(g.startModelPath)&&same(currentFileData.filename,g.startModelPath),'Cannot open measured draft start model.');
    verifyEmptyDocument();
    if(empty)verifyInputs();
    admissionOpen(r);
    build(g,true);
    notRevoked();
    const receiptData=read(receiptPath,256*1024*1024),draftReceipt=JSON.parse(receiptData.toString('utf8'));
    check(draftReceipt.status==='MeasuredDraftReopened'&&draftReceipt.projectId===r.measuredId&&draftReceipt.anchorRestored===true&&
      draftReceipt.engineeringApproved===false&&draftReceipt.productionApproved===false&&
      draftReceipt.manufacturingBlankSizesVerified===false&&draftReceipt.attachmentVerified===false&&
      (!empty||(sameSeed(draftReceipt.emptySeed)&&draftReceipt.revision===config.revision&&
        draftReceipt.grantSha256===r.grantSha256))&&
      same(draftReceipt.outputPath,g.outputPath)&&same(currentFileData.filename,g.startModelPath),
      'Measured draft failed or uncertain.');
    verifyEmptyDocument();
    verifyInputs();
    check(bytes(candidate,draftReceipt.file).subarray(0,4).toString('latin1')==='BZ85','Invalid measured draft candidate B3D.');
    check(bytes(g.outputPath,draftReceipt.file).subarray(0,4).toString('latin1')==='BZ85','Invalid measured draft output B3D.');
    loadAnchor();
    const measuredNativeReceipt={measuredId:r.measuredId,revision:config.revision,grantSha256:r.grantSha256,
      receiptSha256:digest(receiptData),candidateFile:draftReceipt.file,outputFile:draftReceipt.file,anchorRestored:true};
    pendingMeasured={directory:wd,request:r,receipt:measuredNativeReceipt,outputPath:g.outputPath,deadline:Date.now()+180000,verifyInputs};
    notRevoked();
    write(path.join(wd,'host-native-complete.json'),measuredNativeReceipt);
  }
  function completeMeasuredDraft(){
    const p=pendingMeasured,wd=p.directory,a=path.join(wd,'host-measured-acceptance.json');
    check(same(currentFileData.filename,config.anchor)&&Date.now()<p.deadline&&
      !fs.existsSync(path.join(wd,'host-measured-rejected.json'))&&!fs.existsSync(path.join(dir,'batch-stopped.json')),
      'Measured draft acceptance unavailable; host reuse forbidden.');
    if(!fs.existsSync(a))return;
    if(fs.statSync(a).nlink===2)return;
    const acc=json(a),r=json(request),expected=p.receipt;
    check(Object.keys(acc).length===11&&acc.measuredId===expected.measuredId&&acc.revision===expected.revision&&
      acc.grantSha256===expected.grantSha256&&acc.receiptSha256===expected.receiptSha256&&
      acc.candidateSha256===expected.candidateFile.sha256&&acc.outputSha256===expected.outputFile.sha256&&
      acc.independentReadbackVerified===true&&
      acc.engineeringApproved===false&&acc.productionApproved===false&&
      acc.manufacturingBlankSizesVerified===false&&acc.attachmentVerified===false&&
      Object.keys(r).length===4&&r.startBefore===p.request.startBefore&&r.measuredId===p.request.measuredId&&r.hostScriptSha256===scriptHash&&r.grantSha256===p.request.grantSha256&&
      digest(read(path.join(wd,'receipt.json'),256*1024*1024))===expected.receiptSha256&&
      digest(read(path.join(wd,'measured-grant.json'),128*1024*1024))===expected.grantSha256,
      'Independent measured draft acceptance differs; host reuse forbidden.');
    p.verifyInputs();bytes(path.join(wd,'candidate.b3d'),expected.candidateFile);bytes(p.outputPath,expected.outputFile);verifyAnchorFile();
    verifyEmptyDocument();
    notRevoked();
    check(Date.now()<p.deadline&&!fs.existsSync(path.join(wd,'host-measured-rejected.json')),'Measured draft acceptance revoked before completion.');
    write(path.join(wd,'host-complete.json'),expected);
    fs.unlinkSync(request);pendingMeasured=null;active=false;
  }
  // BAZIS_LEGACY_BEGIN
  // Controller acknowledgement is a local, exact request-bound admission,
  // not a remote grant. Once acknowledged, normal jobs may outlive the startup deadline.
  function acknowledged(r,wd){
    const f=path.join(wd,'host-controller-ready.json');
    if(!fs.existsSync(f)||fs.statSync(f).nlink===2)return false;
    const a=json(f);
    check(Object.keys(a).length===4&&a.workerId===r.workerId&&a.revision===config.revision&&
      a.startBefore===r.startBefore&&Number.isSafeInteger(a.acceptedAt)&&a.acceptedAt<r.startBefore&&
      a.acceptedAt>=r.startBefore-30000&&a.acceptedAt<=Date.now(),'Invalid controller readiness acknowledgement.');
    // The controller timestamp is not evidence that the file was published
    // and seen in time. Only this live host can establish first admission.
    check(activeWorker?.r===r&&activeWorker.wd===wd,'Wrong active worker acknowledgement.');
    if(activeWorker.acceptedAt===null){
      check(Date.now()<r.startBefore,'First host acknowledgement arrived after admission deadline.');
      check(fs.existsSync(path.join(wd,'host-started.json')),'Bridge readiness not established.');
      activeWorker.acceptedAt=a.acceptedAt;
    }else check(a.acceptedAt===activeWorker.acceptedAt,'Controller acknowledgement changed.');
    notRevoked();
    return true;
  }
  function workerAuthorized(r,wd){
    notRevoked();
    if(acknowledged(r,wd))return true;
    admissionOpen(r);return false;
  }
  // BAZIS_LEGACY_END
  function tick(){
    if(stopped)return;
    let workerDir;
    try{
      // BAZIS_LEGACY_BEGIN
      if(pendingExtension){workerDir=pendingExtension.directory;completeExtension();return;}
      // BAZIS_LEGACY_END
      if(pendingMeasured){workerDir=pendingMeasured.directory;completeMeasuredDraft();return;}
      if(active){
        // BAZIS_LEGACY_BEGIN
        if(activeWorker){workerDir=activeWorker.wd;workerAuthorized(activeWorker.r,workerDir);}
        // BAZIS_LEGACY_END
        return;
      }
      notRevoked();
      check(same(currentFileData.filename,config.anchor),'Host anchor changed.');
      verifyEmptyDocument();
      if(fs.existsSync(path.join(dir,'stop.json'))){
        check(!fs.existsSync(request),'Cannot stop with a pending request.');
        verifyAnchorFile();
        write(path.join(dir,'host-stopped.json'),{status:'stopped'});stop();return;
      }
      if(!fs.existsSync(request))return;
      // The publisher links a complete request then removes its staging name.
      // Do not observe a transient two-link request as a consumed grant.
      canonical(request);if(fs.statSync(request).nlink===2)return;
      verifyAnchorFile();
      const r=json(request);
      admissionOpen(r);
      check(!empty||Object.hasOwn(r,'measuredId'),'Empty host accepts measured drafts only.');
      // BAZIS_LEGACY_BEGIN
      if(Object.hasOwn(r,'extensionId')){
        check(Object.keys(r).length===4&&typeof r.extensionId==='string'&&/^extension-probe-[a-f0-9]{32}$/.test(r.extensionId)&&
          /^[a-f0-9]{64}$/.test(r.grantSha256??'')&&r.hostScriptSha256===scriptHash&&digest(read(manifest.ScriptPath,16*1024*1024))===scriptHash,
          'Host extension request identity differs.');
        workerDir=path.join(lab,r.extensionId);canonical(workerDir);startExtension(r,workerDir);return;
      }
      // BAZIS_LEGACY_END
      if(Object.hasOwn(r,'measuredId')){
        check(Object.keys(r).length===4&&typeof r.measuredId==='string'&&/^measured-[a-f0-9]{32}$/.test(r.measuredId)&&
          /^[a-f0-9]{64}$/.test(r.grantSha256??'')&&r.hostScriptSha256===scriptHash&&digest(read(manifest.ScriptPath,16*1024*1024))===scriptHash,
          'Host measured draft request identity differs.');
        workerDir=path.join(lab,r.measuredId);canonical(workerDir);startMeasuredDraft(r,workerDir);return;
      }
      // BAZIS_LEGACY_BEGIN
      check(Object.keys(r).length===3&&typeof r.workerId==='string'&&/^movento-worker-[a-f0-9]{32}$/.test(r.workerId)&&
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
      claim(r,workerDir);
      active=true;
      check(modelIOOperations.LoadModelFromFile(grant.initialModel)&&same(currentFileData.filename,grant.initialModel),'Cannot open prepared worker model.');
      admissionOpen(r);
      activeWorker={r,wd:workerDir,acceptedAt:null};
      startBazisBridge({grant,
        onAbortReady(abort){abortBridge=abort;},
        canDispatch(){return !stopped&&workerAuthorized(r,workerDir);},
        onReady(){
          try{admissionOpen(r);write(path.join(workerDir,'host-started.json'),{workerId:r.workerId,revision:config.revision});}
          catch(error){failed(error,workerDir);}
        },
        onError:error=>failed(error,workerDir),
        onClosed(worker){
          try{
            check(!stopped&&workerAuthorized(r,workerDir),'Controller readiness not acknowledged.');worker.reuseDocument();
            const receipt=json(path.join(workerDir,'host-acceptance.json'));
            check(receipt.workerId===r.workerId&&receipt.revision===config.revision&&Array.isArray(receipt.jobs)&&
              receipt.jobs.length===2&&new Set(receipt.jobs.map(j=>j.jobId)).size===2&&receipt.jobs.every(j=>{
                const actual=worker.dispatch('productJob',{jobId:j.jobId});
                return actual.state==='verified'&&actual.sha256===j.sha256&&actual.fixtureFree===true&&actual.positionsVerified===true;
              })&&worker.dispatch('productWorker',{}).remainingJobs===grant.maxJobs-2,
              'Independent acceptance not completed; host reuse forbidden.');
            loadAnchor();
            const receiptRequest=json(request);
            check(receiptRequest.workerId===r.workerId&&receiptRequest.startBefore===r.startBefore&&receiptRequest.hostScriptSha256===scriptHash,'Host request changed during execution.');
            check(!stopped&&workerAuthorized(r,workerDir),'Controller revoked during anchor restoration.');
            write(path.join(workerDir,'host-complete.json'),{workerId:r.workerId,revision:config.revision,anchorRestored:true});
            fs.unlinkSync(request);active=false;activeWorker=null;abortBridge=null;
          }catch(error){failed(error,workerDir);}
        }
      });
      // BAZIS_LEGACY_END
    }catch(error){failed(error,workerDir);}
  }
  globalThis[symbol]=true;
  execution.ContinueExecution();
  write(path.join(dir,'host-ready.json'),{revision:config.revision,scriptSha256:scriptHash,anchorMode:config.anchorMode,sourceVerificationRequired:true});
  timer=setInterval(tick,500);
}
