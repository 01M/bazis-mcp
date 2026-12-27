import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {planSheetCuts} from '../scripts/measured-cutting.mjs';
import {applyModuleEdit} from '../scripts/measured-edit-operations.mjs';
import {analyzeOpeningKinematics} from '../scripts/opening-kinematics.mjs';

const panel=(l,w,i)=>({identity:String(i),cutLengthMm:l,cutWidthMm:w,textureOrientation:1,
  material:'synthetic',coreThicknessMm:16});

test('best fit preserves grain, kerf and edge trim',()=>{
  property('kerf and trim',50,({int})=>{
    const t=int(1,12), k=int(1,6), L=int(200,300), W=int(60,100);
    const profile={sheetSizeMm:[2*L+k+2*t,W+2*t],kerfMm:k,trimMm:t};
    const parts=[panel(L,W,1),panel(L,W,2)];
    const [a,b]=planSheetCuts(parts,profile).sheets[0].parts;
    assert.equal(a.x,t);
    assert.equal(a.y,t);
    assert.equal(b.x-a.x-a.w,k);
    assert.equal(planSheetCuts(parts,{...profile,kerfMm:k+1}).sheetCount,2);
    assert.throws(()=>planSheetCuts([panel(W,L,0)],profile),/Oversize/);
    assert.equal(planSheetCuts([panel(W,L,0)],{...profile,grain:'none'}).sheets[0].parts[0].rotate,true);
  });
  const result=planSheetCuts([panel(600,400,0)],{sheetSizeMm:[1000,700],grain:'none',trimMm:0,kerfMm:0});
  assert.equal(result.sheets[0].parts[0].rotate,true);
});

test('one sheet holds fifteen synthetic fronts and carcass blanks without overlap',()=>{
  const sizes=[[965,475],[965,475],[800,475],[800,475],[780,460],[965,100],[470,460],
    [390,140],[390,140],[435,115],[435,115],[435,390],[470,220],[390,140],[390,140]];
  const result=planSheetCuts(sizes.map(([l,w],i)=>panel(l,w,i)),
    {sheetSizeMm:[2800,2070],kerfMm:4,trimMm:10,grain:'none'});
  assert.equal(result.sheetCount,1);
  const parts=result.sheets[0].parts;
  assert.equal(parts.length,15);
  for(const [i,p] of parts.entries()) {
    assert.ok(p.x+p.w<=2790 && p.y+p.h<=2060);
    for(const q of parts.slice(0,i))
      assert.ok(Math.max(p.x-q.x-q.w,q.x-p.x-p.w,p.y-q.y-q.h,q.y-p.y-p.h)>=4);
  }
});

test('edit operations preserve opening sums and reject an absent section',()=>{
  property('pure heights and depth',32,({int})=>{
    const height=int(700,1100),h=int(30,80);
    const section={id:'a',shelfCount:2}, c={panelThicknessMm:16,shelfThicknessMm:22,
      plinth:{heightMm:h},sections:[section,{id:'b',shelfCount:0}],back:{mode:'overlay',thicknessMm:6}};
    const apply=op=>applyModuleEdit({depth:480},{c,level:{height},unit:{width:900}},op);
    apply({op:'addShelf',sectionId:'a'});
    assert.equal(section.clearHeights.reduce((s,n)=>s+Math.round(n*1000),0),(height-h-32-66)*1000);
    apply({op:'setDoors',sectionId:'b',doors:{mode:'overlay-single-right',thicknessMm:18,gapMm:3}});
    assert.equal(c.depthMm,453);
    assert.throws(()=>apply({op:'removeSection',sectionId:'missing'}),/Unknown section/);
    assert.throws(()=>apply({op:'addShelf',sectionId:'missing'}),/Unknown or missing section/);
  });
});

test('section leaves swinging around one partition conflict',()=>{
  property('opposed leaves',20,({int})=>{
    const x=int(310,500);
    const doors=[{id:'door-right-a',minMm:[2,2,0],maxMm:[x-2,798,16],hingeSide:'right'},
      {id:'door-left-b',minMm:[x+2,2,0],maxMm:[x+400,798,16],hingeSide:'left'}];
    assert.ok(analyzeOpeningKinematics({doors:doors.map(d=>({...d,maxAngleDeg:110}))})
      .conflicts.some(c=>c.kind==='door-vs-door'));
  });
});
