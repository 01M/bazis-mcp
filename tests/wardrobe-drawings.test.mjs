import test from 'node:test';
import assert from 'node:assert/strict';
import {ledStock} from '../fixtures/led-stock.mjs';
import {rail} from '../fixtures/wardrobe-rail.mjs';
import {property} from '../fixtures/property.mjs';
import {compileLedChannels} from '../scripts/led-channels.mjs';
import {compileWardrobeRails} from '../scripts/wardrobe-rails.mjs';
import {buildMeasuredDrawingPack as build} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack as verify} from '../scripts/measured-drawings-verify.mjs';
import {renderDrawingSheetSvg,renderDrawingSheetDxf} from '../scripts/measured-drawings-render.mjs';

// Independent dimensioned drawing stock, usable without dist or packages.
function example(angle=100,topDepth=7) {
  const assemblies=ledStock(),[a]=assemblies,[top]=a.panels;
  const bar=rail('lift','pantograph','short-clothing');
  bar.motionProfileRef.sweepDeg=angle;
  bar.axisYmm=1950;
  a.spec.wardrobeRails=[bar];
  a.spec.ledChannels[2].depthMm=topDepth;
  Object.assign(top,{material:'Board',coreThicknessMm:18,bands:[],textureOrientation:0});
  a.panels.push({...top,panelId:'bottom',role:'bottom',identity:'case/bottom',
    panelOriginMm:[18,0,650],worldMinMm:[18,0,0],worldMaxMm:[782,18,650]});
  function add(panelId,role,x,z,w,d) {
    const side=role==='side',t=side?w:d;
    a.panels.push({panelId,identity:'case/'+panelId,role,material:'Board',bands:[],textureOrientation:0,
      coreThicknessMm:t,finishedThicknessMm:t,faceSizeMm:[side?d:w,2350,t],frontPlaneZ:z+d,
      panelOriginMm:[side?x+w:x,0,z],localX:side?[0,0,1]:[1,0,0],localY:[0,1,0],localZ:side?[-1,0,0]:[0,0,1],
      worldMinMm:[x,0,z],worldMaxMm:[x+w,2350,z+d]});
  }
  add('side-left','side',0,0,18,650);
  add('side-right','side',782,0,18,650);
  add('back','back',18,15,764,6);
  add('door-left','door',2,652,796,16);
  Object.assign(a.panels.at(-1),{hingeSide:'left',openingAngleDeg:90});
  return {frontFacing:'+Z',projectBoundsMm:{width:800,height:2450,depth:668},assemblies,fittings:[],
    wardrobeRails:compileWardrobeRails(assemblies,'+Z'),...compileLedChannels(assemblies,'+Z').schedule};
}

function review(recipe,paperFormat) {
  const pack=build(recipe,{paperFormat});
  assert.deepEqual(verify(recipe,pack).issues,[]);
  function reject(code,edit) {
    const altered=structuredClone(pack);
    edit(altered);
    assert.ok(verify(recipe,altered).issues.some(i=>i.code===code),code);
  }
  return {pack,reject};
}
const sheet=(p,kind)=>p.sheets.find(s=>s.kind===kind);
const table=(p,id)=>p.sheets.flatMap(s=>s.tables).find(t=>t.id===id);
const sections=p=>sheet(p,'profiles');
const equipment=p=>sheet(p,'equipment');

test('every cutter and every local web has independent ink and a machining record',()=>{
  const {pack,reject}=review(example(),'A4');
  const rows=table(pack,'groove-sections').rows;
  assert.deepEqual(rows.map(r=>[r[0],...r.slice(-3)]),[
    ['П1','—','7','11'],['П2','—','7','11'],['П3','7','—','11'],['П3 / П1','7','7','4']]);
  assert.deepEqual(pack.workshop.machining.map(g=>g.role),['led','led','led','cable-entry']);
  assert.deepEqual(pack.workshop.machining[0].opposing,[{opId:'above',overlapMm:[[82,282],[113,127]],webMm:4}]);
  reject('WORKSHOP_EXPORT',p=>p.workshop.machining[0].opposing[0].webMm++);
  reject('GROOVE_SECTION_TABLE',p=>table(p,'groove-sections').rows[3][6]='11');
  reject('GROOVE_SECTION_INK',p=>sections(p).primitives.rects.find(v=>v.section==='П2').h++);
  reject('GROOVE_SECTION_INK',p=>sections(p).primitives.rects.find(v=>v.section==='П3 / П1'&&v.layer==='CONTOUR').y++);
  reject('GROOVE_SECTION_MISSING',p=>p.sheets.splice(p.sheets.indexOf(sections(p)),1));
  reject('CARD_GROOVE_GEOMETRY',p=>sheet(p,'panel').primitives.rects.find(v=>v.detail==='П2').style='solid');
  reject('PANEL_SHEET_GROOVES_MISMATCH',p=>sheet(p,'panel').sourceCoverage.grooves[2].opId='under2');
});

test('wiring vertices, cable entry, driver and plug remain linked to the same assembly',()=>{
  const recipe=example(), {pack,reject}=review(recipe,'A3');
  const w=pack.workshop;
  assert.equal(w.hardware.length,0);
  assert.equal(w.ledProfiles.length,3);
  assert.equal(w.ledStrips.length,3);
  assert.equal(w.ledDrivers[0].loadW,7.2);
  assert.deepEqual(w.cables[2].routeMm[2],[390,2380,530]);
  assert.equal(table(pack,'site-cable-1').rows[2][3],'М01.01 · В4');
  reject('WORKSHOP_EXPORT',p=>p.workshop.ledStrips[1].lengthMm++);
  reject('WORKSHOP_EXPORT',p=>p.workshop.ledDrivers[0].electricalProfileRef.socketMm[0]++);
  reject('WORKSHOP_EXPORT',p=>p.workshop.cables[2].routeMm[2][0]++);
  for(const [id,n,i] of [['power',0,6],['service',0,4],['cable',2,3],['wire',2,5]])
    reject('INSTALLATION_ROWS',p=>table(p,'site-'+id+'-1').rows[n][i]='—');
  const route=p=>p.sheets.find(s=>s.tables.some(t=>t.id==='site-wire-1'));
  reject('DRIVER_PROJECTION',p=>route(p).primitives.rects.find(v=>v.view===1).y++);
  reject('CABLE_PROJECTION',p=>route(p).primitives.lines.find(v=>v.view===2).x1++);
  w.cables[2].routeMm[2][0]++;
  assert.equal(recipe.ledChannels[2].cable.routeMm[2][0],390);
});

test('the lowered hanging envelope stays vertical and the arc continues beyond a quarter turn',()=>{
  const {pack,reject}=review(example(),'A4');
  const s=equipment(pack);
  assert.equal(pack.workshop.pantographs.length,1);
  assert.equal(pack.workshop.wardrobeRails.length,0);
  assert.deepEqual(s.primitives.arcs.map(a=>[a.startDeg,a.endDeg]),[[270,360],[0,10]]);
  assert.equal(s.primitives.rects.find(r=>r.rail==='clothing-1').h,850*s.scaleRatio);
  assert.ok(renderDrawingSheetSvg(s).includes('Нагрузка'));
  assert.ok(renderDrawingSheetDxf(s).includes('ARC'));
  reject('WORKSHOP_EXPORT',p=>p.workshop.pantographs[0].cutLengthMm++);
  reject('RAIL_CAPTION',p=>equipment(p).labels.find(l=>l.kind==='rail-note').text='Подтверждено');
  reject('RAIL_PAGE',p=>p.sheets.splice(p.sheets.indexOf(equipment(p)),1));
  reject('RAIL_DIMENSIONS',p=>table(p,'rail').rows[11][1]='25');
  reject('PANTOGRAPH_TRAJECTORY',p=>equipment(p).primitives.arcs[1].endDeg++);
  reject('RAIL_LINKAGE',p=>equipment(p).primitives.lines.find(l=>l.rail==='handle-1').y2++);
  reject('RAIL_PROJECTION',p=>equipment(p).primitives.rects.find(v=>v.rail==='clothing-1').h++);
});

test('property: paper-invariance',()=>{
  property('paper-invariance',10,r=>{
    const recipe=example(r.int(30,115),r.int(3,7));
    const top=recipe.assemblies[0].panels[0];
    top.grooves=r.shuffle(top.grooves);
    const packs=['A3','A4'].map(p=>review(recipe,p).pack);
    assert.equal(JSON.stringify(packs[0].workshop),JSON.stringify(packs[1].workshop));
    assert.deepEqual(table(packs[0],'rail').rows,table(packs[1],'rail').rows);
    assert.deepEqual(table(packs[0],'groove-sections').rows,table(packs[1],'groove-sections').rows);
  });
});

test('a rotated card continues every slot and perpendicular web without clipping the drill table',()=>{
  const recipe=example(),a=recipe.assemblies[0];
  const panel=a.panels.find(p=>p.panelId==='side-left');
  const slots=Array.from({length:21},(_,i)=>{
    const centerMm=125+100*i,opId='h'+i;
    return {opId,role:'led',sign:opId,name:opId,axis:0,startMm:55,endMm:580,centerMm,
      depthMm:6,highFace:false,widthMm:14,worldMinMm:[12,centerMm-7,55],worldMaxMm:[18,centerMm+7,580]};
  });
  slots.push({opId:'v',role:'led',sign:'v',name:'v',axis:1,startMm:90,endMm:2200,centerMm:200,
    depthMm:8,highFace:true,widthMm:16,worldMinMm:[0,90,192],worldMaxMm:[8,2200,208]});
  slots.push({opId:'hole',role:'cable-entry',sign:'hole',name:'hole',axis:1,startMm:318,endMm:332,centerMm:610,
    depthMm:18,highFace:true,widthMm:14,through:true,worldMinMm:[0,318,603],worldMaxMm:[18,332,617]});
  panel.grooves=slots;
  for(const format of ['A3','A4']) {
    const {pack,reject}=review(recipe,format);
    const card=pack.sheets.find(p=>p.kind==='panel'&&p.sourceCoverage.panelIdentities.includes(panel.identity));
    assert.equal(card.sourceCoverage.rotated,true);
    const pages=pack.sheets.filter(p=>p.kind==='profiles'&&p.sourceCoverage.profileIndex===card.sourceCoverage.profileIndex);
    const rows=pages.flatMap(s=>s.tables[0].rows);
    assert.equal(rows.length,43);
    assert.deepEqual(rows.at(-1),['П22 / П21','Встречные · по X','2118 … 2132','442 … 458','8','6','4']);
    reject('CARD_OPERATIONS',p=>sheet(p,'machining').tables[0].rows.pop());
    reject('CUTOUT_CARD_GEOMETRY',p=>p.sheets[card.sheetNumber-1].primitives.rects.find(r=>r.cutoutSign==='hole').y++);
  }
});
