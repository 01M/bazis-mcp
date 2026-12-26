import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { buildMeasuredDrawingPack as build } from '../scripts/measured-drawings-model.mjs';
import { verifyMeasuredDrawingPack as verify } from '../scripts/measured-drawings-verify.mjs';

function example(count=1,length=612.345) {
  const panels=Array.from({length:count},(_,i)=>{
    const panelId='shelf-'+(i+1),y=20+i*48;
    return {panelId,name:panelId,identity:'a/base/'+panelId,designation:'MD.01.'+panelId,
      material:'МДФ\rЛ-1',coreThicknessMm:16,finishedThicknessMm:16,textureOrientation:1,
      faceSizeMm:[length,350,16],panelOriginMm:[0,y,350],
      localX:[1,0,0],localY:[0,0,-1],localZ:[0,1,0],
      worldMinMm:[0,y,0],worldMaxMm:[length,y+16,350]};
  });
  return {projectId:'О-12',frontFacing:'+Z',projectBoundsMm:{width:length,height:800,depth:350},
    assemblies:[{id:'a/base',blockName:'Measured a/base',panels,blockOriginMm:[0,0,0],spec:{
      widthMm:length,heightMm:800,depthMm:350,panelThicknessMm:16}}]};
}

function exercise(recipe,options) {
  const pack=build(recipe,options);
  assert.deepEqual(verify(recipe,pack,options).issues,[]);
  function reject(code,mutate){
    const bad=structuredClone(pack);
    mutate(bad);
    const {issues}=verify(recipe,bad,options);
    assert.ok(issues.some(i=>i.code===code),JSON.stringify({code,issues}));
  }
  return {pack,reject};
}
const table=(p,id)=>p.sheets.flatMap(s=>s.tables).find(t=>t.id===id);

test('workshop references and operation flags follow physical bores on every printed schedule',()=>{
  function check(n,paperFormat) {
    const recipe=example();
    const p=recipe.assemblies[0].panels[0];
    p.bands=[{edge:'left',thicknessMm:1,widthMm:16,lengthMm:350,material:'ПВХ',clipPanel:true}];
    p.grooves=[{axis:0,sign:'rawGroove',startMm:10,endMm:560,centerMm:25,widthMm:4,depthMm:8,
      highFace:true,stopped:true}];
    recipe.fittings=[
      {kind:'runner',catalogId:'movento400',requiredMemberPatterns:['760H4000S',{pattern:'T51.7601',count:2}],
        bores:Array.from({length:n},(_,i)=>({panelId:p.identity,at:[80+i*45,20,150],
          axis:[0,1,0],d:5,t:8,drillMode:2}))},
      {kind:'hinge',catalogId:'sprung',requiredMemberPatterns:['71B3550'],bores:[]}
    ];
    const {pack,reject}=exercise(recipe,{paperFormat});
    const text=JSON.stringify(pack.sheets.map(s=>[s.title,s.subtitle,s.labels.map(l=>l.text),s.tables.map(t=>t.rows)]));
    assert.doesNotMatch(text,/movento400|sprung|a\/base|shelf-1|rawGroove/);
    assert.deepEqual(table(pack,'ov-legend').rows.slice(-2),[
      ['Направляющие','760H4000S + T51.7601 ×2   ·   1 шт.'],['Петля','71B3550   ·   1 шт.']]);
    const op=n+' отв., Паз';
    assert.equal(table(pack,'spec-panels-1').rows[0][6],op);
    assert.equal(table(pack,'panel-1-info').rows.at(-1)[1],op);
    assert.equal(table(pack,'mod-a/base-panels').rows[0][4],op);
    assert.equal(pack.workshop.panels[0].mark,'М01.01');
    assert.equal(pack.workshop.panels[0].designation,p.designation);
    assert.equal(pack.workshop.panels[0].identity,p.identity);
    const stamps=pack.sheets.flatMap(s=>s.labels.filter(l=>l.kind==='stamp'));
    assert.ok(stamps.every(l=>l.fontMm>=2));
    assert.ok(stamps.some(l=>l.text==='Поз. 1'));
    assert.deepEqual(pack.workshop.memberPatterns[1],{pattern:'T51.7601',qty:2});
    assert.equal(pack.workshop.banding[0].edge,'W1');
    assert.deepEqual(pack.workshop.panels[0].blankMm,[611.345,350]);
    reject('SPEC_PANEL',b=>{table(b,'spec-panels-1').rows[0][6]='Паз';});
    reject('CARD_OPERATIONS',b=>{table(b,'panel-1-info').rows.at(-1)[1]='—';});
    reject('MODULE_OPERATIONS',b=>{table(b,'mod-a/base-panels').rows[0][4]='—';});
    reject('OVERVIEW_HARDWARE',b=>{table(b,'ov-legend').rows.at(-1)[0]='1 шт.';});
    reject('OVERVIEW_MODULE_SIZE',b=>{table(b,'ov-modules').rows[0][0]='a/base';});
    reject('BOM_OPERATIONS',b=>{b.bom.panels[0].machiningNote='—';});
    reject('WORKSHOP_EXPORT',b=>{b.workshop.panels[0].identity='other';});
    reject('WORKSHOP_EXPORT',b=>{b.workshop.memberPatterns[1].qty=1;});
    reject('WORKSHOP_EXPORT',b=>{b.workshop.banding[0].edge='W2';});
  }
  check(2,'A4');
  property('shop-floor captions',7,({int,pick})=>check(int(1,9),pick(['A3','A4'])));
});

test('gross face layers and sheet utilization reconcile all copies and round only the final sum',()=>{
  function check(n,length,paperFormat) {
    const recipe=example(n,length);
    const layers=[{side:0,thicknessMm:0.6,material:'Шпон\rШ-1',textureOrientation:1},
      {side:1,thicknessMm:0.2,material:'Эмаль\rЭ-2',textureOrientation:2},
      {side:0,thicknessMm:0.2,material:'Эмаль\rЭ-2',textureOrientation:2}];
    for(const p of recipe.assemblies[0].panels) {
      p.plastics=layers;
      p.coreThicknessMm=15;
      p.panelOriginMm[1]+=0.2;
    }
    const options={paperFormat,shopProfile:{sheetSizeMm:[1500,800],kerfMm:4,trimMm:10}};
    const {pack,reject}=exercise(recipe,options);
    const {finish,total,sheets}=pack.workshop;
    const card=pack.sheets.find(s=>s.kind==='panel');
    assert.ok(card.labels.filter(l=>l.kind==='stamp').every(l=>l.fontMm>=2));
    const area=length*350*n;
    assert.deepEqual(finish.map(r=>[r.face,r.order,r.marks.length,r.grossAreaM2]),
      [['Z+',1],['Z−',1],['Z+',2]].map(a=>[...a,n,Math.round(area*1000)/1e9]));
    assert.equal(pack.bom.materials[0].cutAreaM2,Math.round(area/1e3)/1e3);
    assert.equal(pack.bom.totals.totalBoardAreaM2,Math.round(area/1e3)/1e3);
    assert.equal(total.sheetCount,Math.ceil(n/4));
    assert.equal(sheets[0].partCount,4);
    assert.equal(total.utilizationPct,Math.round(area*10000/(1200000*Math.ceil(n/4)))/100);
    assert.equal(table(pack,'work-finish-1').rows.length,3*Math.ceil(n/6));
    assert.equal(table(pack,'work-stock-1').rows.at(-1)[0],'Итого');
    reject('WORKSHOP_TABLE',b=>{table(b,'work-finish-1').rows.at(-1)[1]='Z−';});
    reject('WORKSHOP_TABLE',b=>{table(b,'work-stock-1').rows[0][6]='100';});
    reject('WORKSHOP_EXPORT',b=>{b.workshop.total.utilizationPct++;});
    reject('WORKSHOP_EXPORT',b=>{b.workshop.finish[0].marks.pop();});
    reject('WORKSHOP_EXPORT',b=>{b.workshop.productionApproved=true;});
  }
  check(7,612.345,'A4');
  property('finish stock copies',9,({int,pick})=>check(int(5,11),int(510000,710000)/1000,pick(['A4','A3'])));
});

test('missing stock stays distinct from zero and long coating lists paginate without merging articles',()=>{
  const recipe=example(10);
  for(const [i,p] of recipe.assemblies[0].panels.entries()) {
    p.coreThicknessMm=15.4;
    p.plastics=Array.from({length:3},(_,j)=>({side:0,thicknessMm:0.2,textureOrientation:0,
      material:'Эмаль\rЭ-'+i+'-'+j}));
  }
  const {pack,reject}=exercise(recipe,{paperFormat:'A4',includePanelSheets:false});
  assert.equal(pack.workshop.total,null);
  assert.deepEqual(pack.workshop.sheets,[]);
  assert.equal(pack.workshop.finish.length,30);
  assert.ok(table(pack,'work-finish-2').rows.length);
  reject('WORKSHOP_TABLE',b=>{table(b,'work-finish-2').rows.at(-1)[0]='Эмаль';});
  recipe.assemblies[0].panels[0].plastics[0].side=2;
  assert.throws(()=>build(recipe),/face layer/);
});
