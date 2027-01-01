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
function frame(width=1080,height=1240,frontFacing='+Z') {
  const id='rack',depth=220,transfer=makeAssemblyTransfer({id,widthMm:width,heightMm:height,
    depthMm:187,originMm:[0,0,25],clearHeights:[height-764,350,350],
    doors:{mode:'overlay-double',gapMm:3,thicknessMm:22,perimeterGapMm:2,centerGapMm:3}});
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
