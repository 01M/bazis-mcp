import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../bridge/product-worker.js',import.meta.url),'utf8');
const sandbox={};vm.runInNewContext(source,sandbox);
class E extends Error{constructor(status,code,message){super(message);this.status=status;this.code=code;}}
const result=(family='movento')=>({outputRelativePath:family+'-'+'a'.repeat(32)+'/export/result.b3d',sha256:'b'.repeat(64),bytes:10,diagnostic:null,fixtureFree:true,positionsVerified:true});
function fixture(fail=false){
  let now=0,builds=0;const scheduled=[],records=[];
  const q=sandbox.createProductQueue({workerId:'worker',templateWidthMm:900,minWidthMm:800,maxWidthMm:850,maxJobs:2,expiresAt:100},{
    now:()=>now,plan:w=>({plan:{openingWidthMm:w-33,walls:[1],drawer:{panels:[1]},joinery:[1],expectedJoineryHoles:[1],expectedRunnerHoles:[1]}}),
    record:j=>records.push({...j}),schedule:f=>scheduled.push(f),log:()=>{},
    build:j=>{builds++;if(fail)throw Error('native');return result();}
  },E);
  return {call:(m,p={})=>q.dispatch(m,p),run:()=>scheduled.shift()(),records,builds:()=>builds,expire:()=>{now=101;}};
}
test('queue authorizes bounded plans, persists admission, serializes jobs and returns stable duplicate status',()=>{
  const f=fixture(),a={jobId:'one',widthMm:850},b={jobId:'two',widthMm:800};
  assert.throws(()=>f.call('planProduct',{widthMm:851}),{code:'INVALID_PRODUCT_WIDTH'});
  assert.equal(f.call('planProduct',{widthMm:825}).openingWidthMm,792);
  assert.equal(f.call('submitProduct',a).state,'queued');
  assert.equal(f.records[0].state,'queued');assert.equal(f.builds(),0);
  assert.equal(f.call('submitProduct',a).state,'queued');
  assert.throws(()=>f.call('submitProduct',{...a,widthMm:800}),{code:'JOB_ID_CONFLICT'});
  assert.throws(()=>f.call('submitProduct',b),{code:'WORKER_NOT_IDLE'});
  assert.throws(()=>f.call('shutdownProductWorker'),{code:'WORKER_BUSY'});
  f.run();assert.equal(f.call('productJob',{jobId:'one'}).state,'verified');
  assert.equal(f.call('submitProduct',a).state,'verified');assert.equal(f.builds(),1);
  assert.equal(f.call('submitProduct',b).state,'queued');f.run();
  assert.equal(f.builds(),2);assert.equal(f.call('productWorker').remainingJobs,0);
  assert.throws(()=>f.call('submitProduct',{jobId:'three',widthMm:825}),{code:'JOB_LIMIT'});
  assert.equal(f.call('shutdownProductWorker').stopping,true);
});
test('failed or expired worker cannot consume new jobs; status is still available',()=>{
  const f=fixture(true);f.call('submitProduct',{jobId:'one',widthMm:850});f.run();
  assert.equal(f.call('productJob',{jobId:'one'}).state,'failed');
  assert.equal(f.call('productWorker').state,'faulted');
  assert.throws(()=>f.call('submitProduct',{jobId:'two',widthMm:800}),{code:'WORKER_NOT_IDLE'});
  assert.equal(f.call('submitProduct',{jobId:'one',widthMm:850}).state,'failed');assert.equal(f.builds(),1);
  const g=fixture();g.expire();assert.equal(g.call('productWorker').state,'expired');
  assert.throws(()=>g.call('submitProduct',{jobId:'one',widthMm:850}),{code:'WORKER_NOT_IDLE'});
});


test('a hinged worker accepts only its locally selected family and reports native family counts',()=>{
  const q=sandbox.createProductQueue({workerId:'worker',family:'hinged',templateWidthMm:930,minWidthMm:800,maxWidthMm:850,maxJobs:2,expiresAt:100},{
    now:()=>0,plan:w=>({plan:{openingWidthMm:w-33,summary:{panels:16,joinery:78,calculatedHoles:184,doors:2,shelves:6,hinges:12}}}),
    schedule:()=>{},record:()=>{},log:()=>{},build:()=>{throw Error('not executed');}
  },E);
  assert.equal(q.dispatch('productWorker',{}).family,'hinged');
  assert.equal(q.dispatch('planProduct',{family:'hinged',widthMm:850}).hinges,12);
  assert.throws(()=>q.dispatch('submitProduct',{family:'movento',widthMm:850,jobId:'wrong'}),{code:'INVALID_REQUEST'});
  assert.equal(q.dispatch('submitProduct',{family:'hinged',widthMm:850,jobId:'right'}).family,'hinged');
});

test('depth-scoped queue fixes seed width and distinguishes all dimension requests',()=>{
  const scheduled=[],q=sandbox.createProductQueue({workerId:'worker',family:'hinged',templateWidthMm:850,minWidthMm:850,maxWidthMm:850,
    templateDepthMm:400,minDepthMm:340,maxDepthMm:360,maxJobs:2,expiresAt:100},{
    now:()=>0,plan:(w,d)=>({plan:{openingWidthMm:w-33,summary:{panels:16,joinery:78,calculatedHoles:184,doors:2,shelves:6,hinges:12}}}),
    schedule:f=>scheduled.push(f),record:()=>{},log:()=>{},build:()=>result('hinged')
  },E);
  assert.equal(q.dispatch('productWorker',{}).templateDepthMm,400);
  assert.throws(()=>q.dispatch('planProduct',{widthMm:850}),{code:'INVALID_PRODUCT_DEPTH'});
  assert.throws(()=>q.dispatch('planProduct',{widthMm:849,depthMm:360}),{code:'INVALID_PRODUCT_WIDTH'});
  assert.throws(()=>q.dispatch('planProduct',{widthMm:850,depthMm:361}),{code:'INVALID_PRODUCT_DEPTH'});
  const request={jobId:'one',widthMm:850,depthMm:360,family:'hinged'};
  assert.equal(q.dispatch('planProduct',request).depthMm,360);
  assert.equal(q.dispatch('submitProduct',request).depthMm,360);
  assert.throws(()=>q.dispatch('submitProduct',{...request,depthMm:340}),{code:'JOB_ID_CONFLICT'});
  scheduled.shift()();assert.equal(q.dispatch('submitProduct',request).state,'verified');
});

test('combined clean seed scope authorizes both dimensions and preserves exact job intent',()=>{
  const q=sandbox.createProductQueue({workerId:'worker',family:'hinged',templateWidthMm:800,minWidthMm:760,maxWidthMm:780,
    templateDepthMm:398.5,minDepthMm:340,maxDepthMm:360,maxJobs:2,expiresAt:100},{
    now:()=>0,plan:(w,d)=>({plan:{openingWidthMm:w-33,summary:{panels:16,joinery:78,calculatedHoles:184,doors:2,shelves:6,hinges:12}}}),
    schedule:()=>{},record:()=>{},log:()=>{},build:()=>{throw Error('not executed');}
  },E);
  const req={jobId:'combined',widthMm:780,depthMm:360,family:'hinged'};
  assert.equal(q.dispatch('planProduct',req).openingWidthMm,747);
  assert.throws(()=>q.dispatch('planProduct',{...req,widthMm:800}),{code:'INVALID_PRODUCT_WIDTH'});
  assert.equal(q.dispatch('submitProduct',req).state,'queued');
  assert.throws(()=>q.dispatch('submitProduct',{...req,widthMm:760}),{code:'JOB_ID_CONFLICT'});
  assert.throws(()=>q.dispatch('submitProduct',{...req,depthMm:340}),{code:'JOB_ID_CONFLICT'});
});

test('prepared project plans share existing serial job queue without accepting arbitrary dimensions',()=>{
  const ids=['layout-'+'a'.repeat(32),'layout-'+'b'.repeat(32)],scheduled=[];
  const q=sandbox.createProductQueue({workerId:'worker',projectPlans:ids.map((projectId,i)=>({projectId,gapMm:20+i*20})),maxJobs:2,expiresAt:100},{
    now:()=>0,schedule:f=>scheduled.push(f),record:()=>{},log:()=>{},build:()=>result('project')
  },E);
  assert.equal(q.dispatch('productWorker',{}).mode,'project');
  assert.equal(q.dispatch('planProject',{projectId:ids[1]}).gapMm,40);
  assert.throws(()=>q.dispatch('planProduct',{widthMm:800}),{code:'INVALID_REQUEST'});
  assert.throws(()=>q.dispatch('submitProject',{projectId:'outside',jobId:'one'}),{code:'INVALID_REQUEST'});
  const p={projectId:ids[0],jobId:'one'};
  assert.equal(q.dispatch('submitProject',p).state,'queued');
  assert.throws(()=>q.dispatch('submitProject',{...p,projectId:ids[1]}),{code:'JOB_ID_CONFLICT'});
  scheduled.shift()();assert.equal(q.dispatch('submitProject',p).state,'verified');
});

test('queue rejects incomplete evidence, wrong family and identity mutation; no verified record',()=>{
  for(const bad of [undefined,null,{}, {...result(),jobId:'other'}, {...result(),widthMm:999},
    {...result(),fixtureFree:false},{...result(),positionsVerified:false},{...result(),sha256:'invalid'},
    {...result(),bytes:0},{...result(),diagnostic:'error'},result('hinged')]){
    const scheduled=[],records=[];
    const q=sandbox.createProductQueue({workerId:'worker',templateWidthMm:900,minWidthMm:800,maxWidthMm:850,maxJobs:2,expiresAt:100},{
      now:()=>0,plan:()=>({plan:{}}),record:j=>records.push({...j}),schedule:f=>scheduled.push(f),log:()=>{},build:()=>bad
    },E);
    q.dispatch('submitProduct',{jobId:'one',widthMm:850});scheduled.shift()();
    const j=q.dispatch('productJob',{jobId:'one'});
    assert.equal(j.state,'failed');assert.equal(j.jobId,'one');assert.equal(j.widthMm,850);assert.equal(j.outputRelativePath,null);
    assert.deepEqual(records.map(x=>x.state),['queued','running','failed']);
    assert.equal(q.dispatch('productWorker',{}).state,'faulted');
  }
});
test('depth and exact recipe reach builder; all transitions persisted before verified status',()=>{
  const scheduled=[],records=[],calls=[],recipe={plan:{summary:{}}};
  const q=sandbox.createProductQueue({workerId:'worker',family:'hinged',templateWidthMm:800,minWidthMm:760,maxWidthMm:780,
    templateDepthMm:400,minDepthMm:340,maxDepthMm:360,maxJobs:2,expiresAt:100},{
    now:()=>0,plan:(...args)=>{calls.push(args);return recipe;},record:j=>records.push({...j}),schedule:f=>scheduled.push(f),log:()=>{},
    build:(j,r)=>{assert.equal(r,recipe);assert.equal(j.depthMm,360);assert.equal(j.widthMm,780);assert.equal(Object.isFrozen(j),true);return result('hinged');}
  },E);
  q.dispatch('submitProduct',{jobId:'one',widthMm:780,depthMm:360});scheduled.shift()();
  assert.deepEqual(calls,[[780,360]]);assert.deepEqual(records.map(x=>x.state),['queued','running','verified']);
  assert.equal(q.dispatch('productJob',{jobId:'one'}).state,'verified');
});
test('expired queued job and failed durable completion never become verified',()=>{
  for(const failRecord of [false,true]){
    let now=0,builds=0;const scheduled=[],records=[];
    const q=sandbox.createProductQueue({workerId:'worker',templateWidthMm:900,minWidthMm:800,maxWidthMm:850,maxJobs:2,expiresAt:100},{
      now:()=>now,plan:()=>({plan:{}}),record:j=>{if(failRecord&&j.state==='verified')throw Error('disk');records.push({...j});},
      schedule:f=>scheduled.push(f),log:()=>{},build:()=>{builds++;return result();}
    },E);
    q.dispatch('submitProduct',{jobId:'one',widthMm:850});if(!failRecord)now=101;scheduled.shift()();
    assert.equal(builds,Number(failRecord));assert.equal(q.dispatch('productJob',{jobId:'one'}).state,'failed');
    assert.equal(records.some(j=>j.state==='verified'),false);
  }
});

test('host reuse requires a healthy inactive worker and validates the current document',()=>{
 const make=(bad=false)=>{
   const tasks=[];
   const q=sandbox.createProductQueue({workerId:'worker',templateWidthMm:900,minWidthMm:800,maxWidthMm:850,maxJobs:2,expiresAt:100},{
     now:()=>0,plan:()=>({plan:{}}),record:()=>{},schedule:f=>tasks.push(f),log:()=>{},
     reuseDocument:()=> 'verified private document',build:()=>{if(bad)throw Error('native');return result();}
   },E);
   return {q,run:()=>tasks.shift()()};
 };
 for(const bad of [false,true]){
   const {q,run}=make(bad);
   q.dispatch('submitProduct',{jobId:'one',widthMm:850});
   assert.throws(()=>q.reuseDocument(),/reuse/);
   run();q.dispatch('shutdownProductWorker',{});
   if(bad)assert.throws(()=>q.reuseDocument(),/reuse/);
   else assert.equal(q.reuseDocument(),'verified private document');
 }
});

test('calibrated project results require explicit scoped quality evidence and never certify original accuracy',()=>{
  const quality={policy:'calibrated-fine-v1',originalAccuracy:0.02711263857781887,verificationAccuracy:0.00903754619260629,
    originalAccuracyRestored:true,originalAccuracyGeometryVerified:false};
  for(const [optedIn,geometryQuality,valid] of [[true,quality,true],[true,undefined,false],[false,quality,false],
    [true,{...quality,originalAccuracyRestored:false},false],[true,{...quality,originalAccuracyGeometryVerified:true},false]]){
    const projectId='layout-'+'a'.repeat(32),scheduled=[];
    const q=sandbox.createProductQueue({workerId:'worker',projectPlans:[{projectId,...(optedIn?{qualityPolicy:quality.policy}:{})}],maxJobs:2,expiresAt:100},{
      now:()=>0,schedule:f=>scheduled.push(f),record:()=>{},log:()=>{},
      build:()=>({...result('project'),...(geometryQuality?{geometryQuality}:{})})
    },E);
    q.dispatch('submitProject',{projectId,jobId:'one'});scheduled.shift()();
    const j=q.dispatch('productJob',{jobId:'one'});
    assert.equal(j.state,valid?'verified':'failed');
    if(valid)assert.deepEqual(JSON.parse(JSON.stringify(j.geometryQuality)),quality);
  }
});

test('property: serial queue preserves arbitrary valid request identity and fails on contradictory evidence',()=>{
  property('queue-intent',96,r=>{
    const width=r.int(800,850),other=width===850?849:width+1,jobId='job-'+r.int(1,100000);
    const f=fixture(),p={jobId,widthMm:width};
    assert.equal(f.call('submitProduct',p).state,'queued');
    for(let i=0;i<r.int(1,8);i++)assert.equal(f.call('submitProduct',p).state,'queued');
    assert.throws(()=>f.call('submitProduct',{...p,widthMm:other}),{code:'JOB_ID_CONFLICT'});
    assert.equal(f.builds(),0);f.run();assert.equal(f.call('submitProduct',p).state,'verified');assert.equal(f.builds(),1);
    assert.deepEqual(f.records.map(j=>j.state),['queued','running','verified']);
    const g=fixture(true);g.call('submitProduct',p);g.run();
    assert.equal(g.call('submitProduct',p).state,'failed');assert.equal(g.builds(),1);
    assert.throws(()=>g.call('submitProduct',{jobId:jobId+'x',widthMm:other}),{code:'WORKER_NOT_IDLE'});
  });
});

test('property: arbitrary depth recipes are persisted exactly and incomplete native evidence never becomes verified',()=>{
  property('depth-recipe-evidence',64,r=>{
    const widthMm=r.int(760,780),depthMm=r.int(340,360),jobId='job-'+r.int(1,100000);
    const recipe={plan:{summary:{}}},tasks=[],records=[],calls=[];
    const wrong=r.int(0,5),good=result('hinged');
    const failures=[{...good,sha256:'bad-'+r.int(1,10000)},{...good,bytes:-r.int(1,10000)},
      {...good,fixtureFree:false},{...good,positionsVerified:false},{...good,depthMm:depthMm+1},{...good,diagnostic:'incomplete'}];
    for(const evidence of [good,failures[wrong]]){
      tasks.length=0;records.length=0;calls.length=0;
      const q=sandbox.createProductQueue({workerId:'worker',family:'hinged',templateWidthMm:800,minWidthMm:760,maxWidthMm:780,
        templateDepthMm:400,minDepthMm:340,maxDepthMm:360,maxJobs:2,expiresAt:100},{
        now:()=>0,plan:(...a)=>{calls.push(a);return recipe;},record:j=>records.push({...j}),schedule:f=>tasks.push(f),log:()=>{},
        build:(j,actual)=>{assert.equal(actual,recipe);assert.equal(j.widthMm,widthMm);assert.equal(j.depthMm,depthMm);return evidence;}
      },E);
      q.dispatch('submitProduct',{jobId,widthMm,depthMm});tasks.shift()();
      assert.deepEqual(calls,[[widthMm,depthMm]]);
      const expected=evidence===good?'verified':'failed';
      assert.deepEqual(records.map(j=>j.state),['queued','running',expected]);
      const j=q.dispatch('productJob',{jobId});assert.equal(j.state,expected);
      if(expected==='failed')assert.equal(j.outputRelativePath,null);
    }
  });
});

test('joined project queue requires true attachments and explicit unverified physical mesh evidence',()=>{
 for(const [fields,valid] of [[{attachmentVerified:true,physicalMeshVerified:false},true],[{attachmentVerified:false,physicalMeshVerified:false},false],
  [{attachmentVerified:true,physicalMeshVerified:true},false],[{attachmentVerified:true},false],[{},false]]){
  const projectId='layout-'+'a'.repeat(32),tasks=[];
  const q=sandbox.createProductQueue({workerId:'worker',projectPlans:[{projectId,schemaVersion:4}],maxJobs:2,expiresAt:100},{
    now:()=>0,schedule:f=>tasks.push(f),record:()=>{},log:()=>{},build:()=>({...result('project'),...fields})
  },E);
  q.dispatch('submitProject',{projectId,jobId:'one'});tasks.shift()();
  const job=q.dispatch('productJob',{jobId:'one'});assert.equal(job.state,valid?'verified':'failed');
  if(valid){assert.equal(job.attachmentVerified,true);assert.equal(job.physicalMeshVerified,false);}
  else{assert.equal(job.attachmentVerified,undefined);assert.equal(job.physicalMeshVerified,undefined);assert.equal(job.outputRelativePath,null);}
 }
});

test('hinged section MCP status requires explicit front attachment and unresolved motion clearance',()=>{
 const projectId='layout-'+'a'.repeat(32);
 for(const [fields,valid] of [[{frontAttachmentVerified:true,motionClearanceVerified:false},true],[{},false],
  [{frontAttachmentVerified:false,motionClearanceVerified:false},false],[{frontAttachmentVerified:true,motionClearanceVerified:true},false]]){
  const tasks=[],records=[],q=sandbox.createProductQueue({workerId:'worker',projectPlans:[{projectId,schemaVersion:5}],maxJobs:2,expiresAt:100},{
   now:()=>0,schedule:f=>tasks.push(f),record:j=>records.push({...j}),log:()=>{},
   build:()=>({...result('project'),attachmentVerified:true,physicalMeshVerified:false,...fields})
  },E);
  q.dispatch('submitProject',{projectId,jobId:'one'});tasks.shift()();
  const status=q.dispatch('productJob',{jobId:'one'});
  assert.equal(status.state,valid?'verified':'failed');
  assert.equal(status.frontAttachmentVerified,valid?true:undefined);assert.equal(status.motionClearanceVerified,valid?false:undefined);
  assert.equal(records.at(-1).frontAttachmentVerified,status.frontAttachmentVerified);
 }
});

test('revoked resident queue cannot start a previously admitted deferred native job',()=>{
 let allowed=true,builds=0;const tasks=[],q=sandbox.createProductQueue({workerId:'worker',templateWidthMm:900,minWidthMm:800,maxWidthMm:850,maxJobs:2,expiresAt:100},{
  canDispatch:()=>allowed,now:()=>0,plan:()=>({plan:{}}),record(){},schedule:f=>tasks.push(f),log(){},build(){builds++;return result();}
 },E);
 q.dispatch('submitProduct',{jobId:'one',widthMm:850});allowed=false;tasks.shift()();
 assert.equal(builds,0);assert.equal(q.dispatch('productJob',{jobId:'one'}).state,'failed');
 assert.equal(q.dispatch('productWorker',{}).state,'faulted');
});
