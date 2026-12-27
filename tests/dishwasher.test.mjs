import test from 'node:test';
import assert from 'node:assert/strict';
import {modernKitchen} from '../fixtures/modern-kitchen.mjs';
import {property} from '../fixtures/property.mjs';
import {analyzeOpeningKinematics} from '../scripts/opening-kinematics.mjs';
import {dishwasherDoor,dishwasherViews,verifyDishwasherVolume} from '../scripts/dishwasher.mjs';
import {dishwasherPlan} from '../scripts/dishwasher-plan.mjs';
import {diffMeasuredRecipes} from '../scripts/measured-diff.mjs';

const bounds={width:1800,height:858,depth:600};
const vector=(x,y,z)=>[x,y,z];
function row(w=600,drop=24) {
  const s={...modernKitchen(w).runs[1].levels[0].cabinet,widthMm:w,heightMm:820};
  s.dishwasher.plinthDropMm=drop;
  const leaf={panelId:'dishwasher-facade',role:'dishwasher-facade',identity:'gap/front',
    worldMinMm:[602,102,20],worldMaxMm:[598+w,818,38],localX:[1,0,0],localY:[0,1,0]};
  const a={id:'gap',spec:s,blockOriginMm:[600,0,40],panels:[leaf]};
  const b={...s,widthMm:600};
  delete b.dishwasher;
  const stock=(id,lo,hi,y)=>({panelId:id,identity:'left/'+id,
    sharedAssemblyIds:['left','gap','right'],localX:[1,0,0],localY:y,
    worldMinMm:lo,worldMaxMm:hi,faceSizeMm:[w+1200,hi[1]-lo[1],hi[2]-lo[2]]});
  const top=stock('countertop',[0,820,0],[1200+w,858,600],[0,0,-1]);
  top.faceSizeMm=[w+1200,600,38];
  const p=stock('plinth',[0,0,90],[1200+w,100,106],[0,1,0]);
  if (drop) p.grooves=[{name:'Dishwasher relief',sign:'DW-600-'+w+'-'+drop+'-16',through:true,
    axis:0,stopped:true,highFace:true,widthMm:drop,depthMm:16,startMm:600,endMm:600+w,centerMm:100-drop/2,
    worldMinMm:[600,100-drop,90],worldMaxMm:[600+w,100,106]}];
  return [{id:'left',spec:b,blockOriginMm:[0,0,40],panels:[p,top]},a,
    {id:'right',spec:b,blockOriginMm:[600+w,0,40],panels:[]}];
}
const verify=rows=>dishwasherViews(rows,false,bounds);

test('continuous lower pivot catches a transient toe collision in both signed axes',()=>{
  for (const facing of ['+Z','-Z','-X','+X']) {
    const axis=facing.endsWith('Z')?2:0,sign=facing.startsWith('+')?1:-1;
    const box=(id,y,h,z,d)=>{
      const a=vector(0,y,0),b=vector(596,y+h,596);
      a[axis]=Math.min(z*sign,(z+d)*sign); b[axis]=a[axis]+d;
      return {id,minMm:a,maxMm:b};
    };
    const door=dishwasherDoor(row()[1].spec,box('front',102,716,2,18),facing);
    assert.equal(door.pivotDepthMm,-36*sign);
    const result=analyzeOpeningKinematics({doors:[door],obstacles:[box('toe',0,100,-66,16)],stepDeg:15});
    assert.equal(result.ok,false);
    const angle=result.conflicts[0].firstConflictAngleDeg;
    assert.ok(angle>10 && angle<90);
    assert.equal(analyzeOpeningKinematics({doors:[door],obstacles:[box('toe',0,76,-66,16)]}).ok,true);
    assert.throws(()=>analyzeOpeningKinematics({doors:[door],doorLimiters:{front:5}}),/fully/);
  }
});

test('shared stock, pivot and explicit relief are required by the installed opening',()=>{
  for (const w of [450,600]) {
    const items=row(w);
    assert.equal(verify(items).get('right').panels.length,2);
    assert.equal(dishwasherPlan(items[1].spec).panels[0].sizeMm.x,w-4);
    assert.throws(()=>verify(row(w,0)),/fouls/);
    // 180 - sqrt(78² + 56² - 12²) = 84.73 mm above the floor
    // at the near boundary of the 2 mm clearance envelope.
    assert.throws(()=>verify(row(w,17)),/fouls/);
    verify(row(w,18));
    assert.throws(()=>dishwasherViews(row(w,28),false,bounds,undefined,20),/fouls/);
    const cornerRow=row(w,28);
    for (const a of cornerRow) a.wing='B';
    const corner={B:{spanMm:1800,depthMm:600},handleMm:{A:0,B:20}};
    assert.throws(()=>dishwasherViews(cornerRow,false,bounds,corner,1),/fouls/);
    for (const change of [
      ([a])=>a.panels[0].sharedAssemblyIds.reverse(),([a])=>a.panels[0].grooves[0].startMm++,
      ([a])=>a.panels[0].grooves[0].centerMm++,([a])=>a.panels[0].grooves[0].sign+='-wrong',
      ([a])=>a.panels[0].grooves[0].worldMinMm[1]++,([a])=>a.panels[1].worldMaxMm[0]--,
      ([a])=>a.panels[1].grooves=[{worldMinMm:[650,820,80],worldMaxMm:[770,858,120]}],
      ([a,b])=>b.panels[0].worldMinMm[0]++,([a,b])=>b.spec.dishwasher.minDepthMm=561,
      ([a,b])=>b.spec.dishwasher.minHeightMm=821,([a,b])=>b.spec.dishwasher.openingWidthMm=500,
      ([a,b])=>b.spec.dishwasher.pivotHeightMm=900,([a,b])=>b.spec.shelfCount=1,
      ([a,b,c])=>c.blockOriginMm[0]++,([a,b,c])=>c.panels.push(a.panels[0])
    ]) {
      const bad=row(w);
      change(bad);
      assert.throws(()=>verify(bad),/Dishwasher/);
    }
  }
  const onFarSupport=row();
  const slab=onFarSupport[0].panels[1];
  slab.grooves=[{worldMinMm:[1260,820,130],worldMaxMm:[1660,858,480],
    startMm:1260,endMm:1660,sign:'RECT-bowl-60-130-400-350-38-X1260'}];
  const cut=verify(onFarSupport).get('right').panels.find(p=>p.panelId==='countertop').grooves[0];
  assert.deepEqual([cut.startMm,cut.endMm,cut.sign],[60,460,'RECT-bowl-60-130-400-350-38']);
  slab.grooves[0].sign=cut.sign;
  assert.throws(()=>verify(onFarSupport),/shared cut/);
  property('dishwasher aperture',28,({int,pick})=>{
    const rows=row(pick([450,600]),int(18,50));
    verify(rows);
    rows[1].panels[0].worldMaxMm[pick([0,1,2])]+=int(1,50)/1000;
    assert.throws(()=>verify(rows),/applied front/);
  });
  property('dishwasher pull radius',18,({int,pick})=>{
    const pull=int(1,45),w=pick([450,600]);
    const drop=Math.ceil(Math.sqrt(78**2+(56+pull)**2-12**2)-78);
    dishwasherViews(row(w,drop),false,bounds,undefined,pull);
    assert.throws(()=>dishwasherViews(row(w,drop-1),false,bounds,undefined,pull),/fouls/);
  });
});

test('equipment keepout rejects foreign panels and mount datums while construction edits remain visible',()=>{
  const recipe={assemblies:row(),frontFacing:'-Z'};
  verifyDishwasherVolume(recipe);
  recipe.kitchenMotion={obstacles:[{id:'pipe',minMm:[620,200,500],maxMm:[645,700,550]}]};
  assert.throws(()=>verifyDishwasherVolume(recipe),/pipe obstructs/);
  delete recipe.kitchenMotion;
  const revised=structuredClone(recipe);
  revised.assemblies[1].spec.dishwasher.minDepthMm=552;
  assert.equal(diffMeasuredRecipes(recipe,revised).construction.changed[0].id,'gap');
  const other=recipe.assemblies[2].panels;
  other.push({worldMinMm:[601,110,45],worldMaxMm:[610,135,100]});
  assert.throws(()=>verifyDishwasherVolume(recipe),/obstructed/);
  other.pop();
  recipe.fittings=[{id:'tie',position:[800,520,550],panelIds:[],bores:[]}];
  assert.throws(()=>verifyDishwasherVolume(recipe),/obstructs/);
});
