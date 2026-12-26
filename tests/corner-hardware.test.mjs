import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {runnerBinding,runnerProject,surveyedRunnerBores} from '../fixtures/measured-runner-binding.mjs';
import {compileHardwareBindings,calibrationFromMount} from '../scripts/measured-hardware-bindings.mjs';
import {compileCarcassJoinery} from '../scripts/measured-joinery.mjs';
import {validateFittingLayout,verifyFittingEvidence} from '../scripts/measured-fittings.mjs';

// Independent room survey. Local width runs along +/-Z, depth along +/-X.
// A non-zero offset distinguishes points from direction vectors.
function survey(turn,frontFacing,w,drawer=false) {
  const plus = frontFacing === '+Z', f = plus ? 1 : -1;
  const vector = ([u,y,d])=>turn===1 ? [d,y,0-u] : [0-d,y,u];
  const room = (u,y,d)=>turn===1 ? [627+d,y,1403-u] : [627-d,y,1403+u];
  const depth = drawer ? 380 : 382, front = plus ? depth : 400-depth;
  const panels = [];
  function add(panelId,role,x,y,z,dx,dy,dz,axis) {
    const a=room(x,y,z), b=room(x+dx,y+dy,z+dz);
    const localX = vector(axis===0 ? [0,0,1] : [1,0,0]);
    const localY = vector(axis===1 ? [0,0,-1] : [0,1,0]);
    const localZ = vector([[-1,0,0],[0,1,0],[0,0,1]][axis]);
    panels.push({panelId,identity:'r/a/'+panelId,role,localX,localY,localZ,frontAxis:0,
      panelOriginMm:vector([x+(axis===0?dx:0),y,z+(axis===1?dz:0)-(plus?0:front)]),
      ...(role.startsWith('drawer-')?{drawerId:'d'}:{}),...(role==='door'?{hingeSide:'left'}:{}),
      worldMinMm:a.map((v,i)=>Math.min(v,b[i])),worldMaxMm:a.map((v,i)=>Math.max(v,b[i])),
      faceSizeMm:axis===0?[dz,dy,dx]:axis===1?[dx,dz,dy]:[dx,dy,dz],
      frontPlaneZ:(plus?b:a)[0],finishedThicknessMm:[dx,dy,dz][axis]});
  }
  add('side-left','side',0,0,plus?0:front,16,900,depth,0);
  add('side-right','side',w-16,0,plus?0:front,16,900,depth,0);
  add('bottom','bottom',16,0,plus?0:front,w-32,16,depth,1);
  add('top','top',16,884,plus?0:front,w-32,16,depth,1);
  if (drawer) {
    const z=plus?40:20;
    add('d-side-left','drawer-side',21,30,z,16,140,340,0);
    add('d-side-right','drawer-side',w-37,30,z,16,140,340,0);
    add('d-bottom','drawer-bottom',37,42,z,w-74,16,340,1);
    add('d-front','drawer-front',37,58,plus?364:20,w-74,112,16,2);
    add('d-back','drawer-back',37,58,plus?40:344,w-74,112,16,2);
    add('d-facade','drawer-facade',2,2,plus?382:0,w-4,220,18,2);
  } else {
    add('door-left','door',2,2,plus?384:0,w-4,796,16,2);
    add('shelf-1','shelf',16,400,plus?0:front,w-32,16,depth,1);
  }
  const spec={...runnerProject(350,w).runs[0].levels[0].cabinet,widthMm:w,heightMm:900};
  const asm={id:'r/a',panels,quarterTurn:turn,frontFacing:turn===f?'+X':'-X',
    blockOriginMm:room(0,0,plus?0:front),...(drawer?{spec}:{})};
  return {asm,room,f};
}

function cases(name,run) {
  for (const t of [-1,1]) for (const facing of ['+Z','-Z']) run(t,facing,600);
  property(name,24,({pick,int})=>run(pick([-1,1]),pick(['+Z','-Z']),int(450,600)));
}

test('corner hinges, shelf supports and seam offsets use the rotated carrier faces',()=>{
  const hinge={id:'hinge',article:'71B3550',catalogId:'h',sha256:'a'.repeat(64),panelId:'r/a/door-left'};
  const support={id:'support',article:'FLIPPER',catalogId:'s',sha256:'b'.repeat(64),panelId:'r/a/shelf-1'};
  const joint={idPrefix:'seam',catalogId:'c',sha256:'c'.repeat(64),kind:'dowel',meshPolicy:'drilling-only',
    datumMode:'faceButt',seams:[{receiverPanelId:'r/a/side-right',edgePanelId:'r/a/top'}],
    zOffsetsFromFrontMm:[51],localBores:['receiver','edge'].map(target=>({target,fromFace:'mating',d:6,t:9,drillMode:2}))};
  cases('corner carrier and seam axes',(turn,frontFacing,w)=>{
    const {asm,room,f}=survey(turn,frontFacing,w), opts={frontFacing};
    const sites=compileHardwareBindings([asm],[hinge,support],opts);
    const site=id=>sites.find(s=>s.id===id);
    const cup=site('hinge-bottom');
    assert.deepEqual(cup.position,room(16,100,f===1?384:16));
    assert.deepEqual(cup.bores[0].at,room(22.5,100,f===1?384:16));
    assert.deepEqual(cup.bores[0].axis,[f*turn,0,0]);
    assert.deepEqual(cup.bores[3].axis,[0,0,turn]);
    assert.deepEqual(cup.bores[3].at,room(16,84,f===1?347:53));
    const pin=site('support-right-front');
    assert.deepEqual(pin.position,room(w-16,400,f===1?345:55));
    assert.deepEqual(pin.bores[0].axis,[0,0,-turn]);
    assert.deepEqual(pin.bores[1].axis,[0,1,0]);
    const [dowel]=compileCarcassJoinery([asm],[joint],opts);
    assert.deepEqual(dowel.position,room(w-16,892,f===1?331:69));
    assert.deepEqual(dowel.bores.map(b=>b.axis),[[0,0,-turn],[0,0,turn]]);
    assert.equal(validateFittingLayout([...sites,dowel],[asm],opts),20);
    dowel.bores[1].axis[2]=dowel.bores[0].axis[2];
    assert.throws(()=>validateFittingLayout([dowel],[asm],opts),/inconsistent dowel/);
  });
});

test('corner MOVENTO retains local box size and checks the four world bores',()=>{
  cases('corner drawer and pilot axes',(turn,frontFacing,w)=>{
    const {asm,room,f}=survey(turn,frontFacing,w,true), opts={frontFacing};
    const binding=runnerBinding(350), {calibration,...target}=binding;
    const compile=()=>compileHardwareBindings([asm],[binding],opts)[0];
    const site=compile();
    const bores=surveyedRunnerBores(350,w,frontFacing).map(b=>({...b,at:room(...b.at),axis:[0,0,-turn*b.axis[0]]}));
    assert.deepEqual(site.position,room(16,28,f===1?377:23));
    assert.deepEqual(site.boxSize,[w-32,140,353]);
    assert.deepEqual(site.bores,bores);
    assert.equal(validateFittingLayout([site],[asm],opts),4);
    assert.deepEqual(calibrationFromMount({frontFacing,assemblies:[asm],fittings:[site]},target,'rail'),calibration);
    const actual={id:'rail',datumMode:'box',assembly:'composite',carrierCount:4,frame:'global',
      members:['760H3500S','T51.7601 L','T51.7601 R'].map(name=>({kind:'assembly',name})),
      definitions:bores,vertices:[room(16,70,60),room(17,70,60),room(17,71,62)]};
    const calculated=bores.map(b=>({...b,fittingId:'rail'}));
    const verify=()=>verifyFittingEvidence([site],[asm],[actual],calculated);
    assert.equal(verify()[0].physicalMeshVerified,true);
    calculated[3].axis=[1,0,0];
    assert.throws(verify,/calculated bore mismatch/);
    asm.panels.at(-1).worldMinMm[0]+=0.0001;
    assert.throws(compile,/facade/);
  });
});
