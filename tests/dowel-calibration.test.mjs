import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {nativeSectionFixture} from '../fixtures/sectioned-native.mjs';
import {dowelDonor} from '../fixtures/dowel-calibration.mjs';
import {compileDowelCalibration} from '../scripts/dowel-calibration-plan.mjs';
import {bundleDowelProbe} from '../scripts/dowel-probe-bundle.mjs';

test('accepted eight-panel draft compiles every real contact twice and bundles a private-only native diagnostic',()=>{
 const f=nativeSectionFixture(),inspection=JSON.parse(JSON.stringify(f.run().inspection));
 const p=compileDowelCalibration(f.recipe.plan,inspection,dowelDonor());
 assert.equal(p.contacts.length,12);assert.equal(p.recipes.length,24);assert.equal(p.bores.length,48);
 assert.equal(p.nativeMountVerified,false);assert.equal(p.engineeringApproved,false);
 assert.ok(p.contacts.some(a=>a.includes('partition-1')&&a.includes('top')));
 assert.ok(p.contacts.some(a=>a.includes('partition-1')&&a.includes('section-left-shelf-1')));
 assert.equal(new Set(p.recipes.map(r=>r.fittingId)).size,24);
 assert.ok(p.bores.every(h=>h.diameterMm===8&&[10,22].includes(h.depthMm)));
 const code=bundleDowelProbe({recipe:p});
 assert.doesNotThrow(()=>new vm.Script(code));
 assert.ok(code.includes('runDowelCalibrationProbe(')&&code.includes('function inspectSectionPanels'));
 // No standalone worker/bridge launch and no public candidate publication.
 assert.ok(!code.includes('startBazisBridge();')&&!code.includes('const grant=null; // BAZIS_MOVENTO_GRANT'));
 const bad=structuredClone(inspection);bad.panelEvidence[0].boundsMin[0]+=1;
 assert.throws(()=>compileDowelCalibration(f.recipe.plan,bad,dowelDonor()));
 const noRear=dowelDonor();noRear.sourceEvidence.plan.rows.pop();noRear.sourceEvidence.plan.bores.splice(2);
 noRear.sourceEvidence.plan.summary.joinery=1;noRear.sourceEvidence.plan.summary.calculatedHoles=2;
 assert.throws(()=>compileDowelCalibration(f.recipe.plan,inspection,noRear),/Missing measured dowel/);
});
