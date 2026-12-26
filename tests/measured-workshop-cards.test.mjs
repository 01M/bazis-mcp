import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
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
  exercise(360,'x','A3');
  property('card arrows and edge codes',12,r=>exercise(r.int(310,560),r.pick(['x','y','none']),r.pick(['A3','A4'])));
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
});
