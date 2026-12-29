// Synthetic drilling observations for the exact bundled worker. No BAZIS or disk model.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import {autoConnector,magnet,magneticProject} from '../fixtures/measured-magnetic.mjs';
import {runnerBinding,runnerProject,surveyedRunnerBores} from '../fixtures/measured-runner-binding.mjs';
import {exactSnapshotFromRecipe} from '../fixtures/measured-snapshot.mjs';
import {addStrike} from '../fixtures/measured-strike.mjs';
import {bundleMeasuredDraftLibrary,loadMeasuredDraftSources} from '../scripts/measured-draft-bundle.mjs';
import {editMeasuredProject} from '../scripts/measured-edit.mjs';

const {code}=bundleMeasuredDraftLibrary(loadMeasuredDraftSources());
const writes=[];
const fs={lstatSync:()=>({isSymbolicLink:()=>false}),realpathSync:p=>p,
  writeFileSync:name=>writes.push(name),linkSync:name=>writes.push(name)};
const {plan,run}=vm.runInNewContext(code+'\n({plan:measuredDraftPlan,run:runMeasuredDraftBuild})',{
  process:{platform:'win32'},apiVersion:{GetRealScriptApiVersion:()=>9},
  require:name=>({fs,path,crypto:{}})[name]
});
const add=binding=>({op:'addHardwareBinding',binding});
const resize=(moduleId,width)=>({op:'resize',moduleId,width});
const config=frontFacing=>({frontFacing,frontEdgeBand:null,materialName:'LAB'});

// Untrusted pinned coordinates must be refused before engineering or
// catalog admission, even when the supplied drilling fits the panel.
function preflight(recipe,id,expected){
  const dir='C:\\synthetic';
  const grant={runDirectory:dir,startModelPath:dir+'\\start.b3d',outputPath:dir+'\\export\\out.b3d',
    expiresAt:Date.now()+60000,fixture:{bytes:20,sha256:'0'.repeat(64)},recipe};
  assert.throws(()=>run(grant),expected);
  const stale=structuredClone(recipe);
  stale.fittings.find(f=>f.id===id).bores[0].at[id==='tipleft'?0:2]+=1;
  assert.throws(()=>run({...grant,recipe:stale}),/Resolved hardware differs from binding/);
  assert.deepEqual(writes,[]);
}

// Reuse the panel fixture only. Fitting definitions, calculated bores, member
// labels and placement evidence below are independent of recipe.fittings.
function checkReadback(recipe,observations,oldX,expected=/Invalid catalog inventory/){
  const snapshot=exactSnapshotFromRecipe(recipe);
  snapshot.rootCount+=observations.length;
  snapshot.bores=observations.flatMap(({id,bores})=>bores.map(h=>({...h,fittingId:id})));
  snapshot.calculatedHoles=snapshot.bores.length;
  snapshot.fittings=observations.map(({bores,definitions=bores,...rest})=>({...rest,definitions}));
  snapshot.placement=observations.map(o=>o.members
    ? {id:o.id,assembly:'composite',physicalMeshVerified:true,frame:'global',toleranceMm:0,
      memberCount:o.members.length,carrierCount:o.carrierCount,...(o.id==='tipleft'?{strikePlate:{
        centerMm:[409,9,o.definitions[0].at[2]],widthMm:18,heightMm:13,lowerMarginMm:0.5,
        minSignedMm:-1,maxSignedMm:0,contactAreaMm2:234,modelSide:'air-side',thicknessMm:1,overhangMm:0}}:{})}
    : {id:o.id,physicalMeshVerified:false});
  const read=sample=>plan.verifyMeasuredDraftReadback(recipe,sample);
  const verified=read(snapshot);
  assert.equal(verified.ok,true,JSON.stringify(verified.issues));
  for(const [id,x] of Object.entries(oldX)){
    const bad=structuredClone(snapshot);
    const h=bad.bores.find(b=>b.fittingId===id&&(id!=='rail'||b.panelId==='r/a/side-right'));
    assert.notEqual(h.at[0],x);
    h.at=[x,...h.at.slice(1)];
    const failed=read(bad);
    assert.equal(failed.ok,false);
    assert.equal(failed.issues[0].code,'FITTING_READBACK_MISMATCH');
    assert.match(failed.issues[0].message,new RegExp('calculated bore mismatch '+id));
    preflight(recipe,id,expected);
  }
}

test('bundled worker verifies resized TIP-ON, PAD and TARGET J10 drilling and rejects stale mounts',()=>{
  for(const frontFacing of ['+Z','-Z']){
    const {recipe}=editMeasuredProject(magneticProject(),[
      add(magnet()),add(autoConnector()),add(autoConnector(false)),resize('one/cab',920)
    ],config(frontFacing));
    const f=frontFacing==='+Z'?1:-1, z=d=>f===1?450-d:d;
    const hole=(panel,at,axis,d,t)=>({panelId:'one/cab/'+panel,at,axis,d,t,drillMode:2});
    const tip=(inward,t)=>hole('bottom',[409,7,z(inward)],[0,0,-f],10,t);
    const data=[{id:'tipleft',datumMode:'faceFace',assembly:'composite',frame:'global',carrierCount:1,
      members:['956A1002','955.1008'].map(name=>({kind:'fastener',name})),
      vertices:[[409,7,z(24)],[410,7,z(24)],[409,8,z(25)]],definitions:[tip(22,76)],bores:[tip(24,74)]}];
    addStrike(data[0],[409,9,z(22)],f);
    for(const pad of [true,false])for(const [end,depth] of [['front',74],['rear',390]])
      for(const [hand,x,s] of [['left',16,-1],['right',904,1]]){
        const at=[x,pad?8:892,z(depth)];
        const side=hole('side-'+hand,at,[s,0,0],pad?5:8,pad?11.5:13);
        const edge=hole(pad?'bottom':'top',at,[-s,0,0],pad?8:10,pad?30:40);
        data.push({id:(pad?'pad':'j10')+'-'+hand+'-'+end,datumMode:pad?'face':'faceFace',
          name:pad?'2 16230 10 BL':'TARGETJ10/P16/M6',frame:'none',vertices:[],
          bores:pad?[side,edge]:[edge,hole('top',[x-20*s,884,z(depth)],[0,1,0],10,8),side]});
      }
    // The pinned 76/74 mm magnetic definition leaves only 2 mm air.
    // Matching the drilling is independent of permission to build.
    assert.deepEqual(recipe.verdict.issues,[{id:'one/cab/door-left',code:'EJECTOR_GAP_TOO_SMALL',gapMm:2,minGapMm:2.6}]);
    const carcass={'pad-right-front':884,'j10-right-front':884};
    checkReadback(recipe,data,{tipleft:399,...carcass},/Blocked machining or shelf design/);
    const clear=editMeasuredProject({...magneticProject(),orderScope:'calibration'},[
      add(autoConnector()),add(autoConnector(false)),resize('one/cab',920)
    ],config(frontFacing));
    assert.equal(clear.ok,true);
    checkReadback(clear.recipe,data.slice(1),carcass);
  }
});

test('bundled worker verifies both MOVENTO articles and rejects old opening coordinates',()=>{
  for(const frontFacing of ['+Z','-Z'])for(const nl of [350,400]){
    const p=runnerProject(nl),width=p.width+20;
    p.orderScope='calibration';
    const {recipe}=editMeasuredProject(p,[add(runnerBinding(nl)),resize('r/a',width)],config(frontFacing));
    const bores=surveyedRunnerBores(nl,width,frontFacing);
    const [x,y,z]=bores[0].at;
    const members=[nl===350?'760H3500S':'760H4000S','T51.7601 L','T51.7601 R'];
    checkReadback(recipe,[{id:'rail',assembly:'composite',datumMode:'box',frame:'global',carrierCount:4,
      members:members.map(name=>({kind:'assembly',name})),bores,
      vertices:[[x,y,z],[x-1,y,z],[x,y+1,z+1]]}],{rail:p.width-16});
  }
});
