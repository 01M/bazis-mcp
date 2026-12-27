import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { dxfEntities,dxfText,svgText } from '../fixtures/drawing-vectors.mjs';
import { renderDrawingSheetSvg as svg } from '../scripts/measured-drawings-render.mjs';
import { buildMeasuredDrawingPack as build } from '../scripts/measured-drawings-model.mjs';
import { verifyMeasuredDrawingPack as verify } from '../scripts/measured-drawings-verify.mjs';

// A right-handed side, translated in all three axes. Local X is world Z.
function example(depth=360, n=2, high=false) {
  const panel={
    identity:'m/side-left',panelId:'side-left',name:'Щит',designation:'П01',
    material:'ДСП\rW1',coreThicknessMm:16,finishedThicknessMm:16,textureOrientation:0,
    panelOriginMm:[16,0,0],faceSizeMm:[depth,900,16],frontPlaneZ:30+depth,
    localX:[0,0,1],localY:[0,1,0],localZ:[-1,0,0],
    worldMinMm:[20,10,30],worldMaxMm:[36,910,30+depth],
    bands:[{edge:'front',material:'ПВХ\rE1',widthMm:19,thicknessMm:.8,lengthMm:900,clipPanel:true}],
    grooves:[{axis:1,sign:'G',startMm:10,endMm:880,centerMm:24,widthMm:4.5,depthMm:7.5,highFace:high,stopped:true}],
    mitreCuts:[{axis:1,max:true,high,name:'Митра',sign:'М45'}]
  };
  const bores=Array.from({length:n},(_,i)=>({
    panelId:panel.identity,at:[high?20:36,60+(i%14)*60,104.375+Math.floor(i/14)*62],
    axis:[high?1:-1,0,0],d:2.5,t:12.125,drillMode:2
  }));
  bores.push({panelId:panel.identity,at:[28,10,152],axis:[0,1,0],d:8,t:28,drillMode:2});
  return {projectId:'workshop',frontFacing:'+Z',projectBoundsMm:{width:600,height:910,depth:depth+30},
    assemblies:[{id:'m',blockOriginMm:[20,10,30],spec:{widthMm:600,heightMm:900,depthMm:depth,panelThicknessMm:16},
      panels:[panel]}],fittings:[{id:'f',kind:'connector',catalogId:'fixture',bores}]};
}
function check(recipe,options={}) {
  const pack=build(recipe,options);
  assert.deepEqual(verify(recipe,pack,options).issues,[]);
  const card=p=>p.sheets.find(s=>s.kind==='panel');
  function corrupt(code,mutate) {
    const copy=structuredClone(pack);
    mutate(card(copy),copy);
    assert.ok(verify(recipe,copy,options).issues.some(i=>i.code===code),code);
  }
  return {card:card(pack),pack,corrupt};
}

test('panel grain and edging follow the displayed axes and the stock override',()=>{
  function exercise(depth,axis,paperFormat) {
    const {card,corrupt}=check(example(depth),{paperFormat,
      shopProfile:{grain:'none',grainByMaterial:{'ДСП\rW1':axis}}});
    const arrow=card.primitives.lines.filter(l=>l.layer==='GRAIN');
    const printedAxis=axis==='none'?'без направления':(axis==='x')!==(depth<405)?'X':'Y';
    const label='БАЗА   /   0,0    ·    X вправо, Y вверх    ·    Текстура основы   '+printedAxis;
    assert.deepEqual(svgText(card).map(t=>t.text).filter(t=>t.includes('Текстура основы')),[label]);
    assert.equal(dxfText(card,'GRAIN').map(t=>t.text).join(''),label);
    const svgLines=[...svg(card).matchAll(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)" stroke="#226765"/g)]
      .map(m=>m.slice(1).map(Number));
    const dxfLines=dxfEntities(card).filter(e=>e[0]==='LINE'&&e[8]==='GRAIN')
      .map(e=>[10,20,11,21].map(k=>Number(e[k])));
    for (const lines of [svgLines,dxfLines]) {
      assert.equal(lines.length,axis==='none'?0:5);
      const shafts=lines.filter(([x,y,u,v])=>Math.hypot(u-x,v-y)>=8);
      assert.deepEqual(shafts.map(([x,y,u,v])=>x===u?'Y':y===v?'X':'oblique'),axis==='none'?[]:[printedAxis]);
    }
    if (axis==='none') assert.equal(arrow.length,0);
    else {
      assert.equal(arrow.length,5);
      assert.equal(arrow[0].x1===arrow[0].x2,(axis==='y')!==(depth<405));
      corrupt('CARD_GRAIN',s=>{s.primitives.lines.find(l=>l.layer==='GRAIN').y2+=1;});
      corrupt('CARD_GRAIN',s=>{s.primitives.lines.filter(l=>l.layer==='GRAIN')[2].x1+=2;});
    }
    const band=card.labels.find(l=>l.layer==='BAND'&&l.kind==='machining-tag');
    assert.equal(band.text,(depth<405?'L1':'W2')+' · 0,8');
    corrupt('CARD_BAND_TABLE',s=>{s.tables.find(t=>t.id.endsWith('-bands')).rows[0][1]='ПВХ';});
    corrupt('CARD_DATUM',s=>{s.primitives.circles.find(c=>c.layer==='DIMENSION').cx++;});
    corrupt('CARD_OUTLINE',s=>{s.primitives.rects.find(r=>r.layer==='CONTOUR').w++;});
    corrupt('CARD_CALLOUT',s=>{s.primitives.lines.find(l=>l.layer==='BAND').x1++;});
  }
  for(const axis of ['x','y','none']) {
    exercise(360,axis,'A3');
    exercise(460,axis,'A4');
  }
  property('card arrows and edge codes',12,r=>exercise(r.int(310,560),r.pick(['x','y','none']),r.pick(['A3','A4'])));
});

test('SVG and DXF circles preserve bore centres, scaled radii and distinct witness marks',()=>{
  function exercise(depth,paperFormat,d) {
    const recipe=example(depth,2);
    Object.assign(recipe.fittings[0].bores[1],{d,drillMode:1,t:16});
    const {card}=check(recipe,{paperFormat});
    const box=card.primitives.rects.find(r=>r.layer==='CONTOUR'),k=card.scaleRatio,H=card.paperMm[1];
    // Fixture world Z starts at 30, Y at 10. Derive paper marks directly
    // from the fixture, including the clockwise view and its translated zero.
    const bottom=Math.round((box.y+box.h)*100)/100,expected=[];
    function circle(layer,u,v,r) {
      const [x,y]=depth<405?[v,depth-u]:[u,v];
      expected.push([layer,Math.round((box.x+x*k)*100)/100,Math.round((bottom-y*k)*100)/100,r]);
    }
    circle('BORE_FACE',74.375,50,2.5*k/2);
    const radius=Math.round(d*k*500)/1000;
    circle('BORE_THROUGH',74.375,110,radius);
    circle('MACHINING',74.375,110,Math.round((radius+.75)*1000)/1000);
    circle('BORE_EDGE',122,0,.7);
    expected.push(['DIMENSION',box.x,bottom,1]);
    const entities=dxfEntities(card).filter(e=>e[0]==='CIRCLE');
    assert.deepEqual(entities.map(e=>[e[8],+e[10],+e[20],+e[40]]).sort(),
      expected.map(([layer,x,y,r])=>[layer,x,Math.round((H-y)*1000)/1000,r]).sort());
    const xml=svg(card);
    assert.equal(xml.match(/<circle\b/g)?.length,expected.length);
    const marks=[...xml.matchAll(/<circle cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g)];
    assert.deepEqual(marks.map(m=>m.slice(1).map(Number)).sort(),expected.map(e=>e.slice(1)).sort());
  }
  exercise(460,'A4',5);
  exercise(374,'A3',7);
  property('translated drilling vectors',10,({pick,int})=>exercise(int(310,540),pick(['A3','A4']),int(3,8)));
});

test('drill marks identify exact centres, entry faces and scaled diameters',()=>{
  function exercise(depth,high,paperFormat) {
    const {card,corrupt}=check(example(depth,3,high),{paperFormat});
    const rows=card.tables.find(t=>t.id.endsWith('-bores')).rows;
    const face=rows.find(r=>r[1]==='2,5'),edge=rows.find(r=>r[1]==='8');
    assert.equal(face[6],high?'Z+':'Z−');
    assert.equal(face[2],'12,125');
    assert.equal(face[depth<405?4:3],String(depth<405?depth-74.375:74.375).replace('.',','));
    assert.equal(edge[6],depth<405?'W1':'L1');
    const circle=card.primitives.circles.find(c=>c.layer==='BORE_FACE');
    assert.equal(circle.r,1.25*card.scaleRatio);
    corrupt('CARD_BORE_TABLE',s=>{s.tables.find(t=>t.id.endsWith('-bores')).rows[1][6]='?';});
    corrupt('CARD_BORE_GEOMETRY',s=>{s.primitives.circles.find(c=>c.layer==='BORE_FACE').r+=.1;});
    corrupt('CARD_CALLOUT',s=>{s.labels.find(l=>l.kind==='bore-index').x+=6;});
    corrupt('CARD_CALLOUT',s=>{s.primitives.lines.find(l=>l.layer==='CALLOUT').x2+=5;});
  }
  exercise(460,false,'A4');
  property('diameter is not a minimum symbol width',10,r=>exercise(r.int(300,560),r.pick([true,false]),r.pick(['A3','A4'])));
});

test('groove span and bevel face remain bound to their printed chart and geometry',()=>{
  function exercise(depth,high) {
    const {card,corrupt}=check(example(depth,2,high));
    const rows=card.tables.find(t=>t.id.endsWith('-machining')).rows;
    assert.equal(rows[0][1],high?'Паз Z+':'Паз Z−');
    assert.equal(rows[0][2],(depth<405?'X':'Y')+'   10 … 880');
    assert.equal(rows[1][2],(depth<405?'W2':'L2')+(high?'    Z+':'    Z−'));
    corrupt('CARD_BEVEL',s=>{s.primitives.lines.find(l=>l.bevel).y2+=3;});
    corrupt('CARD_SECTION',s=>{s.primitives.lines.find(l=>l.detail).y2+=3;});
    corrupt('CARD_SECTION',s=>{s.primitives.lines.find(l=>l.layer==='HATCH').x2+=2;});
    corrupt('CARD_OPERATIONS',s=>{s.tables.find(t=>t.id.endsWith('-machining')).rows[0][5]='10';});
  }
  exercise(380,true);
  property('face and axis of a bevel',10,r=>exercise(r.int(320,570),r.pick([true,false])));
});

test('mirrored true-size section endpoints preserve signed zero precision',()=>{
  function exercise(width,thickness) {
    const recipe=example(width),p=recipe.assemblies[0].panels[0];
    recipe.fittings=[];
    p.grooves=[];
    p.faceSizeMm=[width,417,thickness];
    p.finishedThicknessMm=p.coreThicknessMm=thickness;
    p.worldMaxMm=[20+thickness,427,30+width];
    p.panelOriginMm=[thickness,0,0];
    p.bands[0].lengthMm=417;
    p.bands[0].widthMm=thickness+3;
    p.mitreCuts[0].high=true;
    const {card}=check(recipe,{paperFormat:'A4'});
    const line=card.primitives.lines.find(l=>l.detail);
    assert.ok(Math.abs(line.x1-line.x2-thickness)<1e-6);
  }
  exercise(589,25);
  property('signed zero at reflected bevel',8,r=>exercise(r.int(510,595),r.int(16,25)));
});

test('through windows keep clear diagonal marks and all four bridge widths',()=>{
  function exercise(depth,left) {
    const recipe=example(depth),p=recipe.assemblies[0].panels[0];
    p.grooves=[{sign:'p1',axis:0,startMm:left,endMm:left+200,centerMm:400,widthMm:300,
      through:true,depthMm:16,worldMinMm:[20,260,30+left],worldMaxMm:[36,560,230+left]}];
    p.mitreCuts=[];
    const {card,corrupt}=check(recipe);
    const fields=card.tables.find(t=>t.id.endsWith('-webs')).rows[0].slice(1);
    assert.deepEqual(fields,(depth<405?[250,350,depth-left-200,left]:[left,depth-left-200,250,350]).map(String));
    corrupt('CARD_WEB',s=>{s.tables.find(t=>t.id.endsWith('-webs')).rows[0][1]='0';});
    corrupt('CARD_WINDOW_MARK',s=>{s.primitives.lines.find(l=>l.window).x1++;});
  }
  exercise(360,48);
  property('rotated opening bridges',8,r=>exercise(r.int(330,560),r.int(40,90)));
});

test('drilling continuations cannot lose a row or change their part number',()=>{
  const {pack,corrupt}=check(example(560,45),{paperFormat:'A4'});
  const continuation=p=>p.sheets.find(s=>s.kind==='drilling');
  assert.ok(continuation(pack));
  corrupt('CARD_BORE_TABLE',(_,p)=>continuation(p).tables[0].rows.pop());
  corrupt('CARD_CONTINUATION_CAPTION',(_,p)=>{continuation(p).title='Присадка   /   Поз. 99';});
  corrupt('CARD_CONTINUATION',(_,p)=>{continuation(p).sourceCoverage.part++;});
  corrupt('CARD_BORE_TABLE',(_,p)=>{continuation(p).labels.find(l=>l.kind==='drilling-datum').text='X влево';});
  corrupt('CARD_BORE_TABLE',(_,p)=>{continuation(p).tables[0].title='Присадка от 0,0';});
});

test('shared A4 drilling continuations print both positions and both captions above the right columns',()=>{
  function exercise(count) {
    const recipe=example(560,count),assembly=recipe.assemblies[0],panel=assembly.panels[0];
    Object.assign(panel,{name:'Левый',bands:[],mitreCuts:[],grooves:[]});
    const other={...panel,identity:'m/side-right',panelId:'side-right',designation:'П02',name:'Правый',
      panelOriginMm:[600,0,0],worldMinMm:[604,10,30],worldMaxMm:[620,910,590]};
    assembly.panels.push(other);
    const bores=recipe.fittings[0].bores;
    bores.pop(); // Only face entries on the two identical cards.
    bores.push(...bores.map(b=>({...b,panelId:other.identity,at:[b.at[0]+584,...b.at.slice(1)]})));
    const {pack}=check(recipe,{paperFormat:'A4'});
    assert.equal(pack.sheets.filter(s=>s.kind==='panel').length,1);
    const supplements=pack.sheets.filter(s=>s.kind==='drilling');
    assert.equal(supplements.length,1);
    const [page]=supplements;
    const title='Присадка   /   Поз. 1, 2   ·   Левый / Правый';
    assert.equal(page.title,title);
    const prefix='Присадка от 0,0   /   '+count+' отв.   ·   продолжение ';
    for(const ink of [svgText(page),[...dxfText(page,'TEXT'),...dxfText(page,'TABLE')]]) {
      assert.deepEqual(ink.filter(t=>t.y<15&&t.text.startsWith('Присадка')).map(t=>t.text),[title]);
      const headings=ink.filter(t=>t.y>15&&t.y<page.titleBlockMm.y&&t.text.startsWith('Присадка'));
      assert.deepEqual(headings.sort((a,b)=>a.x-b.x).map(t=>t.text),
        [prefix+'1   ·   далее',prefix+'2']);
    }
  }
  exercise(45);
  property('common A4 drilling schedule',5,({int})=>exercise(int(46,56)));
});

test('hinge clusters use one finished datum and collision-free numbered coordinates',()=>{
  function exercise(paperFormat,depth,fromRight,height) {
    const recipe=example(depth,0),p=recipe.assemblies[0].panels[0];
    p.grooves=[];
    p.mitreCuts=[];
    p.plastics=[0,1].map(side=>({side,thicknessMm:.5,textureOrientation:0,material:'Шпон'}));
    p.coreThicknessMm=15;
    p.coreOffsetZMm=.5;
    p.panelOriginMm[0]-=.5;
    const group=[[20.5,0,35],[30,-22.5,2],[30,22.5,2]];
    const xy=[height,900-height].flatMap(y=>group.map(([u,v,d])=>[fromRight?depth-u:u,y+v,d]));
    recipe.fittings[0].bores=xy.map(([x,y,d])=>({
      panelId:p.identity,at:[20,10+y,30+x],axis:[1,0,0],d,t:12,drillMode:2
    }));
    const {card,corrupt}=check(recipe,{paperFormat});
    const labels=card.labels.filter(l=>l.kind==='bore-index');
    assert.equal(labels.length,6);
    assert.ok(labels.every(l=>l.fontMm>=2.6));
    assert.equal(card.labels.find(l=>l.kind==='origin').text,'0,0');
    assert.equal(card.dimensions.length,2);
    assert.equal(card.primitives.lines.filter(l=>l.style==='tick').length,4);
    const table=card.tables.find(t=>t.id.endsWith('-bores'));
    assert.deepEqual(table.headers.slice(3,5),['X от 0','Y от 0']);
    for (const [x,y,d] of xy) {
      const coords=(depth<405?[y,depth-x]:[x,y]).map(n=>String(n).replace('.',','));
      const row=table.rows.find(r=>r[1]===String(d) && r[3]===coords[0] && r[4]===coords[1]);
      assert.ok(row && row[5]==='16' && row[6]==='Z+' && labels.some(l=>l.text===row[0]));
    }
    corrupt('CARD_AXES',s=>{s.primitives.lines.find(l=>l.axis==='Y').y2+=1;});
    corrupt('CARD_DIMENSION_INK',s=>{s.primitives.lines.find(l=>l.style==='tick').x1++;});
    corrupt('CARD_BORE_TABLE',s=>{s.tables.find(t=>t.id.endsWith('-bores')).headers[3]='Y от 0';});
    corrupt('CARD_TEXT_STRUCK',s=>{
      const l=s.labels.find(l=>l.kind==='bore-index');
      s.primitives.lines.push({x1:l.x-1,y1:l.y+l.h/2,x2:l.x+l.w+1,y2:l.y+l.h/2,layer:'MACHINING'});
    });
    corrupt('CARD_TEXT_STRUCK',s=>{
      const l=s.labels.find(l=>l.kind==='bore-index');
      s.primitives.rects.push({x:l.x-1,y:l.y+l.h/2,w:l.w+2,h:1,layer:'GROOVE'});
    });
    corrupt('CARD_LEADER_COLLISION',s=>{
      const [a,b]=s.primitives.lines.filter(l=>l.layer==='CALLOUT');
      const x=(b.x1+b.x2)/2,y=(b.y1+b.y2)/2,dx=b.y1-b.y2,dy=b.x2-b.x1;
      Object.assign(a,{x1:x-dx,y1:y-dy,x2:x+dx,y2:y+dy});
    });
  }
  exercise('A4',466,false,98);
  property('coated hinge pitch and rotated datum',12,r=>
    exercise(r.pick(['A3','A4']),r.int(310,540),r.pick([true,false]),r.int(85,128)));
});

test('finished entry Z includes the back coating exactly once and preserves raw bores',()=>{
  function exercise(back,depth,paperFormat) {
    const recipe=example(depth,0),p=recipe.assemblies[0].panels[0];
    p.plastics=[
      {side:0,thicknessMm:.6,textureOrientation:1,material:'Шпон'},
      {side:1,thicknessMm:.1,textureOrientation:2,material:'Грунт'},
      {side:1,thicknessMm:(back-100)/1000,textureOrientation:2,material:'Эмаль'}
    ];
    p.coreOffsetZMm=back/1000;
    p.coreThicknessMm=(15400-back)/1000;
    p.panelOriginMm[0]=16-back/1000;
    const hole={panelId:p.identity,t:13,drillMode:2};
    recipe.fittings[0].bores.push(
      {...hole,at:[36,160,110],axis:[-1,0,0],d:35},
      {...hole,at:[20,600,210],axis:[1,0,0],d:5}
    );
    const {card,corrupt,pack}=check(recipe,{paperFormat});
    const rows=s=>s.tables.find(t=>t.id.endsWith('-bores')).rows;
    for(const [d,z,side] of [[35,0,'Z−'],[5,16,'Z+'],[8,8,depth<405?'W1':'L1']]) {
      const raw=(1000*z-back)/1000;
      assert.equal(card.sourceCoverage.bores.find(b=>b.d===d).z,raw);
      assert.equal(pack.bom.panels[0].bores.find(b=>b.d===d).z,raw);
      assert.deepEqual(rows(card).find(r=>r[1]===String(d)).slice(5),[String(z),side]);
    }
    corrupt('CARD_BORE_TABLE',s=>{rows(s).find(r=>r[1]==='35')[5]=String(-back/1000).replace('.',',');});
    corrupt('CARD_BORE_TABLE',s=>{rows(s).find(r=>r[1]==='35')[1]='3,5';});
    p.coreOffsetZMm+=.1;
    assert.ok(verify(recipe,pack).issues.some(i=>i.code==='CARD_LAYER_DATUM'));
    p.coreOffsetZMm=back/1000;
    recipe.fittings[0].bores[1].at[0]-=.1;
    assert.ok(verify(recipe,build(recipe,{paperFormat})).issues.some(i=>i.code==='CARD_ENTRY_DATUM'));
  }
  exercise(200,466,'A4');
  property('core and finished drilling frames',10,r=>exercise(r.int(150,450),r.int(310,550),r.pick(['A3','A4'])));
});
