import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {evaluateCraftEngineering as audit} from '../scripts/craft-engineering.mjs';
import {requireNativeCalibration,validateFittingLayout} from '../scripts/measured-fittings.mjs';
import {rotateVector,rotateAssembly} from '../scripts/measured-corner.mjs';
import {plannedHardware} from '../scripts/drawing-workshop.mjs';
import {expectedHardware} from '../scripts/drawing-inventory.mjs';

const issue=(report,code)=>report.issues.some(r=>r.code===code);
const side='m/side-left',leaf='m/door-left';
const reserve=(pitchMm=32,below=1,above=1)=>({pitchMm,below,above});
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

test('FLIPPER spare drills share one four-support shelf and preserve distinct pin heights',()=>{
  const r=scene({shelfY:400,partition:true});
  r.workshopHardware={shelves:[shelf()]};
  const {layout,issues}=calc(r);
  assert.deepEqual(issues,[]);
  assert.deepEqual(layout.rows[0],{identity:'m/shelf-1',yMm:406,pitchMm:32,below:1,above:1,
    levelsMm:[374,406,438],carrierIds:[side,'m/partition-1']});
  assert.equal(layout.sites.length,12);
  assert.equal(layout.sites.flatMap(f=>f.bores).length,16);
  assert.deepEqual(layout.sites.find(f=>f.kind==='shelfSupport').bores.map(b=>[b.at,b.d,b.t]),
    [[[16,406,263],5,9],[[22.5,400,263],15,12]]);
  assert.deepEqual(plannedHardware(r).map(p=>[p.article,p.qty]),[['2574 20',4],['2574 50',4]]);
  r.workshopHardware.shelves=[shelf({article:'2574 36'})];
  assert.throws(()=>audit(r),/adjustable/);
  delete r.workshopHardware.shelves[0].reserve;
  const tension=calc(r).layout;
  assert.deepEqual(tension.rows,[]);
  assert.equal(tension.sites[0].bores[0].at[1],407);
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
    const r=scene({front,turn,shelfY,wall,partition:true,gap:pick([0,1])});
    r.workshopHardware={shelves:[shelf({reserve:reserve(pitch,lo,n-lo)})]};
    const result=calc(r);
    assert.deepEqual(result.issues,[]);
    const sites=result.layout.sites;
    const holes=sites.flatMap(f=>f.bores).filter(b=>b.panelId==='m/partition-1');
    assert.equal(holes.length,2*(n+1));
    for (let i=0;i<=n;i++) {
      const y=shelfY+6+(i-lo)*pitch;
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
