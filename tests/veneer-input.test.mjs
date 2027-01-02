import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sample} from '../fixtures/veneer-calibration.mjs';
import {parseMeasuredDraftArgs} from '../scripts/measured-draft-args.mjs';
import {compileDraftArgs,compileMeasuredInput} from '../scripts/Prepare-MeasuredDraft.mjs';
import {validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

test('private panel map reaches measured input and rejects linked or malformed JSON before preparation',t=>{
  // A Windows runner can supply an 8.3 TEMP alias. Private inputs need the expanded spelling.
  const dir=fs.realpathSync.native(fs.mkdtempSync(join(tmpdir(),'panel-map-')));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const map=join(dir,'map.json'),file=join(dir,'input.json');
  const args=parseMeasuredDraftArgs(['--input',file,'--veneer-by-panel',map,'--no-band','--resident',
    '--material','Sheet','--front-plus-z','--shelf-gap','1']);
  const run=()=>compileDraftArgs(args,undefined,null);
  for (const second of [false,true]) {
    const {input,options}=sample(second);
    for(const orderScope of ['calibration','diagnostic']) {
      fs.writeFileSync(file,JSON.stringify({...input,orderScope}));
      fs.writeFileSync(map,JSON.stringify(options.veneerByPanel));
      const {recipe,compliance}=run();
      assert.equal(recipe.orderScope,orderScope);
      assert.ok(compliance.ok && recipe.verdict.ok);
      validateMeasuredDraftRecipe(recipe,{native:true});
      assert.equal(recipe.totals.calculatedHoles,second?32:16);
      for(const k of ['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified'])
        assert.equal(recipe[k],false);
    }
  }
  for(const raw of ['{}','null','[]','{','{"unknown":{}}',Buffer.from([255])]) {
    fs.writeFileSync(map,raw);
    assert.throws(run);
  }
  fs.writeFileSync(map,JSON.stringify(sample(true).options.veneerByPanel));
  fs.linkSync(map,join(dir,'alias.json'));
  assert.throws(run,/single-link/);
});

test('cabinet planner separates 560F stock, usable depth and inside width from 560H and MOVENTO',()=>{
  for (const side of [16,17,18,19,20]) for (const depth of [552,553]) {
    const {input,options}=sample(true,'-Z',33,side);
    const cabinet=input.runs[0].levels[0].cabinet;
    cabinet.depthMm=depth;
    input.depth=depth+35;
    const run=()=>compileMeasuredInput(input,options);
    if (side<17 || side>19 || depth<553) { assert.throws(run); continue; }
    const {recipe}=run();
    const bottom=recipe.assemblies[0].panels.find(p=>p.panelId==='d-bottom');
    assert.deepEqual(bottom.faceSizeMm,[183,540,17]);
    const d=cabinet.sections[1].drawers[0];
    d.nominalLengthMm=500;
    assert.throws(run);
    d.nominalLengthMm=550;
    input.hardwareBindings.pop();
    for(const runner of ['blum-tandem-560h','blum-movento-760h']) {
      d.runner=runner;
      assert.throws(run);
    }
  }
});
