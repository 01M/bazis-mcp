import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {assessBoreWall,estimateDoorLoad,evaluateCraftEngineering,validateDoorHardware}
  from '../scripts/craft-engineering.mjs';
import {rotateAssembly,rotateVector} from '../scripts/measured-corner.mjs';
import {compileHardwareBindings} from '../scripts/measured-hardware-bindings.mjs';
import {verifyFittingEvidence} from '../scripts/measured-fittings.mjs';
import {autoConnector,magnet} from '../fixtures/measured-magnetic.mjs';
import {addStrike} from '../fixtures/measured-strike.mjs';

const stock={densityKgM3:760,extraMassKg:0.3,doorMaterial:'mdf',bodyMaterial:'particleboard'};
const issue=(report,code)=>report.issues.some(i=>i.code===code);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const doorId=hand=>'one/cab/door-'+hand;

function pair({air=3,outer=1,center=3,lower=1,axis=8,front=true,turn=0}={}) {
  const h=970,w=840,depth=288,rear=front?depth+air:-air;
  const panel=(panelId,worldMinMm,worldMaxMm,k=2)=>({
    panelId,identity:'one/cab/'+panelId,worldMinMm,worldMaxMm,coreThicknessMm:worldMaxMm[k]-worldMinMm[k],
    frontPlaneZ:front?worldMaxMm[2]:worldMinMm[2],coreOffsetZMm:0,panelOriginMm:[0,0,0],
    localX:k===0?[0,0,1]:[1,0,0],localY:k===1?[0,0,-1]:[0,1,0],
    localZ:k===0?[-1,0,0]:k===1?[0,1,0]:[0,0,1]
  });
  const panels=[panel('side-left',[0,0,0],[16,h,depth],0),panel('side-right',[w-16,0,0],[w,h,depth],0),
    panel('bottom',[16,0,0],[w-16,16,depth],1),
    panel('door-left',[outer,lower,front?rear:rear-22],[w/2-center/2,h-1,front?rear+22:rear]),
    panel('door-right',[w/2+center/2,lower,front?rear:rear-22],[w-outer,h-1,front?rear+22:rear])];
  const asm={id:'one/cab',panels,blockOriginMm:[0,0,0]};
  const doorHardware=['left','right'].map(hand=>({
    identity:doorId(hand),hingeCount:3,tbMm:4,mdMm:0,
    ejector:{type:'magnet-adhesive',widthMm:18,heightMm:13,
      centerMm:rotateVector([w/2+(hand==='left'?-45:45),axis,rear],turn)}
  }));
  return {frontFacing:front?'+Z':'-Z',assemblies:[turn?rotateAssembly(asm,turn):asm],doorHardware};
}

test('door mass includes finish and selects within the correct chart and width',()=>{
  const args={widthMm:500,heightMm:1450,coreThicknessMm:22,...stock};
  const result=estimateDoorLoad(args);
  close(result.volumeM3,0.01595);
  close(result.massKg,12.422);
  assert.equal(result.recommendedCount,4);
  assert.equal(estimateDoorLoad({...args,hingeTable:'sensys-110'}).recommendedCount,3);
  for (const [heightMm,count] of [[750,2],[751,3],[1500,3],[1501,4],[2101,5],[2501,null]]) {
    assert.equal(estimateDoorLoad({...args,widthMm:600,heightMm,densityKgM3:100}).recommendedCount,count);
  }
  assert.equal(estimateDoorLoad({...args,widthMm:600.001}).recommendedCount,null);
  for (const [extraMassKg,count] of [[1,2],[1.00001,3],[7,3],[7.00001,4],[12,4],[12.001,5],[17,5],[17.001,null]])
    assert.equal(estimateDoorLoad({...args,heightMm:500,coreThicknessMm:20,densityKgM3:1000,extraMassKg})
      .recommendedCount,count);
  for (const key of ['densityKgM3','extraMassKg','coreThicknessMm','widthMm','heightMm'])
    for (const value of [undefined,NaN,Infinity,-1,null,'3'])
      assert.throws(()=>estimateDoorLoad({...args,[key]:value}),/inputs/);
  for (const opts of [{hingeTable:'other'},{hingeTable:['clip-110']},{driftMm:NaN},{bodyMaterial:'other'},
    {tipMm:-1},{densityKgM3:0},{minWallMm:{other:1}},{extraMassKg:null},{minWallMm:{mdf:-1}}])
    assert.throws(()=>evaluateCraftEngineering(pair(),opts),/Craft engineering/);
  const raw=pair();
  raw.doorHardware[0].hingeCount=2;
  const absent=evaluateCraftEngineering(raw,{densityKgM3:760});
  assert.equal(absent.doors[0].load,null);
  assert.ok(absent.unverified.some(i=>i.code==='DOOR_MASS_UNVERIFIED'));
  const count=evaluateCraftEngineering(raw,stock);
  assert.ok(count.warnings.some(i=>i.code==='HINGE_COUNT_LOW' && i.recommendedCount===3));
  assert.ok(evaluateCraftEngineering(raw,{...stock,extraMassKg:23}).unverified.some(i=>i.code==='HINGE_OUTSIDE_CHART'));
});

test('independent cup and plate datums predict the pair gap before adjustment',()=>{
  const good=evaluateCraftEngineering(pair(),stock);
  assert.ok(good.ok);
  assert.equal(good.seams[0].projectedGapMm,3);
  const shifted=pair({outer:2});
  for (const row of shifted.doorHardware) row.tbMm=5;
  const bad=evaluateCraftEngineering(shifted,stock);
  assert.equal(bad.ok,false);
  assert.equal(bad.issues.filter(i=>i.code==='HINGE_ADJUSTMENT_EXHAUSTED').length,2);
  assert.equal(bad.seams[0].gapMm,3);
  assert.equal(bad.seams[0].projectedGapMm,7);
  assert.deepEqual(bad.doors[1].overlays[0],{tbMm:5,mdMm:0,faMm:14,catalogFaMm:16,deltaMm:2});
  shifted.doorHardware[0].mdMm=3;
  const different=evaluateCraftEngineering(shifted,stock);
  assert.equal(different.seams[0].projectedGapMm,4);
  assert.ok(different.warnings.some(i=>i.code==='HINGE_OVERLAY_MISMATCH' && i.deltaMm===-1));
  shifted.doorHardware[1].tbMm=2.999;
  assert.ok(issue(evaluateCraftEngineering(shifted,stock),'HINGE_DATUM_OUTSIDE_TABLE'));
  const expired=pair();
  expired.doorHardware[0].mdMm=3;
  assert.ok(issue(evaluateCraftEngineering(expired,stock),'HINGE_ADJUSTMENT_EXHAUSTED'));
});

test('ejectors require the actual rear gap and the entire plate inside all four edges',()=>{
  for (const [type,min] of [['magnet-adhesive',2.6],['magnet-screw',3.1]]) {
    for (const front of [true,false]) for (const workingGapMm of [2.59,2.60,3,3.09,3.10]) {
      const r=pair({air:2,front});
      r.assemblies[0].spec={doors:{modelGapMm:2,workingGapMm}};
      for (const row of r.doorHardware) row.ejector.type=type;
      const result=evaluateCraftEngineering(r,stock);
      assert.equal(result.ok,workingGapMm>=min);
      assert.equal(result.doors[1].ejectors[0].gapMm,workingGapMm);
    }
    for (const air of [0,min-0.001,min,min+0.001]) {
      const recipe=pair({air});
      for (const row of recipe.doorHardware) row.ejector.type=type;
      const report=evaluateCraftEngineering(recipe,stock);
      assert.equal(report.ok,air>=min);
      assert.equal(issue(report,'EJECTOR_GAP_TOO_SMALL'),air<min);
      assert.equal(report.doors[0].ejectors[0].gapMm,air);
    }
  }
  const report=evaluateCraftEngineering(pair({lower:2}),stock);
  assert.ok(issue(report,'STRIKE_PLATE_OVERHANG'));
  assert.equal(report.doors[1].ejectors[0].overhangMm,0.5);
  assert.equal(report.bores[0].nominalMm,3);
  assert.equal(report.bores[0].remainingMm,null);
  assert.ok(report.warnings.some(i=>i.code==='EDGE_BORE_DRIFT_SENSITIVE'));
  const flush=evaluateCraftEngineering(pair({lower:1.5}),stock);
  assert.ok(flush.ok);
  for (const [k,v] of [[0,9.999],[0,409.501],[1,7.499],[1,962.501]]) {
    const r=pair();
    r.doorHardware[0].ejector.centerMm[k]=v;
    const result=evaluateCraftEngineering(r);
    assert.ok(issue(result,'STRIKE_PLATE_OVERHANG'));
    close(result.doors[0].ejectors[0].overhangMm,0.001);
  }
  const rear=pair();
  rear.doorHardware[0].ejector.centerMm[2]-=1;
  assert.ok(issue(evaluateCraftEngineering(rear),'STRIKE_PLATE_REAR_DATUM'));
  assert.ok(issue(evaluateCraftEngineering(pair({axis:5})),'BORE_BREAKTHROUGH'));
});

test('blind wall includes drill drift, point and material limits independently',()=>{
  const edge={entry:'edge',coreThicknessMm:16,axisMm:8,diameterMm:10,depthMm:70};
  const missing=assessBoreWall(edge);
  assert.equal(missing.remainingMm,null);
  assert.ok(missing.unverified.includes('BORE_PROCESS_UNVERIFIED'));
  const wall=assessBoreWall({...edge,axisMm:9,driftMm:0.5,minWallMm:1.5});
  assert.equal(wall.nominalMm,2);
  assert.equal(wall.remainingMm,1.5);
  assert.deepEqual(wall.issues,[]);
  assert.ok(assessBoreWall({...edge,axisMm:7,driftMm:0.5,minWallMm:1.501}).issues.includes('BORE_WALL_BELOW_MIN'));
  assert.ok(assessBoreWall({...edge,driftMm:3}).issues.includes('BORE_BREAKTHROUGH'));
  const face={entry:'face',coreThicknessMm:16,diameterMm:35,depthMm:13,tipMm:0.25};
  assert.equal(assessBoreWall(face).remainingMm,2.75);
  assert.ok(assessBoreWall({...face,tipMm:3}).issues.includes('BORE_BREAKTHROUGH'));
  const pad={...edge,diameterMm:8,pad88:true,depthMm:30};
  assert.ok(assessBoreWall(pad).unverified.includes('PAD_MATERIAL_UNVERIFIED'));
  assert.ok(assessBoreWall({...pad,material:'particleboard'}).unverified.includes('PAD_REGIONAL_SPEC_REQUIRED'));
  for (const [material,min] of [['particleboard',16],['mdf',18]])
    for (const delta of [-0.001,0,1]) {
      const result=assessBoreWall({...pad,material,coreThicknessMm:min+delta});
      assert.equal(result.issues.includes('PAD_CORE_TOO_THIN'),delta<0);
    }
  for (const key of ['diameterMm','depthMm','axisMm','coreThicknessMm','driftMm','tipMm'])
    assert.throws(()=>assessBoreWall({...edge,[key]:NaN}),/bore inputs/);
});

test('pinned mounting geometry wins over declarations and calibrated symbols',()=>{
  for (const front of [true,false]) for (const turn of [0,1,-1]) {
    const recipe=pair({front,turn,outer:2,air:2});
    const hinge={id:'hinges',panelId:doorId('left'),article:'70T3550',catalogId:'unsprung',
      sha256:'d'.repeat(64),calibration:{cupOffsetMm:8.5,pilotOffsetMm:18,pilotPitchMm:45,platePitchMm:32}};
    recipe.fittings=compileHardwareBindings(recipe.assemblies,[hinge,magnet(),autoConnector()],recipe);
    assert.throws(()=>evaluateCraftEngineering(recipe,stock),/duplicate/);
    delete recipe.doorHardware;
    const report=evaluateCraftEngineering(recipe,{...stock,hingeTable:'sensys-110',bodyMaterial:'mdf'});
    for (const code of ['HINGE_TABLE_CONFLICT','HINGE_ADJUSTMENT_EXHAUSTED','EJECTOR_GAP_TOO_SMALL','PAD_CORE_TOO_THIN'])
      assert.ok(issue(report,code),code);
    const d=report.doors[0];
    assert.equal(d.hingeCount,3);
    assert.equal(d.overlays[0].tbMm,5);
    assert.equal(d.ejectors[0].gapMm,2);
    const leaf=recipe.assemblies[0].panels.find(p=>p.identity===d.id);
    for (const shift of [1,-2,NaN,'invalid']) {
      leaf.serviceShiftMm=shift;
      assert.equal(evaluateCraftEngineering(recipe,stock).doors[0].ejectors[0].gapMm,2);
    }
    delete leaf.serviceShiftMm;
      const tip=recipe.fittings.find(f=>f.kind==='ejector');
      const patterns=tip.requiredMemberPatterns;
      for (const [extra,min] of [[[],2.6],[['955.1008S'],3.1]]) {
        tip.requiredMemberPatterns=['956A1002',...extra];
        const unknown=evaluateCraftEngineering(recipe,stock);
        assert.ok(unknown.unverified.some(i=>i.code==='EJECTOR_SPEC_UNVERIFIED'));
        assert.equal(unknown.issues.find(i=>i.code==='EJECTOR_GAP_TOO_SMALL').minGapMm,min);
      }
      tip.requiredMemberPatterns=patterns;
    assert.equal(report.bores.filter(b=>b.diameterMm===35 && b.nominalMm===9).length,3);
    assert.equal(report.bores.filter(b=>b.diameterMm===10 && b.nominalMm===2).length,1);
    const bottom=recipe.assemblies[0].panels.find(p=>p.panelId==='bottom');
    bottom.coreOffsetZMm=0.25;
    bottom.coreThicknessMm=15;
    const layered=evaluateCraftEngineering(recipe,{...stock,minWallMm:{particleboard:1.6},driftMm:0.2});
    assert.equal(layered.bores.find(b=>b.diameterMm===10).remainingMm,1.55);
    assert.ok(issue(layered,'BORE_WALL_BELOW_MIN'));
    assert.equal(layered.seams[0].projectedGapMm,null);
  }
});

test('mounted strikes retain the contact centre and signed model side on each leaf',()=>{
  const check=(front,turn,catalogLeft,dy=0)=>{
    const recipe=pair({front,turn,air:0,lower:0.25,center:2});
    delete recipe.doorHardware;
    const gaps={modelGapMm:0,workingGapMm:3};
    recipe.assemblies[0].spec={doors:gaps};
    const mounts=['left','right'].map(hand=>({...magnet(hand),...gaps}));
    const fittings=compileHardwareBindings(recipe.assemblies,mounts,recipe);
    recipe.fittings=fittings;
    const sign=front?1:-1,rear=front?288:0;
    const centers=[[369,7+dy,rear],[471,7+dy,rear]];
    const catalog=[catalogLeft,!catalogLeft];
    const actual=fittings.map(({id,bores},i)=>{
      const [x,y]=centers[i];
      const item={id,datumMode:'faceFace',assembly:'composite',frame:'global',carrierCount:1,
        definitions:structuredClone(bores),members:['956A1002','955.1008'].map(name=>({kind:'fastener',name})),
        vertices:[[x,7,rear],[x+1,7,rear],[x,8,rear-sign*15]]};
      addStrike(item,[x,y,rear+(catalog[i]?sign:0)],sign);
      item.vertices=item.vertices.map(p=>rotateVector(p,turn));
      const plate=item.members[2];
      plate.pose=plate.pose.map(p=>rotateVector(p,turn));
      return item;
    });
    const holes=fittings.map(f=>({...f.bores[0],fittingId:f.id}));
    const placement=verifyFittingEvidence(fittings,recipe.assemblies,actual,holes).reverse();
    const run=data=>evaluateCraftEngineering(recipe,stock,data);
    const report=run(placement);
    assert.deepEqual(report.issues,[]);
    const unknown=r=>r.unverified.filter(row=>row.code==='STRIKE_PLATE_DATUM_UNVERIFIED');
    assert.deepEqual(unknown(report),[]);
    for (const [i,door] of report.doors.entries()) {
      const [e]=door.ejectors;
      rotateVector(centers[i],turn).forEach((v,k)=>close(e.centerMm[k],v));
      assert.equal(e.modelSide,catalog[i]?'door-side-catalog-convention':'air-side');
      assert.deepEqual([e.minSignedMm,e.maxSignedMm],catalog[i]?[0,1]:[-1,0]);
      assert.deepEqual([e.gapMm,e.thicknessMm,e.overhangMm],[3,1,0]);
      close(e.lowerMarginMm,0.25+dy);
    }
    assert.deepEqual(unknown(run(placement.slice(1))).map(row=>row.site),[placement[0].id]);
    assert.throws(()=>run([...placement,placement[0]]),/duplicate strike/);
    const shifted=structuredClone(placement);
    shifted[0].strikePlate.centerMm=rotateVector([471,7+dy,rear+sign],turn);
    assert.ok(issue(run(shifted),'STRIKE_PLATE_REAR_DATUM'));
    for (const patch of [{lowerMarginMm:0.5},{overhangMm:0.5},{maxSignedMm:1.5},
      {thicknessMm:1.0001},{widthMm:19},{heightMm:15},{contactAreaMm2:0},{contactAreaMm2:235},
      {modelSide:undefined},{modelSide:'unknown'},{modelSide:report.doors[0].ejectors[0].modelSide}]) {
      const stale=structuredClone(placement);
      Object.assign(stale[0].strikePlate,patch);
      assert.throws(()=>run(stale),/inconsistent strike/);
    }
  };
  for (const front of [true,false]) for (const catalog of [true,false]) check(front,0,catalog);
  property('strike model side',12,r=>check(r.pick([true,false]),r.pick([-1,0,1]),r.pick([true,false]),r.int(1,9)/1e6));
});

test('door hardware rejects missing, ambiguous and nonfinite declarations',()=>{
  for (const mut of [r=>r.doorHardware.push(r.doorHardware[0]),r=>r.doorHardware=[],
    (_,d)=>d.identity='one/cab/bottom',(_,d)=>d.identity=undefined,(_,d)=>d.tbMm=0,
    (_,d)=>d.mdMm=undefined,(_,d)=>d.hingeCount=6,(_,d)=>d.hingeCount=2.5,
    (_,d)=>d.extra='value',(_,d)=>d.ejector.type='other',(_,d)=>d.ejector.widthMm=-1,
    (_,d)=>d.ejector.heightMm=Infinity,(_,d)=>d.ejector.centerMm[1]=NaN,(_,d)=>d.ejector.centerMm.pop()]) {
    const r=pair();
    mut(r,r.doorHardware[0]);
    assert.throws(()=>validateDoorHardware(r),/Craft engineering/);
  }
});

test('property: mass chart, air, overhang, seam drift and thin walls survive frame changes',()=>{
  property('craft-engineering',160,({int,pick})=>{
    const outer=int(1,3),center=int(1,6),axis=int(6,10),lower=int(1,4),air=int(0,40)/10;
    const raw=pair({outer,center,lower,axis,air,front:pick([true,false]),turn:pick([-1,0,1])});
    const offsets=raw.doorHardware.map(row=>{
      row.tbMm=int(3,7);
      return row.tbMm+outer-5;
    });
    const driftMm=int(0,30)/10;
    const r=evaluateCraftEngineering(raw,{...stock,driftMm});
    assert.equal(issue(r,'EJECTOR_GAP_TOO_SMALL'),air<2.6);
    assert.equal(issue(r,'HINGE_ADJUSTMENT_EXHAUSTED'),offsets.some(n=>Math.abs(n)>=2));
    assert.equal(r.seams[0].projectedGapMm,center+offsets[0]+offsets[1]);
    close(r.doors[0].ejectors[0].overhangMm,Math.max(0,lower+6.5-axis));
    close(r.bores[1].remainingMm,3-Math.abs(axis-8)-driftMm);
    const args={widthMm:int(300,660),heightMm:int(500,2600),coreThicknessMm:pick([16,18,22]),
      densityKgM3:int(580,820),extraMassKg:int(0,25)/10,hingeTable:'sensys-110'};
    const load=estimateDoorLoad(args);
    const kg=args.extraMassKg+args.densityKgM3*args.widthMm*args.heightMm*args.coreThicknessMm/1e9;
    close(load.massKg,kg);
    const need=(n,max)=>2+max.filter(m=>n>m).length;
    const count=Math.max(need(kg,[7.7,13.7,17.1,22]),need(args.heightMm,[1000,1700,2200,2400]));
    assert.equal(load.recommendedCount,count>5 || args.widthMm>600?null:count);
  });
});

test('opening preferences screen physical air without inventing a plate or drilling',()=>{
  assert.throws(()=>evaluateCraftEngineering(pair(),{openingKind:'other'}),/openingKind/);
  const raw=pair({air:2.7});
  const wrong=evaluateCraftEngineering(raw,{openingKind:'magnet-screw'});
  assert.equal(wrong.ok,false);
  assert.ok(issue(wrong,'EJECTOR_TYPE_CONFLICT'));
  assert.equal(wrong.doors[0].ejectors[0].minGapMm,2.6);
  assert.ok(issue(evaluateCraftEngineering(raw,{openingKind:'buffer'}),'EJECTOR_TYPE_CONFLICT'));
  assert.equal(evaluateCraftEngineering(raw,{openingKind:'handle'}).ok,true);
  assert.equal(evaluateCraftEngineering(raw,{openingKind:'magnet-adhesive'}).ok,true);
  raw.doorHardware[0].ejector.type='magnet-screw';
  const reverse=evaluateCraftEngineering(raw,{openingKind:'magnet-adhesive'});
  assert.ok(issue(reverse,'EJECTOR_TYPE_CONFLICT'));
  assert.ok(issue(reverse,'EJECTOR_GAP_TOO_SMALL'));
  delete raw.doorHardware;
  assert.ok(evaluateCraftEngineering(raw,{}).ok);
  for (const [openingKind,limit] of [['magnet-adhesive',2.6],['magnet-screw',3.1]]) {
    for (const air of [0,2,limit-0.001,limit,4]) {
      const recipe=pair({air});
      delete recipe.doorHardware;
      const result=evaluateCraftEngineering(recipe,{openingKind});
      assert.equal(result.ok,air>=limit);
      assert.equal(issue(result,'EJECTOR_GAP_TOO_SMALL'),air<limit);
      assert.equal(result.bores.length,0);
      assert.ok(result.unverified.some(i=>i.code==='STRIKE_PLATE_DATUM_UNVERIFIED'));
      for (const door of result.doors) {
        assert.deepEqual(door.ejectors,[]);
        assert.deepEqual(door.requiredEjector,{type:openingKind,minGapMm:limit,gapMm:air,overhangMm:null});
      }
    }
  }
  const mounted=pair({air:2,outer:2});
  delete mounted.doorHardware;
  const hinge={id:'hinges',panelId:doorId('left'),article:'70T3550',catalogId:'unsprung',
    sha256:'d'.repeat(64),calibration:{cupOffsetMm:6.5,pilotOffsetMm:16,pilotPitchMm:45,platePitchMm:32}};
  mounted.fittings=compileHardwareBindings(mounted.assemblies,[hinge,magnet()],mounted);
  const conflict=evaluateCraftEngineering(mounted,{openingKind:'magnet-screw'});
  assert.ok(issue(conflict,'EJECTOR_TYPE_CONFLICT'));
  assert.ok(issue(conflict,'EJECTOR_GAP_TOO_SMALL'));
  mounted.fittings=mounted.fittings.filter(f=>f.kind==='hinge');
  mounted.fittings[0].requiredMemberPatterns=['71B3550','173L6100'];
  assert.ok(issue(evaluateCraftEngineering(mounted,{openingKind:'magnet-adhesive'}),'MAGNET_SPRUNG_HINGE'));
  mounted.fittings[0].requiredMemberPatterns=['other'];
  delete mounted.fittings[0].mechanism;
  assert.ok(issue(evaluateCraftEngineering(mounted,{openingKind:'magnet-adhesive'}),'MAGNET_HINGE_UNKNOWN'));
});

test('property: changing the opening declaration never changes measured air or existing plate type',()=>{
  property('craft-opening',64,({int,pick})=>{
    const type=pick(['magnet-adhesive','magnet-screw']);
    const openingKind=pick(['magnet-adhesive','magnet-screw']);
    const air=int(0,40)/10;
    const recipe=pair({air,front:pick([true,false]),turn:pick([-1,0,1])});
    for (const row of recipe.doorHardware) row.ejector.type=type;
    const result=evaluateCraftEngineering(recipe,{openingKind});
    assert.equal(issue(result,'EJECTOR_TYPE_CONFLICT'),openingKind!==type);
    assert.equal(issue(result,'EJECTOR_GAP_TOO_SMALL'),air<(type==='magnet-adhesive'?2.6:3.1));
    delete recipe.doorHardware;
    const required=evaluateCraftEngineering(recipe,{openingKind});
    assert.equal(required.ok,air>=(openingKind==='magnet-screw'?3.1:2.6));
    assert.equal(required.doors[0].requiredEjector.gapMm,air);
  });
});
