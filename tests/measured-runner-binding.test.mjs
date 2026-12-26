import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {runnerBinding,runnerDrawer,surveyedRunnerBores} from '../fixtures/measured-runner-binding.mjs';
import {compileHardwareBindings,calibrationFromMount} from '../scripts/measured-hardware-bindings.mjs';
import {validateFittingLayout,verifyFittingEvidence} from '../scripts/measured-fittings.mjs';

// Literal survey geometry, independent of the planner and its transforms.
function setup(frontFacing='+Z',width=1000,y=30) {
  const z=frontFacing==='+Z'?72:18, front=frontFacing==='+Z'?446:18, back=frontFacing==='+Z'?72:392;
  const part=(panelId,role,min,max,axis)=>({identity:'r/a/'+panelId,panelId,role,worldMinMm:min,
    worldMaxMm:max,localZ:axis,finishedThicknessMm:16,...(role.startsWith('drawer-')?{drawerId:'d',sectionId:'b'}:{})});
  const x=[-1,0,0],a=[0,0,1];
  const drawer={...runnerDrawer(),boxBottomYmm:y,
    front:{mode:'inset',bottomYmm:y-10,heightMm:180,thicknessMm:16,gapMm:2,perimeterGapMm:1.5}};
  const faceZ=frontFacing==='+Z'?464:0;
  const asm={id:'r/a',blockOriginMm:[0,0,0],spec:{widthMm:width,heightMm:900,depthMm:480,panelThicknessMm:16,
    sections:[{id:'a',openingWidthMm:476},{id:'b',openingWidthMm:width-524,drawers:[drawer]}]},
    panels:[
      part('side-left','side',[0,0,0],[16,900,480],x),
      part('partition-1','partition',[492,16,0],[508,884,480],x),
      part('side-right','side',[width-16,0,0],[width,900,480],x),
      part('d-side-left','drawer-side',[513,y,z],[529,y+140,z+390],x),
      part('d-side-right','drawer-side',[width-37,y,z],[width-21,y+140,z+390],x),
      part('d-bottom','drawer-bottom',[529,y+12,z],[width-37,y+28,z+390],[0,1,0]),
      part('d-front','drawer-front',[529,y+28,front],[width-37,y+140,front+16],a),
      part('d-back','drawer-back',[529,y+28,back],[width-37,y+140,back+16],a),
      {...part('d-facade','drawer-facade',[509.5,y-10,faceZ],[width-17.5,y+170,faceZ+16],a),
        localX:[1,0,0],localY:[0,1,0],faceSizeMm:[width-527,180,16],frontPlaneZ:faceZ?480:0}
    ]};
  const binding=runnerBinding();
  const run=()=>compileHardwareBindings([asm],[binding],{frontFacing})[0];
  return {binding,asm,drawer,run};
}

test('MOVENTO follows the opening, the five drawer members and both carrier faces',()=>{
  const check=(frame,width,y)=>{
    const {run,asm}=setup(frame,width,y);
    const site=run(), holes=surveyedRunnerBores(400,width,frame,y);
    assert.deepEqual(site.panelIds,['partition-1','side-right','d-side-left','d-side-right','d-bottom','d-back','d-front']
      .map(id=>'r/a/'+id));
    assert.deepEqual(site.boxSize,[width-524,140,403]);
    assert.deepEqual(site.position,[508,y-2,frame==='+Z'?459:21]);
    assert.equal(site.rotate180Y,frame==='-Z');
    assert.deepEqual(site.bores,holes);
    assert.deepEqual(site.requiredMemberPatterns,['760H4000S',{pattern:'T51.7601',count:2}]);
    assert.equal(validateFittingLayout([site],[asm],{frontFacing:frame}),4);
    const actual={id:'rail',assembly:'composite',datumMode:'box',frame:'global',carrierCount:4,
      members:['760H4000S','T51.7601 L','T51.7601 R'].map(name=>({kind:'assembly',name})),
      definitions:structuredClone(holes),vertices:[[508,y+8,200],[509,y+8,200],[509,y+9,210]]};
    const calculated=holes.map(h=>({...h,fittingId:'rail'}));
    const verify=()=>verifyFittingEvidence([site],[asm],[actual],calculated);
    assert.equal(verify()[0].physicalMeshVerified,true);
    calculated[2].at[0]-=20;
    assert.throws(verify,/calculated bore mismatch/);
    calculated[2].at[0]+=20;
    actual.definitions[0].at[2]+=1;
    assert.throws(verify,/native hole mismatch/);
    actual.definitions[0].at[2]-=1;
    actual.members.pop();
    assert.throws(verify,/required member pattern/);
  };
  for (const frame of ['+Z','-Z']) check(frame,1020,30);
  property('movento pinned runner survey',24,({pick,int})=>check(pick(['+Z','-Z']),int(1000,1100),int(30,550)));
});

test('MOVENTO refuses profile drift, mismatched sections, drawer parts and invalid local offsets',()=>{
  const deny=mutate=>{
    const sample=setup();
    mutate(sample,sample.binding.calibration,sample.asm.panels);
    assert.throws(sample.run);
  };
  deny(({binding})=>delete binding.calibration);
  deny(({binding})=>binding.manualSites=['rail']);
  deny(({binding})=>binding.panelId='r/a/d-back');
  deny(({binding})=>binding.article='760H4000B');
  deny(({drawer})=>drawer.runner='blum-tandem-560h');
  deny(({drawer})=>drawer.nominalLengthMm=350);
  deny(({drawer})=>drawer.boxHeightMm=139);
  deny(({drawer})=>drawer.bottomRecessMm=13);
  deny((_,c)=>c.bottomRecessMm=13);
  deny(({asm},c)=>asm.spec.depthMm=c.bodyDepthMm=481);
  deny(({asm},c)=>asm.spec.back={mode:'inset',thicknessMm:64});
  deny((_,c)=>c.bodyDepthMm=479);
  deny((_,c)=>c.frontBoreMm=38);
  deny((_,c)=>c.boreYmm=38);
  deny((_,c)=>c.rearBoreMm=292);
  deny((_,c)=>c.boxDepthMm=399);
  deny((_,c)=>c.offsetInwardMm=60);
  deny((_,c)=>c.offsetYmm=-20);
  deny((_,c)=>c.offsetInwardMm=NaN);
  deny((_,c)=>c.extra='ignored');
  deny((_,c,p)=>p[1].role='side');
  deny((_,c,p)=>p[2].finishedThicknessMm=15);
  deny((_,c,p)=>p[6].sectionId='a');
  deny((_,c,p)=>p[7].worldMinMm[2]++);
  deny((_,c,p)=>{p[7].worldMinMm[2]++;p[7].worldMaxMm[2]++;});
  deny((_,c,p)=>p[5].worldMinMm[0]++);
  deny((_,c,p)=>p[4].worldMinMm[0]++);
  deny((_,c,p)=>p[3].worldMaxMm[2]--);
  deny((_,c,p)=>p[3].curve={});
  property('movento host or box drift',32,({pick,int})=>{
    const delta=pick([-1,1])*int(1,10)/1000;
    deny((_,c,p)=>p[int(1,7)].finishedThicknessMm+=delta);
    deny((_,c)=>c[pick(['frontBoreMm','rearBoreMm','boreYmm'])]+=delta);
    deny(({drawer})=>drawer[pick(['sideThicknessMm','frontBackThicknessMm','bottomThicknessMm'])]+=delta);
    deny((_,c,p)=>p[int(3,7)].worldMinMm[2]+=delta);
  });
});

test('MOVENTO local migration requires the original pin, member counts and symmetric side drilling',()=>{
  for(const frontFacing of ['+Z','-Z']){
    const {binding,asm,run}=setup(frontFacing);
    const source=run(),{calibration,...target}=binding;
    const transfer=site=>calibrationFromMount({frontFacing,assemblies:[asm],fittings:[site]},target,'rail');
    assert.deepEqual(transfer(source),calibration);
    assert.deepEqual(transfer({...source,bores:[...source.bores].reverse()}),calibration);
    for (const change of [
      s=>s.sha256='9'.repeat(64), s=>s.catalogId='wrong', s=>s.boxSize[0]--,
      s=>s.requiredMemberPatterns[1].count=1, s=>s.panelIds[0]='r/a/side-left',
      s=>s.bores[3].at[2]--, s=>s.bores[1].axis[0]=1, s=>s.bores[2].t=9,
      s=>s.rotate180Y=!s.rotate180Y, s=>s.bores.pop()
    ]) {
      const drift=structuredClone(source);
      change(drift);
      assert.throws(()=>transfer(drift));
    }
  }
});
test('MOVENTO binds the calibrated facade declaration to the actual drawer panel and frame',()=>{
  const attempt=(frame,change)=>{
    const s=setup(frame);
    change(s.drawer.front,s.asm.panels.at(-1),s);
    assert.throws(s.run,/facade/);
  };
  for (const frame of ['+Z','-Z']) {
    for(const change of [
      (c,p,s)=>delete s.drawer.front,
      (c,p,s)=>s.asm.panels.pop(),
      (c,p,s)=>s.asm.panels.push({...p}),
      c=>c.mode='overlay', c=>c.thicknessMm=22, c=>c.gapMm=3,
      c=>delete c.gapMm, c=>c.perimeterGapMm=1.6,
      (_,p)=>p.sectionId='a', (_,p)=>p.drawerId='other', (_,p)=>p.panelId='other-facade',
      (_,p)=>p.finishedThicknessMm=15, (_,p)=>p.faceSizeMm[0]++,
      (_,p)=>p.localZ[2]=-1, (_,p)=>p.frontPlaneZ++, (_,p)=>p.curve={},
      (_,p)=>p.worldMaxMm[0]++, (_,p)=>p.worldMinMm[1]--
    ]) attempt(frame,change);
  }
  property('movento independent facade readback',24,({pick,int})=>{
    const axis=int(0,2),delta=pick([-1,1])*int(1,10)/1000;
    attempt(pick(['+Z','-Z']),(_,p)=>{
      p.worldMinMm[axis]+=delta;
      p.worldMaxMm[axis]+=delta;
    });
  });
});
