import test from 'node:test';
import assert from 'node:assert/strict';
import {wardrobeExample} from '../fixtures/wardrobe.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {buildMeasuredDrawingPack as build} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack as verify} from '../scripts/measured-drawings-verify.mjs';

test('wardrobe drawing datums survive both corner turns and both front planes',()=>{
  for(const turn of ['left','right']) for(const frontFacing of ['+Z','-Z']) {
    const {design,options}=wardrobeExample();
    const [light,,main,,lift]=design.runs;
    const led=light.levels[0].cabinet.ledChannels;
    if(frontFacing==='-Z') {
      // Routes are measured from the rear. Stock Y always runs toward −Z.
      for(const c of led) c.centerMm=650-c.centerMm;
      led[2].cable.entryRef.centerMm=470;
    }
    design.runs=[main];
    design.width=1530;
    design.corner={turn,width:2330,depth:668,fillerMm:{A:80,B:80},handleMm:{A:0,B:0},
      clearanceMm:2,runs:turn==='left'?[light,lift]:[lift,light]};
    const {recipe}=compileMeasuredDraftRecipe(planMeasured(design,{frontFacing}),options);
    const packs=['A3','A4'].map(paperFormat=>{
      const pack=build(recipe,{paperFormat});
      assert.deepEqual(verify(recipe,pack).issues,[]);
      const {wardrobeRails,pantographs,hardware,ledDrivers}=pack.workshop;
      assert.equal(wardrobeRails.length,2);
      assert.equal(pantographs.length,1);
      assert.equal(hardware.length,0);
      assert.equal(pantographs[0].frontFacing,turn==='left'?'+X':'-X');
      assert.deepEqual(ledDrivers[0].sizeMm,[240,60,170]);
      const section=pack.sheets.find(p=>p.kind==='profiles');
      assert.equal(section.tables[0].rows.at(-1).at(-1),'4');
      const lift=pack.sheets.find(p=>p.kind==='equipment'&&p.primitives.arcs.length);
      lift.primitives.rects.find(r=>r.rail==='clothing-1').x+=1;
      assert.ok(verify(recipe,pack).issues.some(i=>i.code==='RAIL_PROJECTION'));
      return pack;
    });
    assert.equal(JSON.stringify(packs[0].workshop),JSON.stringify(packs[1].workshop));
  }
});
