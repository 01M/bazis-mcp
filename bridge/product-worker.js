/* Locally authorized fixed product worker. No remote paths or executable input. */
function createProductQueue(scope,ops,ErrorType){
  const jobs=new Map();let active=null,faulted=false,stopped=false;
  const err=(status,code,message)=>{throw new ErrorType(status,code,message);};
  const state=()=>stopped?'stopping':faulted?'faulted':active?'busy':ops.now()>=scope.expiresAt?'expired':'idle';
  const family=scope.family??'movento';
  const familyField=scope.family?{family}:{};
  const depthScope=scope.templateDepthMm!==undefined;
  const provenance=scope.provenance??{};
  const depthFields=depthScope?{templateDepthMm:scope.templateDepthMm,minDepthMm:scope.minDepthMm,maxDepthMm:scope.maxDepthMm}:{};
  const snapshot=()=>scope.projectPlans?{...provenance,workerId:scope.workerId,state:state(),mode:'project',projectIds:scope.projectPlans.map(p=>p.projectId),remainingJobs:scope.maxJobs-jobs.size}:({...provenance,workerId:scope.workerId,state:state(),...familyField,templateWidthMm:scope.templateWidthMm,
    minWidthMm:scope.minWidthMm,maxWidthMm:scope.maxWidthMm,...depthFields,remainingJobs:scope.maxJobs-jobs.size});
  const view=j=>({...j});
  function plan(width,depth){
    if(!Number.isFinite(width)||width<scope.minWidthMm||width>scope.maxWidthMm||
      Math.abs(width*10-Math.round(width*10))>0.00001)err(400,'INVALID_PRODUCT_WIDTH','Width outside locally authorized scope.');
    if(depthScope?(!Number.isFinite(depth)||depth<scope.minDepthMm||depth>scope.maxDepthMm||Math.abs(depth*10-Math.round(depth*10))>0.00001):depth!==undefined)
      err(400,'INVALID_PRODUCT_DEPTH','Depth outside locally authorized scope.');
    try{return ops.plan(width,depth);}catch{err(422,'INVALID_PRODUCT_GEOMETRY','Dimensions do not satisfy the reference oracle.');}
  }
  function verifiedOutput(result,recipe){
    const prefix=scope.projectPlans?'project':family;
    const keys=['outputRelativePath','sha256','bytes','diagnostic','fixtureFree','positionsVerified'];
    const fine=Boolean(scope.projectPlans)&&recipe.qualityPolicy==='calibrated-fine-v1';
    if(fine)keys.push('geometryQuality');
    const draft=Boolean(scope.projectPlans)&&recipe.schemaVersion===3;
    if(draft)keys.push('attachmentVerified');
    const joined=Boolean(scope.projectPlans)&&[4,5].includes(recipe.schemaVersion);
    if(joined)keys.push('attachmentVerified','physicalMeshVerified');
    const hinged=Boolean(scope.projectPlans)&&recipe.schemaVersion===5;
    if(hinged)keys.push('frontAttachmentVerified','motionClearanceVerified');
    if(!result||typeof result!=='object'||Array.isArray(result)||Object.keys(result).length!==keys.length||
      !keys.every(k=>Object.hasOwn(result,k))||
      typeof result.outputRelativePath!=='string'||!new RegExp('^'+prefix+'-[a-f0-9]{32}/export/result[.]b3d$').test(result.outputRelativePath)||
      typeof result.sha256!=='string'||!/^[a-f0-9]{64}$/.test(result.sha256)||
      !Number.isSafeInteger(result.bytes)||result.bytes<5||result.bytes>64*1024*1024||
      result.diagnostic!==null||result.fixtureFree!==true||result.positionsVerified!==true)
      throw Error('Incomplete or inconsistent native verification evidence.');
    if(draft&&result.attachmentVerified!==false)throw Error('Missing explicit unresolved attachment evidence.');
    if(joined&&(result.attachmentVerified!==true||result.physicalMeshVerified!==false))throw Error('Missing calibrated joint evidence.');
    if(hinged&&(result.frontAttachmentVerified!==true||result.motionClearanceVerified!==false))throw Error('Missing calibrated front evidence.');
    if(fine){
      const q=result.geometryQuality;
      if(!q||Object.keys(q).length!==5||q.policy!=='calibrated-fine-v1'||
        !Number.isFinite(q.originalAccuracy)||Math.abs(q.originalAccuracy-0.02711263857781887)>=1e-8||
        q.verificationAccuracy!==0.00903754619260629||q.originalAccuracyRestored!==true||q.originalAccuracyGeometryVerified!==false)
        throw Error('Incomplete calibrated geometry evidence.');
    }
    return Object.fromEntries(keys.map(k=>[k,result[k]]));
  }
  function execute(j,recipe){
    try{
      if(active!==j||j.state!=='queued'||faulted||stopped||ops.now()>=scope.expiresAt||(ops.canDispatch&&!ops.canDispatch()))
        throw Error('Queued job is no longer authorized.');
      j.state='running';ops.record(view(j));
      const result=verifiedOutput(ops.build(Object.freeze(view(j)),recipe),recipe);
      const verified={...j,...result,state:'verified'};
      ops.record(verified);Object.assign(j,verified);
    }catch(error){
      faulted=true;
      delete j.fixtureFree;delete j.positionsVerified;delete j.attachmentVerified;delete j.physicalMeshVerified;delete j.frontAttachmentVerified;delete j.motionClearanceVerified;
      Object.assign(j,{state:'failed',outputRelativePath:null,sha256:null,bytes:null,
        diagnostic:'Native job failed or outcome uncertain. Inspect private worker/job reports; do not retry.'});
      try{ops.record(j);}catch{}
      ops.log(error);
    }finally{active=null;}
  }
  return {reuseDocument(){
    if(active||faulted||!ops.reuseDocument)throw Error('Worker outcome does not permit automatic reuse.');
    return ops.reuseDocument();
  },dispatch(method,p){
    if(method==='productWorker')return snapshot();
    if(method==='productJob'){
      const j=jobs.get(p.jobId);
      if(!j)err(404,'JOB_NOT_FOUND','Unknown job ID in this worker session.');
      return view(j);
    }
    if(method==='shutdownProductWorker'){
      if(active)err(409,'WORKER_BUSY','Wait for the current job to finish before shutdown.');
      stopped=true;return {stopping:true};
    }
    const projectMode=Boolean(scope.projectPlans);
    if(projectMode){
      if(!['planProject','submitProject'].includes(method))err(400,'INVALID_REQUEST','Worker is authorized only for prepared projects.');
      if(!scope.projectPlans.some(x=>x.projectId===p.projectId))err(400,'INVALID_REQUEST','Project is outside local scope.');
      if(method==='planProject')return scope.projectPlans.find(x=>x.projectId===p.projectId);
    }else if(['planProject','submitProject'].includes(method))err(400,'INVALID_REQUEST','Worker is not authorized for projects.');
    if((method==='planProduct'||method==='submitProduct')&&p.family!==undefined&&p.family!==family)
      err(400,'INVALID_REQUEST','Product family is outside this locally authorized worker scope.');
    if(method==='planProduct'){
      const r=plan(p.widthMm,p.depthMm).plan;
      const counts=family==='hinged'?{panels:r.summary.panels,joinery:r.summary.joinery,calculatedHoles:r.summary.calculatedHoles,
        doors:r.summary.doors,shelves:r.summary.shelves,hinges:r.summary.hinges}:
        {panels:r.walls.length+r.drawer.panels.length,joinery:r.joinery.length,
        calculatedHoles:r.expectedJoineryHoles.length+r.expectedRunnerHoles.length};
      return {widthMm:p.widthMm,...familyField,...(depthScope?{depthMm:p.depthMm,templateDepthMm:scope.templateDepthMm}:{}),openingWidthMm:r.openingWidthMm,templateWidthMm:scope.templateWidthMm,...counts,
        engineeringApproved:false,manufacturingBlankSizesVerified:false};
    }
    if(method!=='submitProduct'&&method!=='submitProject')err(400,'INVALID_REQUEST','Unknown product operation.');
    const previous=jobs.get(p.jobId);
    if(previous){
      if(projectMode?previous.projectId!==p.projectId:previous.widthMm!==p.widthMm||previous.depthMm!==p.depthMm)err(409,'JOB_ID_CONFLICT','Job ID already belongs to different dimensions.');
      return view(previous);
    }
    if(state()!=='idle')err(409,'WORKER_NOT_IDLE','Worker is busy, faulted, expired or stopping.');
    if(jobs.size>=scope.maxJobs)err(403,'JOB_LIMIT','Local job budget exhausted.');
    const recipe=projectMode?scope.projectPlans.find(x=>x.projectId===p.projectId):plan(p.widthMm,p.depthMm);
    const j={jobId:p.jobId,...(projectMode?{projectId:p.projectId}:{widthMm:p.widthMm,...familyField,...(depthScope?{depthMm:p.depthMm}:{})}),state:'queued',outputRelativePath:null,sha256:null,bytes:null,diagnostic:null};
    jobs.set(j.jobId,j);active=j;
    try{ops.record(view(j));ops.schedule(()=>execute(j,recipe));}
    catch(error){faulted=true;active=null;j.state='failed';j.diagnostic='Job admission failed; inspect local records; do not retry.';
      try{ops.record(j);}catch{}ops.log(error);err(500,'JOB_OUTCOME_UNKNOWN','Job admission uncertain; query its existing ID.');}
    return view(j);
  }};
}

// Same integrity gate for product and project paths.
function nativeWorkerIO(fs,path,crypto){
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
  function canonical(f){
    check(path.isAbsolute(f)&&same(path.resolve(f),f),'Noncanonical worker path.');
    for(let p=f;;p=path.dirname(p)){
      check(!fs.lstatSync(p).isSymbolicLink(),'Link in worker path.');
      if(path.dirname(p)===p)break;
    }
    check(same(fs.realpathSync(f),f),'Noncanonical worker path.');
  }
  function bytes(f,e){
    canonical(f);const st=fs.statSync(f);
    check(st.isFile()&&st.nlink===1&&st.size===e.bytes&&st.size>4&&st.size<=64*1024*1024,'Worker file size mismatch.');
    const data=fs.readFileSync(f);
    check(data.length===st.size&&crypto.createHash('sha256').update(data).digest('hex')===e.sha256,'Worker file hash mismatch.');
    return data;
  }
  function write(f,o){fs.writeFileSync(f,JSON.stringify(o,null,2),{flag:'wx'});}
  return {check,same,canonical,bytes,write};
}

// One scratch-document lifecycle for all authorized native recipes. Geometry,
// source-specific validation and report formats remain in the adapters.
function nativeWorkerSession(grant,initialFile,fs,path,crypto,io){
  const {check,same,canonical,bytes,write}=io,dir=grant.directory;
  const lab=path.dirname(dir),records=path.join(dir,'jobs');
  canonical(records);check(fs.readdirSync(records).length===0,'Worker job directory already used.');
  fs.writeFileSync(path.join(dir,'worker-attempted'),'1',{flag:'wx'});
  let current={filename:grant.initialModel,file:initialFile};
  return {
    scope:{workerId:path.basename(dir),provenance:grant.provenance,expiresAt:grant.expiresAt,maxJobs:grant.maxJobs},
    record:j=>write(path.join(records,j.jobId+'.'+j.state+'.json'),j),
    reuseDocument(){
      check(same(currentFileData.filename,current.filename),'Worker document changed.');
      bytes(current.filename,current.file);return current.filename;
    },
    begin(family,readInputs){
      check(Date.now()<grant.expiresAt&&same(currentFileData.filename,current.filename),'Worker document changed or grant expired.');
      bytes(current.filename,current.file);
      const data=readInputs();
      const d=path.join(lab,family+'-'+crypto.randomUUID().replaceAll('-',''));
      fs.mkdirSync(d);canonical(d);
      return {d,filename:path.join(d,'model.b3d'),output:path.join(d,'export','result.b3d'),data};
    },
    open(j,{d,filename}){
      write(path.join(records,j.jobId+'.location.json'),{directory:d});
      check(modelIOOperations.LoadModelFromFile(filename)&&same(currentFileData.filename,filename),'Cannot load private job document.');
    },
    finish({d,output},file,verifySources){
      bytes(output,file);verifySources();
      check(same(currentFileData.filename,output),'Native output not reopened.');
      current={filename:output,file};
      return {outputRelativePath:path.basename(d)+'/export/result.b3d',sha256:file.sha256,bytes:file.bytes,
        diagnostic:null,fixtureFree:true,positionsVerified:true};
    }
  };
}

function createProductWorker(grant,ErrorType,canDispatch){
  'use strict';
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),dir=grant.directory;
  if(grant.mode==='project')return grant.construction==='shared-carcass-open-sections'?createSectionDraftWorker(grant,ErrorType,canDispatch):createNativeProjectWorker(grant,ErrorType,canDispatch);
  const hinged=grant.family==='hinged',seedDepth=hinged&&grant.seedInspection!==undefined;
  const {check,same,canonical,bytes,write}=nativeWorkerIO(fs,path,crypto);
  check(process.platform==='win32'&&same(path.dirname(dir),lab)&&/^movento-worker-[a-f0-9]{32}$/i.test(path.basename(dir))&&
    grant.expiresAt>Date.now()&&grant.expiresAt<=Date.now()+3600000&&
    Number.isInteger(grant.maxJobs)&&grant.maxJobs>=2&&grant.maxJobs<=8&&
    (seedDepth?(((grant.minWidthMm===grant.maxWidthMm&&grant.maxWidthMm===grant.seed.carcassSizeMm[0])||
      (grant.minWidthMm<grant.maxWidthMm&&grant.maxWidthMm<grant.seed.carcassSizeMm[0]&&grant.base?.family==='hinged'))&&
      grant.minDepthMm<grant.maxDepthMm&&grant.maxDepthMm<grant.seed.carcassSizeMm[2]&&grant.component?.schemaVersion===1&&
      grant.component.family==='hinged'&&grant.component.file.sha256===grant.file.sha256):
      grant.minWidthMm<grant.maxWidthMm&&grant.maxWidthMm<grant.seed.carcassSizeMm[0])&&
    same(grant.initialModel,path.join(dir,'model.b3d'))&&same(currentFileData.filename,grant.initialModel),
    'Wrong or expired local product worker scope.');
  canonical(dir);
  const templatePath=grant.templatePath;
  bytes(templatePath,grant.file);bytes(grant.initialModel,grant.file);
  const session=nativeWorkerSession(grant,grant.file,fs,path,crypto,{check,same,canonical,bytes,write});
  const scope={...session.scope,
    minWidthMm:grant.minWidthMm,maxWidthMm:grant.maxWidthMm,templateWidthMm:grant.seed.carcassSizeMm[0],...(hinged?{family:'hinged'}:{}),
    ...(seedDepth?{templateDepthMm:grant.seed.carcassSizeMm[2],minDepthMm:grant.minDepthMm,maxDepthMm:grant.maxDepthMm}:{})};
  function plan(width,depth){
    if(seedDepth)return {plan:width===grant.seed.carcassSizeMm[0]?productPlanner.resizeHingedDepth(grant.seed,depth):
      productPlanner.planHingedSeedDimensions(grant.base,grant.seed,width,depth)};
    if(hinged)return {plan:productPlanner.resizeHingedWidth(grant.base,width)};
    return productPlanner.planTemplateWidth(grant.base,grant.seed,width);
  }
  plan(grant.minWidthMm,grant.minDepthMm);plan(grant.maxWidthMm,grant.maxDepthMm);
  return createProductQueue(scope,{
    canDispatch,now:()=>Date.now(),plan,schedule:fn=>setTimeout(fn,50),
    record:session.record,reuseDocument:session.reuseDocument,
    log:error=>console.error('[PRODUCT WORKER]',String(error.message)),
    build(j,recipe){
      const job=session.begin(hinged?'hinged':'movento',()=>bytes(templatePath,grant.file));
      const {d,filename,output,data}=job,plan=recipe.plan;
      fs.writeFileSync(filename,data,{flag:'wx'});
      write(path.join(d,'plan.json'),plan);
      if(hinged){
        write(path.join(d,'session.json'),{RunDirectory:d,ModelPath:filename,OutputPath:output,
          Family:'hinged',CarcassWidthMm:plan.carcassSizeMm[0],SourceSha256:grant.file.sha256,EngineeringApproved:false});
        session.open(j,job);
        const baseline=seedDepth?grant.seed:productPlanner.resizeHingedWidth(grant.base,grant.base.carcassSizeMm[0]);
        const evidence=runHingedProduct({filename,output,plan,baseline,...(seedDepth?{seedInspection:grant.seedInspection}:{}),expiresAt:Math.min(grant.expiresAt,Date.now()+900000)},
          {verifyInput:()=>{bytes(filename,grant.file);bytes(templatePath,grant.file);},bytes,canonical,write});
        check(evidence.inspection?.fixtureFree===true&&evidence.inspection.positionsVerified===true&&
          productPlanner.equivalent(evidence.inspection.carcassSizeMm,plan.carcassSizeMm)&&evidence.inspection.panels===plan.summary.panels&&
          evidence.inspection.calculatedHoles===plan.summary.calculatedHoles,'Hinged runtime evidence differs from plan.');
        return session.finish(job,evidence.file,()=>bytes(templatePath,grant.file));
      }
      const nativeGrant={mode:'build',filename,plan,catalog:grant.catalog,
        template:{originalPath:templatePath,file:grant.file,plan:grant.seed,inspection:grant.inspection,transition:recipe.transition},
        expiresAt:Math.min(grant.expiresAt,Date.now()+900000),authorizeSave:true,autoReopen:true,worker:true,cleanProduct:true,production:grant.production};
      write(path.join(d,'session.json'),{RunDirectory:d,ModelPath:filename,ScriptPath:path.join(d,'build-movento.js'),
        OutputPath:output,VerifierPath:path.join(d,'verify-movento.js'),CarcassWidthMm:plan.carcassSizeMm[0],
        OpeningWidthMm:plan.openingWidthMm,TemplateWidthMm:grant.seed.carcassSizeMm[0],TemplatePath:templatePath,
        TemplateSha256:grant.file.sha256,ExpectedWallPanels:plan.walls.length,ExpectedDrawerPanels:plan.drawer.panels.length,
        ExpectedJoinery:plan.joinery.length,ExpectedJoineryHoles:plan.expectedJoineryHoles.length,
        ExpectedRunnerHoles:plan.expectedRunnerHoles.length,AutoReopen:true,EngineeringApproved:false});
      session.open(j,job);
      check(runMovento(nativeGrant,true),'Product did not reach verified reload.');
      const build=JSON.parse(fs.readFileSync(path.join(d,'build-result.json'),'utf8'));
      const reopened=JSON.parse(fs.readFileSync(path.join(d,'reopen-result.json'),'utf8'));
      check(build.status==='saved-draft'&&build.buildMethod==='native-elastic-template'&&reopened.status==='reopened-draft'&&
        reopened.method==='native-reload'&&reopened.inspection.fixtureFree===true&&reopened.inspection.positionsVerified===true&&productPlanner.equivalent(build.inspection,reopened.inspection)&&
        productPlanner.equivalent(build.file,reopened.file),'Product verification evidence mismatch.');
      return session.finish(job,build.file,()=>bytes(templatePath,grant.file));
    }
  },ErrorType);
}


function createNativeProjectWorker(grant,ErrorType,canDispatch){
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),dir=grant.directory;
  const {check,same,canonical,bytes,write}=nativeWorkerIO(fs,path,crypto);
  check(process.platform==='win32'&&same(path.dirname(dir),lab)&&/^movento-worker-[a-f0-9]{32}$/i.test(path.basename(dir))&&
    grant.expiresAt>Date.now()&&grant.expiresAt<=Date.now()+3600000&&grant.maxJobs===2&&
    Array.isArray(grant.sources)&&grant.sources.length>=1&&grant.sources.length<=8&&
    new Set(grant.sources.map(s=>s.family+':'+s.file?.sha256)).size===grant.sources.length&&
    grant.sources.every(s=>['hinged','movento'].includes(s.family)&&typeof s.path==='string'&&same(path.dirname(path.dirname(path.dirname(s.path))),lab)&&
      path.basename(s.path)==='result.b3d'&&path.basename(path.dirname(s.path))==='export'&&
      new RegExp('^'+s.family+'-[a-f0-9]{32}$','i').test(path.basename(path.dirname(path.dirname(s.path))))&&
      Number.isInteger(s.panels)&&s.panels>0&&Number.isInteger(s.calculatedHoles)&&s.calculatedHoles>0&&
      Number.isInteger(s.roots)&&s.roots>0&&s.sourceEvidence?.plan&&s.sourceEvidence?.inspection)&&
    Array.isArray(grant.projectPlans)&&grant.projectPlans.length===2&&new Set(grant.projectPlans.map(p=>p.projectId)).size===2&&
    same(grant.initialModel,path.join(dir,'model.b3d'))&&same(currentFileData.filename,grant.initialModel),'Wrong project grant.');
  const resolved=grant.projectPlans.map(p=>productPlanner.resolveProjectPlan(p,grant.sources));
  check(grant.sources.every(s=>resolved.some(r=>r.some(a=>a.family===s.family&&a.file.sha256===s.file.sha256))),'Unused registered project asset.');
  const initial=grant.sources[productPlanner.projectBaseIndex(grant.sources)];
  canonical(dir);const verifySources=()=>grant.sources.forEach(s=>bytes(s.path,s.file));
  verifySources();bytes(grant.initialModel,initial.file);
  const session=nativeWorkerSession(grant,initial.file,fs,path,crypto,{check,same,canonical,bytes,write});
  return createProductQueue({...session.scope,projectPlans:grant.projectPlans},{
    canDispatch,now:()=>Date.now(),schedule:fn=>setTimeout(fn,50),record:session.record,reuseDocument:session.reuseDocument,
    log:error=>console.error('[PROJECT WORKER]',String(error.message)),
    build(j,plan){
      const job=session.begin('project',verifySources),{d,filename,output}=job;
      const selected=productPlanner.resolveProjectPlan(plan,grant.sources),baseIndex=productPlanner.projectBaseIndex(selected);
      const sources=selected.map((s,i)=>{
        const copy=i===baseIndex?filename:path.join(d,'component-'+i+'.b3d');
        fs.writeFileSync(copy,bytes(s.path,s.file),{flag:'wx'});return {...s,copy};
      });
      const verifyInput=()=>{verifySources();sources.forEach(s=>bytes(s.copy,s.file));};
      write(path.join(d,'plan.json'),plan);session.open(j,job);
      const evidence=runNativeComposition({filename,output,sources,baseIndex,plan,expiresAt:Math.min(grant.expiresAt,Date.now()+900000)},
        {verifyInput,canonical,bytes,write});
      check(evidence.inspection?.fixtureFree===true&&evidence.inspection.positionsVerified===true&&
        evidence.inspection.components===plan.components.length&&evidence.inspection.panels===plan.panels&&
        evidence.inspection.calculatedHoles===plan.calculatedHoles,'Project runtime evidence differs from plan.');
      const result=session.finish(job,evidence.file,verifyInput);
      return {...result,...(evidence.inspection.geometryQuality?{geometryQuality:evidence.inspection.geometryQuality}:{})};
    }
  },ErrorType);
}


// Same queue, project-ID protocol and scratch lifecycle, with an explicit
// geometry-only plan kind. No remote spec, paths, or native API input.
function createSectionDraftWorker(grant,ErrorType,canDispatch){
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const io=nativeWorkerIO(fs,path,crypto),{check,same,canonical,bytes,write}=io,dir=grant.directory;
  const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');
  const joined=grant.calibration!==undefined;
  const hinged=grant.hingeCatalog!==undefined;
  const validPlan=(p,i)=>hinged?validateHingedSectionRecipe(p,grant.layouts[i],grant.jointRecipes[i],grant.calibration,grant.frontRecipes[i],grant.hingeCatalog):
    joined?validateJoinedSectionRecipe(p,grant.layouts[i],grant.jointRecipes[i],grant.calibration):validateSectionedDraftPlan(p,grant.layouts[i]);
  check(process.platform==='win32'&&same(path.dirname(dir),lab)&&/^movento-worker-[a-f0-9]{32}$/.test(path.basename(dir))&&
    grant.mode==='project'&&grant.construction==='shared-carcass-open-sections'&&grant.maxJobs===2&&
    grant.expiresAt>Date.now()&&grant.expiresAt<=Date.now()+3600000&&
    same(grant.initialModel,path.join(dir,'model.b3d'))&&same(currentFileData.filename,grant.initialModel)&&
    grant.file?.sha256==='fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b'&&grant.file.bytes===31158&&
    Array.isArray(grant.projectPlans)&&grant.projectPlans.length===2&&Array.isArray(grant.layouts)&&grant.layouts.length===2&&
    new Set(grant.projectPlans.map(p=>p.projectId)).size===2&&
    (joined?Array.isArray(grant.jointRecipes)&&grant.jointRecipes.length===2&&same(grant.calibration.path,path.join(dir,'calibration.b3d')):
      grant.jointRecipes===undefined)&&
    (hinged?joined&&Array.isArray(grant.frontRecipes)&&grant.frontRecipes.length===2&&
      typeof grant.hingeCatalog.filename==='string'&&path.extname(grant.hingeCatalog.filename).toLowerCase()==='.fr3d'&&
      same(grant.hingeCatalog.reportPath,path.join(dir,'hinge-calibration-report.json')):grant.frontRecipes===undefined)&&
    grant.projectPlans.every(validPlan)&&
    !productPlanner.equivalent(grant.projectPlans[0].spec,grant.projectPlans[1].spec),'Wrong shared carcass local grant.');
  canonical(dir);bytes(grant.initialModel,grant.file);
  const verifyDonor=()=>{if(joined)bytes(grant.calibration.path,grant.calibration.file);if(hinged){bytes(grant.hingeCatalog.filename,grant.hingeCatalog.file);bytes(grant.hingeCatalog.reportPath,grant.hingeCatalog.reportFile);}};
  verifyDonor();
  const session=nativeWorkerSession(grant,grant.file,fs,path,crypto,io);
  return createProductQueue({...session.scope,projectPlans:grant.projectPlans},{
    canDispatch,now:()=>Date.now(),schedule:fn=>setTimeout(fn,50),record:session.record,reuseDocument:session.reuseDocument,
    log:error=>console.error('[SHARED CARCASS WORKER]',String(error.message)),
    build(j,plan){
      const i=grant.projectPlans.findIndex(p=>p.projectId===j.projectId),layout=grant.layouts[i];
      check(validPlan(plan,i),'Invalid authorized section layout.');verifyDonor();
      const job=session.begin('project',()=>bytes(grant.initialModel,grant.file)),{d,filename,output,data}=job;
      fs.writeFileSync(filename,data,{flag:'wx'});write(path.join(d,'plan.json'),plan);
      const verifyInput=()=>{bytes(grant.initialModel,grant.file);bytes(filename,grant.file);verifyDonor();};
      session.open(j,job);
      const evidence=runCleanSectionedCabinet({filename,output,plan,layout,...(joined?{calibration:grant.calibration,jointRecipe:grant.jointRecipes[i]}:{}),...(hinged?{frontRecipe:grant.frontRecipes[i],hingeCatalog:grant.hingeCatalog}:{}),expiresAt:Math.min(grant.expiresAt,Date.now()+900000)},
        {verifyInput,canonical,bytes,write});
      const ins=evidence.inspection;
      check(ins?.fixtureFree===true&&ins.positionsVerified===true&&ins.attachmentVerified===joined&&
        ins.construction===plan.construction&&ins.panels===plan.panels&&ins.calculatedHoles===plan.calculatedHoles&&
        (!joined||(ins.nativeMountVerified===true&&ins.physicalMeshVerified===false&&ins.jointPolicy===plan.jointPolicy&&
          ins.calibrationId===plan.calibrationId&&ins.contacts===plan.contacts&&ins.fittings===plan.fittings))&&
        (!hinged||(ins.frontAttachmentVerified===true&&ins.motionClearanceVerified===false&&ins.hingeCatalogId===plan.hingeCatalogId&&ins.hinges===plan.hinges)),'Section runtime evidence differs.');
      return {...session.finish(job,evidence.file,verifyInput),attachmentVerified:joined,...(joined?{physicalMeshVerified:false}:{}),
        ...(hinged?{frontAttachmentVerified:ins.frontAttachmentVerified,motionClearanceVerified:ins.motionClearanceVerified}:{})};
    }
  },ErrorType);
}
