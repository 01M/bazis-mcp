import test from 'node:test';
import assert from 'node:assert/strict';
import {measuredFrontOffsetUm} from '../scripts/measured-transfer.mjs';
import {property} from '../fixtures/property.mjs';

test('section depth closure',()=>property('section depth',50,({int})=>{
  const thicknessMm=int(12,25);
  const body={depthMm:400,sections:[{doors:{thicknessMm}},{doors:{thicknessMm}}]};
  const depth=(402+thicknessMm)*1000;
  assert.equal(measuredFrontOffsetUm(body,depth),depth-400000);
  assert.throws(()=>measuredFrontOffsetUm(body,depth+1),/depth mismatch/);
  body.sections[1].doors.thicknessMm++;
  assert.throws(()=>measuredFrontOffsetUm(body,depth),/conflicting/);
}));

import {validateFittingLayout} from '../scripts/measured-fittings.mjs';

test('opposite partition plates need distinct drilling and correct faces',()=>{
  const panel=(panelId,x,x1,z,z1)=>({panelId,identity:'a/'+panelId,worldMinMm:[x,0,z],worldMaxMm:[x1,800,z1]});
  const panels=[panel('partition-1',400,416,0,400),panel('door-right-a',2,406,402,418),panel('door-left-b',410,814,402,418)];
  const asm={spec:{sections:['a','b'].map(id=>({id,doors:{}}))},panels};
  const hinge=(i,y)=>{
    const x=i?416:400, sign=i?-1:1, door=panels[i+1].identity;
    return {id:'h'+i,catalogId:'blum'+i,sha256:'a'.repeat(64),kind:'hinge',assembly:'composite',
      requiredMemberPatterns:[i?'71B3550':'70T3550','173L6100'],meshPolicy:'required',datumMode:'faceFace',
      panelIds:[panels[0].identity,door],position:[x,y,402],bores:[
        {panelId:door,at:[i?432.5:383.5,y,402],axis:[0,0,1],d:35,t:13,drillMode:2},
        ...[-16,16].map(dy=>({panelId:panels[0].identity,at:[x,y+dy,363],axis:[sign,0,0],d:3,t:10,drillMode:2}))]};
  };
  property('opposing plates',20,({int})=>{
    const y=int(50,650);
    assert.equal(validateFittingLayout([hinge(0,y),hinge(1,y+64)],[asm]),6);
    assert.throws(()=>validateFittingLayout([hinge(0,y),hinge(1,y+32)],[asm]),/overlapping bores/);
    assert.throws(()=>validateFittingLayout([hinge(0,y),hinge(1,y)],[asm]),/overlapping bores/);
    const wrong=hinge(0,y);
    wrong.bores[1]=hinge(1,y).bores[1];
    assert.throws(()=>validateFittingLayout([wrong],[asm]),/plate face/);
  });
});
