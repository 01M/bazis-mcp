import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {analyzeOpeningKinematics} from '../scripts/opening-kinematics.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

function adjacent(frontFacing, depth = 400, gap = 0) {
  const x = 600 + gap;
  const spec = {widthMm:600,heightMm:800,panelThicknessMm:16,shelfCount:0};
  const wall = {
    panelId:'side-right', faceSizeMm:[depth,800,16], ownerOriginMm:[600,0,0],
    localX:[0,0,1],localY:[0,1,0],localZ:[-1,0,0],
    worldMinMm:[584,0,0],worldMaxMm:[600,800,depth],frontPlaneZ:0
  };
  const door = {
    panelId:'door-left', faceSizeMm:[596,796,16], ownerOriginMm:[2,2,-18],
    localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],vertical:true,
    worldMinMm:[x+2,2,0],worldMaxMm:[x+598,798,16],frontPlaneZ:0
  };
  return {source:'adjacent front',width:x+600,height:800,depth,frontFacing,transfer:[
    {id:'a/b',spec:{...spec,depthMm:depth},layout:{blockOriginMm:[0,0,0],placements:[wall]}},
    {id:'c/b',spec:{...spec,depthMm:depth-18,doors:{mode:'overlay-single-left',thicknessMm:16}},
      layout:{blockOriginMm:[x,0,18],placements:[door]}}
  ]};
}

test('a narrow post at 31 degrees blocks a swinging door at every grid step',()=>{
  function check(frontFacing,angle) {
    // At this angle the centre of the post is 0.5 mm inside the free
    // edge, midway through the thickness. It clears at both adjacent degrees.
    const a=angle*Math.PI/180;
    const x=602+595.5*Math.cos(a)-8*Math.sin(a), z=16-595.5*Math.sin(a)-8*Math.cos(a);
    const post={id:'post',minMm:[x-.1,0,z-.1],maxMm:[x+.1,800,z+.1]};
    const plan=adjacent(frontFacing);
    plan.transfer.shift();
    const door={id:'leaf',hingeSide:'left',frontFacing:'-Z',minMm:[602,2,0],maxMm:[1198,798,16]};
    for (const stepDeg of [1,2,15]) {
      const opts={stepDeg,obstacles:[post]};
      const result=compileMeasuredDraftRecipe(plan,{kinematics:opts});
      assert.equal(result.ok,false);
      assert.deepEqual(result.verdict.issues,[{code:'door-vs-obstacle',ids:['c/b/door-left','post']}]);
      const [hit]=analyzeOpeningKinematics({...opts,doors:[door]}).conflicts;
      assert.ok(hit.firstConflictAngleDeg>angle-1 && hit.firstConflictAngleDeg<=angle);
      assert.equal(hit.maxSafeDoorLimiterDeg,angle-1);
        const [plain]=analyzeOpeningKinematics({...opts,doors:[{...door,frontFacing:undefined}]}).conflicts;
        assert.equal(plain.firstConflictAngleDeg,hit.firstConflictAngleDeg);
        assert.equal(plain.maxSafeDoorLimiterDeg,undefined);
      assert.equal(analyzeOpeningKinematics({...opts,doors:[door],doorLimiters:{leaf:angle-1}}).ok,true);
    }
  }
  check('-Z',31);
  property('between swing samples',12,({pick})=>check(pick(['+Z','-Z']),pick([17,31,47,61,77])));
});

test('an obstacle cannot hide behind a moving identity', () => {
  const door = {id:'a/b/door-left',minMm:[2,2,0],maxMm:[598,798,16],hingeSide:'left'};
  const drawer = {id:'d',minMm:[2,2,0],maxMm:[598,150,16],travelMm:350};
  const wall = {id:'wall',minMm:[-100,0,-400],maxMm:[-10,800,0]};
  const stop = {id:'stop',minMm:[5,5,-100],maxMm:[10,10,-80]};
  function check(front, key, obstacle) {
    const run = id => analyzeOpeningKinematics({[key]:[front],obstacles:[{...obstacle,id}]});
    assert.equal(run(obstacle.id).ok,false);
    assert.throws(() => run(front.id),/duplicate id/);
  }
  check(door,'doors',wall);
  check(drawer,'drawers',stop);
  assert.throws(() => analyzeOpeningKinematics({obstacles:[wall,wall]}),/duplicate id/);
  property('motion-obstacle-identity',24,({int}) => {
    const id = 'unit/' + int(1,1000);
    check({...door,id},'doors',wall);
    check({...drawer,id},'drawers',stop);
  });
});

test('the moving hinge corner enters the adjacent fixed side at eight degrees', () => {
  // The two participating panels alone reproduce the two 600 mm cabinets.
  // The leading hinge corner at 8° has x = 602 - 16 sin(8°) < 600,
  // z = 16 - 16 cos(8°) > 0, strictly inside the neighbouring side.
  for (const facing of ['-Z','+Z']) {
    const plan = adjacent(facing);
    const result = compileMeasuredDraftRecipe(plan);
    assert.equal(result.ok,false);
    assert.deepEqual(result.kinematics.conflicts,[{
      kind:'door-vs-obstacle',doorId:'c/b/door-left',obstacleId:'a/b/side-right',firstConflictAngleDeg:8
    }]);
    assert.ok(result.verdict.zones.every(z=>z.issues[0]?.code==='door-vs-obstacle'));
    assert.throws(()=>compileMeasuredDraftRecipe(plan,{kinematics:{enforce:true}}),/kinematics conflict/);
    assert.equal(compileMeasuredDraftRecipe(plan,{kinematics:{doorMaxAngleDeg:7}}).ok,true);
  }
  property('motion-fixed-panel',24,({int,pick,shuffle}) => {
    // At 90° the front extends exactly 14 mm beyond the cabinet side.
    const gap = int(0,22);
    const plan = adjacent(pick(['+Z','-Z']),int(350,600),gap);
    plan.transfer = shuffle(plan.transfer);
    const result = compileMeasuredDraftRecipe(plan,{kinematics:{doorMaxAngleDeg:90}});
    assert.equal(result.ok,gap >= 14);
  });
});

function stackedDrawers(frontFacing, height = 300, upperFacade = false) {
  const facade = (id,y,h) => ({
    panelId:id+'-facade',faceSizeMm:[596,h,16],ownerOriginMm:[2,y,-18],
    localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],
    worldMinMm:[2,y,0],worldMaxMm:[598,y+h,16],frontPlaneZ:0
  });
  // Minimal transfer of participating parts. The upper side is 2 mm
  // behind the lower facade. At 5 mm pull they share 3 mm in Z.
  const side = {
    panelId:'b-side-left',faceSizeMm:[340,140,16],ownerOriginMm:[37,255,0],
    localX:[0,0,1],localY:[0,1,0],localZ:[-1,0,0],
    worldMinMm:[21,255,18],worldMaxMm:[37,395,358],frontPlaneZ:18
  };
  const placements = [facade('a',2,height), side];
  if (upperFacade) placements.push(facade('b',305,120));
  const drawers = ['a','b'].map(id=>({id,runner:'blum-movento-760h',nominalLengthMm:350}));
  const spec = {widthMm:600,heightMm:800,depthMm:382,panelThicknessMm:16,shelfCount:0,drawers};
  return {source:'stacked drawers',width:600,height:800,depth:400,frontFacing,
    transfer:[{id:'r/body',spec,layout:{blockOriginMm:[0,0,18],placements}}]};
}

test('an independently opening drawer cannot pass through another drawer front', () => {
  for (const facing of ['-Z','+Z']) {
    for (const withFacade of [false,true]) {
      const result = compileMeasuredDraftRecipe(stackedDrawers(facing,300,withFacade));
      assert.equal(result.ok,false);
      assert.equal(result.kinematics.checkedDrawers,2);
      assert.deepEqual(result.kinematics.conflicts,[{
        kind:'drawer-vs-drawer',firstDrawerId:'r/body/a-facade',
        secondDrawerId:withFacade?'r/body/b-side-left':'r/body/b'
      }]);
      assert.equal(result.verdict.zones[0].issues[0].code,'drawer-vs-drawer');
      assert.equal(compileMeasuredDraftRecipe(stackedDrawers(facing,253,withFacade)).ok,true);
    }
  }
  property('motion-independent-slides',32,({int,pick,shuffle})=>{
    const gap = int(1,80), travel = int(1,100);
    const drawers = shuffle([
      {id:'front',minMm:[0,0,0],maxMm:[600,220,16],travelMm:350},
      {id:'rear',minMm:[20,180,16+gap],maxMm:[36,320,26+gap],travelMm:travel}
    ]);
    // Rear pull alone closes the gap. Moving the front can only increase it.
    assert.equal(analyzeOpeningKinematics({drawers,travelStepMm:pick([5,50])}).ok,travel<=gap);
    const h = int(200,300);
    assert.equal(compileMeasuredDraftRecipe(stackedDrawers(pick(['+Z','-Z']),h,pick([false,true]))).ok,h<=253);
  });
});

test('attached drawer panels share their pull and consume the motion budgets', () => {
  const drawer = {id:'facade',minMm:[0,0,0],maxMm:[600,220,16],travelMm:350};
  const side = {id:'side',minMm:[20,20,18],maxMm:[36,160,358]};
  const run = (parts,options={}) => analyzeOpeningKinematics({
    drawers:[{...drawer,additionalParts:parts}],...options
  });
  assert.equal(run([side]).ok,true);
  assert.throws(()=>run([side,side]),/duplicate id/);
  assert.throws(()=>run(Array(447).fill(side)),/pair budget/);
  assert.throws(()=>run([side],{travelStepMm:0.01}),/sample budget/);
  const stop = {id:'stop',minMm:[20,40,16.5],maxMm:[35,100,17.5]};
  assert.equal(run([side],{obstacles:[stop]}).conflicts[0].drawerId,'side');
});
