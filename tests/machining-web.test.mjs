import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {auditPanelMachining} from '../scripts/machining-web.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe,verifyMeasuredDraftReadback} from '../scripts/measured-draft-plan.mjs';
import {exactSnapshotFromRecipe} from '../fixtures/measured-snapshot.mjs';

const panelId='bay/unit/partition-1';
const bore=(at,axis,t,d=5)=>({panelId,at,axis,t,d,drillMode:2});
const site=(id,...bores)=>({id,bores});
const recipe=(fittings,grooves=[])=>({fittings,assemblies:[{panels:[{identity:panelId,grooves},{identity:'other'}]}]});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const pair=(a,b,minWebMm=4,tipMm=0)=>auditPanelMachining(recipe([site('native',a)]),
  [site('reserve',b)],{tipMm,minWebMm});

test('partition web uses both tips, radial overlap and signed entry planes',()=>{
  const a=bore([0,24,55],[1,0,0],6);
  const b=bore([18,27,58],[-1,0,0],7);
  assert.deepEqual(pair(a,b,4,.5).issues,[]);
  const audit=pair(a,b,4,.501);
  assert.equal(audit.pairs,1);
  const [i]=audit.issues;
  assert.deepEqual([i.code,i.id,i.sites,i.relation,i.webMm,i.minWebMm],
    ['MACHINING_WEB_BELOW_MIN',panelId,['native','reserve'],'opposed',3.998,4]);
  assert.equal(pair(a,b,3,.501).issues.length,0);
  assert.deepEqual(pair(a,{...b,t:12,panelId:'other'}).issues,[]);
  const broken=pair(a,{...b,t:12});
  assert.equal(broken.issues[0].code,'MACHINING_INTERSECTION');
  assert.equal(pair(a,{...b,at:[0,31,55],axis:a.axis}).issues[0].relation,'parallel');
  const unspecified=auditPanelMachining(recipe([site('a',a,b)]));
  assert.equal(unspecified.unverified[0].code,'MACHINING_TIP_UNVERIFIED');
  assert.equal(unspecified.tipMm,null);
  property('web-two-faces',160,r=>{
    const t=r.pick([16,18]),axis=r.pick([0,1,2]),u=r.int(4,11),v=r.int(4,11);
    const tip=r.int(0,20)/20,limit=r.int(1,6),dy=r.int(-11,11),dz=r.int(-7,7);
    const d=r.pick([2,5,8,10,15]),e=r.pick([2,5,8,10,35]);
    const turn=a=>a.slice(axis).concat(a.slice(0,axis));
    const left=bore(turn([-t,0,50]),turn([1,0,0]),u,d);
    const right=bore(turn([0,dy,50+dz]),turn([-1,0,0]),v,e);
    const distance=Math.hypot(Math.max(0,Math.hypot(dy,dz)-(d+e)/2),Math.max(0,t-u-v-2*tip));
    const {issues}=pair(...r.shuffle([left,right]),limit,tip);
    assert.equal(issues.length,Number(distance<limit-1e-9));
    if (issues.length) close(issues[0].webMm,distance);
  });
});

test('crossed finite barrels include end rims and reject a false box intersection',()=>{
  const a=bore([0,0,0],[1,0,0],25,10);
  const b=bore([12,6,0],[0,-1,0],16,8);
  assert.equal(pair(a,b).issues[0].relation,'crossed');
  assert.equal(pair(a,{...b,at:[12,6,13]}).issues.length,0);
  assert.equal(pair(a,{...b,at:[12,6,12.999]}).issues[0].webMm,3.999);
  assert.equal(pair(a,{...b,at:[33,6,0]}).issues.length,0);
  assert.equal(pair(a,{...b,at:[33,6,0]},4,.25).issues[0].webMm,3.75);
  const outside=bore([28.9,14.9,8],[0,-1,0],10,8);
  assert.equal(pair(a,outside,.1).issues.length,0);
  // Construct two supporting rim points with a known common normal n.
  // Their separation is prescribed independently of the distance solver.
  property('rim-normal',96,r=>{
    const [u,v,w]=[r.int(1,25),r.int(1,25),r.int(1,25)];
    const R=r.pick([2.5,4,5,17.5]),S=r.pick([2,4,5,7.5]);
    const distance=r.int(2,500)/100,scale=distance/Math.hypot(u,v,w);
    const x=S*u/Math.hypot(u,w)+scale*u, y=R*v/Math.hypot(v,w)+scale*v;
    const z=S*w/Math.hypot(u,w)+R*w/Math.hypot(v,w)+scale*w;
    const order=r.shuffle([0,1,2]),signs=order.map(()=>r.pick([-1,1]));
    const map=p=>order.map((k,i)=>signs[i]*p[k]);
    const holes=r.shuffle([bore(map([-40,0,0]),map([1,0,0]),40,R*2),
      bore(map([x,y+12,z]),map([0,-1,0]),12,S*2)]);
    close(pair(...holes,6).issues[0].webMm,distance);
    assert.equal(pair(...holes,distance).issues.length,0);
  });
});

test('slots use the actual circular barrel and the web between every cut',()=>{
  const box=(lo,hi)=>({worldMinMm:lo,worldMaxMm:hi});
  const slot=box([0,10,32],[8,20,37]);
  const h=bore([0,4,32],[1,0,0],9,5);
  const run=(b,config)=>auditPanelMachining(recipe([site('arm',b)],[slot]),[],config).issues;
  assert.equal(run(h)[0].webMm,3.5);
  assert.equal(run(h,{minWebMm:2})[0].minWebMm,4);
  assert.equal(run({...h,at:[0,4,29]}).length,0);
  assert.equal(run({...h,at:[0,7.5,32]})[0].code,'MACHINING_INTERSECTION');
  const cuts=[slot,box([12,10,32],[16,20,37]),box([0,23,32],[8,40,37])];
  const web=auditPanelMachining(recipe([],cuts));
  assert.equal(web.pairs,3);
  assert.deepEqual(web.issues.map(i=>i.webMm),[3]);
  const through={...bore([0,14,32],[1,0,0],10),calculatedDrillMode:1,drillMode:0};
  assert.equal(auditPanelMachining(recipe([site('through',through)],
    [box([14,10,30],[20,20,40])]),[],{tipMm:3}).issues.length,0);
  property('slot-corner',80,r=>{
    const delta=r.int(-5,9),dy=r.int(0,10),dz=r.int(0,8),d=r.pick([5,8,10]);
    const b=bore([18,10-dy,37+dz],[-1,0,0],10-delta,d);
    const distance=Math.hypot(Math.max(0,delta-.5),Math.max(0,Math.sqrt(dy**2+dz**2)-d/2));
    const issues=run(b,{tipMm:.5});
    assert.equal(issues.length,Number(distance<4));
    if (issues.length) close(issues[0].webMm,distance);
  });
});

test('a communicating connector is not a general exemption for crossing bores',()=>{
  const a=bore([0,8,37],[1,0,0],40,10);
  const b=bore([20,0,37],[0,1,0],8,10);
  const c={...bore([0,8,37],[-1,0,0],13,8),panelId:'other'};
  const target={...site('joint',a,b,c),kind:'connector',requiredMemberPatterns:['TARGETJ10/P16/M6']};
  const run=o=>auditPanelMachining(recipe([{...target,...o}]));
  assert.equal(run({}).connections,1);
  assert.equal(run({}).issues.length,0);
  assert.equal(run({requiredMemberPatterns:[]}).issues.length,1);
  assert.equal(run({bores:[a,{...b,at:[21,0,37]},c]}).issues.length,1);
  assert.equal(run({bores:[a,b,c,b]}).issues.length,3);
  assert.equal(run({kind:'hinge'}).issues.length,1);
  assert.throws(()=>run({bores:[{...a,d:NaN}]}),/machining/);
  assert.throws(()=>run({bores:[{...a,axis:[1,1,0]}]}),/machining/);
  assert.throws(()=>pair(a,b,0),/machining/);
  assert.throws(()=>pair(a,b,4,-.01),/machining/);
});

test('single blind tips and observed residual walls cannot pass through a planned clearance',()=>{
  const build=(depth,tipMm,zs=[55])=>{
    const fittings=zs.map((z,i)=>{
      const panelIds=['m/side-left','m/bottom'],position=[16,8,z];
      return {id:'d'+i,kind:'dowel',catalogId:'demo',sha256:'1'.repeat(64),position,panelIds,
        meshPolicy:'drilling-only',datumMode:'faceButt',bores:panelIds.map((panelId,n)=>({
          ...bore(position,[n===0?-1:1,0,0],n===0?depth:12,8),panelId}))};
    });
    return compileMeasuredDraftRecipe({source:'synthetic',width:600,height:800,depth:360,
      transfer:[makeAssemblyTransfer({id:'m'})],fittings},{frontFacing:'-Z',shopProfile:{machiningPolicy:{tipMm}}});
  };
  const conflict=build(15.5,1);
  assert.equal(conflict.ok,false);
  assert.equal(conflict.verdict.issues.find(i=>i.code==='MACHINING_BREAKTHROUGH')?.webMm,-.5);
  const failedWall=conflict.verdict.issues.find(i=>i.code==='BORE_BREAKTHROUGH');
  assert.equal(failedWall.remainingMm,-.5);
  assert.deepEqual(failedWall.atMm,[16,8,55]);
  assert.throws(()=>validateMeasuredDraftRecipe(conflict.recipe,{native:true}),/Blocked machining/);
  const good=build(10,.5,[55,67]);
  assert.equal(good.ok,true);
  const r=good.recipe,snapshot=exactSnapshotFromRecipe(r);
  snapshot.rootCount+=2;
  snapshot.bores=r.fittings.flatMap(f=>f.bores.map(h=>({...structuredClone(h),fittingId:f.id})));
  snapshot.calculatedHoles=snapshot.bores.length;
  snapshot.fittings=r.fittings.map(f=>({id:f.id,datumMode:f.datumMode,definitions:f.bores,vertices:[],frame:'none'}));
  snapshot.placement=r.fittings.map(f=>({id:f.id,physicalMeshVerified:false}));
  const verified=verifyMeasuredDraftReadback(r,snapshot);
  assert.equal(verified.ok,true,JSON.stringify(verified.issues));
  snapshot.bores[0].at[2]+=.0005;
  const failed=verifyMeasuredDraftReadback(r,snapshot);
  assert.equal(failed.issues[0].code,'MACHINING_READBACK_CONFLICT');
  assert.equal(failed.issues[0].issues[0].webMm,3.9995);
  property('single-tip',16,({int})=>{
    const t=int(14000,15999),tip=int(0,2000);
    const result=build(t/1000,tip/1000);
    assert.equal(result.ok,t+tip<16000);
  });
});
