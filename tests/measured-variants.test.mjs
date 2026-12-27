import test from 'node:test';
import assert from 'node:assert/strict';
import {installationSurvey,installationStock,installationVariants} from '../fixtures/installation.mjs';
import {propertyAsync} from '../fixtures/property.mjs';
import {compareMeasuredVariants as compare,generateMeasuredDrawings as draw} from '../dist/measured-tools.js';
import {modernKitchen} from '../fixtures/modern-kitchen.mjs';
import {runnerBinding,runnerProject} from '../fixtures/measured-runner-binding.mjs';

test('the fitted 350 runner and incomplete stock agree in comparison and drawing responses',async()=>{
  const measured=runnerProject(350);
  measured.hardwareBindings=[runnerBinding(350)];
  measured.deliveryAndErection=installationSurvey().deliveryAndErection;
  const variants=[{id:'first',operations:[]},{id:'second',operations:[]}];
  const complete={...installationStock,trimMm:0,kerfMm:0};
  for(const key of ['trimMm','kerfMm','sheetSizeMm',null]) {
    const shopProfile={...complete};
    if(key) delete shopProfile[key];
    const {variants:[row]}=await compare({measured,variants,shopProfile});
    const album=await draw({measured,shopProfile});
    assert.equal(album.ok,true);
    assert.equal(row.ok,true);
    assert.deepEqual(row.metrics.hardware,[{name:'Направляющие',article:'760H3500S + T51.7601 ×2',qty:1,boreCount:4,source:'native'}]);
    assert.deepEqual(row.metrics.hardware,album.workshop.hardware);
    assert.equal(row.missing.includes('NO_HARDWARE_SPECIFIED'),false);
    assert.equal(row.missing.includes('CUTTING_INPUTS_REQUIRED'),!!key);
    assert.equal(album.cutting===null,!!key);
    assert.equal(row.metrics.cutting===null,!!key);
    assert.deepEqual(row.metrics.cutting,album.workshop.total);
    assert.deepEqual(row.metrics.sheets,album.workshop.sheets);
  }
});

test('a wall unit still asks for its lift stroke after thirty unrelated clashes',async()=>{
  const measured=installationSurvey();
  delete measured.runs[2].levels[2].cabinet.liftOffClearanceMm;
  measured.roomEnvelope.zones.push(...Array.from({length:30},(_,i)=>({id:'Pipe'+i,kind:'pipe',
    minMm:[55,100+i*20,250],maxMm:[60,105+i*20,255]})));
  const {variants:[row]}=await compare({measured,variants:installationVariants().slice(0,2)});
  assert.equal(row.ok,false);
  assert.equal(row.issues.length,16);
  assert.equal(row.omittedIssues,15);
  assert.ok(row.issues.every(i=>i.code==='ROOM_ZONE'));
  assert.ok(row.missing.includes('MISSING_LIFT_OFF_CLEARANCE'));
  const [q]=row.openQuestions;
  assert.deepEqual([q.path,q.id,q.moduleId,q.inputField,q.unit],
    ['verdict.issues[30]','work/upper','work/upper','cabinet.liftOffClearanceMm','mm']);
});

test('comparison reconciles physical quantities against both installed albums and isolates rejected edits',async()=>{
  const measured=installationSurvey(),variants=installationVariants();
  const request={measured,variants,shopProfile:installationStock},before=structuredClone(request);
  const report=await compare(request);
  assert.equal(report.ok,false);
  assert.deepEqual(request,before);
  assert.deepEqual(report,await compare(request));
  for (const k of ['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified'])
    assert.equal(report[k],false);
  assert.doesNotMatch(JSON.stringify(report),/price|cost|currency|draftHandle|projectId|sha256/i);
  const [first,more,sections,blocked]=report.variants;
  assert.equal(first.ok,true);
  assert.equal(first.metrics.partCount,49);
  assert.equal(first.metrics.storage.litres,1203.042);
  assert.equal(more.metrics.shelfCount,first.metrics.shelfCount+2);
  assert.ok(more.metrics.storage.litres<first.metrics.storage.litres);
  assert.equal(sections.metrics.partCount,53);
  assert.equal(blocked.ok,false);
  assert.ok(blocked.issues.some(i=>i.code==='SCRIBE_NO_WIDTH'));
  assert.deepEqual(report.variants,(await compare({...request,variants:[...variants].reverse()})).variants.reverse());
  let prior;
  for (const paperFormat of ['A3','A4']) {
    const result=await draw({paperFormat,measured,shopProfile:installationStock});
    assert.equal(result.ok,true);
    assert.equal(result.verification.labelOverlaps,0);
    assert.equal(result.verification.outOfBounds,0);
    const w=result.workshop;
    if (prior) assert.deepEqual(w,prior);
    prior=w;
    assert.deepEqual(first.metrics.cutting,w.total);
    assert.deepEqual(first.metrics.boards,w.boards);
    assert.deepEqual(first.metrics.hardware,w.hardware);
    assert.deepEqual(first.metrics.sheets,w.sheets);
    assert.deepEqual(first.metrics.edges,w.edges);
    assert.equal(w.roomEnvelope.clearances[0].availableMm,20);
    assert.equal(w.roomEnvelope.scribes[0].points.length,3);
    assert.equal(w.deliveryAndErection.parts.length,49);
    assert.deepEqual(first.warnings,[{code:'ASSEMBLE_UPRIGHT_REQUIRED',id:'tower/full'}]);
  }
  measured.runs[2].levels[2].cabinet.liftOffClearanceMm=20.001;
  const conflict=await draw({measured,shopProfile:installationStock});
  assert.equal(conflict.ok,false);
  assert.equal(conflict.workshop,undefined);
  assert.ok(conflict.verdict.issues.some(i=>i.code==='LIFT_OFF_CLEARANCE'));
});

test('a changed site, bad operation and missing stock cannot win by losing a module or sheet',async()=>{
  const measured=installationSurvey();
  const variants=[{id:'original',operations:[]},
    {id:'wrong',operations:[{op:'resize',moduleId:'tower/full',width:760}]},
    {id:'invalid',operations:[{op:'addShelf',moduleId:'absent'}]},
    {id:'also invalid',operations:[{op:'replaceSurvey',roomEnvelope:{}}]},
    {id:'valid',operations:[{op:'removeShelf',moduleId:'tower/full'}]}];
  const r=await compare({measured,variants});
  assert.deepEqual(r.variants.map(v=>v.status),['complete','different-site','invalid','invalid','complete']);
  assert.equal(r.variants[0].metrics.cutting,null);
  assert.ok(r.variants[0].missing.includes('CUTTING_INPUTS_REQUIRED'));
  assert.ok(r.variants.slice(1,4).every(v=>v.metrics===null));
  const kitchen=modernKitchen();
  const compact=await compare({measured:kitchen,variants:[variants[0],
    {id:'no return',operations:[{op:'setCornerFiller',wing:'B',widthMm:70}]}]});
  assert.deepEqual(compact.variants[0].metrics.storage.excluded,['sink/base']);
  assert.equal(compact.variants[1].status,'different-site');
  const cabinet={depthMm:550,panelThicknessMm:16,shelfCount:0};
  const fixed={source:'two runs',width:1200,height:800,depth:550,runs:['a','c'].map(id=>
    ({id,width:600,levels:[{id:'b',height:800,cabinet:{...cabinet}}]}))};
  fixed.runs[0].levels[0].cabinet.niche={widthMm:600,depthMm:550,leftGapMm:10,rightGapMm:10};
  const shifted=await compare({measured:fixed,variants:[variants[0],{id:'erase',operations:[
    {op:'setNiche',moduleId:'a/b',niche:null},{op:'resize',moduleId:'a/b',width:700},
    {op:'resize',moduleId:'c/b',width:500}]}]});
  assert.equal(shifted.variants[1].status,'different-site');
});

test('variant metrics follow physical layers, total stock area and independent shelf edits',async()=>{
  await propertyAsync('compare-shelf-volume',10,async({int,pick})=>{
    const width=int(450,750),height=int(800,1100),depth=int(320,560),shelfCount=int(0,3);
    const cabinet={depthMm:depth,panelThicknessMm:16,shelfCount};
    const measured={source:'synthetic',width,height,depth,runs:[{id:'r',width,levels:[{id:'b',height,cabinet}]}]};
    const variants=[{id:'a',operations:[]},{id:'b',operations:[{op:'addShelf',moduleId:'r/b'}]}];
    const result=await compare({measured,variants,frontFacing:pick(['+Z','-Z']),shopProfile:installationStock,
      frontEdgeBand:null,veneer:{frontMm:0.2,backMm:0.3,material:'Oak'}});
    for (const [i,row] of result.variants.entries()) {
      const m=row.metrics, n=shelfCount+i;
      assert.equal(row.ok,true);
      assert.equal(m.storage.litres,Math.round((width-32)*(height-32-16*n)*depth/1000)/1000);
      const area=(2*height+(2+n)*(width-32))*depth;
      assert.equal(m.blankAreaM2,area/1e6);
      assert.deepEqual(m.finish.map(f=>[f.face,f.thicknessMm,f.count,f.grossAreaM2]),
        [['Z+',0.2,4+n,area/1e6],['Z−',0.3,4+n,area/1e6]]);
      assert.equal(m.cutting.utilizationPct,Math.round(area*10000/(2800*2070*m.cutting.sheetCount))/100);
    }
  });
});
