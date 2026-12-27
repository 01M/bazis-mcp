import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {assertInstallationCells} from '../fixtures/installation-cells.mjs';
import {golaSurvey} from '../fixtures/kitchen-gola.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {buildMeasuredDrawingPack as build} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack as verify} from '../scripts/measured-drawings-verify.mjs';
import {renderDrawingSheetSvg,renderDrawingSheetDxf} from '../scripts/measured-drawings-render.mjs';

// A hand-measured tall cabinet with 50 mm of scribe stock. The rail over
// the cabinet restricts removal even though the ceiling itself clears it.
function survey(angle=88.5,ceiling=2441,H=2400,D=560) {
  const placements=[];
  function panel(panelId,x,y,w,h,d,type) {
    const side=type==='side',flat=type==='flat';
    placements.push({panelId,faceSizeMm:side?[d,h,w]:flat?[w,d,h]:[w,h,d],
      ownerOriginMm:[x+(side?w:0),y,flat?d:0],
      localX:side?[0,0,1]:[1,0,0],localY:flat?[0,0,-1]:[0,1,0],
      localZ:side?[-1,0,0]:flat?[0,1,0]:[0,0,1],
      worldMinMm:[x+50,y,0],worldMaxMm:[x+50+w,y+h,d],frontPlaneZ:0});
  }
  panel('side-left',0,0,16,H,D,'side');
  panel('side-right',584,0,16,H,D,'side');
  panel('bottom',16,0,568,16,D,'flat');
  panel('top',16,H-16,568,16,D,'flat');
  panel('filler-left',-50,0,50,H,16);
  const spec={widthMm:600,heightMm:H,depthMm:D,panelThicknessMm:16,
    shelfCount:0,fillers:[{side:'left',widthMm:50}]};
  return {source:'Synthetic installation',width:650,height:H,depth:D,
    transfer:[{id:'run/tall',spec,layout:{blockOriginMm:[50,0,0],placements},shadowGap:12,liftOffClearanceMm:25}],
    roomEnvelope:{commonDatum:true,toleranceMm:1,leftAngleDeg:angle,rightAngleDeg:90,scribeReserveMm:2,
      levels:[{xMm:0,zMm:0,floorYMm:-1,ceilingYMm:2501},{xMm:650,zMm:0,floorYMm:-5,ceilingYMm:ceiling}],
      sections:[{yMm:0,leftMm:8,widthMm:645},{yMm:1200,leftMm:8,widthMm:645},{yMm:2425,leftMm:5,widthMm:648}],
      zones:[{id:'tap',kind:'service',minMm:[700,100,50],maxMm:[800,300,300]},
        {id:'feed',kind:'socket',minMm:[710,502,0],maxMm:[760,542,4],plugAxis:'+Z',plugProjectionMm:42},
        {id:'cap',kind:'rail',minMm:[50,2430,120],maxMm:[650,2440,150]}]},
    deliveryAndErection:{minCeilingMm:2500,clearanceMm:5,doors:[{widthMm:900,heightMm:2100}],
      elevator:{widthMm:1250,depthMm:2600,heightMm:2400,door:{widthMm:850,heightMm:2100}},
      turns:[{entryWidthMm:950,exitWidthMm:920,widthMm:2700,depthMm:2650,heightMm:2500}]}};
}

const pages=p=>p.sheets.filter(s=>s.kind==='installation');
const tables=(p,id)=>pages(p).flatMap(s=>s.tables).filter(t=>t.id.startsWith('site-'+id+'-'));
const rows=(p,id)=>tables(p,id).flatMap(t=>t.rows);

function checkVectors(sheet) {
  const svg=renderDrawingSheetSvg(sheet);
  const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  const labels=[...svg.matchAll(/<text x="([^"]+)" y="([^"]+)"[^>]*>([^<]*)<\/text>/g)];
  assertInstallationCells(sheet,labels.map(([,x,y,text])=>({x:Number(x),y:Number(y),
    text:text.replace(/&(\w+);/g,(_,key)=>entities[key])})),'SVG');
  const dxf=renderDrawingSheetDxf(sheet,{ascii:true});
  const pairs=dxf.trimEnd().split(/\r?\n/),fragments=[];
  let entity={};
  for(let i=0;i<pairs.length;i+=2) {
    if(pairs[i]==='0') {
      if(entity[0]==='TEXT' && entity[8]==='TABLE') {
        assert.equal(entity[72],'5');
        assert.equal(entity[20],entity[21]);
        fragments.push({x:Number(entity[10]),end:Number(entity[11]),y:sheet.paperMm[1]-Number(entity[20]),
          text:entity[1].replace(/\\U\+([\dA-F]{4})/g,(_,code)=>String.fromCharCode(parseInt(code,16)))});
      }
      entity={};
    }
    entity[pairs[i]]=pairs[i+1];
  }
  assertInstallationCells(sheet,fragments,'DXF');
}

function review(input,paperFormat='A4',frontFacing='+Z') {
  const {recipe}=compileMeasuredDraftRecipe(input,{frontFacing});
  const pack=build(recipe,{paperFormat});
  assert.deepEqual(verify(recipe,pack).issues,[]);
  function reject(code,change) {
    const copy=structuredClone(pack),source=structuredClone(recipe);
    change(copy,source);
    assert.ok(verify(source,copy).issues.some(i=>i.code===code),code);
  }
  return {recipe,pack,reject};
}

test('installation maps preserve the two scribe faces, protected zones and erection instructions',()=>{
  const {recipe,pack,reject}=review(survey());
  assert.equal(recipe.verdict.ok,true);
  assert.equal(pack.workshop.deliveryAndErection.verdict,'assemble-upright-required');
  assert.deepEqual(pack.workshop.roomEnvelope,recipe.roomEnvelope);
  assert.notEqual(pack.workshop.roomEnvelope.scribes,recipe.roomEnvelope.scribes);
  assert.deepEqual(rows(pack,'survey'),[['1','0','4','2440','60','560','88,5 / 90','-14,664 / 0']]);
  assert.deepEqual(rows(pack,'zones')[1],['feed','Розетка','709 / 761','501 / 543','-1 / 47','+Z 42']);
  assert.deepEqual(rows(pack,'clearance'),[['М01','Зона cap','29','12','25']]);
  assert.deepEqual(rows(pack,'scribe')[1],['М01.05','Левая','1200','50','560 / 544','27,336 / 27,755','22,664 / 22,245']);
  assert.deepEqual(rows(pack,'lift'),[['М01','600×2400×560','600×560×2400','2464,468 нет','2473,864 нет','Сборка стоя']]);
  const page=pages(pack).find(s=>s.sourceCoverage.group==='delivery');
  assert.match(renderDrawingSheetSvg(page),/Сборка стоя/);
  assert.match(renderDrawingSheetDxf(page),/Сборка стоя/);
  assert.ok(pack.sheets[0].tables.find(t=>t.id==='album-index').rows.some(row=>row[0]==='Монтаж и пронос'));
  reject('WORKSHOP_EXPORT',p=>p.workshop.roomEnvelope.scribes[0].points[1].keepMm++);
  reject('WORKSHOP_EXPORT',p=>delete p.workshop.deliveryAndErection);
  reject('INSTALLATION_SOURCE',(p,r)=>{p.workshop.roomEnvelope.leftDriftMm=r.roomEnvelope.leftDriftMm=0;});
  reject('INSTALLATION_SOURCE',(p,r)=>{delete r.roomEnvelope;delete r.deliveryAndErection;});
  reject('INSTALLATION_PAGES',p=>{p.sheets=p.sheets.filter(s=>s.kind!=='installation');});
  reject('INSTALLATION_NOTES',p=>{pages(p).at(-1).labels.find(l=>l.kind==='site-note').text='Поднять';});
  reject('INSTALLATION_HEADER',p=>{tables(p,'scribe')[0].headers[6]='Оставить';});
  reject('INSTALLATION_LAYOUT',p=>{tables(p,'walls')[0].fontMm=1;});
  reject('INSTALLATION_ROWS',p=>{for(const row of rows(p,'zones')) row[4]=row[2];});
  reject('INSTALLATION_ROWS',p=>{rows(p,'lift')[0][5]='Можно поднять';});
  for(const id of ['survey','walls','zones','clearance','scribe','route','lift'])
    reject('INSTALLATION_ROWS',p=>{rows(p,id)[0][0]='—';});
  reject('INSTALLATION_EXTRA',p=>pages(p).at(-1).tables.push({...tables(p,'lift')[0],id:'site-extra'}));
});

test('installation labels exclude foreign instructions and preserve readable note widths',()=>{
  for(const format of ['A3','A4']) {
    const {pack,reject}=review(survey(),format);
    for(const [i,sheet] of pages(pack).entries()) {
      const notes=sheet.labels.filter(l=>l.kind==='site-note');
      const change=(p,f)=>f(pages(p)[i].labels);
      reject('INSTALLATION_NOTES',p=>change(p,labels=>{
        labels.push({...notes[0],kind:'stamp',id:'extra',x:25,y:15.5,fontMm:2.6,h:3.6,text:'Можно поднять'});
      }));
      reject('INSTALLATION_NOTES',p=>change(p,labels=>{labels.find(l=>l.kind==='site-note').w=0.001;}));
      reject('INSTALLATION_NOTES',p=>change(p,labels=>{labels.find(l=>l.kind==='status').w=0.001;}));
      property('installation note '+format+' '+i,3,({int,pick})=>{
        const {id,w}=pick(notes);
        reject('INSTALLATION_NOTES',p=>change(p,labels=>{labels.find(l=>l.id===id).w=w*int(1,50)/100;}));
      });
    }
  }
});

test('installation tables reject numeric strings and non-finite computed coordinates before rendering',()=>{
  for(const format of ['A3','A4']) {
    const {pack,reject}=review(survey(),format);
    function check(key,convert) {
      const change=t=>{t[key]=convert(t[key]);};
      reject('TABLE_GRID',p=>change(tables(p,'scribe')[0]));
      const sheet=structuredClone(pages(pack).find(s=>s.tables.some(t=>t.id==='site-scribe-1')));
      change(sheet.tables.find(t=>t.id==='site-scribe-1'));
      for(const render of [renderDrawingSheetSvg,renderDrawingSheetDxf])
        assert.throws(()=>render(sheet),/Non-finite drawing coordinate/);
    }
    const fields=['headerH','rowH','fontMm','x','y','w','h'];
    for(const key of fields) check(key,String);
    property('installation grid '+format,5,({pick})=>check(pick(fields),()=>pick([Infinity,NaN,-Infinity])));
    check('rowH',()=>Number.MAX_VALUE);
    check('rowH',()=>1e306);
  }
});

test('printed installation cells retain table row and column in SVG and ASCII DXF',()=>{
  for(const format of ['A3','A4']) {
    const {pack}=review(survey(),format);
    for(const sheet of pages(pack)) checkVectors(sheet);
  }
});

test('an exact decimal lift peak never acquires one micron when printed',()=>{
  const input=survey(90,2441,1638.424,1228.818);
  delete input.roomEnvelope;
  delete input.transfer[0].shadowGap;
  delete input.transfer[0].liftOffClearanceMm;
  const d=input.deliveryAndErection;
  d.minCeilingMm=2053.03;
  assert.equal(rows(review(input).pack,'lift')[0][3],'2048,03 да');
  d.minCeilingMm=2053.029;
  assert.equal(rows(review(input).pack,'lift')[0][3],'2048,03 нет');
  property('exact 3-4-5 label',5,({int,pick})=>{
    const x=int(409600,430000),allow=pick([true,false]);
    const plan=survey(90,2441,x*4/1000,x*3/1000);
    plan.deliveryAndErection.minCeilingMm=(5*x+5000-(allow?0:1))/1000;
    const text=String(x*5/1000).replace('.',',')+(allow?' да':' нет');
    assert.equal(rows(review(plan).pack,'lift')[0][3],text);
  });
});

test('blocked parts, failed scribe and opening into a service zone cannot lose the stop rows',()=>{
  const input=survey(91);
  input.deliveryAndErection.elevator.depthMm=1850;
  input.roomEnvelope.zones[2].minMm[1]=2420;
  const {recipe,pack,reject}=review(input,'A3');
  assert.equal(recipe.verdict.status,'blocked');
  assert.equal(rows(pack,'lift')[0].at(-1),'Разделить или перепланировать');
  assert.deepEqual(rows(pack,'stop'),[['М01.05','Не хватает ширины добора','—'],['М01','Зазор съёма','—']]);
  assert.ok(rows(pack,'blocked').some(row=>row[0]==='М01.01' && row[2]==='Кабина'));
  reject('INSTALLATION_ROWS',p=>tables(p,'stop')[0].rows.pop());
  reject('INSTALLATION_ROWS',p=>tables(p,'blocked')[0].rows.shift());
  const drawer=golaSurvey();
  drawer.roomEnvelope=survey(90).roomEnvelope;
  for(const s of drawer.roomEnvelope.sections) s.leftMm=-1;
  drawer.roomEnvelope.zones=[{id:'valve',kind:'service',minMm:[50,100,550],maxMm:[80,120,560]}];
  const motion=review(drawer);
  assert.equal(motion.recipe.roomEnvelope.ok,true);
  assert.equal(motion.recipe.verdict.ok,false);
  assert.deepEqual(rows(motion.pack,'stop'),[
    ['М01.11','Выдвижение ящика','valve'],['М01.09','Выдвижение ящика','valve']]);
  assert.equal(motion.pack.workshop.deliveryAndErection,undefined);
  assert.match(pages(motion.pack)[0].labels.find(l=>l.kind==='site-note').text,/СТОП/);
  motion.reject('INSTALLATION_ROWS',p=>tables(p,'stop')[0].rows.pop());
  const door={source:'Swing into service',width:650,height:800,depth:378,
    transfer:[makeAssemblyTransfer({id:'a/b',originMm:[25,0,18],doors:'overlay-double16'})],
    roomEnvelope:survey(90).roomEnvelope};
  door.roomEnvelope.zones=[{id:'valve',kind:'service',minMm:[110,200,490],maxMm:[160,300,540]}];
  const walls=rows(review(door).pack,'stop');
  assert.ok(walls.some(row=>row[0]==='М01.05' && row[2]==='Левая стена'));
  assert.ok(walls.some(row=>row[0]==='М01.06' && row[2]==='Правая стена'));
  const swing=review({...door,kinematics:{doorMaxAngleDeg:90}});
  assert.deepEqual(rows(swing.pack,'stop'),[['М01.05','Открывание фасада','valve']]);
  swing.reject('INSTALLATION_ROWS',p=>tables(p,'stop')[0].rows.pop());
  for(const sheet of pages(swing.pack)) checkVectors(sheet);
});

test('property: wall and route continuations preserve every measurement and decision across formats',()=>{
  property('installation pagination',8,({int,pick})=>{
    const angle=int(88000,90000)/1000,ceiling=int(2440,2490);
    const input=survey(angle,ceiling),r=input.roomEnvelope,d=input.deliveryAndErection;
    const extra=int(32,59);
    for(let i=0;i<extra;i++) {
      const x=800+i*80;
      r.zones.push({id:'pipe'+i,kind:'pipe',minMm:[x,0,0],maxMm:[x+25,2450,50]});
      d.doors.push({widthMm:int(800,1000),heightMm:int(2000,2300)});
    }
    const facing=pick(['-Z','+Z']);
    const a=review(input,'A3',facing),b=review(input,'A4',facing);
    assert.deepEqual(a.pack.workshop,b.pack.workshop);
    for(const p of [a.pack,b.pack]) {
      for(const sheet of pages(p)) checkVectors(sheet);
      assert.ok(tables(p,'zones').length>=2);
      assert.equal(rows(p,'zones').length,r.zones.length);
      assert.equal(rows(p,'route').length,d.doors.length+4);
      const keep=42-560*Math.tan((90-angle)*Math.PI/180);
      assert.ok(Math.abs(Number(rows(p,'scribe')[1][5].split(' / ')[0].replace(',','.'))-keep)<=.0005);
      assert.equal(rows(p,'lift')[0].at(-1),ceiling-6>=Math.hypot(2400,560)?'Можно поднять':'Сборка стоя');
    }
    b.reject('INSTALLATION_ROWS',p=>{tables(p,'route').at(-1).rows.at(-1)[2]='2500';});
    a.reject('INSTALLATION_HEADER',p=>{tables(p,'zones')[1].id='site-zones-1';});
  });
});
