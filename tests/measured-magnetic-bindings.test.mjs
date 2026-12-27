import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {autoConnector,magnet} from '../fixtures/measured-magnetic.mjs';
import {runnerBinding} from '../fixtures/measured-runner-binding.mjs';
import {bindingOwns,calibrationFromMount,compileHardwareBindings,validateHardwareBindings} from '../scripts/measured-hardware-bindings.mjs';
import {validateFittingLayout} from '../scripts/measured-fittings.mjs';

function cabinet({x=0,y=0,z=0,w=900,h=900,d=450,frontFacing='+Z',single,gap=2}={}) {
  const plus=frontFacing==='+Z', a=plus?0:22+gap, b=plus?d-22-gap:d;
  const panels=[];
  function add(panelId,x0,x1,y0,y1,z0,z1,localZ) {
    const axis=localZ.findIndex(v=>v!==0),t=[x1-x0,y1-y0,z1-z0][axis];
    panels.push({identity:'one/cab/'+panelId,panelId,localZ,finishedThicknessMm:t,coreThicknessMm:t,
      worldMinMm:[x+x0,y+y0,z+z0],worldMaxMm:[x+x1,y+y1,z+z1]});
  }
  add('side-left',0,16,0,h,a,b,[-1,0,0]);
  add('side-right',w-16,w,0,h,a,b,[-1,0,0]);
  add('top',16,w-16,h-16,h,a,b,[0,1,0]);
  add('bottom',16,w-16,0,16,a,b,[0,1,0]);
  for(const hand of single?[single]:['left','right']){
    add('door-'+hand,single||hand==='left'?2:w/2+1,single||hand==='right'?w-2:w/2-1,
      2,h-2,plus?d-22:0,plus?d:22,[0,0,1]);
  }
  return {id:'one/cab',blockOriginMm:[x,y,z],panels,
    spec:{widthMm:w,heightMm:h,depthMm:b-a,panelThicknessMm:16}};
}
function resolve(options,bindings,manual=[]) {
  const assemblies=[cabinet(options)],frontFacing=options.frontFacing??'+Z';
  const sites=compileHardwareBindings(assemblies,bindings,{frontFacing,manual});
  validateFittingLayout([...sites,...manual],assemblies,{frontFacing});
  return sites;
}
test('magnetic and carcass sites follow surveyed faces and blind holes',()=>{
  const check=({x,y,z,w,h,d,frontFacing})=>{
    const plus=frontFacing==='+Z', s=plus?1:-1, front=z+(plus?d-24:24), rear=z+(plus?0:d);
    const sites=resolve({x,y,z,w,h,d,frontFacing},[magnet(),magnet('right'),autoConnector(),autoConnector(false)]);
    assert.equal(sites.length,10);
    for(const hand of ['left','right']){
      const left=hand==='left', sign=left?1:-1;
      const tip=sites.find(a=>a.id==='tip'+hand), tx=x+w/2-sign*51;
      assert.deepEqual(tip.position,[tx,y+16,front+2*s]);
      assert.deepEqual(tip.requiredMemberPatterns,['956A1002','955.1008']);
      assert.deepEqual(tip.bores,[{panelId:'one/cab/bottom',at:[tx,y+7,front],axis:[0,0,-s],
        d:10,t:74,drillMode:2,definitionStandoffMm:2}]);
      const X=x+(left?16:w-16);
      for(const edge of ['front','rear']){
        const Z=edge==='front'?front-s*50:rear+s*60;
        const link=prefix=>sites.find(a=>a.id===prefix+'-'+hand+'-'+edge);
        const pad=link('pad'), j10=link('j10');
        assert.deepEqual(pad.position,[X,y+8,Z]);
        assert.deepEqual(j10.position,[X,y+h-16,Z]);
        const hole=({at,axis,d,t})=>[...at,...axis,d,t];
        assert.deepEqual(pad.bores.map(hole),[[X,y+8,Z,-sign,0,0,5,11.5],[X,y+8,Z,sign,0,0,8,30]]);
        assert.deepEqual(j10.bores.map(hole),[[X,y+h-8,Z,sign,0,0,10,40],[X+20*sign,y+h-16,Z,0,1,0,10,8],
          [X,y+h-8,Z,-sign,0,0,8,13]]);
      }
    }
  };
  for(const frontFacing of ['-Z','+Z'])check({x:0,y:0,z:0,w:900,h:900,d:450,frontFacing});
  property('survey relative connector drilling',24,({int,pick})=>check({x:int(-500,500),y:int(0,200),
    z:int(-100,100),w:int(700,1024),h:int(700,1060),d:int(390,560),frontFacing:pick(['+Z','-Z'])}));
});

test('magnetic definition clips at the explicit three millimetre rear gap on either front',()=>{
  const exercise=(frontFacing,hand,x,y,z,d)=>{
    const m={...magnet(hand),gapMm:3},opts={x,y,z,d,frontFacing,gap:3};
    const [f]=resolve(opts,[m]);
    const sign=frontFacing==='+Z'?1:-1,front=z+(sign===1?d-25:25);
    assert.deepEqual(f.position,[x+450+(hand==='left'?-51:51),y+16,front+sign*3]);
    assert.deepEqual(f.bores,[{panelId:m.bodyPanelId,at:[f.position[0],y+7,front],axis:[0,0,-sign],
      d:10,t:73,drillMode:2,definitionStandoffMm:3}]);
    for (const gap of [2,2.6,4]) assert.throws(()=>resolve({...opts,gap},[m]),/gap/);
    for (const gapMm of [null,NaN,'3',4,2.6]) assert.throws(()=>validateHardwareBindings([{...m,gapMm}]),/gap/);
    assert.throws(()=>resolve({...opts,d:98},[m]),/Hardware binding: 956A1002 needs .*blind bore clearance/);
    const {calibration,...bare}=m;
    assert.deepEqual(calibrationFromMount({assemblies:[cabinet(opts)],frontFacing,fittings:[f]},bare,f.id),calibration);
  };
  for (const front of ['+Z','-Z']) exercise(front,'left',0,0,0,300);
  property('three millimetre magnetic carrier',16,({pick,int})=>exercise(pick(['+Z','-Z']),
    pick(['left','right']),int(-300,300),int(0,200),int(-100,100),int(200,460)));
});

test('calibrated lateral magnet follows the closing side and the upper door edge',()=>{
  for(const single of ['left','right'])for(const frontFacing of ['+Z','-Z']){
    const m=magnet(single,false), left=single==='left',plus=frontFacing==='+Z';
    m.calibration={doorInsetMm:70,boreFromInnerMm:8,mountFromInnerMm:3,mountFromDoorRearMm:1};
    const [site]=resolve({single,frontFacing,w:560,h:940},[m]);
    assert.deepEqual(site.position,[left?547:13,868,plus?427:23]);
    assert.deepEqual(site.bores[0].at,[left?552:8,868,plus?426:24]);
    assert.throws(()=>resolve({frontFacing},[m]),/misses door/);
    assert.throws(()=>resolve({single,frontFacing},[{...m,bodyPanelId:'one/cab/side-'+single}]),/closing side/);
  }
});

test('binding calibration rejects incomplete, contradictory or unverified fitting profiles',()=>{
  const m=magnet(),pad=autoConnector();
  assert.throws(()=>compileHardwareBindings([cabinet({gap:3})],[m],{frontFacing:'+Z'}),/gap/);
  assert.throws(()=>resolve({},[{...m,calibration:undefined}]),/local mount/);
  assert.throws(()=>resolve({},[{...m,bodyPanelId:'one/cab/top'}]),/closing side/);
  for (const bad of [{boreFromInnerMm:8},{doorInsetMm:500},{mountFromDoorRearMm:3},
    {mountFromInnerMm:17},{mountFromInnerMm:NaN},{unknown:0}]) {
    assert.throws(()=>compileHardwareBindings([cabinet()],[{...m,calibration:{...m.calibration,...bad}}],
      {frontFacing:'+Z'}),/956A1002/);
  }
  for(const bad of [{panelId:'one/cab/top'},{frontInsetMm:undefined},{rearInsetMm:0},{rearInsetMm:380}]){
    assert.throws(()=>resolve({},[{...pad,...bad}]),/connector|PAD/);
  }
  const asm=cabinet();
  asm.panels.find(p=>p.panelId==='door-left').worldMinMm[1]=8;
  assert.throws(()=>compileHardwareBindings([asm],[m],{frontFacing:'+Z'}),/misses door/);
  for(const p of asm.panels.slice(0,4)){
    const i=p.panelId.startsWith('side-')?0:1;
    p.worldMaxMm[i]++;
    assert.throws(()=>compileHardwareBindings([asm],[autoConnector(),autoConnector(false)],{frontFacing:'+Z'}),/16 mm/);
    p.worldMaxMm[i]--;
  }
  property('catalog alias cannot change article',8,({pick})=>{
    const a=pick([pad,runnerBinding(350),magnet()]);
    const b={...runnerBinding(),panelId:'r/a/other-bottom',id:'other',catalogId:'alias',sha256:a.sha256};
    assert.throws(()=>validateHardwareBindings([a,b]),/conflicting article/);
  });
});

test('manual sites preserve hand, standoff, pattern and front to rear order',()=>{
  for(const frontFacing of ['+Z','-Z']){
    const opts={frontFacing};
    for(const binding of [magnet(),autoConnector(),autoConnector(false)]){
      const [site]=resolve(opts,[binding]), free=binding.article==='956A1002'?0:2;
      const translate=delta=>{
        const m=structuredClone(site);
        m.position[free]+=delta;
        for(const h of m.bores)h.at[free]+=delta;
        return m;
      };
      const b={...binding,manualSites:[site.id]};
      assert.equal(resolve(opts,[b],[translate(5)]).length,free===0?0:3);
      assert.throws(()=>resolve(opts,[binding],[site]),/manualSites/);
      const mismatch=translate(5);
      mismatch.bores[0].at[free]++;
      assert.throws(()=>resolve(opts,[b],[mismatch]),/pattern/);
      if(free===0) {
        assert.throws(()=>resolve(opts,[b],[translate(120)]),/misses door/);
        const bad=translate(0);
        bad.bores[0].definitionStandoffMm=1;
        assert.throws(()=>resolve(opts,[b],[bad]),/pattern/);
      }else{
        assert.throws(()=>resolve(opts,[b],[translate(frontFacing==='+Z'?-330:330)]),/reversed/);
        assert.throws(()=>resolve(opts,[b],[{...site,rotationAngle:180}]),/profile/);
      }
    }
  }
});

test('magnetic transfer reproduces the entire pinned kit and bore',()=>{
  const run=(single,bottom,frontFacing,inset)=>{
    const {calibration,...binding}=magnet(single,bottom);
    Object.assign(calibration,{doorInsetMm:inset,mountFromInnerMm:2,mountFromDoorRearMm:1});
    const assemblies=[cabinet({single,frontFacing,w:520})];
    const fittings=compileHardwareBindings(assemblies,[{...binding,calibration}],{frontFacing});
    const migrate=b=>calibrationFromMount({assemblies,fittings,frontFacing},b,binding.id);
    assert.deepEqual(migrate(binding),calibration);
    assert.throws(()=>migrate({...binding,sha256:'a'.repeat(64)}),/profile/);
    fittings[0].bores[0].at[bottom?0:1]++;
    assert.throws(()=>migrate(binding),/pattern/);
  };
  for(const single of ['left','right'])for(const frame of ['+Z','-Z'])
    for(const bottom of [true,false])run(single,bottom,frame,55);
  property('local magnetic migration',12,({int,pick})=>run(pick(['left','right']),pick([true,false]),
    pick(['+Z','-Z']),int(50,120)));
});

test('ambiguous carrier-only runner cannot coexist with a bound drawer',()=>{
  const b=runnerBinding(350), pair=['r/a/side-left','r/a/side-right'];
  const other={identity:'r/a/other-bottom',role:'drawer-bottom',drawerId:'other'};
  const panels=[...pair.map(identity=>({identity})),{identity:b.panelId,drawerId:'d'},other];
  const owns=panelIds=>bindingOwns(b,{kind:'runner',panelIds},[{panels}]);
  assert.throws(()=>owns(pair),/distinct drawer/);
  assert.equal(owns([...pair,b.panelId]),true);
  assert.equal(owns([...pair,other.identity]),false);
  assert.equal(owns(['elsewhere/side-left','elsewhere/side-right']),false);
});
