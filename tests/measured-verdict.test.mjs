import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {propertyAsync} from '../fixtures/property.mjs';
import {planMeasuredProject as plan,editMeasuredProject as edit,generateMeasuredDrawings as draw} from '../dist/measured-tools.js';
import {fileEvidence} from '../scripts/local-preparation.mjs';
import {prepareMeasuredDraftDirectory} from '../scripts/measured-draft-bundle.mjs';

const base=()=>({orderScope:'diagnostic',source:'synthetic',width:900,height:800,depth:450,runs:[{id:'one',width:900,
  levels:[{id:'body',height:800,cabinet:{depthMm:450,panelThicknessMm:16,shelfCount:0}}]}]});
const operations=[{op:'resize',moduleId:'one/body',width:900}];
function prepare(t,compiled,allowPartial) {
  const parent=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'zone-test-')));
  t.after(()=>fs.rmSync(parent,{recursive:true,force:true}));
  const fixtureBytes=Buffer.from('BZ85 mock');
  return prepareMeasuredDraftDirectory({...compiled,fixtureBytes,expectedFixture:fileEvidence(fixtureBytes),
    outDir:path.join(parent,'pkg'),allowPartial});
}

test('outsideRange and overrun agree across plan, edit, drawings and draft admission',async t=>{
  const measured=base();
  measured.site={height:770,source:'wall',commonDatum:true,minGap:5,maxGap:50};
  measured.runs[0].levels[0].checks=[{id:'width',axis:'width',terms:[
    {id:'wall',length:910,count:1,source:'wall',assumed:false}]}];
  const result=await plan({measured});
  assert.equal(result.ok,false);
  assert.deepEqual(result.plan.constraints.slice(0,2).map(c=>c.gapMm??c.residualMm),[-30,-10]);
  assert.deepEqual(result.verdict.zones[0].issues.map(i=>i.code),['outsideRange','overrun','cabinet-vs-ceiling']);
  assert.deepEqual(result.verdict.zones[0].issues[2].ids,
    ['one/body/side-left','one/body/side-right','one/body/top']);
  for (const other of [await edit({measured,operations}),await draw({measured}),await draw({recipe:result.recipe})]) {
    assert.equal(other.ok,false);
    assert.deepEqual(other.verdict,result.verdict);
  }
  assert.throws(()=>prepare(t,result,true),/design conflicts/);
});

test('preview and unresolved zones require explicit partial preparation and keep negative status',async t=>{
  for(const treatment of [{bays:[{id:'opening',x:16,y:16,width:868,height:768}]},{}]){
    const measured=base();
    measured.width*=2;
    measured.runs.push({id:'two',width:900,levels:[{id:'body',height:800,...treatment}]});
    const result=await plan({measured});
    assert.equal(result.ok,false);
    assert.deepEqual(result.verdict.zones.map(z=>z.status),['planned',treatment.bays?'previewOnly':'unresolved']);
    assert.throws(()=>prepare(t,result,false),/allow-partial/);
    const manifest=prepare(t,result,true);
    assert.equal(manifest.ok,false);
    assert.equal(manifest.partialAccepted,true);
    assert.equal(manifest.verdict.status,'partial');
    assert.equal(manifest.productionApproved,false);
    measured.runs.shift();
    measured.width=900;
    const none=await plan({measured});
    assert.equal(none.ok,false);
    assert.equal(none.recipe,null);
  }
});

test('automatic motion checks cover both front orientations and keep the preview frame explicit',async t=>{
  await propertyAsync('measured-default-frame',10,async ({int})=>{
    const measured=base();
    measured.depth=int(350,550);
    Object.assign(measured.runs[0].levels[0].cabinet,{depthMm:measured.depth-18,
      doors:{mode:'overlay-single-right',thicknessMm:16}});
    measured.width*=2;
    measured.runs.push({...structuredClone(measured.runs[0]),id:'two'});
    measured.runs[1].levels[0].cabinet.doors.mode='overlay-single-left';
    for (const frontFacing of [undefined,'+Z','-Z']) {
      const result=await plan({measured,frontFacing});
      assert.equal(result.plan.frontFacing,frontFacing??'+Z');
      assert.equal(result.recipe.frontFacing,frontFacing??'+Z');
      const door=result.recipe.assemblies[0].panels.find(p=>p.panelId==='door-right');
      assert.equal(door.worldMinMm[2],frontFacing==='-Z'?0:measured.depth-16);
      assert.equal(result.ok,false);
      assert.equal(result.kinematics.conflicts[0].kind,'door-vs-door');
      assert.deepEqual(result.verdict,(await edit({measured,frontFacing,operations})).verdict);
      assert.throws(()=>prepare(t,result,true),/door-vs-door/);
    }
  });
});
