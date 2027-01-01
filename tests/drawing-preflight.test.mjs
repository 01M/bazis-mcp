import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {donorJoinery,donorAccess} from '../fixtures/measured-donors.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {buildMeasuredDrawingPack as build} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack as verify} from '../scripts/measured-drawings-verify.mjs';
import {renderDrawingSheetSvg as svg} from '../scripts/measured-drawings-render.mjs';

// Source-only. The four joints come from the synthetic donor fixture.
// Independently supply the remaining drilling at the physical bearing faces.
function frame(width=1080,height=1240,frontFacing='+Z',perimeterGapMm=2) {
  const id='rack',depth=220,transfer=makeAssemblyTransfer({id,widthMm:width,heightMm:height,
    depthMm:187,originMm:[0,0,25],clearHeights:[height-764,350,350],
    doors:{mode:'overlay-double',gapMm:3,thicknessMm:22,perimeterGapMm,centerGapMm:3}});
  transfer.spec.back={mode:'overlay',thicknessMm:8,perimeterInsetMm:1};
  transfer.layout.placements.push({panelId:'back',faceSizeMm:[width-2,height-2,8],ownerOriginMm:[1,1,187],
    localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],worldMinMm:[1,1,212],worldMaxMm:[width-1,height-1,220],
    frontPlaneZ:212,vertical:true});
  const {recipe}=compileMeasuredDraftRecipe({source:'Synthetic',width,height,depth,
    transfer:[transfer],assemblyAccess:donorAccess(id),joinery:donorJoinery(id)},
    {frontFacing,displayNames:'ru',frontEdgeBand:null});
  const [{panels}]=recipe.assemblies;
  recipe.paintedEdges=panels.map(p=>{
    p.material='МДФ '+p.coreThicknessMm+' мм эмаль\r'+(p.role==='back'?'эмаль':'MDF'+p.coreThicknessMm+'-LAB');
    p.bands=[]; p.textureOrientation=2;
    return {identity:p.identity,edges:['L','R','B','T']};
  });
  const z=v=>frontFacing==='+Z'?v:depth-v;
  const bore=(name,d,t,axis,x,y,depth)=>({panelId:id+'/'+name,d,t,axis,at:[x,y,z(depth)],drillMode:2});
  const fits=[];
  function add(kind,bores) {
    fits.push({id:'part-'+fits.length,catalogId:kind,kind,bores,requiredMemberPatterns:[kind,kind+'-pair']});
  }
  for(const hand of ['left','right']) {
    const left=hand==='left',side='side-'+hand,door='door-'+hand;
    const x=v=>left?v:width-v,axis=[left?-1:1,0,0],forward=frontFacing==='+Z'?1:-1;
    for(const y of [102,height/2,height-102]) add('hinge',[
      bore(door,35,13,[0,0,forward],x(23),y,198),
      ...[-1,1].map(sign=>bore(door,2,10,[0,0,forward],x(32),y+sign*22.5,198)),
      ...[-1,1].map(sign=>bore(side,2,10,axis,x(16),y+sign*16,158))
    ]);
    add('ejector',[bore('bottom',10,76,[0,0,-forward],x(width/2-45),7,195)]);
    for(const shelf of panels.filter(p=>p.role==='shelf')) for(const depth of [39,167]) {
      const y=shelf.worldMinMm[1];
      add('shelfSupport',[bore(side,5,13,axis,x(16),y+7,depth),bore(shelf.panelId,15,12,[0,1,0],x(22.5),y,depth)]);
    }
  }
  recipe.fittings.unshift(...fits);
  return recipe;
}

function exercise(recipe,layout) {
  const options={layout,paperFormat:'A3',titleBlock:{revision:'02',company:'Для проверки / Не в производство'}};
  const pack=build(recipe,options), result=verify(recipe,pack,options);
  assert.deepEqual(result.issues,[]);
  assert.deepEqual([result.panelCount,result.sheetCount,result.expectedBoresTotal,result.labelOverlaps,result.outOfBounds],
    [9,layout==='detailed'?14:4,80,0,0]);
  function reject(code,change) {
    const copy=structuredClone(pack);
    change(copy.sheets);
    assert.ok(verify(recipe,copy,options).issues.some(i=>i.code===code),code);
  }
  return {pack,reject};
}

test('mirrored side cards keep all eighteen readable leaders in the detailed album',()=>{
  const check=(w,h,front)=>{
    const {pack,reject}=exercise(frame(w,h,front),'detailed');
    const cards=pack.sheets.filter(s=>s.kind==='panel');
    assert.equal(cards.length,8);
    for(const [i,hand] of ['left','right'].entries()) {
      const card=cards[i];
      assert.deepEqual(card.sourceCoverage.panelIdentities,['rack/side-'+hand]);
      const indices=card.labels.filter(l=>l.kind==='bore-index');
      assert.deepEqual(indices.map(l=>l.ref).sort((a,b)=>a-b),Array.from({length:18},(_,i)=>i+1));
      for(const a of indices) for(const b of indices) if(a!==b)
        assert.ok(a.x+a.w<=b.x || b.x+b.w<=a.x || a.y+a.h<=b.y || b.y+b.h<=a.y);
    }
    const collide=sheets=>{
      const at=n=>sheets[7].labels.find(l=>l.kind==='bore-index' && l.ref===n);
      Object.assign(at(18),{x:at(2).x,y:at(2).y});
    };
    reject('LABEL_OVERLAP',collide);
    reject('CARD_TEXT_STRUCK',collide);
  };
  check(1080,1240,'+Z');
  property('side leader order',5,({int,pick})=>check(int(930,1090),int(1190,1390),pick(['+Z','-Z'])));
});

test('printed stock distinguishes processing variants and enamel from catalog keys',()=>{
  const check=(width,height,front)=>{
    const recipe=frame(width,height,front);
    for(const layout of ['detailed','compact-rd']) {
      const {pack,reject}=exercise(recipe,layout);
      const [cover,spec]=pack.sheets;
      const words=cover.labels.map(l=>l.text);
      for(const text of ['шкаф','Вариантов обработки','места установки','36 торцов']) assert.ok(words.includes(text));
      const mm=recipe.assemblies[0].panels.reduce((sum,p)=>sum+2*(p.faceSizeMm[0]+p.faceSizeMm[1]),0);
      assert.ok(words.includes('Эмаль '+String(mm/1000).replace('.',',')+' м · ПВХ нет'));
      assert.ok(pack.sheets.every(s=>s.labels.some(l=>l.kind==='stamp' && l.text==='Ред. 02')));
      assert.doesNotMatch(pack.sheets.map(s=>svg(s)).join(''),/MDF\d+-LAB|Профилей|Кромка Эмаль \(0 мм\)|Ось текстуры задана/);
      assert.ok(pack.workshop.panels.every(p=>p.material===recipe.assemblies[0].panels.find(q=>q.identity===p.identity).material));
      reject('COVER_CAPTIONS',([page])=>{page.labels.find(l=>l.text==='Вариантов обработки').text='Профилей';});
      reject('STAMP_REVISION',s=>{s.at(-1).labels.find(l=>l.text==='Ред. 02').text='Ред. 03';});
      if(layout==='compact-rd') {
        assert.doesNotMatch(svg(cover),/отдельный подробный альбом/);
        assert.match(svg(spec),/Номинал основы/);
        reject('RD_DATA',s=>{s[1].tables[0].rows[0][2]='Чужой материал';});
      } else reject('SPEC_INVENTORY',s=>{s[1].tables.find(t=>t.id==='spec-materials').rows[0][0]='Подмена';});
    }
  };
  check(1080,1240,'+Z');
  property('printed enamel schedules',3,({int,pick})=>check(int(880,1110),int(1200,1300),pick(['+Z','-Z'])));
});

test('sections and body axes independently bind fitted parts and projected dimensions',()=>{
  const check=(width,height,front)=>{
    const {pack,reject}=exercise(frame(width,height,front),'compact-rd');
    const [,spec,assembly,body]=pack.sheets;
    const tags=assembly.labels.filter(l=>l.kind==='section-tag');
    assert.deepEqual(tags.map(l=>l.text).sort(),['А','А','Б','Б']);
    assert.ok(assembly.labels.some(l=>l.text==='Глубина    8 + 187 + 3 + 22 = 220'));
    assert.deepEqual(assembly.labels.filter(l=>l.kind==='clear-height').map(l=>l.text),[String(height-764),'350','350']);
    const shelves=assembly.primitives.rects.filter(r=>r.view==='side' && r.identity.includes('/shelf-'));
    assert.equal(shelves.length,2);
    assert.ok(shelves.every(r=>r.layer==='HIDDEN' && r.style==='dashed'));
    const positions=spec.tables.find(t=>t.id==='rd-hardware-1').rows;
    assert.deepEqual(positions.map(r=>r[0]),['Ф1','Ф2','Ф3','Ф4','Ф5']);
    assert.deepEqual(positions.map(r=>r[5]),['компл.','компл.','компл.','шт.','шт.']);
    assert.deepEqual(body.tables.find(t=>t.id==='rd-local-1').rows,positions.map(row=>row.slice(0,4)));
    const axes=s=>s.tables.find(t=>t.id==='rd-axes-1').rows;
    assert.deepEqual(axes(body)[0],['Ф1','2×10','16 / '+(width-16),
      [86,118,height/2-16,height/2+16,height-118,height-86].join(' / ').replaceAll('.',','),'158']);
    assert.equal(axes(body)[1][3],'7');
    const hasWitness=body.primitives.lines.some(l=>l.layer==='DIMENSION' && l.x2===43.5 &&
      Math.abs(l.x1-(body.sourceCoverage.x-1))<.01);
    assert.ok(hasWitness);
    reject('RD_WORKING_AXIS',s=>{s[3].primitives.circles.find(c=>c.view==='working-axis').cy++;});
    reject('RD_DATA',s=>{axes(s[3])[0][4]='0';});
    reject('RD_DIMENSION_INK',s=>{s[3].primitives.lines.find(l=>l.layer==='DIMENSION' && l.x2===43.5).x1--;});
    reject('RD_STATION',s=>{const lines=s[2].primitives.lines; lines.push({...lines.find(l=>l.view==='cut-arrow')});});
    reject('RD_HEIGHT_CHAIN',s=>{s[2].labels.find(l=>l.kind==='clear-height').text='0';});
    reject('RD_GEOMETRY',s=>{s[2].primitives.rects.find(r=>r.view==='side' && r.layer==='HIDDEN').style='thin';});
  };
  check(1080,1240,'+Z');
  property('section directions and fitted datums',4,({int,pick})=>
    check(int(870,1080),int(600,675)*2,pick(['+Z','-Z'])));
});

test('printed stock preserves narrow reveals after stroke expansion',()=>{
  const check=(width,height,front)=>{
    const recipe=frame(width,height,front);
    for(const layout of ['detailed','compact-rd']) {
      const {pack,reject}=exercise(recipe,layout);
      const sheet=pack.sheets.find(s=>s.kind===(layout==='detailed'?'overview':'rd-assembly'));
      const leaves=sheet.primitives.rects.filter(r=>r.layer==='CONTOUR' && r.identity?.includes('/door-') &&
        r.h>height*sheet.scaleRatio*.9 && r.w>width*sheet.scaleRatio*.25).sort((a,b)=>a.x-b.x);
      assert.equal(leaves.length,2);
      // Read the actual SVG attributes, not the nominal model rectangles.
      const ink=Array.from(svg(sheet).matchAll(/<rect [^>]+>/g),([node])=>{
        const attr=k=>Number(node.match(new RegExp(' '+k+'="([^"]+)"'))?.[1]);
        const half=attr('stroke-width')/2;
        return {left:attr('x')-half,right:attr('x')+attr('width')+half,h:attr('height')+2*half};
      });
      const [left,right]=leaves.map(p=>ink.find(r=>Math.abs(r.left-p.x)<.002 && Math.abs(r.h-p.h)<.002));
      assert.ok(left && right && Math.abs(right.left-left.right-3*sheet.scaleRatio)<.011);
      const change=(s,v)=>s[sheet.sheetNumber-1].primitives.rects.find(r=>r.identity===leaves[0].identity).innerStrokeMm=v;
      reject('PRINT_STROKE',s=>change(s,.62));
      reject('PRINT_STROKE',s=>change(s,undefined));
    }
  };
  check(1080,1240,'+Z');
  property('printed ink bounds',2,({int,pick})=>check(int(910,1110),int(1200,1280),pick(['+Z','-Z'])));
});

test('magnetic section and pressure marks use the through projection of the actual drilling',()=>{
  const check=(w,h,sign,axis)=>{
    const recipe=frame(w,h,sign,.25);
    for(const f of recipe.fittings.filter(f=>f.kind==='ejector')) {
      const [b]=f.bores;
      b.at[1]=axis;
      f.mechanism='magnetic';
      f.requiredMemberPatterns=['956A1002','955.1008'];
      f.panelIds=[b.panelId,b.at[0]<w/2?'rack/door-left':'rack/door-right'];
    }
    for(const layout of ['compact-rd','detailed']) {
      const {pack,reject}=exercise(recipe,layout);
      const detailed=layout==='detailed';
      const index=detailed?4:3;
      const sect=pack.sheets[index],notes=sect.labels.map(l=>l.text);
      assert.ok(notes.includes('Дно – фасад   0,25 мм'));
      assert.ok(notes.includes('Фасад – пластина   '+String(axis-6.75).replace('.',',')+' мм'));
      const strike=s=>s.primitives.rects.find(r=>r.name===(detailed?'strike-5':'strike-1'));
      assert.equal(strike(sect).h,detailed?65:13);
      reject('TIP_SECTION',s=>{strike(s[index]).y+=.1;});
      reject('TIP_INK',s=>{s[index].primitives.lines.find(l=>l.name==='axis-1').y1++;});
      reject('TIP_LABEL',s=>{s[index].labels.find(l=>l.text.startsWith('Дно – фасад')).text='0';});
      if(!detailed) continue;
      const [,spec,,view,,module]=pack.sheets;
      assert.equal(spec.tables.find(t=>t.id==='spec-bands').rows[0][1],'36');
      assert.deepEqual(view.labels.filter(l=>l.kind==='section-tag').map(l=>l.text),['А','А']);
      assert.deepEqual(view.tables.find(t=>t.id==='press-axes').rows.map(r=>r[1]),[w/2-45,w/2+45].map(v=>String(v).replace('.',',')));
      const heights=s=>s.dimensions.filter(d=>d.chainId.startsWith('section-opening-'));
      assert.deepEqual(heights(sect).map(d=>d.valueMm),[h-764,350,350]);
      assert.equal(module.primitives.rects.filter(r=>r.view==='side' && r.identity?.includes('/shelf-') &&
        r.layer==='HIDDEN' && r.style==='dashed').length,2);
      assert.ok(module.labels.some(l=>l.text==='Вид слева'));
      reject('PRESS_AXIS',s=>{s[3].primitives.circles.find(c=>c.view==='press').cx++;});
      reject('SECTION_OPENING',s=>{heights(s[4])[1].endMm++;});
      reject('MODULE_DIRECTION',s=>{s[5].labels.find(l=>l.text==='Вид слева').text='Справа';});
    }
  };
  check(1080,1220,'+Z',7);
  property('strike envelope from physical bores',3,({int,pick})=>
    check(int(465,545)*2,int(590,720)*2,pick(['+Z','-Z']),int(28,34)/4));
});

test('entry faces separate through holes from blind bores and mirror the hinge cups',()=>{
  const check=(w,h)=>{
    const {pack,reject}=exercise(frame(w,h),'detailed');
    for(const i of [6,7,11,12]) {
      const s=pack.sheets[i],words=s.labels.filter(l=>l.kind==='drill-side').map(l=>l.text);
      assert.ok(words.some(t=>t.startsWith('Снаружи')));
      assert.ok(words.some(t=>t.startsWith('Изнутри')));
      const faces=s.primitives.rects.filter(r=>r.view?.endsWith('-entry'));
      const holes=s.primitives.circles.filter(c=>c.view?.endsWith('-entry'));
      assert.equal(faces.length,i<8?2:1);
      if(i<8) {
        assert.equal(holes.filter(c=>c.layer==='BAND').length,4);
        assert.ok(words.includes('Двойное кольцо — сквозной проход Ø8. Потай отдельно не задан.'));
      } else {
        assert.equal(faces[0].view,'reverse-entry');
        assert.equal(holes.filter(c=>c.r===17.5*s.scaleRatio).length,3);
      }
    }
    reject('CARD_DRILL_SIDE',s=>{s[7].labels.find(l=>l.kind==='drill-side').text='Изнутри';});
    reject('CARD_DRILL_SIDE',s=>{s[6].primitives.lines.find(l=>l.view?.endsWith('-entry')).x2--;});
    reject('CARD_DRILL_SIDE',s=>{s[12].primitives.circles.find(c=>c.view==='reverse-entry').cx++;});
  };
  check(1140,1240);
  property('opposite entry sheets',3,({int})=>check(int(1140,1190),int(590,620)*2));
});

test('open pocket section measures the carrier and shelf from different faces',()=>{
  const check=(w,h,gap)=>{
    const recipe=frame(w,h);
    for(const p of recipe.assemblies[0].panels.filter(p=>p.role==='shelf')) {
      p.faceSizeMm[0]-=2*gap;
      p.panelOriginMm[0]+=gap;
      p.worldMinMm[0]+=gap;
      p.worldMaxMm[0]-=gap;
    }
    for(const f of recipe.fittings.filter(f=>f.kind==='shelfSupport')) {
      f.diagnosticStud='2574 50';
      f.panelIds=f.bores.map(b=>b.panelId);
    }
    const {pack,reject}=exercise(recipe,'detailed');
    const section=o=>o.view==='flipper-section';
    const s=pack.sheets[10],words=s.labels.filter(l=>l.kind==='flipper-section').map(l=>l.text);
    for(const label of ['От стойки   6,5','От торца полки   '+String(6.5-gap).replace('.',','),
      'Зазор '+String(gap).replace('.',','),'Остаток 4 мм']) assert.ok(words.includes(label),label);
    const [,shelf]=s.primitives.polygons.filter(section);
    assert.equal(shelf.points.length,6);
    assert.equal(shelf.points[0][0],shelf.points[5][0]);
    assert.equal(shelf.points[5][1]-shelf.points[0][1],10);
    assert.equal(s.primitives.circles.filter(c=>c.view==='reverse-entry').length,4);
    reject('CARD_FLIPPER_SECTION',pages=>{pages[10].primitives.polygons.filter(section)[1].points[5][0]++;});
    reject('CARD_FLIPPER_SECTION',pages=>{pages[10].labels.find(l=>l.kind==='flipper-section').text='5';});
    reject('CARD_FLIPPER_SECTION',pages=>{pages[10].primitives.lines.find(l=>section(l)&&l.style==='dashed').y2--;});
    reject('CARD_FLIPPER_SECTION',pages=>{pages[10].primitives.lines.find(l=>section(l)&&l.layer==='HATCH').x1++;});
  };
  check(1140,1240,1);
  property('shelf section datums',3,({int,pick})=>check(int(1140,1190),int(590,620)*2,pick([.5,.75,1])));
});
