import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {workshopLayout} from '../scripts/hardware-layout.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';
import {renderDrawingSheetSvg as svg,renderDrawingSheetDxf as dxf} from '../scripts/measured-drawings-render.mjs';

// Source-only observations isolate printed datums from the hardware builder.
// The installed PDF test goes through planning, real row generation and ink.
const opts={layout:'compact-rd'};
function example(frontFacing,revealDepthMm,margin) {
  const doors={mode:'overlay-double',gapMm:3,thicknessMm:18,centerGapMm:3,perimeterGapMm:1};
  const transfer=makeAssemblyTransfer({id:'m',originMm:[12,7,21],heightMm:1040,depthMm:280,
    doors,clearHeights:[431,561]});
  const plan={source:'Проверка',width:624,height:1054,depth:301,transfer:[transfer]};
  if(revealDepthMm) {
    const leftMm=rounded(11.2-margin);
    plan.roomEnvelope={commonDatum:true,toleranceMm:1,scribeReserveMm:1,
      leftAngleDeg:90,rightAngleDeg:90,revealDepthMm,
      sections:[0,500,1100].map(yMm=>({leftMm,widthMm:rounded(613-leftMm),yMm})),
      levels:[0,624].map(xMm=>({xMm,zMm:0,floorYMm:0,ceilingYMm:1100})),zones:[]};
    plan.kinematics={doorMaxAngleDeg:86,hingeKinematics:['left','right'].map((side,i)=>({
      identity:'m/door-'+side,table:'clip-110',tbMm:4,edgeRadiusMm:1+i
    }))};
  }
  return compileMeasuredDraftRecipe(plan,{frontFacing}).recipe;
}

function exercise(recipe) {
  const pack=buildMeasuredDrawingPack(recipe,opts);
  assert.deepEqual(pack.sheets.map(s=>s.kind),['title','spec','rd-assembly','rd-body']);
  assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack,opts).issues,[]);
  function reject(code,page,edit) {
    const copy=structuredClone(pack);
    edit(copy.sheets[page-1]);
    const {issues}=verifyMeasuredDrawingPack(recipe,copy,opts);
    assert.ok(issues.some(i=>i.code===code),JSON.stringify({code,issues}));
  }
  return {pack,reject};
}

const table=(s,key)=>s.tables.find(t=>t.id==='rd-'+key+'-1');
const marks=(s,key)=>s.primitives.lines.filter(l=>l.view===key);
const rounded=n=>Math.round(n*1000)/1000;

test('compact levels use the body datum on both supports and keep reserves out of purchases',()=>{
  function check(front,pitchMm,below,above,z) {
    const recipe=example(front);
    const shelf={identity:'m/shelf-1',frontInsetMm:37,rearInsetMm:z,article:'2574 50'};
    recipe.workshopHardware={shelves:[shelf]};
    const layout=()=>workshopLayout(recipe,{},{issues:[],unverified:[]});
    recipe.craft={layout:layout()};
    const before=buildMeasuredDrawingPack(recipe,opts).bom;
    const yMm=460,levelsMm=Array.from({length:below+above+1},(_,i)=>yMm+(i-below)*pitchMm);
    shelf.reserve={pitchMm,below,above};
    recipe.craft={layout:layout()};
    recipe.verdict.issues.push({code:'MACHINING_WEB_BELOW_MIN',id:'m/side-left',
      atMm:[28,levelsMm[0],z],webMm:1.75,minWebMm:3});
    const {pack,reject}=exercise(recipe);
    const [cover,,,body]=pack.sheets;
    assert.deepEqual(pack.bom.panels,before.panels);
    assert.deepEqual(pack.bom.hardware,before.hardware);
    assert.ok(svg(cover).includes('Расчётных отверстий вне карт    '+(levelsMm.length*4+4)+'    ·    Нужна калибровка'));
    const printed=table(body,'reserve').rows;
    const sign=below && above?'±':below?'−':'+';
    const heights=levelsMm.map(y=>y-7).join(' / ');
    assert.deepEqual(printed,[['5','1 / 2','453',sign+pitchMm,heights,z+' / 243']]);
    assert.deepEqual(table(body,'conflicts').rows,[['1','Тонкая перемычка',
      '16 / '+(levelsMm[0]-7)+' / '+(front==='+Z'?z:301-z),'1,75 / 3']]);
    const axes=marks(body,'shelf-level'),scale=body.scaleRatio;
    assert.equal(axes.length,2*levelsMm.length);
    assert.equal(marks(body,'conflict').length,2);
    const xml=svg(body),cad=dxf(body,{ascii:true});
    assert.ok(xml.includes(heights) && xml.includes(sign+pitchMm) && xml.includes('Дополнительных полок'));
    assert.ok(cad.includes(heights) && cad.includes('1,75 / 3'));
    assert.ok(xml.includes(z+' / 243') && cad.includes(z+' / 243'));
    for(const [i,l] of axes.entries()) {
      const y=levelsMm[i%levelsMm.length],right=i>=levelsMm.length;
      assert.equal(l.x1,body.sourceCoverage.x+(right?584:16)*scale);
      assert.equal(l.y1,body.sourceCoverage.bot-(y-7)*scale);
      assert.ok(xml.includes('<line x1="'+l.x1+'" y1="'+l.y1+'" x2="'+l.x2+'" y2="'+l.y2+'" stroke="#00665b"'));
      const pattern=['LINE',8,'BORE_FACE',...(y===yMm?[]:[6,'DASHED']),10,rounded(l.x1),20,rounded(297-l.y1),
        30,0,11,rounded(l.x2),21,rounded(297-l.y2),31,0].join('\n');
      assert.ok(cad.includes(pattern));
    }
    reject('RD_BORE_SCOPE',1,s=>{s.labels.find(l=>l.kind==='planned-bores').text='0';});
    reject('RD_RESERVE',4,s=>{marks(s,'shelf-level').pop().y1++;});
    reject('RD_RESERVE',4,s=>{marks(s,'shelf-level')[below].style='dashed';});
    reject('RD_RESERVE',4,s=>{marks(s,'shelf-level')[0].carrier='m/side-right';});
    reject('RD_RESERVE',4,s=>{s.labels.find(l=>l.kind==='reserve').text='Новые полки';});
    reject('RD_DATA',4,s=>{table(s,'reserve').rows[0][3]='±25';});
    reject('RD_DATA',4,s=>{table(s,'reserve').rows[0][5]='37 / 243';});
    reject('RD_TABLE',4,s=>{table(s,'reserve').title='От уровня пола';});
    reject('RD_CONFLICT',4,s=>{marks(s,'conflict')[0].x1++;});
    reject('RD_CONFLICT',4,s=>{s.labels.find(l=>l.kind==='conflict').layer='TEXT';});
    reject('RD_DATA',4,s=>{table(s,'conflicts').rows[0][2]='0';});
    const bad=structuredClone(recipe);
    bad.craft.layout.sites.find(f=>f.kind==='reserve').bores[0].at[2]++;
    assert.ok(verifyMeasuredDrawingPack(bad,pack,opts).issues.some(i=>i.code==='RD_PIN_DEPTH'));
  }
  check('+Z',32,1,1,67);
  check('-Z',30,2,2,90);
  property('compact shelf levels',5,({int,pick})=>{
    const count=int(2,4),below=int(0,count);
    check(pick(['+Z','-Z']),pick([30,32]),below,count-below,int(51,168));
  });
});

test('compact assembly prints finite reveal depths and reconciles actual, required and residual F',()=>{
  function check(front,returnDepth,margin) {
    const recipe=example(front,{left:returnDepth,top:370,bottom:275},margin);
    const {pack,reject}=exercise(recipe);
    const s=pack.sheets[2],xml=svg(s),cad=dxf(s);
    const expected=[returnDepth+' / — / 370 / 275','Поз. 6    '+String(rounded(0.8+margin)).replace('.',',')+
      ' / 0,8 / '+String(margin).replace('.',',')+(margin<0?'    Дефицит':''),'Поз. 7    1 / — / —'];
    for(const value of expected) assert.ok(xml.includes(value) && cad.includes(value),value);
    const bars=s=>s.primitives.rects.filter(r=>r.view==='reveal');
    assert.deepEqual(bars(s).map(r=>r.side),['left','top','bottom']);
    const scale=Number(s.labels.find(l=>l.kind==='reveal').text.split(':')[1]);
    assert.ok(Math.abs(bars(s)[0].h*scale-returnDepth)<1e-6);
    reject('RD_REVEAL',3,s=>{bars(s)[0].h++;});
    reject('RD_REVEAL',3,s=>{marks(s,'reveal')[1].y1++;});
    reject('RD_REVEAL',3,s=>{s.labels.find(l=>l.kind==='reveal').text='1:1';});
    reject('RD_CLEARANCE',3,s=>{s.labels.find(l=>l.text.includes('Поз. 6')).text='F';});
    reject('RD_CLEARANCE',3,s=>{s.labels.find(l=>l.text.includes('Поз. 7')).text='Поз. 7    1 / 0 / 1';});
  }
  check('+Z',295,-0.1);
  check('-Z',599,0.2);
  property('compact reveal limits',4,({int,pick})=>check(pick(['+Z','-Z']),int(290,999),int(-5,9)/10));
});
