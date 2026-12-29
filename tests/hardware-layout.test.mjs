import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {evaluateCraftEngineering as audit} from '../scripts/craft-engineering.mjs';
import {compileHardwareBindings} from '../scripts/measured-hardware-bindings.mjs';
import {requireNativeCalibration,validateFittingLayout} from '../scripts/measured-fittings.mjs';
import {rotateVector,rotateAssembly} from '../scripts/measured-corner.mjs';
import {plannedHardware} from '../scripts/drawing-workshop.mjs';
import {expectedHardware} from '../scripts/drawing-inventory.mjs';

const issue=(report,code)=>report.issues.some(r=>r.code===code);
const side='m/side-left',leaf='m/door-left';
const reserve=(pitchMm=32,below=1,above=1)=>({pitchMm,below,above});

test('workshop hinge levels avoid shelf faces and account for the entire cross assembly',()=>{
  const check=(front,hand,y,clearance)=>{
    const r=scene({front,hand,shelfY:y});
    const identity=hand===1?leaf:'m/door-right';
    r.doorHardware=[hinge({identity})];
    const fixed=audit(r,{shelfClearanceMm:clearance});
    assert.equal(fixed.ok,true);
    const levels=fixed.layout.sites.map(f=>f.position[1]);
    assert.deepEqual([levels[0],levels[2]],[99,1101]);
    assert.equal(levels[1],y-clearance);
    assert.equal(fixed.layout.sites[1].shelfAvoidanceMm,levels[1]-600);
    assert.notEqual(levels[1]-levels[0],levels[2]-levels[1]);
    r.doorHardware=[hinge({identity,levelsMm:[98,y-1-28.499,1100],endOffsetMm:undefined})];
    assert.ok(issue(audit(r),'HINGE_SHELF_CLEARANCE'));
    r.doorHardware[0].plateArticle='175H3100';
    assert.ok(!issue(audit(r),'HINGE_SHELF_CLEARANCE'));
    assert.ok(issue(audit(r,{shelfClearanceMm:clearance}),'HINGE_SHELF_CLEARANCE'));
  };
  check(1,1,600,50);
  property('shelf-avoidance',24,r=>check(r.pick([-1,1]),r.pick([-1,1]),r.int(593,618),r.int(50,60)));
});

test('internal drawer needs setback or a clear raised zone with verified hinge pitch',()=>{
  const run=(front,min,actual,y,step=501)=>{
    const r=scene({front});
    r.doorHardware=[hinge({levelsMm:[98,98+step,1100],endOffsetMm:undefined})];
    const panels=r.assemblies[0].panels;
    panels.push({...panels[2],role:'drawer-side',identity:'m/box-side-left',panelId:'box-side-left',drawerId:'box',
      worldMinMm:[30,y,front>0?0:actual],worldMaxMm:[46,y+120,front>0?300-actual:300]});
    return issue(audit(r,{drawerSetbackMm:min}),'INTERNAL_DRAWER_HINGE_ZONE');
  };
  for (const front of [1,-1]) for (const min of [80,100]) {
    assert.ok(!run(front,min,min,40));
    assert.ok(run(front,min,min-0.001,40));
    assert.ok(!run(front,min,0,300,500));
    assert.ok(run(front,min,0,300,499.999));
    assert.ok(run(front,min,0,300,601));
    assert.ok(run(front,min,0,480));
  }
  property('internal-height',32,r=>{
    const min=r.int(80,100),offset=r.int(0,110),front=r.pick([-1,1]);
    assert.equal(run(front,min,offset,60),offset<min);
    assert.ok(!run(front,min,offset,r.int(260,340)));
  });
});
function scene({front=1,turn=0,t=18,wall=16,fa=15,air=3,hand=1,shelfY,partition=false,gap=0}={}) {
  const panel=(panelId,worldMinMm,worldMaxMm,k=2)=>({
    panelId,identity:'m/'+panelId,worldMinMm,worldMaxMm,
    coreThicknessMm:worldMaxMm[k]-worldMinMm[k],coreOffsetZMm:0,
    frontPlaneZ:front>0?worldMaxMm[2]:worldMinMm[2],panelOriginMm:[0,0,0],
    localX:k===0?[0,0,1]:[1,0,0],localY:k===1?[0,0,-1]:[0,1,0],
    localZ:k===0?[-1,0,0]:k===1?[0,1,0]:[0,0,1]
  });
  const rear=front>0?300+air:-air;
  const panels=[panel('side-left',[0,0,0],[wall,1200,300],0),
    panel('side-right',[900-wall,0,0],[900,1200,300],0),
    panel('bottom',[wall,0,0],[900-wall,wall,300],1),
    panel('top',[wall,1200-wall,0],[900-wall,1200,300],1),
    panel(hand===1?'door-left':'door-right',[hand===1?wall-fa:452,1,front>0?rear:rear-t],
      [hand===1?448:900-wall+fa,1199,front>0?rear+t:rear])];
  if (partition) panels.push(panel('partition-1',[440,wall,0],[440+wall,1200-wall,300],0));
  if (shelfY) panels.push(panel('shelf-1',[wall+gap,shelfY,0],[(partition?440:900-wall)-gap,shelfY+wall,300],1));
  const asm={id:'m',panels,blockOriginMm:[0,0,0]};
  return {frontFacing:front>0?'+Z':'-Z',assemblies:[turn?rotateAssembly(asm,turn):asm]};
}
const hinge=(custom={})=>({identity:leaf,hingeArticle:'71B3550',plateArticle:'173L6100',
  hingeCount:3,tbMm:4,mdMm:0,endOffsetMm:98,...custom});
const shelf=(custom={})=>({identity:'m/shelf-1',article:'2574 50',frontInsetMm:37,rearInsetMm:37,
  reserve:reserve(),...custom});
const joint=(custom={})=>({identity:'m/bottom',receiverId:side,article:'KON 7x50',
  offsetsMm:[40,250],dowelOffsetsMm:[72,218],...custom});
const calc=(r,opt={})=>{
  const result=audit(r,opt);
  r.craft={layout:result.layout};
  assert.deepEqual(plannedHardware(r),expectedHardware(r));
  return result;
};

test('workshop hinges use the named screw line, actual overlay and shelf clearance',()=>{
  const r=scene();
  const d=hinge();
  r.doorHardware=[d];
  const result=calc(r);
  assert.deepEqual(result.issues,[]);
  assert.equal(result.layout.catalogCalibrationRequired,true);
  assert.ok(result.unverified.some(i=>i.code==='catalogCalibrationRequired'));
  const [h]=result.layout.sites;
  assert.deepEqual(h.bores.map(b=>b.at),[[22.5,99,303],[32,76.5,303],[32,121.5,303],
    [16,83,263],[16,115,263]]);
  assert.equal(h.mechanism,'sprung');
  assert.equal(h.bores[0].t,13);
  assert.equal(h.bores[0].d,35);
  assert.ok(!('sha256' in h));
  assert.ok(!('fittings' in r));
  d.plateArticle='175H3100';
  const straight=calc(r).layout.sites;
  assert.deepEqual(straight[0].bores.slice(3).map(b=>b.at),[[16,99,280],[16,99,248]]);
  assert.deepEqual(plannedHardware(r).map(h=>[h.article,h.qty]),[['71B3550',3],['175H3100',3]]);
  r.craft.layout.sites.pop();
  assert.notDeepEqual(plannedHardware(r),expectedHardware(r));
  d.tbMm=5;
  assert.ok(issue(audit(r),'HINGE_ARTICLE_DATUM'));
  d.tbMm=7;
  d.mdMm=3;
  assert.ok(issue(audit(r),'HINGE_ARTICLE_DATUM'));
  r.doorHardware=[hinge({endOffsetMm:59.999})];
  assert.ok(issue(audit(r),'HINGE_LEVEL_SPACING'));
  r.doorHardware=[hinge({levelsMm:[59.999,500,1100],endOffsetMm:undefined})];
  assert.ok(issue(audit(r),'HINGE_LEVEL_SPACING'));
  const hit=scene({shelfY:600});
  hit.doorHardware=[hinge()];
  assert.ok(issue(audit(hit),'HINGE_SHELF_CLEARANCE'));
  hit.doorHardware=[hinge({levelsMm:[100,550,1100],endOffsetMm:undefined})];
  assert.deepEqual(audit(hit).issues,[]);
  hit.workshopHardware={shelves:[shelf({reserve:reserve(30,2,1)})]};
  assert.ok(issue(audit(hit),'HINGE_RESERVE_CLEARANCE'));
  assert.ok(issue(audit(hit),'HINGE_PLATE_CLEARANCE'));
  for (const fields of [{hingeArticle:'OTHER'},{plateArticle:'OTHER'},{hingeCount:6},
    {levelsMm:[100,450,700]},{endOffsetMm:NaN}]) {
    r.doorHardware=[hinge(fields)];
    assert.throws(()=>audit(r),/Craft engineering/);
  }
});

test('173L6100 identifies the system row and the measured catalog offset on both signed fronts',()=>{
  function exercise(front,gapMm,hand,turn,sprung,offset) {
    const r=scene({front,air:gapMm,hand,fa:14,t:sprung?18:22});
    const [a]=r.assemblies, door=a.panels.at(-1), identity=door.identity;
    if (sprung) door.worldMaxMm[1]=799;
    // A stale declaration cannot license an unsupported physical gap.
    a.spec={doors:{gapMm:2}};
    if (turn) r.assemblies=[rotateAssembly(a,turn)];
    const item=hinge({identity,tbMm:3,hingeCount:sprung?2:3,endOffsetMm:offset,
      hingeArticle:sprung?'71B3550':'70T3550.TL'});
    const plan=audit({...r,doorHardware:[item]});
    assert.deepEqual(plan.issues,[]);
    const edgeZ=front>0?300:0, rearZ=edgeZ+front*gapMm;
    const local=h=>rotateVector(h.at,-turn);
    for (const site of plan.layout.sites) {
      assert.equal(local(site.bores[0])[2],rearZ);
      assert.deepEqual(site.bores.slice(3).map(b=>(edgeZ-local(b)[2])*front),[37,37]);
    }
    const binding={id:'clip',catalogId:'pin',panelId:identity,sha256:'c'.repeat(64),endOffsetMm:offset,
      article:sprung?'71B3550':'70T3550',...(!sprung && {calibration:{
        cupOffsetMm:6.5,pilotOffsetMm:16,pilotPitchMm:45,platePitchMm:32}})};
    const bind=()=>compileHardwareBindings(r.assemblies,[binding],r);
    if (gapMm!==2) {
      assert.throws(bind,/173L6100 pin requires an actual front gap 2 mm/);
      return;
    }
    const fittings=bind();
    assert.equal(validateFittingLayout(fittings,r.assemblies,r),item.hingeCount*5);
    const warnings=audit({...r,fittings}).warnings.filter(w=>w.code==='HINGE_PLATE_SETBACK_OFFSET');
    assert.deepEqual(warnings,fittings.map(f=>({id:identity,site:f.id,code:'HINGE_PLATE_SETBACK_OFFSET',
      plateArticle:'173L6100',gapMm:2,systemSetbackMm:37,setbackMm:35,deltaMm:-2})));
    for (const f of fittings) {
      const planned=plan.layout.sites.find(p=>p.position[1]===f.position[1]);
      assert.deepEqual(f.bores.slice(0,3),planned.bores.slice(0,3));
      for (const b of f.bores.slice(3)) {
        assert.equal((edgeZ-local(b)[2])*front,35);
        assert.equal((rearZ-local(b)[2])*front,37);
      }
    }
    // Copying both calculated pilots under a calibrated pin must fail.
    const manual={...fittings[0],bores:plan.layout.sites[0].bores};
    assert.throws(()=>compileHardwareBindings(r.assemblies,[{...binding,manualSites:[manual.id]}],
      {frontFacing:r.frontFacing,manual:[manual]}),/changed the calibrated drilling pattern/);
  }
  for (const sign of [-1,1]) for (const gapMm of [2,3,4]) exercise(sign,gapMm,1,0,sign<0,98);
  property('173L6100 side edge and pinned offset',36,({pick,int})=>
    exercise(pick([-1,1]),pick([2,3,4]),pick([-1,1]),int(-1,1),pick([true,false]),int(65,150)));
});

test('tall CLIP bindings preserve overlay, spacing and the rear datum across hands and signed fronts',()=>{
  function exercise(h,wall,fa,front,hand,turn,offset) {
    const r=scene({front,air:3,wall,fa,hand,t:22});
    const a=r.assemblies[0],door=a.panels.at(-1),id=door.identity;
    for (const p of a.panels) {
      if (p.panelId.startsWith('side')) p.worldMaxMm[1]=h+2;
      if (p.panelId==='top') {p.worldMaxMm[1]=h+2;p.worldMinMm[1]=h+2-wall;}
    }
    door.worldMaxMm[1]=h+1;
    if (turn) r.assemblies=[rotateAssembly(a,turn)];
    const b={id:'clip',article:'70T3550',panelId:id,catalogId:'clip',sha256:'c'.repeat(64),
      endOffsetMm:offset,gapMm:3,calibration:{cupOffsetMm:6.5,pilotOffsetMm:16,pilotPitchMm:45,platePitchMm:32}};
    const bind=changes=>compileHardwareBindings(r.assemblies,[{...b,...changes}],r);
    const fittings=bind(),count=h<=1500?3:4;
    assert.equal(fittings.length,count);
    assert.equal(validateFittingLayout(fittings,r.assemblies,r),count*5);
    const sorted=fittings.toSorted((a,b)=>a.position[1]-b.position[1]);
    assert.deepEqual(sorted.map(f=>f.id),count===3 ? ['clip-bottom','clip-middle','clip-top'] :
      ['clip-bottom','clip-middle-1','clip-middle-2','clip-top']);
    for (const [i,f] of sorted.entries()) {
      const y=1+offset+i*(h-2*offset)/(count-1);
      assert.ok(Math.abs(f.position[1]-y)<0.00051);
      for (const p of f.bores.slice(3)) {
        assert.equal(front*((front>0?300:0)-rotateVector(p.at,-turn)[2]),34);
        assert.equal(Math.abs(p.at[1]-f.position[1]).toFixed(3),'16.000');
      }
    }
    const report=audit({...r,fittings});
    assert.deepEqual(report.issues,[]);
    assert.deepEqual(report.doors[0].overlays.map(o=>[o.faMm,o.tbMm,o.mdMm,o.deltaMm]),
      Array(count).fill([fa,fa-11,0,0]));
    assert.equal(report.warnings.filter(w=>w.code==='HINGE_PLATE_SETBACK_OFFSET' &&
      w.gapMm===3 && w.setbackMm===34 && w.deltaMm===-3).length,count);
    for (const gapMm of [undefined,2,4,2.6,null,'3',NaN]) assert.throws(()=>bind({gapMm}),/gap/);
    assert.throws(()=>bind({calibration:{...b.calibration,cupOffsetMm:8.5,pilotOffsetMm:18}}),/overlay/);
    const stale=structuredClone(fittings);
    stale[0].requiredMemberPatterns[0]='71B3550';
    stale[0].mechanism='sprung';
    assert.throws(()=>validateFittingLayout(stale,r.assemblies,r),/173L6100/);
    for (const i of [3,4]) {
      const drift=structuredClone(fittings),point=drift[0].bores[i];
      point.at=rotateVector(rotateVector(point.at,-turn).map((v,k)=>k===2?v+front:v),turn);
      assert.throws(()=>validateFittingLayout(drift,r.assemblies,r),/173L6100/);
    }
  }
  for (const h of [1202,1500,1500.001,2100]) for (const fa of [14,15,16])
    exercise(h,fa===14?16:18,fa,1,1,0,98);
  property('tall CLIP finished overlays',36,({pick,int})=>exercise(int(1202,2100),pick([16,18]),
    int(14,16),pick([-1,1]),pick([-1,1]),int(-1,1),int(60,200)));
});

test('property: cup setback, count and plate drilling follow signed axes and finished edges',()=>{
  property('workshop-clip-pattern',72,({int,pick})=>{
    const front=pick([1,-1]),turn=int(-1,1),hand=pick([-1,1]),fa=int(14,16),wall=pick([16,18]);
    const hingeCount=int(2,5),t=pick([16,18,19,22]),offset=int(60,150),straight=pick([true,false]);
    const r=scene({front,turn,hand,fa,wall,t});
    r.doorHardware=[hinge({identity:hand===1?leaf:'m/door-right',hingeCount,tbMm:fa-11,endOffsetMm:offset,
      plateArticle:straight?'175H3100':'173L6100',hingeArticle:pick(['71T3550','71B3550','70T3550.TL'])})];
    const out=calc(r);
    assert.deepEqual(out.issues,[]);
    assert.equal(out.layout.sites.length,hingeCount);
    for (const [i,h] of out.layout.sites.entries()) {
      const xy=rotateVector(h.bores[0].at,-turn);
      assert.equal(hand===1?xy[0]:900-xy[0],wall+6.5);
      assert.ok(Math.abs(xy[1]-1-offset-(1198-2*offset)*i/(hingeCount-1))<1e-6);
      assert.deepEqual(h.bores[0].axis,rotateVector([0,0,front],turn));
      const [a,b]=h.bores.slice(3).map(q=>rotateVector(q.at,-turn));
      assert.equal(b[1]-a[1],straight?0:32);
      assert.equal((a[2]-b[2])*front+0,straight?32:0);
    }
    r.doorHardware[0].tbMm++;
    assert.ok(issue(audit(r),'HINGE_ARTICLE_DATUM'));
  });
});

test('buffer and magnetic pushers separate flange, bore, spring and plate air',()=>{
  const r=scene();
  const e={type:'buffer',article:'K-PUSH TECH',depthMm:70,centerMm:[400,8,303]};
  r.doorHardware=[hinge({hingeArticle:'71T3550',ejector:e})];
  const out=calc(r,{openingKind:'buffer'});
  assert.deepEqual(out.issues,[]);
  const push=out.layout.sites.at(-1),[hole]=push.bores;
  assert.deepEqual([hole.d,hole.t,push.flangeDiameterMm],[10,70,12]);
  assert.deepEqual(hole.at,[400,8,300]);
  assert.deepEqual(hole.axis,[0,0,-1]);
  assert.ok(!plannedHardware(r).some(p=>p.kind==='strike'));
  e.centerMm[1]=5.9;
  assert.ok(issue(audit(r),'EJECTOR_FLANGE_OVERHANG'));
  e.centerMm[1]=8;
  r.doorHardware[0].hingeArticle='70T3550.TL';
  assert.ok(issue(audit(r),'BUFFER_UNSPRUNG_HINGE'));
  Object.assign(e,{type:'magnet-screw',widthMm:12,heightMm:12});
  assert.ok(issue(audit(r),'EJECTOR_GAP_TOO_SMALL'));
  e.type='magnet-adhesive';
  assert.deepEqual(calc(r).issues,[]);
  assert.equal(plannedHardware(r).filter(p=>p.kind==='strike').length,1);
  for (const hingeArticle of ['71B3550','71T3550']) {
    r.doorHardware[0].hingeArticle=hingeArticle;
    assert.ok(issue(audit(r),'MAGNET_SPRUNG_HINGE'));
  }
  e.depthMm=76;
  assert.throws(()=>audit(r),/ejector article/);
  e.article='TIP-ON';
  r.doorHardware[0].hingeArticle='70T3550.TL';
  assert.deepEqual(calc(r).issues,[]);
  e.d=12;
  assert.throws(()=>audit(r),/unexpected field/);
});

test('property: pusher clearance and spring selection vary independently across mounting frames',()=>{
  property('workshop-actuator',60,({pick,int})=>{
    const front=pick([1,-1]),turn=int(-1,1),air=int(15,35)/10;
    const type=pick(['magnet-screw','magnet-adhesive','buffer']);
    const r=scene({front,turn,air});
    const e={type,article:pick(['K-PUSH TECH','TIP-ON']),centerMm:rotateVector([410,8,front>0?300+air:-air],turn)};
    e.depthMm=e.article==='TIP-ON'?76:pick([50,70]);
    if (type!=='buffer') Object.assign(e,{widthMm:12,heightMm:12});
    const hingeArticle=pick(['71B3550','71T3550','70T3550.TL']);
    r.doorHardware=[hinge({hingeArticle,ejector:e})];
    const result=calc(r);
    assert.equal(issue(result,'EJECTOR_GAP_TOO_SMALL'),air<(type==='buffer'?1.5:type==='magnet-screw'?3.1:2.6));
    assert.equal(issue(result,'MAGNET_SPRUNG_HINGE'),type!=='buffer' && hingeArticle!=='70T3550.TL');
    assert.equal(issue(result,'BUFFER_UNSPRUNG_HINGE'),type==='buffer' && hingeArticle==='70T3550.TL');
    const [b]=result.layout.sites.at(-1).bores;
    assert.deepEqual(b.axis,rotateVector([0,0,-front],turn));
    assert.equal(b.d,10);
  });
});

test('FLIPPER spare drills share the installed level and preserve distinct pin depths',()=>{
  const r=scene({shelfY:400,partition:true,gap:1});
  r.workshopHardware={shelves:[shelf()]};
  const {layout,issues}=calc(r);
  assert.deepEqual(issues,[]);
  assert.deepEqual(layout.rows[0],{identity:'m/shelf-1',yMm:407,pitchMm:32,below:1,above:1,
    levelsMm:[375,407,439],carrierIds:[side,'m/partition-1']});
  assert.equal(layout.sites.length,12);
  assert.equal(layout.sites.flatMap(f=>f.bores).length,16);
  assert.deepEqual(layout.sites.find(f=>f.kind==='shelfSupport').bores.map(b=>[b.at,b.d,b.t]),
    [[[16,407,263],5,13],[[22.5,400,263],15,12]]);
  assert.deepEqual(plannedHardware(r).map(p=>[p.article,p.qty]),[['2574 20',4],['2574 50',4]]);
  r.workshopHardware.shelves=[shelf({article:'2574 36'})];
  assert.throws(()=>audit(r),/adjustable/);
  delete r.workshopHardware.shelves[0].reserve;
  assert.throws(()=>audit(r),/shelf contact/);
  r.assemblies=scene({shelfY:400,partition:true}).assemblies;
  const tension=calc(r).layout;
  assert.deepEqual(tension.rows,[]);
  assert.equal(tension.sites[0].bores[0].at[1],407);
  assert.equal(tension.sites[0].bores[0].t,9);
  assert.equal(tension.sites.length,4);
  for (const change of [{reserve:reserve(31)},{reserve:reserve(30,2,3)},{reserve:reserve(30,0,1)},
    {article:'OTHER'},{frontInsetMm:7},{identity:'m/side-right'}]) {
    r.workshopHardware.shelves=[shelf(change)];
    assert.throws(()=>audit(r),/Workshop hardware/);
  }
  r.workshopHardware.shelves=[shelf({reserve:{...reserve(),minEdgeMm:38}})];
  assert.ok(issue(audit(r),'SHELF_ROW_EDGE'));
  r.workshopHardware.shelves=[shelf(),shelf()];
  assert.throws(()=>audit(r),/duplicate/);
  const tooLow=scene({shelfY:30});
  tooLow.workshopHardware={shelves:[shelf()]};
  assert.ok(issue(audit(tooLow),'SHELF_ROW_EDGE'));
  const occupied=scene({shelfY:40});
  occupied.workshopHardware={shelves:[shelf()]};
  assert.ok(issue(audit(occupied),'SHELF_ROW_OCCUPIED'));
  const groove=scene({shelfY:400});
  groove.workshopHardware={shelves:[shelf()]};
  groove.assemblies[0].panels[0].grooves=[{worldMinMm:[10,370,258],worldMaxMm:[16,380,265]}];
  assert.ok(audit(groove).issues.some(i=>i.relation==='groove' && i.sites.some(s=>s.includes('reserve'))));
});

test('property: extra shelf rows follow both partition faces without multiplying procurement',()=>{
  property('workshop-flipper-rows',48,({pick,int})=>{
    const front=pick([1,-1]),turn=int(-1,1),shelfY=int(200,850),wall=pick([16,18]);
    const pitch=pick([30,32]),n=int(2,4),lo=int(0,n);
    const gap=pick([0,1]),r=scene({front,turn,shelfY,wall,partition:true,gap});
    r.workshopHardware={shelves:[shelf({reserve:reserve(pitch,lo,n-lo)})]};
    const result=calc(r);
    assert.equal(result.issues.length,gap?0:4);
    assert.ok(result.issues.every(i=>i.code==='FLIPPER_COLLAR_INTERFERENCE'));
    const sites=result.layout.sites;
    const holes=sites.flatMap(f=>f.bores).filter(b=>b.panelId==='m/partition-1');
    assert.equal(holes.length,2*(n+1));
    for (let i=0;i<=n;i++) {
      const y=shelfY+7+(i-lo)*pitch;
      assert.ok(holes.every(b=>b.t===13));
      assert.equal(holes.filter(b=>b.at[1]===y).length,2);
      assert.ok(holes.every(b=>rotateVector(b.at,-turn)[0]===440 && rotateVector(b.axis,-turn)[0]===1));
    }
    assert.equal(plannedHardware(r).reduce((s,v)=>s+v.qty,0),8);
  });
});

test('through screws require concealed sides and paired dowels, concealed joints keep their cam contract',()=>{
  const r=scene({shelfY:300});
  const j=joint();
  r.workshopHardware={joints:[j]};
  assert.ok(issue(audit(r),'VISIBLE_CONFIRMAT'));
  r.workshopHardware.sideVisibility=[{identity:side,exposure:'visible'}];
  assert.ok(issue(audit(r),'VISIBLE_CONFIRMAT'));
  r.workshopHardware.sideVisibility[0].exposure='wall';
  const ok=calc(r);
  assert.deepEqual(ok.issues,[]);
  const [k,,d]=ok.layout.sites;
  assert.deepEqual(k.bores.map(b=>[b.at,b.d,b.t,b.drillMode]),
    [[[0,8,260],8,16,1],[[16,8,260],5,37,2]]);
  assert.deepEqual(d.bores.map(b=>[b.at,b.d,b.t]),[[[16,8,228],8,10],[[16,8,228],8,22]]);
  assert.deepEqual(plannedHardware(r).map(h=>[h.article,h.qty]),[['KON 7x50',2],['8x30',2]]);
  r.roomEnvelope={survey:{revealDepthMm:{left:264},toleranceMm:1}};
  assert.equal(audit(r).issues.filter(i=>i.code==='VISIBLE_CONFIRMAT').length,1);
  r.roomEnvelope.survey.revealDepthMm.left++;
  assert.deepEqual(audit(r).issues,[]);
  j.dowelOffsetsMm.pop();
  assert.throws(()=>audit(r),/matching/);
  delete j.dowelOffsetsMm;
  delete r.workshopHardware.sideVisibility;
  j.identity='m/shelf-1';
  j.cam={studDiameterMm:5,studDepthMm:12,pocketDiameterMm:20,pocketDepthMm:13,setbackMm:9.5};
  for (const article of ['VB','RAFIX']) {
    j.article=article;
    const result=calc(r);
    assert.deepEqual(result.issues,[]);
    assert.equal(result.layout.sites[0].bores[1].edgeOpen,true);
  }
  j.article='MINIFIX';
  assert.throws(()=>audit(r),/cam machining/);
  Object.assign(j.cam,{setbackMm:34,pocketDiameterMm:15,edgeDiameterMm:8});
  const cam=calc(r);
  assert.deepEqual(cam.issues,[]);
  assert.equal(cam.machining.connections,2);
  j.cam.pocketDepthMm=16;
  assert.throws(()=>audit(r),/cam machining/);
});

test('property: through machining follows the actual receiving hand and explicit exposure',()=>{
  property('workshop-kon',56,({int,pick})=>{
    const front=pick([1,-1]),turn=int(-1,1),wall=pick([16,18]),left=pick([true,false]);
    const r=scene({front,turn,wall}),receiverId=left?side:'m/side-right';
    const exposure=pick(['visible','open','wall','niche','adjacent']);
    const depth=int(30,80);
    r.workshopHardware={joints:[joint({receiverId,offsetsMm:[depth],dowelOffsetsMm:[depth+32]})],
      sideVisibility:[{identity:receiverId,exposure}]};
    const result=calc(r);
    assert.equal(issue(result,'VISIBLE_CONFIRMAT'),['visible','open'].includes(exposure));
    const [through,pilot]=result.layout.sites[0].bores;
    assert.deepEqual(through.at,rotateVector([left?0:900,wall/2,front>0?300-depth:depth],turn));
    assert.deepEqual(through.axis,rotateVector([left?1:-1,0,0],turn));
    assert.equal(through.t,wall);
    assert.equal(through.t+pilot.t,53);
    r.workshopHardware.sideVisibility.push({identity:receiverId,exposure:'wall'});
    assert.throws(()=>audit(r),/visibility/);
  });
});

test('uncalibrated manual articles cannot acquire native status through a local digest',()=>{
  const checked=article=>requireNativeCalibration([{id:'site',catalogId:'pin',sha256:'a'.repeat(64),
    requiredMemberPatterns:[{pattern:article,count:1}]}]);
  for (const article of ['175H3100','2574 50','K-PUSH TECH','57004020IJ','KON 7x50','71T3550','70T3550.TL'])
    assert.throws(()=>checked(article),/catalogCalibrationRequired/);
  for (const article of ['173L6100','71B3550','70T3550','70T3550.TLMB','2574 36','956A1002']) checked(article);
  assert.throws(()=>requireNativeCalibration([{id:'h',catalogId:'custom'}],
    [{id:'h',members:[{name:'175H3100'}]}]),/catalogCalibrationRequired/);
  assert.throws(()=>requireNativeCalibration([{id:'c',catalogId:'custom',kind:'connector',
    bores:[{d:8,drillMode:1},{d:5,drillMode:2}]}]),/catalogCalibrationRequired/);
  const r=scene();
  r.doorHardware=[hinge({hingeArticle:'71T3550'})];
  const [h]=audit(r).layout.sites;
  const manual={id:'h',kind:'hinge',catalogId:'pin',meshPolicy:'required',sha256:'a'.repeat(64),
    assembly:'composite',datumMode:'faceFace',panelIds:h.panelIds,position:h.position,bores:h.bores,
    mechanism:'unsprung',requiredMemberPatterns:['71T3550','173L6100']};
  const run=()=>validateFittingLayout([manual],r.assemblies,{frontFacing:'+Z'});
  assert.throws(run,/conflicts with 71T3550/);
  manual.requiredMemberPatterns[0]='70T3550.TL';
  assert.equal(run(),5);
  manual.mechanism='sprung';
  assert.throws(run,/conflicts with 70T3550.TL/);
});

test('H05 open pockets cross only the mating edge and still need stock at every other edge',()=>{
  function exercise(turn,front,left,gauge,gap) {
    const r=scene({turn,front,shelfY:400,gap});
    const p=r.assemblies[0].panels.find(p=>p.panelId==='shelf-1');
    const row=shelf({article:gap?'2574 50':'2574 36',reserve:undefined,frontInsetMm:7.5+gauge});
    r.workshopHardware={shelves:[row]};
    const band={edge:'front',thicknessMm:gauge,clipPanel:true};
    p.bands=[band];
    const report=audit(r);
    assert.deepEqual(report.issues,[]);
    row.frontInsetMm-=.001;
    assert.throws(()=>audit(r),/clipped substrate/);
    band.clipPanel=false;
    assert.deepEqual(audit(r).issues,[]);
    if (!gap) {
      const {panelIds,bores,position}=report.layout.sites[left?0:2];
      const fitting={id:'pin',catalogId:'support',sha256:'c'.repeat(64),meshPolicy:'required',
        kind:'shelfSupport',assembly:'composite',datumMode:'faceFace',panelIds,position,bores};
      const run=()=>validateFittingLayout([fitting],r.assemblies,{frontFacing:r.frontFacing});
      assert.equal(run(),2);
      band.clipPanel=true;
      band.thicknessMm+=.001;
      assert.throws(run,/clipped substrate/);
      band.thicknessMm=gauge;
      const u=rotateVector(bores[1].at,-turn);
      u[0]=left?900-22.5:22.5;
      bores[1].at=rotateVector(u,turn);
      assert.throws(run,/mating panel/);
      u[0]=100;
      u[2]=front>0?297:3;
      bores[1].at=rotateVector(u,turn);
      assert.throws(run,/mating panel/);
    }

    // The VB mouth at 9.5 mm needs 19.5 mm up to the other edge.
    const narrow=scene({front,shelfY:400});
    const panel=narrow.assemblies[0].panels.find(p=>p.panelId==='shelf-1');
    const j=joint({identity:panel.identity,receiverId:left?side:'m/side-right',
      article:'VB',offsetsMm:[100],dowelOffsetsMm:undefined,
      cam:{studDiameterMm:5,studDepthMm:12,pocketDiameterMm:20,pocketDepthMm:13,setbackMm:9.5}});
    narrow.workshopHardware={joints:[j]};
    const fit=width=>{
      if (left) panel.worldMaxMm[0]=16+width;
      else panel.worldMinMm[0]=884-width;
      return audit({...narrow,assemblies:[rotateAssembly(narrow.assemblies[0],turn)]});
    };
    assert.deepEqual(fit(19.5).issues,[]);
    assert.throws(()=>fit(19.499),/opposite panel edges/);
    panel.bands=[{edge:left?'right':'left',clipPanel:true,thicknessMm:gauge}];
    assert.throws(()=>fit(19.5+gauge-.001),/clipped substrate/);
    assert.deepEqual(fit(19.5+gauge).issues,[]);
  }
  exercise(0,1,true,2,0);
  exercise(-1,-1,false,1,1);
  property('single mating edge and signed clipped stock',36,({pick,int})=>
    exercise(int(-1,1),pick([-1,1]),pick([true,false]),int(1,3),pick([0,1])));
});

test('H06 screw concealment uses the world exit plane and the matching signed return',()=>{
  function exercise(front,turn,left,offset,toleranceMm,exposure) {
    const r=scene({front});
    const shift=[500,0,turn===1?950:27];
    r.assemblies=[rotateAssembly(r.assemblies[0],turn,shift)];
    const identity=left?side:'m/side-right';
    const row={identity,exposure};
    r.workshopHardware={joints:[joint({receiverId:identity,offsetsMm:[offset],dowelOffsetsMm:[offset+32]})],
      sideVisibility:[row]};
    const depth=1200;
    r.projectBoundsMm={depth};
    const at=rotateVector([left?0:900,8,front>0?300-offset:offset],turn).map((v,i)=>v+shift[i]);
    const hand=left?'left':'right';
    const revealDepthMm={left:5,right:5};
    const limit=(front>0?at[2]:depth-at[2])+4+toleranceMm;
    revealDepthMm[hand]=turn?2000:limit;
    r.roomEnvelope={survey:{revealDepthMm,toleranceMm}};
    const exposed=()=>audit(r).issues.filter(i=>i.code==='VISIBLE_CONFIRMAT').map(i=>i.atMm);
    assert.deepEqual(exposed(),turn?[at]:[]);
    const [through]=audit(r).layout.sites;
    assert.deepEqual(through.bores[0].at,at);
    revealDepthMm[hand]=limit-.001;
    assert.deepEqual(exposed(),[at]);
    row.exposure='adjacent';
    assert.deepEqual(exposed(),[]);
    assert.ok(audit(r).unverified.some(i=>i.code==='SIDE_CONCEALMENT_UNVERIFIED'));
    // A manual through bore starts at the other face and names the
    // horizontal panel first. The same screw head is exposed.
    delete r.workshopHardware.joints;
    row.exposure=exposure;
    through.panelIds.reverse();
    const b=through.bores[0];
    b.at=b.at.map((v,i)=>v+b.t*b.axis[i]);
    b.axis=b.axis.map(v=>-v);
    b.drillMode=0;
    b.calculatedDrillMode=1;
    r.fittings=[through];
    assert.deepEqual(exposed(),[at]);
    revealDepthMm[hand]=2000;
    assert.deepEqual(exposed(),turn?[at]:[]);
    if (turn) {
      const backward=turn*(left?1:-1)===-front;
      const plane=(front>0?at[2]:depth-at[2])-toleranceMm;
      const leftMm=at[0]+4+toleranceMm;
      const room=r.roomEnvelope.survey;
      room.leftAngleDeg=room.rightAngleDeg=90;
      room.sections=[0,8,1200].map(yMm=>({leftMm,widthMm:1000,yMm}));
      room.revealDepthMm={left:plane};
      assert.deepEqual(exposed(),backward?[]:[at]);
      room.sections[1].leftMm-=.001;
      assert.deepEqual(exposed(),[at]);
      room.sections[1].leftMm=leftMm;
      room.revealDepthMm={right:plane};
      assert.deepEqual(exposed(),[at]);
      for (const s of room.sections) s.leftMm=at[0]-4-toleranceMm-1000;
      assert.deepEqual(exposed(),backward?[]:[at]);
      room.revealDepthMm.right-=.001;
      assert.deepEqual(exposed(),[at]);
    }
  }
  for (const front of [1,-1]) for (const turn of [-1,0,1]) for (const left of [true,false])
    exercise(front,turn,left,40,1,'wall');
  property('KON world outlet and return stop',42,({int,pick})=>
    exercise(pick([-1,1]),int(-1,1),pick([true,false]),int(30,90),int(0,4),pick(['wall','niche'])));
});

test('M03 to M07 hinge limits, both plate axes and the complete flange use physical dimensions',()=>{
  const check=(input,fields,code)=>{
    const r=scene(input);
    r.doorHardware=[hinge(fields)];
    const result=audit(r);
    if (code) assert.ok(issue(result,code),code);
    else assert.deepEqual(result.issues,[]);
    return result.layout.sites[0];
  };
  check({fa:15.5},{tbMm:4.5},'HINGE_ARTICLE_DATUM');
  const shared=scene({partition:true});
  const a=shared.assemblies[0],d=a.panels.find(p=>p.identity===leaf);
  a.spec={sections:[{id:'one'},{id:'two'}]};
  Object.assign(d,{role:'door',hingeSide:'left',sectionId:'two'});
  d.worldMinMm[0]=441;
  d.worldMaxMm[0]=899;
  shared.doorHardware=[hinge()];
  assert.ok(issue(audit(shared),'HINGE_ARTICLE_DATUM'));
  for (const t of [16,17,18,19,20,21,22,23])
    check({t},{},[16,18,19,22].includes(t)?null:'HINGE_FRONT_THICKNESS');
  const levels=levelsMm=>({levelsMm,endOffsetMm:undefined});
  check({},levels([60,140,1138]));
  check({},levels([60,140,1138.001]),'HINGE_LEVEL_SPACING');
  check({},levels([60,139.999,1138]),'HINGE_LEVEL_SPACING');
  for (const hand of [-1,1]) for (const front of [-1,1]) for (const turn of [-1,0,1]) {
    const identity=hand===1?leaf:'m/door-right';
    const h=check({front,turn,hand},{identity});
    for (const [i,b] of h.bores.slice(3).entries()) {
      assert.deepEqual(b.at,rotateVector([hand===1?16:884,83+32*i,front>0?263:37],turn));
      assert.deepEqual([b.axis,b.d,b.t,b.drillMode],[rotateVector([-hand,0,0],turn),2,10,2]);
    }
    for (const y of [10,10.001]) {
      const ejector={type:'buffer',article:'K-PUSH TECH',depthMm:70,
        centerMm:rotateVector([hand===1?400:500,y,front>0?303:-3],turn)};
      check({front,turn,hand},{identity,ejector},y>10?'EJECTOR_FLANGE_OVERHANG':null);
    }
  }
});
