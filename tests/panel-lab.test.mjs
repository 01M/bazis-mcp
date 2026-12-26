import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePanelLab} from '../scripts/panel-lab.mjs';
import {
  compileMeasuredDraftRecipe,
  isLabRoundCommit,
  isRoundCommitTransition,
  validateMeasuredDraftRecipe,
  verifyMeasuredDraftReadback
} from '../scripts/measured-draft-plan.mjs';
import {verifyMeasuredXmlAgainstRecipe} from '../scripts/measured-xml-verify.mjs';
import {exactSnapshotFromRecipe} from '../fixtures/measured-snapshot.mjs';
import {property} from '../fixtures/property.mjs';

function syntheticReadback(recipe,steps=13) {
  const snapshot=exactSnapshotFromRecipe(recipe);
  const [b,f]=snapshot.assemblies[0].panels;
  const lines=points=>points.map((start,i)=>({type:'line',start,end:points[(i+1)%points.length]}));
  const arc=(start,end,center)=>({type:'arc',start,end,center,ccw:true});
  b.bent=true;
  const end=[287.6553231625218,73.45046286577634];
  b.curveEvidence={bent:true,triangles:4,thicknessMm:16,
    contour:lines([[0,0],[300,0],[300,200],[0,200]]),
    bend:{direction:0,path:[arc([0,0],end,[0,600])]}};
  b.curveVertices=[0,200].flatMap(y=>[600,584].flatMap(r=>[0,0.25,0.5].map(a=>[r*Math.sin(a),y,600-r*Math.cos(a)])));
  b.boundsMaxMm=[end[0],200,600-584*Math.cos(0.5)];
  b.finishedSizeMm=b.boundsMaxMm.slice();
  f.contourSegments=5;
  const contour=lines([[0,0],[300,0],[300,140],[240,200],[0,200]]);
  contour[2]=arc([300,140],[240,200],[240,140]);
  const low=[[0,0,0],[300,0,0]];
  for(let i=0;i<=steps;i++){
    const a=i/steps*Math.PI/2;
    low.push([240+60*Math.cos(a),140+60*Math.sin(a),0]);
  }
  low.push([0,200,0]);
  const high=low.map(([x,y])=>[x,y,16]);
  const vertices=[];
  for(let i=0;i<low.length;i++){
    const j=(i+1)%low.length;
    vertices.push(low[i],low[j],high[i],high[i],low[j],high[j]);
    if(i&&j)vertices.push(low[0],low[j],low[i],high[0],high[i],high[j]);
  }
  f.curveEvidence={bent:false,triangles:vertices.length/3,bend:null,thicknessMm:16,contour};
  f.curveVertices=vertices.map(v=>v.slice());
  return snapshot;
}
test('only the verified round prism may change grids at commit',()=>{
  const {recipe}=compilePanelLab(),a=syntheticReadback(recipe),b=syntheticReadback(recipe,9);
  assert.equal(isLabRoundCommit(recipe,a,b),true);
  assert.equal(isLabRoundCommit(recipe,b,a),false);
  assert.equal(isLabRoundCommit(recipe,a,syntheticReadback(recipe,10)),false);
  const moved=structuredClone(b);
  moved.assemblies[0].panels[1].curveEvidence.contour[2].center[0]+=0.00001;
  assert.equal(isLabRoundCommit(recipe,a,moved),false);
  const duplicate=structuredClone(b);
  duplicate.assemblies[0].panels[1].curveVertices.copyWithin(0,6,9);
  assert.equal(isLabRoundCommit(recipe,a,duplicate),false);
  property('round commit rejects mesh drift',40,r=>{
    const [before,after]=structuredClone([a,b]);
    const v=r.pick([before,after]).assemblies[0].panels[1].curveVertices;
    const i=3*r.int(0,v.length/3-1);
    if(r.int(0,1)) [v[i],v[i+1]]=[v[i+1],v[i]];
    else v[i][r.int(0,2)]+=r.pick([-1,1])*0.00001;
    assert.equal(isLabRoundCommit(recipe,before,after),false);
  });
});
test('panel diagnostics reject altered trajectory, layer order, size and clipped mesh',()=>{
  const {recipe}=compilePanelLab(),s=syntheticReadback(recipe);
  const verify=v=>verifyMeasuredDraftReadback(recipe,v);
  assert.deepEqual(verify(s).issues,[]);
  const wrongSize=structuredClone(s);
  wrongSize.assemblies[0].panels[0].finishedSizeMm[0]+=1;
  assert.equal(verify(wrongSize).ok,false);
  const wrongOrder=structuredClone(s);
  wrongOrder.assemblies[0].panels[2].veneers.reverse();
  assert.equal(verify(wrongOrder).ok,false);
  assert.throws(()=>verifyMeasuredXmlAgainstRecipe(recipe,{}),/lab/);
  const altered=structuredClone(recipe);
  altered.assemblies[0].panels[0].curve.radiusMm++;
  assert.throws(()=>validateMeasuredDraftRecipe(altered),/lab geometry/);
  property('lab-mesh-readback',32,r=>{
    const snapshot=structuredClone(s);
    const [bend,round,stack]=snapshot.assemblies[0].panels;
    switch(r.int(0,5)){
      case 0: bend.curveEvidence.bend.path[0].end[0]+=0.01;break;
      case 1: bend.curveVertices.pop();break;
      case 2: bend.finishedSizeMm[0]+=1;break;
      case 3: round.curveVertices[3][0]+=1;break;
      case 4: stack.veneers.reverse();break;
      case 5: round.curveEvidence.contour[2].ccw=false;break;
    }
    assert.equal(verify(snapshot).ok,false);
  });
});

function roundPrismVertices(w, h, r, t, steps) {
  const low = [[0, 0, 0], [w, 0, 0]];
  for (let i = 0; i <= steps; i++) {
    const a = i / steps * Math.PI / 2;
    low.push([w - r + r * Math.cos(a), h - r + r * Math.sin(a), 0]);
  }
  low.push([0, h, 0]);
  const high = low.map(([x, y]) => [x, y, t]);
  const vertices = [];
  for (let i = 0; i < low.length; i++) {
    const j = (i + 1) % low.length;
    vertices.push(low[i], low[j], high[i], high[i], low[j], high[j]);
    if (i && j) vertices.push(low[0], low[j], low[i], high[0], high[i], high[j]);
  }
  return vertices;
}

function bendLocalSamples(w, h, r, t, ccw) {
  const sign = ccw ? 1 : -1;
  const sweep = w / r;
  const radii = [r, r - t];
  const angles = [0, sweep * 0.25, sweep * 0.5, sweep * 0.75, sweep];
  if (sweep > Math.PI / 2) angles.push(Math.PI / 2);
  angles.sort((a, b) => a - b);
  const pts = [];
  for (const y of [0, h]) {
    for (const rad of radii) {
      for (const a of angles) {
        pts.push([rad * Math.sin(a), y, sign * (r - rad * Math.cos(a))]);
      }
    }
  }
  // Pad to multiple of 3 for triangle vertex list
  while (pts.length % 3 !== 0) pts.push(pts[0].slice());
  return pts;
}

function projectBounds(localVerts, blockOrigin, panelOrigin, localX, localY, localZ) {
  const lMin = [0, 1, 2].map(k => Math.min(...localVerts.map(v => v[k])));
  const lMax = [0, 1, 2].map(k => Math.max(...localVerts.map(v => v[k])));
  const wMin = [Infinity, Infinity, Infinity];
  const wMax = [-Infinity, -Infinity, -Infinity];
  for (const lx of [lMin[0], lMax[0]]) {
    for (const ly of [lMin[1], lMax[1]]) {
      for (const lz of [lMin[2], lMax[2]]) {
        for (let k = 0; k < 3; k++) {
          const c = blockOrigin[k] + panelOrigin[k] + lx * localX[k] + ly * localY[k] + lz * localZ[k];
          if (c < wMin[k]) wMin[k] = c;
          if (c > wMax[k]) wMax[k] = c;
        }
      }
    }
  }
  return { finishedSizeMm: lMax.map((v, i) => v - lMin[i]), boundsMinMm: wMin, boundsMaxMm: wMax };
}

test('general curved panels support CW and CCW bends, arbitrary round fillet grids and world-basis bounds outside panelLab', () => {
  const plan = {
    source: 'synthetic general curved furniture',
    width: 1500,
    height: 1000,
    depth: 500,
    panelCurves: [
      { panelId: 'a/b/bend-cw', kind: 'bend', radiusMm: 1500, ccw: false, direction: 0 },
      { panelId: 'a/b/round-top', kind: 'round', radiusMm: 80 }
    ],
    transfer: [{
      id: 'a/b',
      spec: { depthMm: 400 },
      layout: {
        blockOriginMm: [100, 50, 20],
        placements: [
          {
            panelId: 'bend-cw',
            faceSizeMm: [930.537, 800, 16],
            ownerOriginMm: [0, 0, 0],
            localX: [1, 0, 0],
            localY: [0, 1, 0],
            localZ: [0, 0, 1],
            worldMinMm: [100, 50, 20],
            worldMaxMm: [1030.537, 850, 36],
            frontPlaneZ: 20
          },
          {
            panelId: 'round-top',
            faceSizeMm: [400, 300, 16],
            ownerOriginMm: [1000, 0, 300],
            localX: [1, 0, 0],
            localY: [0, 0, -1],
            localZ: [0, 1, 0],
            worldMinMm: [1100, 50, 20],
            worldMaxMm: [1500, 66, 320],
            frontPlaneZ: 20
          }
        ]
      }
    }]
  };
  const { recipe } = compileMeasuredDraftRecipe(plan, { frontFacing: '-Z', frontEdgeBand: { thicknessMm: 1 } });
  assert.equal(recipe.panelLab, undefined);
  assert.equal(recipe.totals.curvedPanels, 2);
  assert.equal(recipe.totals.bands, 0); // automatic front bands omitted on curved panels
  assert.throws(() => verifyMeasuredXmlAgainstRecipe(recipe, { panels: [], hardware: [] }), /Curved panel XML/);

  // Reject veneers on curved panels until live-verified.
  assert.throws(
    () => compileMeasuredDraftRecipe(plan, { veneer: { frontMm: 0.5, backMm: 0.5 }, frontEdgeBand: null }),
    /face veneers or layers/
  );

  const lines = pts => pts.map((start, i) => ({ type: 'line', start, end: pts[(i + 1) % pts.length] }));
  const makeSnap = (roundSteps) => {
    const snap = exactSnapshotFromRecipe(recipe);
    const [bPanel, rPanel] = snap.assemblies[0].panels;
    const bSpec = recipe.assemblies[0].panels[0];
    const rSpec = recipe.assemblies[0].panels[1];
    const bVerts = bendLocalSamples(930.537, 800, 1500, 16, false);
    const bSweep = 930.537 / 1500;
    bPanel.bent = true;
    bPanel.curveEvidence = {
      bent: true,
      thicknessMm: 16,
      triangles: bVerts.length / 3,
      contour: lines([[0, 0], [930.537, 0], [930.537, 800], [0, 800]]),
      bend: {
        direction: 0,
        path: [{
          type: 'arc',
          start: [0, 0],
          end: [1500 * Math.sin(bSweep), -1500 * (1 - Math.cos(bSweep))],
          center: [0, -1500],
          ccw: false
        }]
      }
    };
    bPanel.curveVertices = bVerts;
    Object.assign(bPanel, projectBounds(bVerts, [100, 50, 20], bSpec.panelOriginMm, bSpec.localX, bSpec.localY, bSpec.localZ));

    const rVerts = roundPrismVertices(400, 300, 80, 16, roundSteps);
    const rContour = lines([[0, 0], [400, 0], [400, 220], [320, 300], [0, 300]]);
    rContour[2] = { type: 'arc', start: [400, 220], end: [320, 300], center: [320, 220], ccw: true };
    rPanel.contourSegments = 5;
    rPanel.curveEvidence = {
      bent: false,
      thicknessMm: 16,
      triangles: rVerts.length / 3,
      contour: rContour,
      bend: null
    };
    rPanel.curveVertices = rVerts;
    return snap;
  };

  const snap11 = makeSnap(11);
  const snap7 = makeSnap(7);
  assert.deepEqual(verifyMeasuredDraftReadback(recipe, snap11).issues, []);
  assert.deepEqual(verifyMeasuredDraftReadback(recipe, snap7).issues, []);
  assert.equal(isRoundCommitTransition(recipe, snap11, snap7), true);
  // Coarser-to-finer transition must be rejected.
  assert.equal(isRoundCommitTransition(recipe, snap7, snap11), false);
  // Non-round panel drift during round commit must be rejected.
  const driftedBend = structuredClone(snap7);
  driftedBend.assemblies[0].panels[0].curveVertices[0][0] += 0.01;
  assert.equal(isRoundCommitTransition(recipe, snap11, driftedBend), false);
});

test('property: general CW/CCW bends and arbitrary round fillet transitions verify bounds and reject single faults', () => {
  property('general-curved-panels', 24, r => {
    const ccw = r.pick([true, false]);
    const radiusMm = r.int(250, 1600);
    const wMm = Math.round(radiusMm * (r.int(20, 180) / 100)); // includes > pi/2 sweeps
    const hMm = r.int(150, 400);
    const filletR = r.int(20, 90);
    const plan = {
      source: 'seeded general curves',
      width: wMm + 500,
      height: hMm + 50,
      depth: 400,
      panelCurves: [
        { panelId: 'a/b/bend', kind: 'bend', radiusMm, ccw, direction: 0 },
        { panelId: 'a/b/round', kind: 'round', radiusMm: filletR }
      ],
      transfer: [{
        id: 'a/b',
        spec: { depthMm: 400 },
        layout: {
          blockOriginMm: [0, 0, 0],
          placements: [
            {
              panelId: 'bend',
              faceSizeMm: [wMm, hMm, 16],
              ownerOriginMm: [0, 0, 0],
              localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
              worldMinMm: [0, 0, 0], worldMaxMm: [wMm, hMm, 16], frontPlaneZ: 0
            },
            {
              panelId: 'round',
              faceSizeMm: [300, 200, 16],
              ownerOriginMm: [wMm + 50, 0, 0],
              localX: [1, 0, 0], localY: [0, 1, 0], localZ: [0, 0, 1],
              worldMinMm: [wMm + 50, 0, 0], worldMaxMm: [wMm + 350, 200, 16], frontPlaneZ: 0
            }
          ]
        }
      }]
    };
    const { recipe } = compileMeasuredDraftRecipe(plan, { frontFacing: '-Z', frontEdgeBand: null });
    const lines = pts => pts.map((start, i) => ({ type: 'line', start, end: pts[(i + 1) % pts.length] }));
    const buildSnap = (steps) => {
      const snap = exactSnapshotFromRecipe(recipe);
      const [bp, rp] = snap.assemblies[0].panels;
      const verts = bendLocalSamples(wMm, hMm, radiusMm, 16, ccw);
      const sign = ccw ? 1 : -1;
      const sweep = wMm / radiusMm;
      bp.bent = true;
      bp.curveEvidence = {
        bent: true, thicknessMm: 16, triangles: verts.length / 3,
        contour: lines([[0, 0], [wMm, 0], [wMm, hMm], [0, hMm]]),
        bend: {
          direction: 0,
          path: [{
            type: 'arc', start: [0, 0],
            end: [radiusMm * Math.sin(sweep), sign * radiusMm * (1 - Math.cos(sweep))],
            center: [0, sign * radiusMm], ccw
          }]
        }
      };
      bp.curveVertices = verts;
      Object.assign(bp, projectBounds(verts, [0, 0, 0], [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]));

      const rv = roundPrismVertices(300, 200, filletR, 16, steps);
      const rc = lines([[0, 0], [300, 0], [300, 200 - filletR], [300 - filletR, 200], [0, 200]]);
      rc[2] = { type: 'arc', start: [300, 200 - filletR], end: [300 - filletR, 200], center: [300 - filletR, 200 - filletR], ccw: true };
      rp.contourSegments = 5;
      rp.curveEvidence = { bent: false, thicknessMm: 16, triangles: rv.length / 3, contour: rc, bend: null };
      rp.curveVertices = rv;
      return snap;
    };
    const hiSteps = r.int(6, 16);
    const loSteps = r.int(4, hiSteps - 1);
    const before = buildSnap(hiSteps);
    const after = buildSnap(loSteps);
    assert.equal(isRoundCommitTransition(recipe, before, after), true);
    const bad = structuredClone(after);
    bad.assemblies[0].panels[1].curveVertices[0][0] += 0.00001;
    assert.equal(isRoundCommitTransition(recipe, before, bad), false);
  });
});
