import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planMeasured} from '../scripts/measured-design.mjs';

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
