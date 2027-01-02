import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planMeasured} from '../scripts/measured-design.mjs';
import {parseMeasuredBazisXml} from '../scripts/Verify-MeasuredXml.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';

const sample=()=>({width:800,height:500,depth:340,source:'synthetic',
  runs:[{id:'a',width:200,levels:[{id:'base',height:500,reserve:true}]},
    {id:'b',width:600,levels:[{id:'low',height:100},{id:'high',height:400,bays:[
      {id:'x',x:10,y:15,width:280.5,height:370},{id:'y',x:310,y:15,width:280,height:370}]}]}]});
test('local coordinates and deterministic opening identity',()=>{
  const s=sample(),p=planMeasured(s);
  assert.deepEqual(p.openings[1].originMm,{x:510,y:115,z:0});
  assert.deepEqual(p.unresolved,['b/low']);
  assert.equal(p.productionApproved,false);
  s.runs[1].levels[1].bays.reverse();
  assert.deepEqual(planMeasured(s),p);
});
test('rejects overlaps, missing dimensions, duplicate ids and unclosed chains',()=>{
  for(const edit of [s=>s.width++,s=>s.height--,s=>delete s.depth,s=>s.depth=Infinity,
    s=>s.runs[0].id='b',(_,b)=>b.x=290,(_,b)=>b.id='x',(_,b)=>b.y++,(_,b)=>b.width=291,
    (_,b)=>b.height--,(_,b)=>b.x=0.0001]){
    const s=sample();edit(s,s.runs[1].levels[1].bays[1]);assert.throws(()=>planMeasured(s));
  }
});
test('seeded rows tile the elevation once, including fractional dimensions',()=>{
  let state=312;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)%1000)/10;
  for(let i=0;i<180;i++){
    const s=sample(),[a,b]=s.runs[1].levels[1].bays;
    a.width=Math.round((180+rand())*10)/10; b.x=Math.round((300+rand())*10)/10; b.width=150;
    const p=planMeasured(s),all=[...p.boxes,...p.openings];
    let area=0;
    for(const [j,{originMm:o,sizeMm:d}] of all.entries()){
      area+=d.x*d.y;
      for(const {originMm:q,sizeMm:r} of all.slice(0,j))
        assert.ok(['x','y'].some(k=>o[k]+d[k]<=q[k]+1e-9||q[k]+r[k]<=o[k]+1e-9));
    }
    assert.ok(Math.abs(area-s.width*s.height)<1e-7);
    b.x=Math.round((a.x+a.width-1)*1000)/1000;
    assert.throws(()=>planMeasured(s),/invalid bay/);
  }
});
test('existing cabinet planner places shelves into rear-origin frame',()=>{
  const s=sample(),l=s.runs[1].levels[1];delete l.bays;
  l.cabinet={panelThicknessMm:16,shelfCount:1,depthMm:320};
  const panels=planMeasured(s).boxes.filter(p=>p.role==='panel');
  assert.equal(panels.length,5);
  assert.ok(panels.every(p=>p.originMm.z===20&&p.originMm.x>=200&&p.originMm.y>=100));
  l.cabinet.depthMm=341;
  assert.throws(()=>planMeasured(s),/depth/);
});

test('seeded dimensional chains preserve signed residuals and explicit assumptions',()=>{
  let seed=311;
  for(let i=0;i<120;i++){
    const s=sample(),l=s.runs[1].levels[0];
    const n=1+((seed=Math.imul(seed,1664525)+1013904223>>>0)%90);
    const delta=i%3-1;
    const terms=[{id:'a',length:0.1,count:n,assumed:false,source:'sheet'},
      {id:'b',length:(100000-n*100-delta)/1000,count:1,assumed:i%2===0,source:'section'}];
    l.checks=[{id:'vertical',axis:'height',terms}];
    const p=planMeasured(s),c=p.constraints[0];
    assert.equal(c.residualMm,delta/1000);
    assert.equal(c.status,delta<0?'overrun':delta>0?'unallocated':i%2===0?'assumed':'closed');
    assert.ok(p.unresolved.includes('b/low'));
    assert.equal(p.siteFitVerified,false);
  }
});
test('unknown floor datum suppresses gap and common datum retains both range limits',()=>{
  const s=sample();
  s.site={height:500,source:'survey',commonDatum:false,minGap:3,maxGap:5};
  assert.equal(planMeasured(s).constraints[0].gapMm,null);
  for(const gap of [-1,0,2.999,3,5,5.001]){
    s.site.height=500+gap;s.site.commonDatum=true;
    const c=planMeasured(s).constraints[0];
    assert.equal(c.gapMm,gap);
    assert.equal(c.status,gap>=3&&gap<=5?'withinRange':'outsideRange');
  }
  s.site.maxGap=2;
  assert.throws(()=>planMeasured(s));
});
test('front depth requires complete chain and rejects double counting',()=>{
  const s=sample(),l=s.runs[1].levels[1];delete l.bays;
  l.cabinet={panelThicknessMm:16,shelfCount:1,depthMm:320,front:{thickness:18,gap:2,source:'trial'}};
  assert.equal(planMeasured(s).constraints[0].offsetMm,20);
  l.cabinet.front.gap=0;
  l.cabinet.front.thickness=20;
  assert.throws(()=>planMeasured(s));
  l.cabinet.front.thickness=18;
  l.cabinet.front.gap=1;
  assert.throws(()=>planMeasured(s),/front depth/);
  delete l.cabinet.front.gap;
  assert.throws(()=>planMeasured(s));
});

test('measured half millimetres survive the integer cabinet allocator',()=>{
  const s=sample(),l=s.runs[1].levels[1];delete l.bays;
  const c=l.cabinet={panelThicknessMm:15,shelfCount:1,depthMm:320,clearHeights:[177.5,177.5]};
  const shelf=planMeasured(s).boxes.find(p=>p.id.endsWith('/shelf-1'));
  assert.equal(shelf.originMm.y,292.5);
  c.clearHeights=[177.5,178];
  assert.throws(()=>planMeasured(s),/opening height/);
  c.clearHeights=[355];
  assert.throws(()=>planMeasured(s),/opening count/);
});
test('seeded unequal opening heights match every derived shelf face',()=>{
  let seed=444;
  for(let i=0;i<100;i++){
    const s=sample(),l=s.runs[1].levels[1];delete l.bays;
    const a=20000+((seed=Math.imul(seed,1664525)+1013904223>>>0)%150000);
    l.cabinet={panelThicknessMm:16,shelfCount:2,depthMm:310,clearHeights:[a/1000,90.5,(245500-a)/1000]};
    const shelves=planMeasured(s).boxes.filter(p=>p.id.includes('/shelf-')).sort((p,q)=>p.originMm.y-q.originMm.y);
    assert.deepEqual(shelves.map(p=>p.originMm.y),[(116000+a)/1000,(222500+a)/1000]);
  }
});

test('independent modules close the run and expose nominal half-step shifts',()=>{
  const s=sample(),l=s.runs[1].levels[1];delete l.bays;
  const cabinet={panelThicknessMm:15,shelfCount:1,depthMm:320,clearHeights:[177.5,177.5]};
  l.modules=[{id:'gap',width:50.5,reserve:true},{id:'body',width:500,cabinet},{id:'end',width:49.5}];
  const p=planMeasured(s);
  assert.equal(p.boxes.find(b=>b.id==='b/high/unit/body/side-left').originMm.x,250.5);
  assert.deepEqual(p.unresolved,['b/low','b/high/unit/end']);
  assert.deepEqual(p.transfer[0].deltas,[{id:'shelf-1',axis:'y',minDeltaMm:-0.5,maxDeltaMm:-0.5}]);
  assert.equal(p.nativeBuildReady,false);
  l.modules[2].width+=0.001;
  assert.throws(()=>planMeasured(s),/module width/);
  l.modules[2].width=49.5;l.modules[2].id='gap';
  assert.throws(()=>planMeasured(s));
});

test('placed cabinet uses measured shelf origin, back-to-front offset and world bounds',()=>{
  let seed=217;
  for(let i=0;i<80;i++){
    const s=sample(),l=s.runs[1].levels[1];delete l.bays;
    const a=50000+((seed=Math.imul(seed,1664525)+1013904223>>>0)%150000);
    l.cabinet={panelThicknessMm:17,shelfCount:1,depthMm:310,clearHeights:[a/1000,(349000-a)/1000]};
    const {layout,nativeBuildReady}=planMeasured(s).transfer[0];
    assert.equal(nativeBuildReady,false);
    assert.deepEqual(layout.blockOriginMm,[200,100,30]);
    const shelf=layout.placements.find(p=>p.panelId==='shelf-1');
    assert.deepEqual(shelf.ownerOriginMm,[17,(17000+a)/1000,310]);
    assert.deepEqual(shelf.worldMinMm,[217,(117000+a)/1000,30]);
    assert.deepEqual(shelf.worldMaxMm,[783,(134000+a)/1000,340]);
    assert.equal(shelf.frontPlaneZ,30);
    assert.deepEqual(shelf.faceSizeMm,[566,310,17]);
  }
});

import {property} from '../fixtures/property.mjs';
import {planCabinet} from '../dist/cabinet-plan.js';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

test('glass support audit uses a real ten millimetre setback from the measured input',()=>{
  const c={depthMm:350,panelThicknessMm:16,shelfThicknessMm:6,shelfCount:1,shelfFrontInsetMm:10};
  const m={width:600,height:850,depth:350,source:'synthetic glass',runs:[{id:'r',width:600,
    levels:[{id:'u',height:850,cabinet:c}]}],workshopHardware:{shelves:[{
      identity:'r/u/shelf-1',article:'glass',source:'project',frontInsetMm:35,rearInsetMm:30,
      seat:{projectionMm:9,collarMm:0,minBearingMm:4,boreDepthMm:9,axisDropMm:4,diameterMm:5}
    }]}};
  for (const frontFacing of ['-Z','+Z']) for (const inset of [9,10,11]) {
    c.shelfFrontInsetMm=inset;
    const result=compileMeasuredDraftRecipe(planMeasured(m,{frontFacing}),
      {frontFacing,frontEdgeBand:null,removableShelfSideGapMm:0.5});
    const shelf=result.recipe.assemblies[0].panels.find(p=>p.role==='shelf');
    assert.equal(shelf.material,'Стекло 6 мм');
    assert.ok(result.recipe.unverified.includes('GLASS_PAD_AND_RETENTION_UNVERIFIED'));
    assert.equal(result.verdict.issues.some(i=>i.code==='GLASS_FRONT_SETBACK'),inset!==10);
    assert.equal(result.ok,inset===10);
  }
});
test('finished shelf details preserve shop arithmetic and cannot tape enamel or round veneer',()=>{
  const cabinet={depthMm:350,panelThicknessMm:16,shelfCount:1};
  const detail={identity:'r/body/shelf-1',totalDeductionMm:1,sideGapMm:.5,source:'project',
    edgesMm:{front:2,left:.4,right:.4,rear:.4}};
  const input={source:'synthetic',width:600,height:800,depth:350,preset:'workshop-v1',shelfDetails:[detail],
    runs:[{id:'r',width:600,levels:[{id:'body',height:800,cabinet}]}]};
  const plan=planMeasured(input);
  assert.equal(plan.constraints.find(c=>c.id===detail.identity).finishedMm,567);
  assert.equal(compileMeasuredDraftRecipe(plan).recipe.totals.bands,8);
  assert.throws(()=>planMeasured(input,{shopProfile:{shelfPolicy:{sideGapMm:1,totalDeductionMm:1}}}),/shelf width/);
  cabinet.finish={body:'enamel'};
  assert.throws(()=>compileMeasuredDraftRecipe(planMeasured(input)),/without enamel/);
  delete detail.edgesMm;
  const {recipe}=compileMeasuredDraftRecipe(planMeasured(input));
  assert.ok(recipe.paintedEdges.some(p=>p.identity===detail.identity && p.edges.length===4));
  assert.equal(recipe.totals.bands,0);
  for (const key of ['panelThicknessMm','shelfThicknessMm'])
    assert.throws(()=>planMeasured({...input,runs:[{id:'r',width:600,levels:[
      {id:'body',height:800,cabinet:{...cabinet,[key]:16.5}}]}]}),/FRACTIONAL_PACK_UNVERIFIED/);
});

function mixedInput(mode, shelfThicknessMm, thicknessMm, low=300.25) {
  const cabinet={panelThicknessMm:16,shelfThicknessMm,shelfCount:1,depthMm:360,
    back:{mode,thicknessMm},front:{thickness:18,gap:2,source:'synthetic'},
    clearHeights:[low,768-shelfThicknessMm-low]};
  return {source:'synthetic',width:600,height:800,depth:380+(mode==='overlay'?thicknessMm:0),
    runs:[{id:'one',width:600,levels:[{id:'body',height:800,cabinet}]}]};
}
test('mixed thickness and both backs preserve exact finished dimensions and shop rules',()=>{
  property('measured-mixed-thickness',48,r=>{
    const mode=r.pick(['overlay','inset']), rear=r.int(5,15), t=r.pick([25,32]);
    const input=mixedInput(mode,t,rear,r.int(100,400)+0.25);
    const plan=planMeasured(input);
    const {recipe,compliance}=compileMeasuredDraftRecipe(plan,{frontFacing:'-Z',veneer:{frontMm:0.5,backMm:0.5},
      shopProfile:{allowedCoreThicknessesMm:[15,t-1,rear],maxUnsupportedShelfSpanMm:{[t-1]:600}},
      removableShelfSideGapMm:1.25,frontEdgeBand:{thicknessMm:1}});
    assert.equal(compliance.ok,true);
    const panels=recipe.assemblies[0].panels;
    const shelf=panels.find(p=>p.panelId==='shelf-1'),back=panels.find(p=>p.panelId==='back');
    const inset=mode==='inset', margin=inset?16:0;
    assert.deepEqual(back.worldMinMm,[margin,margin,input.depth-rear]);
    assert.deepEqual(back.worldMaxMm,[600-margin,800-margin,input.depth]);
    assert.deepEqual(shelf.faceSizeMm,[565.5,360-(inset?rear:0),t]);
    assert.equal(shelf.worldMaxMm[2],back.worldMinMm[2]);
    assert.equal(shelf.coreThicknessMm,t-1);
    assert.equal(shelf.bands[0].widthMm,t);
    assert.equal(back.bands.length+back.plastics.length,0);
    assert.equal(back.coreThicknessMm,rear);
    assert.equal(compileMeasuredDraftRecipe(plan,{shopProfile:{allowedCoreThicknessesMm:[16,rear]}}).compliance.ok,false);
    input.depth+=0.001;
    assert.throws(()=>planMeasured(input),/depth mismatch/);
  });
});
test('overlay6 remains equivalent and inset cannot consume the cabinet',()=>{
  const input=mixedInput('overlay',25,6);
  const old=planMeasured(input);
  input.runs[0].levels[0].cabinet.back='overlay6';
  assert.deepEqual(planMeasured(input).boxes,old.boxes);
  const spec={widthMm:600,heightMm:800,depthMm:80,panelThicknessMm:16,shelfThicknessMm:32,
    shelfCount:2,frontEdgeBandThicknessMm:1,back:{mode:'inset',thicknessMm:8}};
  const p=planCabinet(spec);
  assert.deepEqual(p.openingHeightsMm,[235,235,234]);
  assert.equal(p.fabricationDraft.frontBands.at(-1).widthMm,32);
  assert.equal(p.fabricationDraft.coreCutList.find(c=>c.part==='shelf').faceDepthMm,71);
  assert.throws(()=>planCabinet({...spec,shelfCount:0,depthMm:8}));
  assert.throws(()=>planCabinet({...spec,back:{mode:'inset'}}));
});

test('structured overlay doors close measured depth, place doors inside rear-origin preview frame and enforce GOST opening gaps',()=>{
  const single={source:'synthetic single door',width:600,height:800,depth:400,runs:[{id:'one',width:600,levels:[{
    id:'body',height:800,cabinet:{panelThicknessMm:16,shelfThicknessMm:25,shelfCount:1,depthMm:374,
      back:{mode:'inset',thicknessMm:10},doors:{mode:'overlay-single-left',thicknessMm:24,gapMm:2,perimeterGapMm:1.5},
      clearHeights:[370,373]}
  }]}]};
  const sp=planMeasured(single);
  assert.equal(sp.constraints[0].status,'doorsEnvelope');
  assert.equal(sp.constraints[0].offsetMm,26);
  const sDoorBox=sp.boxes.find(b=>b.id==='one/body/door-left');
  assert.deepEqual(sDoorBox.originMm,{x:1.5,y:1.5,z:376});
  assert.deepEqual(sDoorBox.sizeMm,{x:597,y:797,z:24});
  // Nominal equal openings differ only on shelf-1; door, carcass and back match nominal bounds.
  assert.deepEqual(sp.transfer[0].deltas.map(d=>d.id),['shelf-1']);
  const compiled=compileMeasuredDraftRecipe(sp,{frontFacing:'-Z',veneer:{frontMm:0.5,backMm:0.5},frontEdgeBand:{thicknessMm:1},
    shopProfile:{allowedCoreThicknessesMm:[15,23,24,10],maxUnsupportedShelfSpanMm:{24:600}}});
  assert.equal(compiled.compliance.ok,true);
  const doorPanel=compiled.recipe.assemblies[0].panels.find(p=>p.panelId==='door-left');
  assert.deepEqual(doorPanel.worldMinMm,[1.5,1.5,0]);
  assert.deepEqual(doorPanel.worldMaxMm,[598.5,798.5,24]);
  assert.equal(doorPanel.coreThicknessMm,23);
  assert.equal(doorPanel.bands.length,4);

  const oddDouble={source:'synthetic double odd width',width:601,height:800,depth:400,runs:[{id:'one',width:601,levels:[{
    id:'body',height:800,cabinet:{panelThicknessMm:16,shelfCount:1,depthMm:364,back:{mode:'overlay',thicknessMm:10},
      doors:{mode:'overlay-double',thicknessMm:24,gapMm:2,perimeterGapMm:2,centerGapMm:2}}
  }]}]};
  const dp=planMeasured(oddDouble);
  const dLeft=dp.boxes.find(b=>b.id==='one/body/door-left'),dRight=dp.boxes.find(b=>b.id==='one/body/door-right');
  assert.equal(dLeft.sizeMm.x,297.5);
  assert.equal(dRight.sizeMm.x,297.5);
  assert.equal(dLeft.originMm.z,376);
  assert.equal(dp.boxes.find(b=>b.id==='one/body/back').originMm.z,0);

  // Legacy overlay-double16 keeps exact integer floor (297 + 298 = 595).
  const legacy=planCabinet({widthMm:601,heightMm:800,depthMm:382,panelThicknessMm:16,shelfCount:1,doors:'overlay-double16'});
  assert.equal(legacy.panels.find(p=>p.id==='door-left').sizeMm.x,297);
  assert.equal(legacy.panels.find(p=>p.id==='door-right').sizeMm.x,298);

  // GOST 16371-2014 clause 5.2.2 rejects door perimeter gap > 2.0 mm.
  const wideGap=structuredClone(single);
  wideGap.runs[0].levels[0].cabinet.doors.perimeterGapMm=2.5;
  const badCompliance=compileMeasuredDraftRecipe(planMeasured(wideGap)).compliance;
  assert.equal(badCompliance.ok,false);
  assert.ok(badCompliance.gostIssues.some(i=>i.code==='OPENING_GAP_EXCEEDED'));

  // Rejects mismatched front vs doors and centerGapMm on single door.
  const clash=structuredClone(single);
  clash.runs[0].levels[0].cabinet.front={thickness:18,gap:2,source:'mismatch'};
  assert.throws(()=>planMeasured(clash),/front and doors depth mismatch/);
  const badSingle=structuredClone(single);
  badSingle.runs[0].levels[0].cabinet.doors.centerGapMm=2;
  assert.throws(()=>planMeasured(badSingle),/centerGapMm/);
});

test('parametric MOVENTO drawers generate five non-overlapping box panels, facades, GOST gaps and automatic door-vs-drawer kinematics',()=>{
  const project={source:'synthetic door + MOVENTO drawers',width:1200,height:800,depth:400,runs:[
    {id:'left',width:574,levels:[{id:'low',height:800,cabinet:{
      panelThicknessMm:16,shelfCount:1,depthMm:374,back:{mode:'inset',thicknessMm:10},
      doors:{mode:'overlay-single-right',thicknessMm:24,gapMm:2,perimeterGapMm:2}
    }}]},
    {id:'divider',width:26,levels:[{id:'low',height:800,reserve:true}]},
    {id:'right',width:600,levels:[{id:'low',height:800,cabinet:{
      panelThicknessMm:16,shelfCount:0,depthMm:374,back:{mode:'inset',thicknessMm:10},
      drawers:[{
        id:'d1',runner:'blum-movento-760h',nominalLengthMm:350,
        boxBottomYmm:30,boxHeightMm:140,sideThicknessMm:16,frontBackThicknessMm:16,
        bottomThicknessMm:16,bottomRecessMm:13,
        front:{mode:'overlay',bottomYmm:2,heightMm:220,thicknessMm:24,gapMm:2,perimeterGapMm:2}
      }]
    }}]}
  ]};
  const plan=planMeasured(project);
  const compiled=compileMeasuredDraftRecipe(plan,{
    veneer:{frontMm:0.5,backMm:0.5},
    shopProfile:{allowedCoreThicknessesMm:[10,15,16,23]},
    kinematics:{doorMaxAngleDeg:110}
  });
  assert.equal(compiled.compliance.ok,true);
  const rightPanels=compiled.recipe.assemblies[1].panels;
  // 4 carcass + 1 inset back + 5 drawer box + 1 drawer facade = 11 panels.
  assert.equal(rightPanels.length,11);
  const dSideL=rightPanels.find(p=>p.panelId==='d1-side-left');
  const dFront=rightPanels.find(p=>p.panelId==='d1-front');
  const dBottom=rightPanels.find(p=>p.panelId==='d1-bottom');
  const dFacade=rightPanels.find(p=>p.panelId==='d1-facade');
  // SKW = (600 - 32) - 42 = 526; SKL = 350 - 10 = 340; sideClearance = 5 mm (X = 16+5 = 21).
  // Bottom spans full SKL at y = 30+13 = 43; front/back sit on top of bottom (y = 59) leaving open recess under bottom.
  assert.deepEqual(dSideL.faceSizeMm,[340,140,16]);
  assert.equal(dSideL.worldMinMm[0],600+21);
  assert.deepEqual(dBottom.faceSizeMm,[526,340,16]);
  assert.equal(dFront.worldMinMm[1],59);
  assert.equal(dBottom.bands.length+dBottom.plastics.length,0);
  assert.equal(dFacade.bands.length,4);
  assert.equal(dFacade.plastics.length,2);
  // Automatic kinematics must catch simultaneous 110 deg door vs 350 mm drawer clash!
  assert.equal(compiled.kinematics.ok,false);
  assert.equal(compiled.kinematics.simultaneousConflicts[0].kind,'door-vs-drawer');
  const lim=compiled.kinematics.simultaneousConflicts[0].maxSafeDoorLimiterDeg;
  const safe=compileMeasuredDraftRecipe(plan,{
    kinematics:{enforce:true,doorMaxAngleDeg:110,doorLimiters:{'left/low/door-right':lim}}
  });
  assert.equal(safe.kinematics.ok,true);

  // The short front leaves an open bay. Only its side reveals are established.
  const insetCab=gap=>({source:'inset drawer',width:600,height:800,depth:400,runs:[{id:'r',width:600,levels:[{
    id:'a',height:800,cabinet:{panelThicknessMm:16,shelfCount:0,depthMm:400,drawers:[{
      id:'d1',runner:'blum-movento-760h',nominalLengthMm:350,boxBottomYmm:30,boxHeightMm:140,
      sideThicknessMm:16,frontBackThicknessMm:16,bottomThicknessMm:16,bottomRecessMm:13,boxFrontZmm:22,
      front:{mode:'inset',bottomYmm:20,heightMm:180,thicknessMm:18,gapMm:2,perimeterGapMm:gap}
    }]}
  }]}]});
  const open=compileMeasuredDraftRecipe(planMeasured(insetCab(1.5))).compliance;
  assert.equal(open.gostIssues.length,0);
  assert.ok(open.unverified.includes('INSET_DRAWER_VERTICAL_GAPS_UNVERIFIED'));
  assert.deepEqual(open.insetDrawerGaps.map(g=>g.gapMm),[1.5,1.5]);
  assert.ok(compileMeasuredDraftRecipe(planMeasured(insetCab(2.0))).compliance.gostIssues.some(i=>i.code==='OPENING_GAP_EXCEEDED'));
});

test('measured design compiles plinth, grooved back, multi-section partitions and verifies parsed XML СписокПазов', async () => {
  const { compileMeasuredDraftRecipe } = await import('../scripts/measured-draft-plan.mjs');
  const project = {
    source: 'Package 1 sectioned plinth grooved cabinet',
    width: 1048,
    height: 900,
    depth: 470,
    runs: [{
      id: 'r1',
      width: 1048,
      levels: [{
        id: 'cab',
        height: 900,
        cabinet: {
          panelThicknessMm: 16,
          depthMm: 450,
          plinth: { heightMm: 100, frontInsetMm: 50 },
          back: { mode: 'grooved', thicknessMm: 4, rearOffsetMm: 16, grooveDepthMm: 8, sign: 'П4x8' },
          doors: { mode: 'overlay-double', thicknessMm: 18, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 },
          sections: [
            { id: 'left', openingWidthMm: 500, shelfCount: 2, clearHeights: [240, 240, 256] },
            {
              id: 'right', openingWidthMm: 500, shelfCount: 1, clearHeights: [450, 302],
              drawers: [{
                id: 'drw1', runner: 'blum-movento-760h', nominalLengthMm: 350,
                boxBottomYmm: 130, boxHeightMm: 150, sideThicknessMm: 16, frontBackThicknessMm: 16,
                bottomThicknessMm: 16, bottomRecessMm: 13, boxFrontZmm: 22
              }]
            }
          ]
        }
      }]
    }]
  };

  const plan = planMeasured(project);
  const { recipe, compliance } = compileMeasuredDraftRecipe(plan, {
    frontFacing: '+Z',
    frontEdgeBand: null,
    animateOpenings: true
  });
  assert.equal(compliance.ok, true, JSON.stringify(compliance.gostIssues));
  assert.equal(recipe.totals.grooves, 4);
  assert.equal(recipe.totals.animatedBlocks, 3); // 2 doors + 1 section drawer!

  // Synthetic BAZIS XML with <СписокПазов><Паз> for all 4 grooved carcass panels.
  const panels = recipe.assemblies[0].panels;
  const xmlRows = panels.map((p, idx) => {
    const grooveXml = (p.grooves ?? []).map(g => {
      const len = Math.round((g.endMm - g.startMm) * 1000) / 1000;
      return `<Паз><Тип>Паз</Тип><Название>${g.name}</Название><Обозначение>${g.sign}</Обозначение><Количество>1</Количество><Длина>${len}</Длина><Ширина>${g.widthMm}</Ширина><Глубина>${g.depthMm}</Глубина></Паз>`;
    }).join('');
    return `<Объект>
      <ТипОбъекта>Панель</ТипОбъекта>
      <Наименование>${p.name}</Наименование>
      <Позиция>${idx + 1}</Позиция>
      <Количество>1</Количество>
      <Длина_готовой_детали>${p.faceSizeMm[0]}</Длина_готовой_детали>
      <Ширина_готовой_детали>${p.faceSizeMm[1]}</Ширина_готовой_детали>
      <Длина_детали_без_облицовки>${p.faceSizeMm[0]}</Длина_детали_без_облицовки>
      <Ширина_детали_без_облицовки>${p.faceSizeMm[1]}</Ширина_детали_без_облицовки>
      <ОбщаяТолщина>${p.finishedThicknessMm}</ОбщаяТолщина>
      <Прямоугольная>Y</Прямоугольная><ОсновнойМатериал><Толщина>${p.coreThicknessMm}</Толщина><Наименование>${p.material.split('\r')[0]}</Наименование><Код>${p.material.split('\r')[1] ?? ''}</Код></ОсновнойМатериал>
      <СписокПазов>${grooveXml}</СписокПазов>
    </Объект>`;
  }).join('\n');
  const rawXml = `<?xml version="1.0" encoding="UTF-8"?><Проект><Изделие><СписокЭлементов>${xmlRows}</СписокЭлементов></Изделие></Проект>`;
  const parsed = parseMeasuredBazisXml(rawXml);
  assert.equal(parsed.panels.filter(p => p.grooves.length === 1).length, 4);
  const verdict = verifyMeasuredXmlAgainstRecipe(recipe, parsed);
  assert.equal(verdict.ok, true, JSON.stringify(verdict.issues));
  assert.equal(verdict.totals.expectedGrooves, 4);
  assert.equal(verdict.totals.xmlGrooves, 4);
});

test('unique drawer IDs cannot change plan geometry, finishes, compliance or motion ownership',()=>{
  function project(ids,secondFront=true){
    const drawers=ids.map((id,i)=>({
      id,runner:'blum-movento-760h',nominalLengthMm:350,boxBottomYmm:30+250*i,
      boxHeightMm:140,sideThicknessMm:16,frontBackThicknessMm:16,bottomThicknessMm:16,bottomRecessMm:13,
      front:{mode:'overlay',bottomYmm:2+250*i,heightMm:220,thicknessMm:24,gapMm:2,perimeterGapMm:2}
    }));
    if(!secondFront)delete drawers[1].front;
    const cabinet={panelThicknessMm:16,shelfCount:0,depthMm:374,back:{mode:'inset',thicknessMm:10},drawers};
    const plan=planMeasured({source:'two drawers',width:600,height:800,depth:400,
      runs:[{id:'r',width:600,levels:[{id:'body',height:800,cabinet}]}]});
    const {recipe,compliance,kinematics}=compileMeasuredDraftRecipe(plan,{
      removableShelfSideGapMm:1,kinematics:{nativeAnimation:true},doorVeneer:{frontMm:0.5,backMm:0.5}});
    assert.equal(compliance.derivedShelves,0);
    assert.deepEqual(kinematics.conflicts,[]);
    const {panels,animatedBlocks}=recipe.assemblies[0];
    assert.equal(panels.length,secondFront?17:16);
    assert.equal(animatedBlocks.length,2);
    for(const [index,id] of ids.entries()){
      const own=panels.filter(p=>p.drawerId===id);
      assert.equal(own.length,drawers[index].front?6:5);
      assert.deepEqual(animatedBlocks[index].panelIdentities,own.map(p=>p.identity));
      if(drawers[index].front)assert.equal(own.find(p=>p.role==='drawer-facade').plastics.length,2);
    }
    return panels.map(p=>[p.role,p.worldMinMm,p.worldMaxMm,p.coreThicknessMm,p.plastics.length,p.bands.length]);
  }
  const expected=project(['a','b']);
  assert.deepEqual(project(['d','d-facade'],false),project(['a','b'],false));
  for(const first of ['d','shelf','door','partition','door-left','side']){
    assert.deepEqual(project([first,first+'-two']),expected);
  }
  property('measured-drawer-rename',16,r=>{
    const first=r.pick(['door-left','section-a','shelf','d']);
    assert.deepEqual(project([first,first+'-'+r.int(1,99)]),expected);
    assert.deepEqual(project([first,first+'-facade'],false),project(['a','b'],false));
  });
});

test('workshop mounts preserve a 16 mm rear void on either front and reject drilling in that strip',()=>{
  const exercise=(frontFacing,t,w,hanger,kind)=>{
    const cabinet={panelThicknessMm:16,shelfCount:0,depthMm:360,mounting:{kind,hanger,backMaterial:'LHDF'},
      back:{thicknessMm:t,grooveWidthMm:w}};
    const measured={preset:'workshop-v1',source:'sample',width:600,height:800,depth:360,
      runs:[{id:'a',width:600,levels:[{id:'b',height:800,cabinet}]}]};
    const run=()=>compileMeasuredDraftRecipe(planMeasured(measured,{frontFacing}));
    const {recipe}=run(),asm=recipe.assemblies[0];
    const back=asm.panels.find(p=>p.role==='back');
    assert.equal(frontFacing==='+Z'?back.worldMinMm[2]:360-back.worldMaxMm[2],16);
    assert.deepEqual(asm.panels.flatMap(p=>p.grooves??[]).map(g=>[g.widthMm,g.depthMm]),Array(4).fill([w,8]));
    assert.equal(recipe.craft.layout.mounts[0].article,hanger??'LIBRA');
    assert.deepEqual(recipe.verdict.issues,[]);
    const joint={identity:'a/b/bottom',receiverId:'a/b/side-left',article:'KON 7x50 IB',
      offsetsMm:[37,325],dowelOffsetsMm:[69,293]};
    measured.workshopHardware={joints:[joint]};
    const hit=()=>run().verdict.issues.some(i=>i.code==='HANGER_BORE_CONFLICT');
    assert.equal(hit(),false);
    joint.offsetsMm[1]=350;
    assert.equal(hit(),true);
    delete measured.workshopHardware;
    cabinet.back.rearOffsetMm=17;
    assert.ok(run().verdict.issues.some(i=>i.code==='HANGER_BACK_GEOMETRY'));
    cabinet.back.rearOffsetMm=16;
    cabinet.mounting.hanger='LIBRA H12';
    assert.throws(run,/hanger/);
    cabinet.mounting.hanger='CAMAR';
    cabinet.panelThicknessMm=11;
    assert.throws(run,/groove/i);
  };
  exercise('+Z',3,4,undefined,'wall-upper');
  exercise('-Z',4,5,'CAMAR','wall-lower');
  property('hanger rear clearance',8,r=>exercise(r.pick(['+Z','-Z']),r.pick([3,4]),r.pick([4,5]),
    r.pick(['LIBRA H1','LIBRA H11','CAMAR']),r.pick(['wall-lower','wall-upper'])));
});

test('niche strips and insertion gaps are deducted once before the paired fronts',()=>{
  const exercise=(preset,width,right)=>{
    const cabinet={panelThicknessMm:16,shelfCount:0,depthMm:360,doors:{mode:'overlay-double',thicknessMm:18},
      niche:{widthMm:width,depthMm:380,leftGapMm:2,rightGapMm:3},
      fillers:[{side:'left'},{side:'right',widthMm:right}]};
    const measured={preset,source:'sample',width,height:800,depth:380,
      runs:[{id:'a',width,levels:[{id:'b',height:800,cabinet}]}]};
    const {recipe}=compileMeasuredDraftRecipe(planMeasured(measured));
    const a=recipe.assemblies[0],opening=width-5-50-right;
    assert.equal(a.spec.widthMm,opening);
    assert.equal(a.blockOriginMm[0],52);
    const leaves=a.panels.filter(p=>p.role==='door');
    assert.equal(leaves.length,2);
    assert.equal(leaves[0].faceSizeMm[0]+leaves[1].faceSizeMm[0],opening-4-(preset==='workshop-v1'?3:4));
  };
  exercise('workshop-v1',600,60);
  property('net niche after strips',10,r=>exercise(r.pick(['workshop-v1','italian-2-4']),r.int(570,850),r.int(50,60)));
});
