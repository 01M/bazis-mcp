import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {golaSurvey} from '../fixtures/kitchen-gola.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {buildMeasuredDrawingPack as build} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack as verify} from '../scripts/measured-drawings-verify.mjs';
import {renderDrawingSheetSvg as svg,renderDrawingSheetDxf as dxf} from '../scripts/measured-drawings-render.mjs';

function review(recipe,paperFormat) {
  const pack=build(recipe,{paperFormat});
  assert.deepEqual(verify(recipe,pack).issues,[]);
  function reject(code,change) {
    const copy=structuredClone(pack);
    change(copy);
    assert.ok(verify(recipe,copy).issues.some(i=>i.code===code),code);
  }
  return {pack,reject};
}
const sheet=(p,kind)=>p.sheets.find(s=>s.kind===kind);
const card=p=>p.sheets.find(s=>s.kind==='panel'&&s.primitives.rects.some(r=>r.segments));
const labels=(p,kind)=>p.sheets.filter(s=>s.kind==='module').flatMap(s=>s.labels.filter(l=>l.kind===kind));

test('Gola profiles, open notches and rails survive both card orientations and the vector renderers',()=>{
  function check(frontFacing,paperFormat) {
    const {recipe}=compileMeasuredDraftRecipe(golaSurvey(),{frontFacing});
    const {pack,reject}=review(recipe,paperFormat);
    assert.deepEqual(pack.workshop.golaProfiles.map(p=>[p.type,p.lengthM,p.pieces[0].bottomYmm]),
      [['L',.6,845],['C',.6,415]]);
    const c=card(pack),notches=c.primitives.rects.filter(r=>r.cutoutSign);
    assert.equal(c.sourceCoverage.rotated,true);
    assert.deepEqual(notches.map(r=>r.segments.length),[2,3]);
    for(const [x,y,u,v] of notches.flatMap(r=>r.segments)) {
      assert.ok(svg(c).includes('<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'"'));
      const values=[10,x,20,Math.round((c.paperMm[1]-y)*1000)/1000,30,0,11,u,21,Math.round((c.paperMm[1]-v)*1000)/1000];
      assert.ok(dxf(c).replaceAll('\r','').includes(values.join('\n')));
    }
    reject('NOTCH_OUTLINE',q=>card(q).primitives.rects.find(r=>r.cutoutSign).segments.pop());
    reject('NOTCH_OUTLINE',q=>{
      const r=card(q).primitives.rects.find(r=>r.cutoutSign);
      r.segments.push([r.x,r.y,r.x+r.w,r.y]);
    });
    reject('RAIL_PLAN',q=>sheet(q,'overview').primitives.rects.find(r=>r.kitchen==='rail').x++);
    reject('KITCHEN_PROJECTION',q=>sheet(q,'sections').primitives.polygons.find(r=>r.kitchen==='C1').points[2][0]++);
    reject('WORKSHOP_EXPORT',q=>q.workshop.golaProfiles[0].pieces[0].gripMm++);
    for(const grip of ['30','36']) reject('GOLA_LABEL',q=>{
      const label=labels(q,'gola')[0];
      label.text=label.text.replace(grip,'31');
    });
    reject('WORKSHOP_TABLE',q=>q.sheets.flatMap(s=>s.tables).find(t=>t.id==='work-gola-1').rows[1][5]='35');
  }
  check('+Z','A4');
  check('-Z','A3');
});

// Hand-dimensioned cutting and assembly views. No TypeScript compiler or
// native builder participates in the source-only drawing mutation controls.
function kitchen(shaft,width,drop) {
  const recipe={frontFacing:'+Z',projectBoundsMm:{width:1800+width,height:1650,depth:600},
    assemblies:[],fittings:[]};
  function unit(id,x,w,h=820) {
    const a={id,blockOriginMm:[x,0,0],panels:[],spec:{widthMm:w,heightMm:h,depthMm:560,
      panelThicknessMm:16,plinth:{heightMm:100},countertop:{thicknessMm:38,frontMm:40}}};
    recipe.assemblies.push(a);
    return a;
  }
  function add(a,id,x,y,z,w,h,d,normal='flat') {
    const side=normal==='side',flat=normal==='flat',t=side?w:flat?h:d;
    const X=a.blockOriginMm[0]+x;
    const p={identity:a.id+'/'+id,panelId:id,role:side?'side':id,material:'MDF '+t,
      finishedThicknessMm:t,coreThicknessMm:t,textureOrientation:0,bands:[],
      faceSizeMm:side?[d,h,w]:flat?[w,d,h]:[w,h,d],worldMinMm:[X,y,z],worldMaxMm:[X+w,y+h,z+d],
      localX:side?[0,0,1]:[1,0,0],localY:flat?[0,0,-1]:[0,1,0],localZ:side?[-1,0,0]:flat?[0,1,0]:[0,0,1],
      frontPlaneZ:z+d,panelOriginMm:[side?x+w:x,y,flat?z+d:z]};
    a.panels.push(p);
    return p;
  }
  const left=unit('left',0,600),dw=unit('dw',600,width),right=unit('right',600+width,600);
  const tower=unit('tower',1200+width,600,1650);
  for(const a of [left,right,tower]) {
    add(a,'side-left',0,100,0,16,a.spec.heightMm-100,560,'side');
    add(a,'side-right',584,100,0,16,a.spec.heightMm-100,560,'side');
    add(a,'bottom',16,100,a===tower?shaft:0,568,16,560-(a===tower?shaft:0));
  }
  const shared=['left','dw','right'];
  add(left,'countertop',0,820,0,1200+width,38,600).sharedAssemblyIds=shared;
  const toe=add(left,'plinth',0,0,494,1200+width,100,16,'vertical');
  toe.sharedAssemblyIds=shared;
  toe.grooves=[{name:'Dishwasher relief',sign:'DW-600-'+width+'-'+drop+'-16',axis:0,through:true,
    startMm:600,endMm:600+width,widthMm:drop,depthMm:16,centerMm:100-drop/2,
    worldMinMm:[600,100-drop,494],worldMaxMm:[600+width,100,510]}];
  add(dw,'dishwasher-facade',2,102,562,width-4,716,18,'vertical');
  dw.spec.dishwasher={plinthDropMm:drop,openingWidthMm:width,pivotHeightMm:180,pivotInsetMm:36};
  delete tower.spec.countertop;
  tower.spec.applianceStack={inletHeightMm:40,shaftDepthMm:shaft,minVentAreaMm2:20000,
    bays:[{kind:'oven',widthMm:568,heightMm:600,depthMm:480},
      {kind:'microwave',widthMm:568,heightMm:902,depthMm:480}]};
  add(tower,'plinth',0,0,494,600,60,16,'vertical');
  add(tower,'appliance-support-1',16,716,shaft,568,16,560-shaft).role='appliance-support';
  add(tower,'top',16,1634,shaft,568,16,560-shaft);
  return recipe;
}

test('appliance drawings keep the lowered toe board, shared ownership and the actual shaft section',()=>{
  const {pack,reject}=review(kitchen(50,600,24),'A4');
  assert.deepEqual(pack.workshop.applianceBays.map(b=>[b.kind,b.bottomYmm]),
    [['dishwasher',0],['oven',116],['microwave',732]]);
  assert.equal(pack.workshop.panels.filter(p=>p.name==='Столешница').length,1);
  const vent=pack.workshop.ventilation[0];
  assert.equal(vent.shaftAreaMm2,28400);
  assert.equal(vent.outletAreaMm2,71922.032);
  const sec=sheet(pack,'sections');
  const toe=sec.primitives.rects.find(r=>r.cut==='Б'&&r.identity==='left/plinth');
  assert.ok(Math.abs(toe.h-76*sec.scaleRatio)<.006);
  reject('SECTION_MATERIAL',p=>sheet(p,'sections').primitives.rects.find(r=>r.cut==='Б'&&r.identity==='left/plinth').h++);
  reject('KITCHEN_PROJECTION',p=>sheet(p,'sections').primitives.rects.find(r=>r.kitchen==='shaft').w++);
  reject('PLINTH_RELIEF',p=>sheet(p,'overview').primitives.rects.find(r=>r.kitchen==='plinth-drop').w++);
  reject('MODULE_SHARED_STOCK',p=>sheet(p,'module').labels.find(l=>l.kind==='shared-stock').text='—');
  reject('WORKSHOP_TABLE',p=>p.sheets.flatMap(s=>s.tables).find(t=>t.id==='work-vents-1').rows[0][4]='0');
  reject('WORKSHOP_EXPORT',p=>p.workshop.applianceBays[1].support='М04.01');
});

test('printed installation datums match the recipe independently of the workshop schedule',()=>{
  function check(height,inset,drop,shaft,paperFormat) {
    const recipe=kitchen(shaft,600,drop);
    const dw=recipe.assemblies[1].spec.dishwasher;
    Object.assign(dw,{pivotInsetMm:inset,pivotHeightMm:height});
    const {pack,reject}=review(recipe,paperFormat);
    const bay=pack.workshop.applianceBays[0];
    assert.deepEqual([bay.pivotHeightMm,bay.pivotHeightDatum,bay.pivotInsetMm,bay.pivotInsetDatum],
      [height,'floor',inset,'carcass-front-inward']);
    for (const key of ['pivotHeightMm','pivotInsetMm','plinthDropMm'])
      reject('WORKSHOP_EXPORT',p=>p.workshop.applianceBays[0][key]++);
    reject('WORKSHOP_EXPORT',p=>p.workshop.ventilation[0].outletAreaMm2=568*shaft);
    for (const index of [1,2,3,4,5,6])
      reject('WORKSHOP_TABLE',p=>p.sheets.flatMap(s=>s.tables).find(t=>t.id==='work-vents-1').rows[0][index]='0');
    function wrong(kind,index,from,to,code) {
      reject(code,p=>{
        const label=labels(p,kind)[index];
        label.text=label.text.replace(from,to);
      });
    }
    wrong('dishwasher',1,String(height),String(height+5),'DISHWASHER_LABEL');
    wrong('dishwasher',1,String(drop),String(drop+10),'DISHWASHER_LABEL');
    wrong('dishwasher',2,String(inset),String(inset+1),'DISHWASHER_LABEL');
    wrong('dishwasher',2,'корпуса','фасада','DISHWASHER_LABEL');
    wrong('vent',0,String(shaft),String(shaft+1),'VENT_LABEL');
    wrong('vent',0,'40','39','VENT_LABEL');
    const module=pack.sheets.find(s=>s.sourceCoverage.assemblyId==='dw' && s.kind==='module');
    assert.match(svg(module),new RegExp('корпуса вглубь '+inset+' мм'));
    assert.match(dxf(module),new RegExp('корпуса вглубь '+inset+' мм'));
  }
  check(180,36,24,50,'A4');
  property('installation dimensions on paper',4,({int,pick})=>
    check(int(150,300),int(0,85),int(12,42),int(42,70),pick(['A3','A4'])));
});

test('property: appliance stock and projected service passages are paper independent',()=>{
  property('plinth cut and vent through different formats',6,({int,pick})=>{
    const shaft=int(40,70),width=pick([450,600]),drop=int(12,42);
    const recipe=kitchen(shaft,width,drop);
    const a=review(recipe,'A4').pack,b=review(recipe,'A3').pack;
    assert.deepEqual(a.workshop,b.workshop);
    assert.equal(a.workshop.ventilation[0].shaftAreaMm2,568*shaft);
    assert.equal(a.workshop.ventilation[0].outletAreaMm2,(568000*shaft+2*(568+shaft)*35212)/1000);
    assert.equal(a.workshop.applianceBays[0].widthMm,width);
    const section=sheet(a,'sections');
    const r=section.primitives.rects.find(r=>r.cut==='Б'&&r.identity==='left/plinth');
    assert.ok(Math.abs(r.h-(100-drop)*section.scaleRatio)<.006);
  });
});
