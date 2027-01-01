import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {compileMeasuredDraftRecipe as compile} from '../scripts/measured-draft-plan.mjs';
import {buildMeasuredDrawingPack as build} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack as verify} from '../scripts/measured-drawings-verify.mjs';
import {renderDrawingSheetSvg as svg} from '../scripts/measured-drawings-render.mjs';

const options={layout:'compact-rd',titleBlock:{revision:'B2'}};
function cabinet(width=740,frontFacing='+Z',withSite=false) {
  const doors={mode:'overlay-double',thicknessMm:22,gapMm:3,centerGapMm:3,perimeterGapMm:1};
  const plan={source:'Проверка',width,height:1100,depth:315,transfer:[makeAssemblyTransfer({
    id:'m',originMm:[0,0,25],widthMm:width,heightMm:1100,depthMm:290,doors,clearHeights:[500,552]})]};
  if(withSite) plan.roomEnvelope={commonDatum:true,toleranceMm:1,leftAngleDeg:90,rightAngleDeg:90,scribeReserveMm:2,
    sections:[0,500,1300].map(yMm=>({leftMm:-10,widthMm:width+20,yMm,...(yMm===500?{interpolated:true}:{})})),
    levels:[0,width].map(xMm=>({xMm,zMm:0,floorYMm:-5,ceilingYMm:1500})),zones:[]};
  const {recipe}=compile(plan,{frontFacing});
  const leaves=recipe.assemblies[0].panels.filter(p=>p.role==='door');
  recipe.paintedEdges=leaves.map(p=>{
    p.bands=[];
    return {identity:p.identity,edges:['L','R','B','T']};
  });
  recipe.doorHardware=leaves.map((p,i)=>({identity:p.identity,hingeCount:3,
    ejector:{type:'magnet-adhesive',centerMm:[width/2+(i?32:-32),8,frontFacing==='+Z'?293:22]}}));
  recipe.accessories=[{name:'Заглушка',article:'A01',qty:6,scope:'door',assemblyId:'m'},
    {name:'Саморез',article:'A02',qty:14,scope:'body',assemblyId:'m'}];
  recipe.fittings=[{id:'d',kind:'connector',catalogId:'DRILL',meshPolicy:'drilling-only',
    requiredMemberPatterns:['TOOL'],bores:[{panelId:'m/side-left',axis:[-1,0,0],at:[16,400,120],d:5,t:8,drillMode:2}]}];
  return recipe;
}

const rows=(pack,key)=>pack.sheets.flatMap(s=>s.tables.filter(t=>t.id.startsWith('rd-'+key+'-')).flatMap(t=>t.rows));
const assembly=pack=>pack.sheets.find(s=>s.kind==='rd-assembly');
function exercise(recipe,opts=options) {
  const pack=build(recipe,opts);
  assert.deepEqual(verify(recipe,pack,opts).issues,[]);
  function reject(code,edit) {
    const bad=structuredClone(pack);
    edit(bad);
    const issues=verify(recipe,bad,opts).issues;
    assert.ok(issues.some(i=>i.code===code),JSON.stringify({code,issues}));
  }
  return {pack,reject};
}

test('compact RD reconciles paint, purchases, body positions and all projections with actual stock',()=>{
  const recipe=cabinet();
  const {pack,reject}=exercise(recipe);
  assert.deepEqual(pack.sheets.map(s=>s.kind),['title','spec','rd-assembly','rd-body']);
  assert.ok(pack.sheets.every(s=>s.paperMm.join() === '420,297'));
  assert.ok(pack.sheets[0].labels.some(l=>l.text==='Ревизия    B2'));
  assert.deepEqual(pack.workshop.paintedEdges.map(p=>p.lengthMm),[1098,1098,367.5,367.5,1098,1098,367.5,367.5]);
  assert.ok(pack.workshop.paintedEdges.every(p=>!p.deduct && p.thicknessMm===0));
  assert.equal(rows(pack,'panels').at(-1)[5],'367,5×1098');
  assert.match(svg(pack.sheets[1]),/Все 4 торца, эмаль в цвет/);
  assert.equal(pack.bom.totals.bores,1);
  assert.deepEqual(pack.workshop.memberPatterns,[]);
  assert.deepEqual(rows(pack,'hardware').map(row=>[row[1],row[3]]),[
    ['Петля','6'],['Толкатель','2'],['Заглушка','6'],['Саморез','14']]);
  assert.deepEqual(rows(pack,'local'),[['Ф4','Саморез','A02','14']]);
  assert.equal(rows(pack,'body').length,5);
  assert.equal(pack.sheets[3].sourceCoverage.count,5);
  assert.equal(assembly(pack).sourceCoverage.X,338);
  assert.ok(assembly(pack).labels.some(l=>l.text==='Шов между створками    3'));
  assert.ok(assembly(pack).labels.some(l=>l.text==='А–А    Зазор за фасадом по Z    3'));
  reject('WORKSHOP_EXPORT',p=>{p.workshop.paintedEdges[0].deduct=true;});
  reject('RD_DATA',p=>{rows(p,'hardware')[1][3]='1';});
  reject('RD_DATA',p=>{rows(p,'local')[0][1]='Петля';});
  reject('RD_DATA',p=>{rows(p,'panels').at(-1)[7]='ПВХ';});
  reject('RD_DATA',p=>{rows(p,'body').at(-1)[3]='0';});
  reject('RD_BODY',p=>{p.sheets[3].primitives.rects.find(t=>t.view==='body').x++;});
  reject('POSITION_LEADER',p=>{p.sheets[3].labels.find(l=>l.kind==='callout').text='0';});
  reject('RD_DIMENSION',p=>{p.sheets[3].dimensions.pop();});
  reject('RD_STATION',p=>{assembly(p).sourceCoverage.X=370;});
  reject('RD_EJECTOR',p=>{assembly(p).primitives.lines.find(l=>l.view==='ejector').x1++;});
  reject('RD_NICHE',p=>{assembly(p).labels.find(l=>l.text.includes('Шов между')).text='2';});
  for(const view of ['front','side','plan','vertical','horizontal'])
    reject('RD_GEOMETRY',p=>{assembly(p).primitives.rects.find(r=>r.view===view).w++;});
  reject('AXON_FACE',p=>{assembly(p).primitives.polygons[0].points[0][1]++;});
  reject('RD_COVER',p=>{p.sheets[0].labels.find(l=>l.kind==='revision').text='A1';});
  reject('PRINT_CONTROL',p=>{p.sheets[0].primitives.lines.find(l=>l.layer==='ACCENT'&&l.y1>250).x2--;});
  assert.throws(()=>build(recipe,{...options,paperFormat:'A4'}),/A3/);
  assert.throws(()=>build(recipe,{layout:'other'}),/layout/);
  recipe.paintedEdges[0].edges.push('L');
  assert.throws(()=>build(recipe,options),/Conflicting edge/);
});

test('property: compact RD continuations keep complete articles and local hardware without shrinking',()=>{
  function check(n) {
    const recipe=cabinet();
    const prefix='W'.repeat(140);
    for(let i=0;i<n;i++) recipe.accessories.push({name:'Деталь',article:prefix+i,qty:i+1,assemblyId:'m'});
    const {pack,reject}=exercise(recipe);
    assert.ok(pack.sheets.length>6);
    assert.equal(pack.sheets.filter(s=>s.kind==='rd-assembly').length,1);
    assert.ok(pack.sheets.every(s=>s.tables.every(t=>t.fontMm>=3)));
    for(const key of ['hardware','local']) {
      const printed=rows(pack,key).map(r=>r[2]).join('');
      assert.ok(printed.endsWith(prefix+(n-1)));
    }
    reject('RD_READABILITY',p=>{p.sheets[1].tables[0].fontMm=2.2;});
    reject('RD_CONTINUATION',p=>{p.sheets.at(-1).sourceCoverage.part=1;});
    reject('RD_DATA',p=>{rows(p,'local').at(-1)[2]='';});
    reject('RD_TABLE',p=>{p.sheets.at(-1).tables[0].headers[0]='';});
    reject('ALBUM_INDEX',p=>{p.sheets[0].tables[0].rows.at(-1)[1]='4';});
  }
  check(32);
  property('compact RD pagination',5,({int})=>check(int(23,50)));
});

test('property: both albums choose the ejector axis then actual leaf and shelf instead of the centre seam',()=>{
  function check(width,front) {
    const recipe=cabinet(width,front);
    for(const installed of [true,false]) {
      if(!installed) delete recipe.doorHardware;
      const {pack}=exercise(recipe);
      const x=assembly(pack).sourceCoverage.X;
      const detail=exercise(recipe,{}).pack;
      const section=detail.sheets.find(s=>s.kind==='sections');
      assert.equal(section.sourceCoverage.layouts[0].cutXMm,x);
      assert.ok(section.primitives.rects.some(r=>r.identity==='m/door-left'));
      assert.ok(section.primitives.rects.some(r=>r.identity==='m/shelf-1'));
      assert.ok(x>16 && x<width/2-1.5);
      if(installed) assert.equal(x,width/2-32);
      else assert.ok(!assembly(pack).labels.some(l=>l.text.includes('толкателя')));
      assert.equal(assembly(pack).primitives.circles.length,Number(installed));
    }
  }
  check(740,'+Z');
  property('door stations',8,({int,pick})=>check(int(530,1150),pick(['+Z','-Z'])));
});

test('installation without fillers omits trimming and marks interpolated observations',()=>{
  const recipe=cabinet(740,'+Z',true);
  const {pack,reject}=exercise(recipe,{});
  const site=p=>p.sheets.find(s=>s.kind==='installation');
  const walls=p=>site(p).tables.find(t=>t.id==='site-walls-1').rows;
  assert.ok(!svg(site(pack)).includes('Подрезать у стены'));
  assert.equal(walls(pack)[1][0],'500 (интерполяция)');
  assert.equal(walls(pack)[0][0],'0');
  reject('INSTALLATION_ROWS',p=>{walls(p)[1][0]='500';});
  const compact=exercise(recipe).pack;
  assert.ok(assembly(compact).labels.some(l=>l.text==='Интерполированных сечений    1'));
});

test('a pinned connector is purchased per joint, never per drill or unknown service template',()=>{
  const transfer=makeAssemblyTransfer({id:'m'});
  const hardwareBindings=['2 16230 10 BL','TARGETJ10/P16/M6'].map((article,i)=>({
    id:'tie'+i,catalogId:'article'+i,article,panelId:i?'m/top':'m/bottom',
    sha256:(i?'a':'b').repeat(64),frontInsetMm:50,rearInsetMm:50
  }));
  const plan={source:'Проверка',width:600,height:800,depth:360,transfer:[transfer],hardwareBindings};
  const {recipe}=compile(plan);
  assert.ok(recipe.fittings.every(f=>f.meshPolicy==='drilling-only'));
  const {pack}=exercise(recipe);
  assert.equal(pack.bom.totals.bores,20);
  assert.deepEqual(rows(pack,'hardware').map(row=>row.slice(2)),hardwareBindings.map(b=>[b.article,'4','Расчёт','шт.']));
  assert.deepEqual(pack.workshop.memberPatterns,[]);
  assert.ok(pack.workshop.hardware.every(h=>h.boreCount===0));
});
