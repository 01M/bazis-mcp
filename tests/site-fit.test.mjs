import test from 'node:test';
import assert from 'node:assert/strict';
import {sitePair,siteSurvey,finishedSiteSurvey as finished} from '../fixtures/site-fit.mjs';
import {property} from '../fixtures/property.mjs';
import {analyzeSiteFit as fit} from '../scripts/site-fit.mjs';

const near=(a,b,eps=1e-5)=>assert.ok(Number.isFinite(a) && Math.abs(a-b)<eps,a+' vs '+b);
const has=(report,code)=>report.issues.some(i=>i.code===code);

test('survey diagonals must close the actual four sides in every plane',()=>{
  const r=sitePair(),s=finished();
  const first=fit(r,s).planes[0];
  assert.equal(first.expectedSecondDiagonalMm,1750);
  assert.equal(first.closureMm,0);
  const multi=siteSurvey();
  multi.planes[0]={id:'entry',widthsMm:[1050,1030,1050],heightsMm:[1400,1380,1400],
    diagonalsMm:[1750,1750]};
  const check=fit(r,multi).planes[0];
  assert.deepEqual([check.widthMm,check.heightMm,check.closureMm],[1030,1380,0]);
  s.planes[0].diagonalsMm=[1500,1501];
  const bad=fit(r,s);
  assert.ok(has(bad,'SHORT_DIAGONAL') && has(bad,'DIAGONAL_CLOSURE'));
  near(bad.planes[0].closureMm,1501-Math.sqrt(2*1750**2-1500**2));
  s.planes[0].diagonalsMm=[300,300];
  assert.ok(has(fit(r,s),'INVALID_TRIANGLES'));
  // Independent oracle. Skew the upper edge of a trapezium to the right.
  property('survey closure does not require a rectangular opening',10,({int})=>{
    const x=int(15,160),h=int(1140,1440),top=int(1010,1180),bottom=int(1000,1130);
    const rounded=n=>Math.round(n*1000)/1000;
    const p={id:'entry',widthsMm:[top,bottom],
      heightsMm:[rounded(Math.hypot(x,h)),rounded(Math.hypot(x+top-bottom,h))],
      diagonalsMm:[rounded(Math.hypot(bottom-x,h)),rounded(Math.hypot(x+top,h))]};
    s.planes[0]=p;
    const estimate=fit(r,s).planes[0];
    near(estimate.expectedSecondDiagonalMm,p.diagonalsMm[1],0.004);
    p.diagonalsMm[1]+=10;
    p.diagonalsMm[1]=rounded(p.diagonalsMm[1]);
    near(fit(r,s).planes[0].closureMm,10,0.004);
  });
});

test('rough notebook cannot certify delivery, installation, depth or access',()=>{
  const r=sitePair({modelGap:2}),s=siteSurvey();
  const before=JSON.stringify([r,s]);
  const a=fit(r,s);
  assert.equal(JSON.stringify([r,s]),before);
  assert.equal(a.status,'blocked');
  for (const name of ['siteFitVerified','engineeringApproved','productionApproved','attachmentVerified',
    'manufacturingBlankSizesVerified']) assert.equal(a[name],false);
  for (const key of ['headsMm','sagMm','commonDatum','middle.measurements','left.wall','right.wall','delivery'])
    assert.ok(a.unknowns.includes(key),key);
  assert.equal(a.geometry.installedDepthMm,225);
  assert.equal(a.width.requiredMm,null);
  assert.equal(a.width.centeredPerSideMm,5);
  assert.equal(a.height.stoneClearanceMm,null);
  assert.equal(a.handling.doorRemovalVerified,false);
  assert.equal(a.handling.doors[0].headroomMm,null);
  assert.equal(a.handling.doors[1].removalReserveMm,null);
  assert.equal(a.handling.straightFeedVerified,false);
  assert.equal(a.handling.turnWidthLowerBound,true);
  assert.equal(a.handling.doorRemovalReserveMm,null);
  assert.equal(a.planes[1].closureMm,null);
  assert.deepEqual(a.depths[0].offsetsMm,[-15,5]);
  assert.equal(a.depths[0].verifiedDatum,false);
  assert.equal(a.depths[0].rearAllowanceMm,null);
  s.depths[0].datum='stone-face';
  assert.equal(fit(r,s).depths[0].rearAllowanceMm,null);
  s.stage='finished';s.commonDatum=true;
  assert.equal(fit(r,s).depths[0].verifiedDatum,false);
  s.stage='rough';s.toleranceMm=.25;
  assert.equal(fit(r,s).depths[0].rearAllowanceMm,null);
  s.stage='finished';
  const depth=fit(r,s);
  assert.equal(depth.depths[0].rearAllowanceMm,-15.5);
  assert.ok(has(depth,'FLUSH_DEPTH_SHORT'));
  s.depths[0].datum=null;
  assert.equal(fit(r,s).depths[0].rearAllowanceMm,null);
  for (const change of [v=>v.planes[0].widthsMm[0]=NaN,v=>v.depths[0].valuesMm=[0],
    v=>v.topGapMm=-1,v=>v.headsMm=['0',0],v=>v.headsMm=[0],v=>v.planes[1].id='entry',
    v=>v.depths[0].datum='assumed',v=>v.holdAnglesDeg=[118],v=>v.extra=true]) {
    const altered=structuredClone(s);change(altered);
    assert.throws(()=>fit(r,altered),/site fit/);
  }
  r.engineeringApproved=true;
  assert.throws(()=>fit(r,s),/pre-claim/);
});

test('shared plane intersection reserves heads, stone rise, lifting and approach',()=>{
  const r=sitePair({thickness:16,shelfGap:6}),s=finished();
  s.planes[1].leftMm=[-5,7];s.planes[2].bottomMm=[-3,4];
  const t=fit(r,s);
  assert.deepEqual(t.unknowns,[]);
  assert.deepEqual(t.issues,[]);
  assert.equal(t.status,'review');
  assert.equal(t.siteFitVerified,false);
  assert.equal(t.width.availableMm,1038);
  assert.equal(t.width.withHeadsMm,1003);
  assert.equal(t.width.requiredMm,1009);
  assert.equal(t.width.reserveMm,29);
  assert.equal(t.height.availableMm,1393);
  assert.equal(t.height.topReserveMm,236);
  assert.equal(t.height.liftReserveMm,221);
  assert.equal(t.height.stoneClearanceMm,1);
  assert.equal(t.handling.turnWidthLowerBound,false);
  near(t.handling.turnWidthMm,Math.hypot(1003,200));
  near(t.handling.turnHeightReserveMm,1393-Math.hypot(1150,200));
  near(t.handling.feedDepthReserveMm,399.5);
  near(t.handling.doorRemovalReserveMm,600-60-.5-Math.hypot(496.5,16));
  for (const door of t.handling.doors) {
    assert.equal(door.heightMm,1146);
    assert.equal(door.headroomMm,243);
    assert.equal(door.removalReserveMm,t.handling.doorRemovalReserveMm);
    assert.equal(door.attachmentVerified,false);
    assert.equal(door.removalVerified,false);
  }
  assert.ok(t.handling.delivery.modules[0].route.ok);
  s.delivery.doors[0].heightMm=100;
  s.stoneRiseMm=1.5;s.liftTravelMm=245;s.approachMm=160;s.headsMm=[19,20];
  const fail=fit(r,s);
  for (const code of ['STONE_CONTACT','HEAD_PROJECTION','LIFT_TRAVEL','FEED_DEPTH','DOOR_REMOVAL',
    'DELIVERY_REVIEW','WIDTH_RESERVE']) assert.ok(has(fail,code),code);
  property('survey offsets consume the shared section independently',12,({int,pick})=>{
    const sample=finished(),x=int(1,12),y=int(2,14),a=int(0,5),b=int(1,4);
    sample.headsMm=[a,b];sample.planes[1].leftMm=[x,-y];
    const result=fit(r,sample);
    assert.equal(result.width.reserveMm,1050-x-y-1000-a-b-2-3-1);
    sample.headsMm[pick([0,1])]=null;
    const missing=fit(r,sample);
    assert.equal(missing.status,'blocked');
    assert.equal(missing.width.reserveMm,null);
  });
});

test('measured walls and hypothetical returns never share an opening verdict',()=>{
  const r=sitePair({modelGap:2}),s=siteSurvey();
  s.scenarios=[{id:'long',side:'left',offsetMm:95,projectionMm:600},
    {id:'short',side:'left',offsetMm:95,projectionMm:240},
    {id:'near',side:'right',offsetMm:0,projectionMm:25}];
  s.hingeHypothesis={table:'clip-110',tbMm:3,edgeRadiusMm:1};
  const out=fit(r,s).motion;
  assert.equal(out.checkedObstacles,5);
  assert.deepEqual(out.conflicts,[]);
  assert.equal(out.nativeKinematicsVerified,false);
  const [long,short,nearWall]=out.scenarios;
  assert.ok(long.hypothetical && long.checked);
  assert.equal(long.pivotDistanceMm,102);
  near(long.sideReachMm,496.5*Math.sin(Math.PI/9));
  near(long.firstConflictAngleDeg,101.9);
  near(long.catalogFirstConflictAngleDeg,101.7);
  assert.equal(short.firstConflictAngleDeg,null);
  near(nearWall.firstConflictAngleDeg,105.7);
  near(nearWall.catalogFirstConflictAngleDeg,101.9);
  s.planes[0].widthsMm=[];
  assert.equal(fit(r,s).motion.scenarios[0].checked,false);
  s.walls=[{id:'wall',side:'right',distanceMm:100,projectionMm:600}];
  assert.throws(()=>fit(r,s),/wall datum/);
  const measured=finished();measured.walls=s.walls;
  const b=fit(r,measured);
  assert.ok(has(b,'WALL_SWING'));
  assert.equal(b.motion.walls[0].pivotDistanceMm,101.5);
  assert.equal(b.motion.walls[0].hypothetical,false);
  assert.equal(b.motion.conflicts[0].doorId,'rack/door-right');
  assert.deepEqual(b.handling.doors[1].blockedBy,['site/wall']);
  measured.walls=[{id:'side',side:'right',distanceMm:5,projectionMm:15}];
  measured.hingeHypothesis=s.hingeHypothesis;
  const sensitive=fit(r,measured);
  assert.ok(has(sensitive,'WALL_HINGE_REVIEW'));
  assert.equal(sensitive.motion.walls[0].firstConflictAngleDeg,null);
  property('return clearance from the actual installed leaf edge',8,({int,pick})=>{
    const side=pick(['left','right']),offsetMm=int(30,110);
    const plan=siteSurvey(),pair=sitePair({facing:pick(['+Z','-Z']),modelGap:2});
    plan.scenarios=[{id:'hypothesis',side,offsetMm,projectionMm:650}];
    const [hit]=fit(pair,plan).motion.scenarios;
    const first=90+Math.asin((offsetMm+5+2)/496.5)*180/Math.PI;
    assert.ok(hit.firstConflictAngleDeg>=first && hit.firstConflictAngleDeg-first<.101);
  });
});

test('shelf passage follows both open leaves, clear bay and minimum tilt',()=>{
  const s=siteSurvey();s.holdAnglesDeg=[86,90];
  const a=fit(sitePair(),s);
  const [shelf]=a.shelves;
  assert.ok(has(a,'STRAIGHT_SHELF_BLOCKED'));
  assert.equal(shelf.removalVerified,false);
  assert.equal(shelf.doorsOffOpeningMm,968);
  near(shelf.initialTiltReserveMm,968-Math.hypot(966,16));
  assert.ok(shelf.leftReserveMm<0 && shelf.rightReserveMm<0);
  const [partial,rightAngle]=a.heldOpenings.map(h=>h.shelves[0]);
  assert.equal(rightAngle.openingMm,952);
  assert.ok(partial.tiltHeadroomMm<0);
  near(partial.openingMm,996-2*(496.5*Math.cos(86*Math.PI/180)+22*Math.sin(86*Math.PI/180)));
  const fixed=fit(sitePair({angle:86}),siteSurvey());
  assert.equal(fixed.motion.sidePivots[0].pivotEdge,'rear');
  assert.ok(fixed.shelves[0].openingMm>partial.openingMm);
  property('panel diagonal and clear centre path',12,({int,pick})=>{
    const width=int(890,1130),thickness=int(19,22),angle=int(94,110);
    const t=fit(sitePair({width,thickness,angle,facing:pick(['-Z','+Z'])}),s);
    const [q]=t.shelves;
    const free=width-4-2*thickness*Math.sin(angle*Math.PI/180);
    near(q.openingMm,free);
    near(q.straightReserveMm,free-(width-34));
    assert.ok(q.tiltDeg>0);
    const rad=q.tiltDeg*Math.PI/180;
    near((width-34)*Math.cos(rad)+16*Math.sin(rad),free);
    near(q.tiltHeightMm,(width-34)*Math.sin(rad)+16*Math.cos(rad));
    near(q.tiltHeadroomMm,316-q.tiltHeightMm);
    assert.equal(t.geometry.doorWidthMm,(width-7)/2);
    near(t.geometry.doorSweepMm,Math.hypot((width-7)/2,thickness));
  });
});
