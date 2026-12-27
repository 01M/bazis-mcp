import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {buildMeasuredDrawingPack as build} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack as verify} from '../scripts/measured-drawings-verify.mjs';
import {renderDrawingSheetDxf as dxf, renderDrawingSheetSvg as svg,
  renderDrawingAlbumHtml as album} from '../scripts/measured-drawings-render.mjs';

function job(count=2,width=612.345) {
  const panel={identity:'m/top',panelId:'top',material:'ДСП\rМ-01',coreThicknessMm:16,
    textureOrientation:1,finishedThicknessMm:16,faceSizeMm:[width,350,16],
    panelOriginMm:[0,684,350],localX:[1,0,0],localY:[0,0,-1],localZ:[0,1,0],
    worldMinMm:[0,684,0],worldMaxMm:[width,700,350]};
  return {projectId:'Цех-01',frontFacing:'+Z',projectBoundsMm:{width,height:700,depth:350},
    assemblies:[{id:'m',panels:[panel],blockOriginMm:[0,0,0],spec:{
      widthMm:width,heightMm:700,depthMm:350,panelThicknessMm:16}}],
    fittings:Array.from({length:count},(_,i)=>({id:'fit-'+i,catalogId:'A-'+i,kind:'pin',bores:[]}))};
}

const page=(p,kind)=>p.sheets.find(s=>s.kind===kind);
const table=(s,id)=>s.tables.find(t=>t.id===id);
function exercise(recipe,options) {
  const pack=build(recipe,options);
  assert.deepEqual(verify(recipe,pack,options).issues,[]);
  function reject(code,change) {
    const copy=structuredClone(pack);
    change(copy);
    const issues=verify(recipe,copy,options).issues;
    assert.ok(issues.some(i=>i.code===code),JSON.stringify({code,issues}));
  }
  return {pack,reject};
}

test('physical sheet, contents and printed schedule cannot contradict a valid profile',()=>{
  for(const paperFormat of ['A3','A4']) {
    const {pack,reject}=exercise(job(),{paperFormat});
    const rows=p=>page(p,'spec').tables.find(t=>t.id.startsWith('spec-panels-')).rows;
    assert.equal(rows(pack)[0][4],'612,345×350×16');
    assert.equal(rows(pack)[0][8],String(page(pack,'panel').sheetNumber));
    reject('SPEC_PANEL',p=>{rows(p)[0][5]='612×350';});
    reject('SPEC_PANEL',p=>{rows(p)[0][8]='1';});
    reject('SPEC_PANEL_MISSING',p=>rows(p).pop());
    reject('ALBUM_INDEX',p=>{table(p.sheets[0],'album-index').rows[0][1]='8';});
    reject('COVER_METRICS',p=>{p.sheets[0].labels.find(l=>l.kind==='metric').text='0';});
    reject('DIMENSION_MARKS',p=>{
      const m=page(p,'module');
      m.primitives.lines=m.primitives.lines.filter(l=>l.layer!=='DIMENSION');
    });
    reject('SHEET_HEADING',p=>{page(p,'panel').labels.find(l=>l.kind==='header').text='other';});
    reject('PRINT_CONTROL',p=>{p.sheets[0].primitives.lines.find(l=>l.layer==='ACCENT'&&l.y1>p.sheets[0].titleBlockMm.y).x2--;});
    reject('PAPER_FRAME',p=>{p.sheets[0].paperMm[0]--;});
    reject('SHEET_STAMP',p=>{page(p,'module').labels.find(l=>l.kind==='status').text='OK';});
    reject('WRONG_SCALE_RATIO',p=>{page(p,'module').scaleRatio*=2;});
    reject('TABLE_GRID',p=>{page(p,'spec').tables[0].colWidths[0]++;});
    reject('TABLE_OVERLAP',p=>{page(p,'spec').tables[1].y=page(p,'spec').tables[0].y;});
    reject('PRIMITIVE_OUT_OF_BOUNDS',p=>{p.sheets[0].primitives.polygons[0].points[0][0]=19;});
  }
});

test('property: hardware continuation tables preserve the last article without empty pages',()=>{
  function check(count,paperFormat) {
    const {pack,reject}=exercise(job(count),{paperFormat,includePanelSheets:false});
    const list=p=>p.sheets.flatMap(s=>s.tables.filter(t=>t.id.startsWith('spec-hardware')));
    assert.ok(list(pack).every(t=>t.rows.length>0));
    assert.deepEqual(list(pack).flatMap(t=>t.rows.map(r=>r[1])),Array.from({length:count},(_,i)=>'A-'+i));
    reject('SPEC_INVENTORY',p=>{list(p).at(-1).rows.at(-1)[1]='changed';});
  }
  check(75,'A4');
  property('printed stock continuation',12,({int,pick})=>check(int(14,98),pick(['A4','A3'])));
});

test('directed stock survives neutral blanks in any position on the sheet',()=>{
  const check=(orientations,paperFormat)=>{
    const recipe=job(0,600), asm=recipe.assemblies[0], sample=asm.panels[0];
    asm.panels=orientations.map((textureOrientation,i)=>({...sample,textureOrientation,
      identity:'m/shelf-'+i,panelId:'shelf-'+i,panelOriginMm:[0,684-80*i,350],
      worldMinMm:[0,684-80*i,0],worldMaxMm:[600,700-80*i,350]}));
    const shopProfile={sheetSizeMm:[2800,2070],kerfMm:4,trimMm:10};
    const {pack,reject}=exercise(recipe,{paperFormat,shopProfile});
    assert.equal(pack.cutting.sheetCount,1);
    const stock=pack.cutting.sheets[0], map=page(pack,'cutting');
    const first=orientations.find(o=>o!==2), directed=first!==undefined;
    assert.equal(stock.grain,directed?(first===0?'y':'x'):'none');
    for (const [i,part] of stock.parts.entries()) {
      assert.equal(part.identity,asm.panels[i].identity);
      if (orientations[i]!==2) assert.equal(part.rotate,orientations[i]===0);
    }
    const caption=directed?'ТЕКСТУРА ЛИСТА   /   X':'БЕЗ НАПРАВЛЕНИЯ ТЕКСТУРЫ';
    assert.ok(svg(map).includes('>'+caption+'</text>'));
    assert.equal(map.primitives.lines.filter(l=>l.layer==='GRAIN').length,directed?3:0);
    reject('CUT_GRAIN',copy=>{page(copy,'cutting').labels.find(l=>l.text===caption).text='—';});
    if (directed) reject('CUT_GRAIN',copy=>{
      const [shaft,...wings]=page(copy,'cutting').primitives.lines.filter(l=>l.layer==='GRAIN');
      for (const wing of wings) Object.assign(wing,shaft);
    });
    if (directed) reject('CUT_GRAIN',copy=>{
      // Even a consistent forged map cannot waive the recipe's stock requirement.
      copy.cutting.sheets[0].grain='none';
      const bad=page(copy,'cutting');
      bad.labels.find(l=>l.text===caption).text='БЕЗ НАПРАВЛЕНИЯ ТЕКСТУРЫ';
      bad.primitives.lines=bad.primitives.lines.filter(l=>l.layer!=='GRAIN');
    });
  };
  for (const pair of [[2,0],[0,2],[2,1],[1,2],[2,2],[0,1],[1,0]]) check(pair,'A4');
  property('stock grain by physical part',10,({pick,int})=>
    check(Array.from({length:int(2,5)},()=>int(0,2)),pick(['A3','A4'])));
});

test('material group headers print the full article even inside another stock code',()=>{
  const check=(prefix,paperFormat)=>{
    const recipe=job(0,600), asm=recipe.assemblies[0], sample=asm.panels[0];
    const codes=[prefix,prefix+'00'], name='Дуб '+codes[1];
    asm.panels=codes.map((code,i)=>({...sample,material:name+'\r'+code,
      identity:'m/shelf-'+i,panelId:'shelf-'+i,panelOriginMm:[0,684-80*i,350],
      worldMinMm:[0,684-80*i,0],worldMaxMm:[600,700-80*i,350]}));
    const {pack,reject}=exercise(recipe,{paperFormat});
    const groups=p=>page(p,'spec').tables.filter(t=>t.id.startsWith('spec-panels-'));
    const titles=codes.map(code=>name+' · 16 мм · '+code);
    assert.deepEqual(groups(pack).map(t=>t.title),titles);
    for (const title of titles) assert.ok(svg(page(pack,'spec')).includes('>'+title+'</text>'));
    reject('SPEC_PANEL',copy=>{groups(copy)[0].title=name+' · 16 мм';});
  };
  check('W10','A4');
  property('stock article prefixes',8,({int,pick})=>check('W'+int(1,999),pick(['A3','A4'])));
});

test('sheet waste rounds the unused area once at exact half hundredths',()=>{
  const check=(step,paperFormat)=>{
    // 600 × 350 / 1600 × 1000 = 13.125%. Each 16 mm adds exactly 0.35%.
    const shopProfile={sheetSizeMm:[1600,1000],kerfMm:4,trimMm:10};
    const {pack,reject}=exercise(job(0,600+16*step),{paperFormat,shopProfile});
    const row=p=>table(page(p,'cutting'),'cut-summary').rows[0];
    const text=n=>String(n/100).replace('.',',');
    const waste=8688-step*35;
    assert.equal(pack.cutting.wastePercent,waste/100);
    assert.deepEqual(row(pack).slice(3,5),[text(1313+step*35),text(waste)]);
    assert.ok(svg(page(pack,'cutting')).includes('>'+text(waste)+'</text>'));
    reject('CUT_SUMMARY',copy=>{row(copy)[4]=text(waste-1);});
    reject('CUT_TOTALS',copy=>{copy.cutting.wastePercent=(waste-1)/100;});
  };
  check(0,'A4');
  property('half hundredth sheet remainder',10,({int,pick})=>check(int(-6,18),pick(['A3','A4'])));
});

test('property: stock map binds position, dimensions, rotation and printed coordinates',()=>{
  // At 1:5 the raw paper span 108.825 rounds differently after translation.
  // Dimension extensions must terminate at the actual plotted blank corners.
  exercise(job(1,544.125),{paperFormat:'A4'});
  property('registered stock',12,({int,pick})=>{
    const shopProfile={sheetSizeMm:[2800,2070],kerfMm:4,trimMm:int(5,12),grain:pick(['x','y'])};
    const {reject}=exercise(job(1,int(480,900)+0.125),{paperFormat:pick(['A4','A3']),shopProfile});
    const stock=p=>page(p,'cutting');
    reject('CUT_REGISTER',p=>{table(stock(p),'cut-register').rows[0][int(0,4)]='99';});
    reject('CUT_SUMMARY',p=>{table(stock(p),'cut-summary').rows[0][3]='0';});
    reject('CUT_OUTLINE',p=>{stock(p).primitives.rects.find(r=>r.layer==='HIDDEN').w++;});
    reject('CUT_GRAIN',p=>{stock(p).primitives.lines.find(r=>r.layer==='GRAIN').x2--;});
    reject('CUT_GRAIN',p=>{stock(p).primitives.lines.find(r=>r.layer==='GRAIN').x1++;});
    reject('CUT_LABEL',p=>{stock(p).labels.find(l=>l.kind==='cut-part').text='9';});
    reject('CUT_PART',p=>{p.cutting.sheets[0].parts[0].position='9';});
  });
});

test('offline vector output preserves complete text, fitted DXF baselines and closed axonometric outlines',()=>{
  const recipe=job();
  const {pack}=exercise(recipe,{});
  assert.equal(pack.titleBlock.date,'—');
  assert.equal(album(build(recipe)),album(pack));
  assert.doesNotMatch(album(pack),/<(?:script|link|image)\b|@import|url\(\s*["']?https?:/i);
  const s=page(pack,'views'), p=s.primitives.polygons[0].points;
  const file=dxf(s,{ascii:true});
  assert.doesNotMatch(file,/[^\x00-\x7f]/);
  assert.match(file,/\\U\+04[0-9A-F]{2}/);
  assert.match(file,/\n72\n5\n11\n/);
  const entities=file.split('\n0\nLINE\n').slice(1).filter(t=>t.startsWith('8\nAXON\n'));
  assert.equal(entities.length,s.primitives.polygons.length*4);
  assert.deepEqual(entities[3].split('\n').slice(2,12),
    ['10',String(p[3][0]),'20',String(Math.round((297-p[3][1])*1000)/1000),'30','0',
      '11',String(p[0][0]),'21',String(Math.round((297-p[0][1])*1000)/1000)]);
  const spec=page(pack,'spec'), value='А-1234567890'.repeat(6);
  spec.tables[0].rows[0][1]=value;
  assert.ok(svg(spec).includes('>'+value+'</text>'));
  assert.match(svg(spec),/lengthAdjust="spacingAndGlyphs"/);
  assert.ok(dxf(spec,{ascii:true}).split('\n').every(l=>l.length<=255));
});

test('property: shared cards retain every installation name and designation',()=>{
  function check(count,paperFormat){
    const recipe=job(0,620), a=recipe.assemblies[0], sample=a.panels[0];
    a.panels=Array.from({length:count},(_,i)=>({...sample,
      identity:'m/shelf-'+i,panelId:'shelf-'+i,
      name:i%2?'Правая полка':'Левая полка',designation:'K-'+i,
      worldMinMm:[0,684-i*50,0],worldMaxMm:[620,700-i*50,350],panelOriginMm:[0,684-i*50,350]}));
    const {pack,reject}=exercise(recipe,{paperFormat});
    const card=page(pack,'panel');
    assert.equal(pack.sheets.filter(s=>s.kind==='panel').length,1);
    assert.ok(card.title.includes('Левая полка / Правая полка'));
    const rows=a.panels.map((p,i)=>[String(i+1),p.designation,p.name,'1']);
    const specs=pack.sheets.filter(s=>s.kind==='spec').flatMap(s=>s.tables)
      .filter(t=>t.id.startsWith('spec-panels-')).flatMap(t=>t.rows);
    assert.deepEqual(specs.map(r=>r.slice(0,4)),rows);
    assert.ok(specs.every(r=>r.at(-1)===String(card.sheetNumber)));
    const uses=p=>table(page(p,'panel'),'panel-1-uses');
    assert.deepEqual(uses(pack).rows,rows);
    reject('CARD_USES',p=>{uses(p).rows[1][1]='K-0';});
    reject('CARD_USES',p=>{const s=page(p,'panel');s.tables=s.tables.filter(t=>t.id!=='panel-1-uses');});
    reject('CARD_CAPTION',p=>{page(p,'panel').title=card.title.split(' / ')[0];});
    reject('CARD_DESIGNATION',p=>{table(page(p,'panel'),'panel-1-info').rows[0][1]=
      rows.map(r=>r[0]).join(', ')+'  (K-0)';});
    reject('CARD_QUANTITY',p=>{table(page(p,'panel'),'panel-1-info').title='Деталь   /   1 шт.';});
    reject('BOM_CAPTION',p=>{p.bom.panels[1].name=p.bom.panels[0].name;});
  }
  check(2,'A3');
  property('shared card references',12,({int,pick})=>check(int(2,5),pick(['A3','A4'])));
});

test('property: split material headers leave room for inventory on the second A4 page',()=>{
  function check(count,firstGroup){
    const recipe=job(2,620), a=recipe.assemblies[0], sample=a.panels[0];
    a.panels=Array.from({length:count},(_,i)=>({...sample,
      identity:'m/shelf-'+i,panelId:'shelf-'+i,material:i<firstGroup?'A':'B',
      worldMinMm:[0,684-i*18,0],worldMaxMm:[620,700-i*18,350],panelOriginMm:[0,684-i*18,350]}));
    const {pack}=exercise(recipe,{paperFormat:'A4',includePanelSheets:false});
    const specs=pack.sheets.filter(s=>s.kind==='spec');
    assert.equal(specs.length,2);
    assert.ok(specs[1].tables.some(t=>t.id==='spec-hardware'));
    assert.equal(specs.flatMap(s=>s.tables).filter(t=>t.id.startsWith('spec-panels-'))
      .flatMap(t=>t.rows).length,count);
  }
  check(38,2);
  property('split material pages',8,({int})=>check(int(35,38),int(1,4)));
});
