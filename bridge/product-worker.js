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
  function verifiedOutput(result){
    const prefix=scope.projectPlans?'project':family;
    const keys=['outputRelativePath','sha256','bytes','diagnostic','fixtureFree','positionsVerified'];
    if(!result||typeof result!=='object'||Array.isArray(result)||Object.keys(result).length!==keys.length||
      !keys.every(k=>Object.hasOwn(result,k))||
      typeof result.outputRelativePath!=='string'||!new RegExp('^'+prefix+'-[a-f0-9]{32}/export/result[.]b3d$').test(result.outputRelativePath)||
      typeof result.sha256!=='string'||!/^[a-f0-9]{64}$/.test(result.sha256)||
      !Number.isSafeInteger(result.bytes)||result.bytes<5||result.bytes>64*1024*1024||
      result.diagnostic!==null||result.fixtureFree!==true||result.positionsVerified!==true)
      throw Error('Incomplete or inconsistent native verification evidence.');
    return Object.fromEntries(keys.map(k=>[k,result[k]]));
  }
  function execute(j,recipe){
    try{
      if(active!==j||j.state!=='queued'||faulted||stopped||ops.now()>=scope.expiresAt)
        throw Error('Queued job is no longer authorized.');
      j.state='running';ops.record(view(j));
      const result=verifiedOutput(ops.build(Object.freeze(view(j)),recipe));
      const verified={...j,...result,state:'verified'};
      ops.record(verified);Object.assign(j,verified);
    }catch(error){
      faulted=true;
      delete j.fixtureFree;delete j.positionsVerified;
      Object.assign(j,{state:'failed',outputRelativePath:null,sha256:null,bytes:null,
        diagnostic:'Native job failed or outcome uncertain. Inspect private worker/job reports; do not retry.'});
      try{ops.record(j);}catch{}
      ops.log(error);
    }finally{active=null;}
  }
  return {dispatch(method,p){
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

function createProductWorker(grant,ErrorType){
  'use strict';
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),dir=grant.directory;
  if(grant.mode==='project')return createNativeProjectWorker(grant,ErrorType);
  const hinged=grant.family==='hinged',seedDepth=hinged&&grant.seedInspection!==undefined;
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
  const records=path.join(dir,'jobs');canonical(records);
  check(fs.readdirSync(records).length===0,'Worker job directory already used.');
  fs.writeFileSync(path.join(dir,'worker-attempted'),'1',{flag:'wx'});
  let current={filename:grant.initialModel,file:grant.file};
  const scope={workerId:path.basename(dir),provenance:grant.provenance,expiresAt:grant.expiresAt,maxJobs:grant.maxJobs,
    minWidthMm:grant.minWidthMm,maxWidthMm:grant.maxWidthMm,templateWidthMm:grant.seed.carcassSizeMm[0],...(hinged?{family:'hinged'}:{}),
    ...(seedDepth?{templateDepthMm:grant.seed.carcassSizeMm[2],minDepthMm:grant.minDepthMm,maxDepthMm:grant.maxDepthMm}:{})};
  function plan(width,depth){
    if(seedDepth)return {plan:width===grant.seed.carcassSizeMm[0]?productPlanner.resizeHingedDepth(grant.seed,depth):
      productPlanner.planHingedSeedDimensions(grant.base,grant.seed,width,depth)};
    if(hinged)return {plan:productPlanner.resizeHingedWidth(grant.base,width)};
    const other=width===grant.minWidthMm?grant.maxWidthMm:grant.minWidthMm;
    return productPlanner.planTemplateBatch(grant.base,grant.seed,[width,other])[0];
  }
  plan(grant.minWidthMm,grant.minDepthMm);plan(grant.maxWidthMm,grant.maxDepthMm);
  return createProductQueue(scope,{
    now:()=>Date.now(),plan,schedule:fn=>setTimeout(fn,50),
    record:j=>write(path.join(records,j.jobId+'.'+j.state+'.json'),j),
    log:error=>console.error('[PRODUCT WORKER]',String(error.message)),
    build(j,recipe){
      check(Date.now()<grant.expiresAt&&same(currentFileData.filename,current.filename),'Worker document changed or grant expired.');
      bytes(current.filename,current.file);
      const data=bytes(templatePath,grant.file);
      const d=path.join(lab,(hinged?'hinged-':'movento-')+crypto.randomUUID().replaceAll('-',''));
      fs.mkdirSync(d);canonical(d);
      const filename=path.join(d,'model.b3d'),output=path.join(d,'export','result.b3d');
      fs.writeFileSync(filename,data,{flag:'wx'});
      const plan=recipe.plan;
      if(hinged){
        write(path.join(d,'plan.json'),plan);
        write(path.join(d,'session.json'),{RunDirectory:d,ModelPath:filename,OutputPath:output,
          Family:'hinged',CarcassWidthMm:plan.carcassSizeMm[0],SourceSha256:grant.file.sha256,EngineeringApproved:false});
        write(path.join(records,j.jobId+'.location.json'),{directory:d});
        check(modelIOOperations.LoadModelFromFile(filename)&&same(currentFileData.filename,filename),'Cannot load private hinged document.');
        const baseline=seedDepth?grant.seed:productPlanner.resizeHingedWidth(grant.base,grant.base.carcassSizeMm[0]);
        const evidence=runHingedProduct({filename,output,plan,baseline,...(seedDepth?{seedInspection:grant.seedInspection}:{}),expiresAt:Math.min(grant.expiresAt,Date.now()+900000)},
          {verifyInput:()=>{bytes(filename,grant.file);bytes(templatePath,grant.file);},bytes,canonical,write});
        check(evidence.inspection?.fixtureFree===true&&evidence.inspection.positionsVerified===true&&
          productPlanner.equivalent(evidence.inspection.carcassSizeMm,plan.carcassSizeMm)&&evidence.inspection.panels===plan.summary.panels&&
          evidence.inspection.calculatedHoles===plan.summary.calculatedHoles,'Hinged runtime evidence differs from plan.');
        bytes(output,evidence.file);bytes(templatePath,grant.file);
        check(same(currentFileData.filename,output),'Hinged output not reopened.');
        current={filename:output,file:evidence.file};
        return {outputRelativePath:path.basename(d)+'/export/result.b3d',sha256:evidence.file.sha256,bytes:evidence.file.bytes,
          diagnostic:null,fixtureFree:true,positionsVerified:true};
      }
      const nativeGrant={mode:'build',filename,plan,catalog:grant.catalog,
        template:{originalPath:templatePath,file:grant.file,plan:grant.seed,inspection:grant.inspection,transition:recipe.transition},
        expiresAt:Math.min(grant.expiresAt,Date.now()+900000),authorizeSave:true,autoReopen:true,worker:true,cleanProduct:true,production:grant.production};
      write(path.join(d,'plan.json'),plan);
      write(path.join(d,'session.json'),{RunDirectory:d,ModelPath:filename,ScriptPath:path.join(d,'build-movento.js'),
        OutputPath:output,VerifierPath:path.join(d,'verify-movento.js'),CarcassWidthMm:plan.carcassSizeMm[0],
        OpeningWidthMm:plan.openingWidthMm,TemplateWidthMm:grant.seed.carcassSizeMm[0],TemplatePath:templatePath,
        TemplateSha256:grant.file.sha256,ExpectedWallPanels:plan.walls.length,ExpectedDrawerPanels:plan.drawer.panels.length,
        ExpectedJoinery:plan.joinery.length,ExpectedJoineryHoles:plan.expectedJoineryHoles.length,
        ExpectedRunnerHoles:plan.expectedRunnerHoles.length,AutoReopen:true,EngineeringApproved:false});
      write(path.join(records,j.jobId+'.location.json'),{directory:d});
      check(modelIOOperations.LoadModelFromFile(filename)&&same(currentFileData.filename,filename),'Cannot load private product document.');
      check(runMovento(nativeGrant,true),'Product did not reach verified reload.');
      const build=JSON.parse(fs.readFileSync(path.join(d,'build-result.json'),'utf8'));
      const reopened=JSON.parse(fs.readFileSync(path.join(d,'reopen-result.json'),'utf8'));
      check(build.status==='saved-draft'&&build.buildMethod==='native-elastic-template'&&reopened.status==='reopened-draft'&&
        reopened.method==='native-reload'&&reopened.inspection.fixtureFree===true&&reopened.inspection.positionsVerified===true&&productPlanner.equivalent(build.inspection,reopened.inspection)&&
        productPlanner.equivalent(build.file,reopened.file)&&same(currentFileData.filename,output),'Product verification evidence mismatch.');
      bytes(output,build.file);bytes(templatePath,grant.file);
      current={filename:output,file:build.file};
      return {outputRelativePath:path.basename(d)+'/export/result.b3d',sha256:build.file.sha256,bytes:build.file.bytes,diagnostic:null,fixtureFree:true,positionsVerified:true};
    }
  },ErrorType);
}


function createNativeProjectWorker(grant,ErrorType){
  const fs=require('fs'),path=require('path').win32,crypto=require('crypto');
  const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),dir=grant.directory;
  const check=(ok,message)=>{if(!ok)throw Error(message);};
  const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
  function canonical(f){
    check(path.isAbsolute(f)&&same(path.resolve(f),f),'Noncanonical project path.');
    for(let p=f;;p=path.dirname(p)){
      check(!fs.lstatSync(p).isSymbolicLink(),'Link in project path.');if(path.dirname(p)===p)break;
    }
    check(same(fs.realpathSync(f),f),'Noncanonical project path.');
  }
  function bytes(f,e){
    canonical(f);const st=fs.statSync(f);
    check(st.isFile()&&st.nlink===1&&st.size===e.bytes&&st.size>4&&st.size<=64*1024*1024,'Project file size mismatch.');
    const data=fs.readFileSync(f);check(data.length===st.size&&crypto.createHash('sha256').update(data).digest('hex')===e.sha256,'Project file hash mismatch.');
    return data;
  }
  const write=(f,o)=>fs.writeFileSync(f,JSON.stringify(o,null,2),{flag:'wx'});
  check(process.platform==='win32'&&same(path.dirname(dir),lab)&&/^movento-worker-[a-f0-9]{32}$/i.test(path.basename(dir))&&
    grant.expiresAt>Date.now()&&grant.expiresAt<=Date.now()+3600000&&grant.maxJobs===2&&
    Array.isArray(grant.sources)&&grant.sources.length===2&&grant.sources[0].family==='hinged'&&grant.sources[1].family==='movento'&&
    grant.sources.every(s=>same(path.dirname(path.dirname(path.dirname(s.path))),lab)&&
      path.basename(s.path)==='result.b3d'&&path.basename(path.dirname(s.path))==='export'&&
      /^[a-z]+-[a-f0-9]{32}$/i.test(path.basename(path.dirname(path.dirname(s.path))))&&
      Number.isInteger(s.panels)&&s.panels>0&&Number.isInteger(s.calculatedHoles)&&s.calculatedHoles>0&&
      Number.isInteger(s.roots)&&s.roots>0)&&
    Array.isArray(grant.projectPlans)&&grant.projectPlans.length===2&&new Set(grant.projectPlans.map(p=>p.projectId)).size===2&&
    grant.projectPlans.every(p=>/^layout-[a-f0-9]{32}$/.test(p.projectId)&&p.gapMm>=10&&p.gapMm<=100&&
      p.schemaVersion===1&&p.interSectionJoinery===false&&p.engineeringApproved===false&&
      p.manufacturingBlankSizesVerified===false&&p.panels===grant.sources.reduce((n,s)=>n+s.panels,0)&&
      p.calculatedHoles===grant.sources.reduce((n,s)=>n+s.calculatedHoles,0)&&
      productPlanner.equivalent(p.components,grant.sources.map(s=>({id:s.family,family:s.family,componentId:s.file.sha256}))))&&
    same(grant.initialModel,path.join(dir,'model.b3d'))&&same(currentFileData.filename,grant.initialModel),'Wrong project grant.');
  canonical(dir);const verifySources=()=>grant.sources.forEach(s=>bytes(s.path,s.file));
  verifySources();bytes(grant.initialModel,grant.sources[1].file);
  const records=path.join(dir,'jobs');canonical(records);check(fs.readdirSync(records).length===0,'Project worker already used.');
  fs.writeFileSync(path.join(dir,'worker-attempted'),'1',{flag:'wx'});
  let current={filename:grant.initialModel,file:grant.sources[1].file};
  return createProductQueue({workerId:path.basename(dir),provenance:grant.provenance,expiresAt:grant.expiresAt,maxJobs:grant.maxJobs,projectPlans:grant.projectPlans},{
    now:()=>Date.now(),schedule:fn=>setTimeout(fn,50),record:j=>write(path.join(records,j.jobId+'.'+j.state+'.json'),j),
    log:error=>console.error('[PROJECT WORKER]',String(error.message)),
    build(j,plan){
      check(Date.now()<grant.expiresAt&&same(currentFileData.filename,current.filename),'Project worker context changed.');
      bytes(current.filename,current.file);verifySources();
      const d=path.join(lab,'project-'+crypto.randomUUID().replaceAll('-',''));fs.mkdirSync(d);canonical(d);
      const filename=path.join(d,'model.b3d'),output=path.join(d,'export','result.b3d');
      const sources=grant.sources.map((s,i)=>{
        const copy=i===1?filename:path.join(d,'component-'+i+'.b3d');
        fs.writeFileSync(copy,bytes(s.path,s.file),{flag:'wx'});return {...s,copy};
      });
      const verifyInput=()=>{verifySources();sources.forEach(s=>bytes(s.copy,s.file));};
      write(path.join(d,'plan.json'),plan);write(path.join(records,j.jobId+'.location.json'),{directory:d});
      check(modelIOOperations.LoadModelFromFile(filename)&&same(currentFileData.filename,filename),'Cannot load project scratch model.');
      const evidence=runNativeComposition({filename,output,sources,plan,expiresAt:Math.min(grant.expiresAt,Date.now()+900000)},
        {verifyInput,canonical,bytes,write});
      check(evidence.inspection?.fixtureFree===true&&evidence.inspection.positionsVerified===true&&
        evidence.inspection.components===2&&evidence.inspection.panels===plan.panels&&
        evidence.inspection.calculatedHoles===plan.calculatedHoles,'Project runtime evidence differs from plan.');
      verifyInput();bytes(output,evidence.file);
      check(same(currentFileData.filename,output),'Project output not reopened.');
      current={filename:output,file:evidence.file};
      return {outputRelativePath:path.basename(d)+'/export/result.b3d',sha256:evidence.file.sha256,bytes:evidence.file.bytes,
        diagnostic:null,fixtureFree:true,positionsVerified:true};
    }
  },ErrorType);
}
