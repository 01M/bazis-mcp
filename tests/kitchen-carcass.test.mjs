import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {verifyKitchenCarcass,kitchenKeepouts,verifyKitchenClearances} from '../scripts/kitchen-carcass.mjs';
import {compileCarcassJoinery} from '../scripts/measured-joinery.mjs';
import {compileHardwareBindings} from '../scripts/measured-hardware-bindings.mjs';
import {autoConnector} from '../fixtures/measured-magnetic.mjs';
import {validateFittingLayout} from '../scripts/measured-fittings.mjs';
import {cabinetFabrication} from '../scripts/cabinet-fabrication.mjs';
import {rotateAssembly} from '../scripts/measured-corner.mjs';

// Fixed examples in cabinet axes, independent of the compiled planner.
function cabinet(plus=false,shaft=50) {
  const spec={widthMm:600,heightMm:820,depthMm:560,panelThicknessMm:16,shelfCount:0};
  const asm={id:'wall/base',spec,blockOriginMm:[0,0,0],panels:[]};
  function add(id,x,y,z,w,h,d,normal='flat') {
    const flat=normal==='flat', side=normal==='side', rear=plus?560-z-d:z;
    const p={identity:asm.id+'/'+id,panelId:id,role:id,bands:[],
      localX:side?[0,0,1]:[1,0,0],localY:flat?[0,0,-1]:[0,1,0],
      localZ:side?[-1,0,0]:flat?[0,1,0]:[0,0,1],panelOriginMm:[x,y,z],
      frontPlaneZ:plus?rear+d:rear,worldMinMm:[x,y,rear],worldMaxMm:[x+w,y+h,rear+d]};
    asm.panels.push(p);
    return p;
  }
  add('side-left',0,0,0,16,820,560,'side');
  add('side-right',584,0,0,16,820,560,'side');
  add('bottom',16,shaft?100:0,0,568,16,560-shaft);
  if (shaft) {
    spec.plinth={heightMm:100,frontInsetMm:60};
    spec.shelfCount=1;
    spec.applianceStack={shaftDepthMm:shaft,inletHeightMm:40,minVentAreaMm2:20000,
      bays:[{kind:'oven',widthMm:568,heightMm:500,depthMm:470},
        {kind:'microwave',widthMm:568,heightMm:172,depthMm:340}]};
    add('plinth',16,0,60,568,60,16,'vertical');
    add('top',16,804,0,568,16,560-shaft);
    add('appliance-support-1',16,616,0,568,16,560-shaft);
  }
  return {asm,spec,add,recipe:{frontFacing:plus?'+Z':'-Z',assemblies:[asm]}};
}

test('rail stock, seam offsets and appliance openings follow the actual front',()=>{
  const stock=cabinetFabrication([
    {id:'rail-upright',role:'rail-upright',originMm:{x:16,y:740,z:544},sizeMm:{x:568,y:80,z:16}},
    {id:'rail-front',role:'rail-front',originMm:{x:16,y:804,z:28},sizeMm:{x:568,y:16,z:60}}
  ],1);
  assert.deepEqual(stock.frontBands.map(b=>[b.edge,b.widthMm,b.lengthMm]),[['bottom',16,568],['front',16,568]]);
  assert.deepEqual(stock.coreCutList.map(r=>r.faceDepthMm),[79,59]);
  property('rail seam projection',18,({pick,int})=>{
    const plus=pick([true,false]), upright=pick([true,false]), setback=int(20,30);
    const {spec,asm,add,recipe}=cabinet(plus,0);
    spec.top={mode:'rails',front:{insetMm:setback,depthMm:60,thicknessMm:16},
      rear:upright?{orientation:'vertical',heightMm:80,thicknessMm:16}:
        {orientation:'horizontal',depthMm:80,thicknessMm:16}};
    spec.countertop={frontMm:40,cutouts:[{id:'sink',xMm:50,frontMm:140,widthMm:500,depthMm:370,clearanceBelowMm:200}]};
    const front=add('rail-front',16,804,setback,568,16,60);
    const rear=upright?add('rail-upright',16,740,544,568,80,16,'vertical'):add('rail-rear',16,804,480,568,16,80);
    for (const p of [asm.panels[2],front,rear]) p.bands=[{edge:p===rear && upright?'bottom':'front'}];
    verifyKitchenCarcass(asm,plus);
    verifyKitchenClearances(recipe);
    const joint={idPrefix:'stud',catalogId:'fixture',sha256:'a'.repeat(64),kind:'connector',
      meshPolicy:'drilling-only',datumMode:'faceButt',seams:[{receiverPanelId:'wall/base/side-left',
        edgePanelId:rear.identity}],localBores:[
        {target:'receiver',fromFace:'mating',d:5,t:11,drillMode:2},
        {target:'edge',fromFace:'mating',d:8,t:30,drillMode:2}]};
    const offsets=upright?'seamOffsetsFromEndMm':'zOffsetsFromRearMm';
    const sites=compileCarcassJoinery([asm],[{...joint,[offsets]:[25]}],recipe);
    assert.deepEqual(sites[0].position,[16,upright?795:812,plus?(upright?8:25):(upright?552:535)]);
    assert.equal(validateFittingLayout(sites,[asm],recipe),2);
    assert.throws(()=>compileCarcassJoinery([asm],[{...joint,[offsets]:[80]}],recipe),/outside seam/);
    const cut=spec.countertop.cutouts[0];
    cut.frontMm=40+setback+59;
    assert.throws(()=>verifyKitchenClearances(recipe),/rail-front obstructs/);
    front.worldMinMm[2]+=0.001;
    assert.throws(()=>verifyKitchenCarcass(asm,plus),/rail-front/);
    front.worldMinMm[2]-=0.001;
    rear.bands=[];
    assert.throws(()=>verifyKitchenCarcass(asm,plus),/exposed edge/);
    rear.bands=[{edge:upright?'front':'bottom'}];
    assert.throws(()=>verifyKitchenCarcass(asm,plus),/exposed edge/);
    rear.bands=[{edge:upright?'bottom':'front'}];
    add('top',16,804,0,568,16,560);
    assert.throws(()=>verifyKitchenCarcass(asm,plus),/rail configuration/);
  });
});

test('pinned J10 follows each horizontal rail and cannot transfer to an upright or PAD',()=>{
  for (const plus of [true,false]) {
    const {spec,asm,add,recipe}=cabinet(plus,0);
    spec.top={mode:'rails',front:{insetMm:25,depthMm:80,thicknessMm:16},
      rear:{orientation:'horizontal',depthMm:80,thicknessMm:16}};
    const front=add('rail-front',16,804,25,568,16,80);
    const rear=add('rail-rear',16,804,480,568,16,80);
    const binding=(p,pad=false)=>({...autoConnector(pad),id:p.panelId,panelId:p.identity,
      frontInsetMm:20,rearInsetMm:25});
    const sites=compileHardwareBindings([asm],[binding(front),binding(rear)],recipe);
    assert.equal(validateFittingLayout(sites,[asm],recipe),24);
    assert.deepEqual(sites.map(f=>f.position[2]),[45,45,80,80,500,500,535,535].map(z=>plus?560-z:z));
    for (const p of [front,rear]) {
      assert.throws(()=>compileHardwareBindings([asm],[binding(p,true)],recipe),/PAD/);
      assert.throws(()=>compileHardwareBindings([asm],[{...binding(p),frontInsetMm:60}],recipe),/offsets/);
    }
    rear.role='drawer-front';
    assert.throws(()=>compileHardwareBindings([asm],[binding(rear)],recipe),/TARGET/);
    rear.role='rail-front';
    assert.throws(()=>compileHardwareBindings([asm],[binding(rear)],recipe),/TARGET/);
    rear.role='rail-rear';
    spec.top.rear.orientation='vertical';
    assert.throws(()=>compileHardwareBindings([asm],[binding(rear)],recipe),/TARGET/);
    front.worldMinMm[1]--; front.worldMaxMm[1]--;
    assert.throws(()=>compileHardwareBindings([asm],[binding(front)],recipe),/TARGET/);
  }
  property('rail drilling and signed insets',18,({int,pick})=>{
    const plus=pick([true,false]), {spec,asm,add,recipe}=cabinet(plus,0);
    const depthMm=int(55,115), insetMm=int(0,65);
    spec.top={mode:'rails',front:{depthMm,insetMm,thicknessMm:16},
      rear:{orientation:'horizontal',depthMm:80,thicknessMm:16}};
    const p=add('rail-front',16,804,insetMm,568,16,depthMm);
    const b={...autoConnector(false),panelId:p.identity,frontInsetMm:18,rearInsetMm:18};
    const resolve=()=>compileHardwareBindings([asm],[b],recipe);
    assert.equal(resolve()[0].position[2],plus?560-insetMm-18:insetMm+18);
    p.worldMinMm[1]-=0.001;
    assert.throws(resolve,/16 mm/);
  });
});

test('appliance heights, usable depth and both vent bottlenecks are mandatory',()=>{
  const check=change=>{
    const {asm,spec}=cabinet();
    verifyKitchenCarcass(asm,false);
    change(spec.applianceStack,asm);
    assert.throws(()=>verifyKitchenCarcass(asm,false),/Kitchen carcass/);
  };
  check(k=>k.inletHeightMm=35);
  check(k=>{k.minVentAreaMm2=28500;k.inletHeightMm=60});
  check(k=>delete k.minVentAreaMm2);
  check(k=>k.bays[0].widthMm=569);
  check(k=>k.bays[0].depthMm=510.001);
  check(k=>k.bays[0].heightMm=500.001);
  check(k=>{k.bays[0].heightMm+=1;k.bays[1].heightMm-=1});
  check((_,a)=>a.panels.at(-1).appliedSideGapMm=1);
  check((_,a)=>a.panels.at(-1).worldMaxMm[2]+=1);
  check((_,a)=>a.spec.countertop={thicknessMm:38});
  property('appliance shaft and supports',12,({int,pick})=>{
    const plus=pick([true,false]), shaft=int(36,85);
    const {asm}=cabinet(plus,shaft);
    verifyKitchenCarcass(asm,plus);
    asm.spec.applianceStack.shaftDepthMm-=1;
    assert.throws(()=>verifyKitchenCarcass(asm,plus),/bottom/);
  });
});

test('bays reject closure, drilling, mounts, runner boxes and mesh after either turn',()=>{
  for (const turn of [-1,0,1]) for (const plus of [true,false]) {
    const {asm,recipe}=cabinet(plus);
    const a=rotateAssembly(asm,turn,[1000,0,1000]);
    recipe.assemblies=[a];
    verifyKitchenClearances(recipe);
    const [inlet,shaft,oven]=kitchenKeepouts(recipe);
    const side=a.panels[0];
    assert.deepEqual(oven.max.map((x,k)=>x-oven.min[k]),turn?[470,500,568]:[568,500,470]);
    assert.equal(inlet.min[1],60);
    assert.equal(shaft.max[1],820);
    const mid=oven.min.map((v,k)=>(v+oven.max[k])/2);
    a.panels.push({identity:'foreign',worldMinMm:mid,worldMaxMm:oven.max});
    assert.throws(()=>verifyKitchenClearances(recipe),/foreign obstructs/);
    a.panels.pop();
    a.panels.push({identity:'cap',worldMinMm:[shaft.min[0],820,shaft.min[2]],
      worldMaxMm:[shaft.max[0],836,shaft.max[2]]});
    assert.throws(()=>verifyKitchenClearances(recipe),/cap obstructs/);
    a.panels.at(-1).worldMinMm[1]+=10;
    assert.throws(()=>verifyKitchenClearances(recipe),/cap obstructs/);
    a.panels.pop();
    const [x,y,z]=mid, f={id:'joint',position:mid,bores:[]};
    recipe.fittings=[f];
    assert.throws(()=>verifyKitchenClearances(recipe),/mount obstructs/);
    f.position=[x,108,z];
    f.bores=[{at:[x,115,z],axis:[0,-1,0],t:6,d:5}];
    verifyKitchenClearances(recipe);
    f.bores[0].axis=[0,1,0];
    assert.throws(()=>verifyKitchenClearances(recipe),/drilling obstructs.*oven/);
    f.bores=[];
    Object.assign(f,{kind:'runner',position:[x,110,z],boxSize:[10,15,10],panelIds:[side.identity]});
    assert.throws(()=>verifyKitchenClearances(recipe),/runner box obstructs.*oven/);
    delete recipe.fittings;
    const mesh={id:'stud',vertices:[[x-500,y,z],[x+500,y,z],[x+500,y+1,z]]};
    assert.throws(()=>verifyKitchenClearances(recipe,[mesh]),/fitting mesh obstructs/);
    verifyKitchenClearances(recipe,[{id:'stud',vertices:[]}]);
  }
});

test('surveyed ceilings and static obstacles preserve the free outlet and appliance depth',()=>{
  property('outlet below ceiling',24,({int,pick})=>{
    const {spec,recipe}=cabinet(pick([true,false]));
    const mm=int(10,40), key=pick(['liftMotion','kitchenMotion']);
    spec.applianceStack.minVentAreaMm2=568*mm;
    recipe[key]={ceilingYMm:820+mm};
    verifyKitchenClearances(recipe);
    recipe[key].ceilingYMm-=0.001;
    assert.throws(()=>verifyKitchenClearances(recipe),/ceiling/);
    recipe[key]={obstacles:[{id:'pipe',minMm:[100,210,0],maxMm:[120,260,20]}]};
    recipe.projectBoundsMm={depth:560};
    assert.throws(()=>verifyKitchenClearances(recipe),/pipe obstructs.*oven/);
    recipe[key].obstacles[0]={id:'pipe',minMm:[100,210,475],maxMm:[120,260,500]};
    verifyKitchenClearances(recipe);
  });
});

test('vent clearance rounds up to a micron and counts only exposed discharge faces',()=>{
  const {asm,recipe}=cabinet();
  const tower=rotateAssembly(asm,0,[0,1380,0]);
  recipe.assemblies=[tower];
  const obstacles=[
    {id:'left',minMm:[0,2200,510],maxMm:[16,2250,560]},
    {id:'right',minMm:[584,2200,510],maxMm:[600,2250,560]},
    {id:'rear',minMm:[16,2200,560],maxMm:[584,2250,580]}
  ];
  recipe.kitchenMotion={ceilingYMm:2235.211,obstacles};
  const check=()=>verifyKitchenClearances(recipe);
  const free=()=>kitchenKeepouts(recipe).find(b=>b.id.endsWith('/air-outlet')).outletAreaMm2;
  assert.throws(check,/ceiling/);
  recipe.kitchenMotion.ceilingYMm=2235.212;
  check();
  assert.equal(free(),20000.416);
  // A duplicate projection on the front must not consume the same area twice.
  obstacles.push({id:'lip',minMm:[16,2200,490],maxMm:[16.010,2236,510]});
  const cover={identity:'trim',worldMinMm:[16,2200,490],worldMaxMm:[16.011,2236,510]};
  tower.panels.push(cover);
  assert.equal(free(),20000.028668);
  cover.worldMaxMm[0]=16.012;
  assert.throws(check,/insufficient free discharge/);
  cover.worldMaxMm[0]=584;
  delete recipe.kitchenMotion.ceilingYMm;
  assert.equal(free(),28400);
  obstacles.push({id:'cap',minMm:[16,2235.212,510],maxMm:[584,2250,560]});
  assert.throws(check,/insufficient free discharge/);
});

test('property: discharge face covers follow the installed tower on both wings',()=>{
  property('free shaft discharge',32,({pick,int})=>{
    const plus=pick([true,false]),turn=pick([-1,0,1]),shaft=int(40,80),rise=int(10,40);
    const {asm,spec,recipe}=cabinet(plus,shaft);
    spec.applianceStack.minVentAreaMm2=568*rise;
    recipe.assemblies=[rotateAssembly(asm,turn,[1000,0,1000])];
    if(turn) recipe.corner={};
    recipe.projectBoundsMm={depth:2560};
    const low=plus?0:560-shaft;
    const point=(x,z)=>turn===1?[1000+z,-x+1000]:turn===-1?[1000-z,1000+x]:[1000+x,1000+z];
    function wall(id,x,z,X,Z) {
      const [a,b]=point(x,z),[c,d]=point(X,Z);
      const depth=n=>!turn&&plus?2560-n:n;
      return {id,minMm:[Math.min(a,c),820,Math.min(depth(b),depth(d))],
        maxMm:[Math.max(a,c),900,Math.max(depth(b),depth(d))]};
    }
    const obstacles=[wall('left',0,low,16,low+shaft),wall('right',584,low,600,low+shaft),
      wall('far',16,low+shaft,584,low+shaft+10)];
    recipe[pick(['liftMotion','kitchenMotion'])]={ceilingYMm:820+rise,obstacles};
    verifyKitchenClearances(recipe);
    assert.equal(kitchenKeepouts(recipe).at(-1).outletAreaMm2,568*rise);
    obstacles.push(wall('lip',16,low-10,16+int(1,568),low));
    assert.throws(()=>verifyKitchenClearances(recipe),/insufficient free discharge/);
  });
});
