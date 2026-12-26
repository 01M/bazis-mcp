import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerProject} from '../fixtures/corner.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';

test('two measured tops meet on paper and the return sink stays on its own side of the seam', () => {
  for (const turn of ['left','right']) for (const frontFacing of ['+Z','-Z']) {
    const input = cornerProject(turn);
    input.width = 1420;
    input.runs[0].width = 800;
    for (const row of [input,input.corner]) {
      row.depth = 600;
      const body = row.runs[0].levels[0].cabinet;
      body.countertop = {thicknessMm:38,frontMm:40};
      body.plinth = {heightMm:100,frontInsetMm:50,thicknessMm:16,sideMode:'between-sides'};
    }
    input.corner.runs[0].levels[0].cabinet.countertop.cutouts = [
      {id:'sink',xMm:90,frontMm:110,widthMm:400,depthMm:350,clearanceBelowMm:150}
    ];
    const {recipe} = compileMeasuredDraftRecipe(planMeasured(input,{frontFacing}));
    const pack = buildMeasuredDrawingPack(recipe,{paperFormat:'A4'});
    assert.deepEqual(verifyMeasuredDrawingPack(recipe,pack).issues,[]);
    const sheet = pack.sheets.find(s=>s.kind==='overview');
    const {originX,planTopY} = sheet.sourceCoverage;
    const rectangles = sheet.primitives.rects.filter(r=>r.layer==='CONTOUR' && r.y>=planTopY);
    const paper = (...spans) => spans.map(v=>Math.round(v*100*sheet.scaleRatio));
    const position = r => [r.x-originX,r.y-planTopY,r.w,r.h].map(v=>Math.round(v*100));
    const left = turn==='left';
    const tops = rectangles.filter(r=>r.h>=600*sheet.scaleRatio).map(position).sort((a,b)=>a[1]-b[1]);
    assert.deepEqual(tops,[paper(0,0,1420,600),paper(left?0:820,600,600,620)]);
    assert.deepEqual(position(rectangles.find(r=>r.cutoutSign)),paper(left?140:930,left?730:710,350,400));
  }
});
