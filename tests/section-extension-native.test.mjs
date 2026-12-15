import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeSectionFixture} from '../fixtures/sectioned-native.mjs';
import {hingedSectionFixture} from '../fixtures/hinged-section-native.mjs';
import {joinedFixtureRecipe} from '../fixtures/joined-native.mjs';
import {verifySectionExtensionReport} from '../scripts/section-extension-evidence.mjs';
import {compileRearSection} from '../scripts/rear-section-plan.mjs';
function prepare(r=joinedFixtureRecipe()){
 const f=nativeSectionFixture(r),inspection=JSON.parse(JSON.stringify(f.run().inspection)),
  source={file:{sha256:r.plan.calibrationId},selected:r.jointRecipe.donors.map(d=>({
   source:{fittingId:d.id,componentId:r.plan.calibrationId},fitting:d.fitting}))};
 const rear=compileRearSection(r.plan,inspection,source);
 return {f,rear,inspection};
}
test('private native rear extension preserves accepted carcass and adds measured drilling through save and reload',()=>{
 const {f,rear,inspection}=prepare(),out=f.runExtension(rear,inspection);
 assert.equal(out.report.status,'SectionExtensionCompleted',JSON.stringify({stage:out.report.stage,message:out.report.message,diagnostic:out.report.diagnostic?.field,restored:out.report.restored}));
 assert.equal(out.report.restored,true);assert.equal(out.report.nativeMountVerified,true);
 assert.equal(out.report.rearNativeMountVerified,true);assert.equal(out.report.drawerNativeMountVerified,false);
 assert.equal(out.report.panels,9);assert.equal(out.report.calculatedHoles,80);
 assert.equal(out.report.published,false);assert.equal(out.report.engineeringApproved,false);
 assert.ok(f.files.has(out.candidate));assert.equal(f.native.filename,out.base);
 assert.equal(f.native.model.Count,1);assert.equal(f.native.model.Objects[0].Count,32);
});
test('private rear extension fails closed on donor, drilling, drawing metadata and save/reload faults and restores base',()=>{
 for(const fault of ['import-mesh','clone-hole','drawing-flag','save','candidate-load','reopen-geometry']){
  const {f,rear,inspection}=prepare(),out=f.runExtension(rear,inspection,fault);
  assert.equal(out.report.status,'SectionExtensionFailed',fault+' '+JSON.stringify({stage:out.report.stage,message:out.report.message,diagnostic:out.report.diagnostic?.field,restored:out.report.restored}));
  assert.equal(out.report.restored,true,fault);assert.equal(out.report.nativeMountVerified,false);
  assert.equal(out.report.published,false);assert.equal(f.native.filename,out.base);
  assert.equal(f.native.model.Count,1);
 }
});

test('independent private extension evidence rejects changed source, local bore, numbering, recovery and approval',()=>{
 const {f,rear,inspection}=prepare(),out=f.runExtension(rear,inspection),recipe={plan:f.recipe.plan,inspection,rear,transfer:null};
 assert.equal(verifySectionExtensionReport(recipe,out.report).privateEvidenceVerified,true);
 for(const change of [
  r=>{r.sourceEvidence.base.rows.find(x=>x.kind==='panel').panel.material='changed';},
  r=>{r.sourceEvidence.rear.rows.find(x=>x.kind==='panel').panel.material='changed';},
  r=>{r.inspection.bores[0].localEntry[0]++;},
  r=>{r.numberingTransition.before.rows.find(x=>x.kind==='panel').numbering.MakeAssemblyDrawing=true;},
  r=>{r.restoredInspection.bores[0].depthMm++;},
  r=>{r.engineeringApproved=true;},
  r=>{r.restored=false;}
 ]){
  const report=JSON.parse(JSON.stringify(out.report));change(report);
  assert.throws(()=>verifySectionExtensionReport(recipe,report));
 }
});
test('private extension evidence refuses a consistent unapproved manufacturing status',()=>{
 const {f,rear,inspection}=prepare(),out=f.runExtension(rear,inspection),recipe={plan:f.recipe.plan,inspection,rear,transfer:null};
 out.report.productionDocumentsVerified=true;
 assert.throws(()=>verifySectionExtensionReport(recipe,out.report),/unsupported approval/);
});

test('private extension produces a readback-derived production packet with unknown blank sizes',()=>{
 const {f,rear,inspection}=prepare(),out=f.runExtension(rear,inspection),recipe={plan:f.recipe.plan,inspection,rear,transfer:null};
 const source={revision:'a'.repeat(40),planVersion:4,baseModelSha256:'b'.repeat(64),candidateModelSha256:out.report.candidateFile.sha256,
  readbackSha256:'c'.repeat(64),grantSha256:'d'.repeat(64),moventoComponentId:null,rearCalibrationId:rear.calibrationId};
 const packet=verifySectionExtensionReport(recipe,out.report,{packetSource:source}).packet;
 assert.equal(packet.kind,'private-section-extension-production-inspection');assert.equal(packet.totals.panels,9);assert.equal(packet.totals.holes,80);
 const p=packet.parts.find(p=>p.id===rear.panel.id);
 assert.deepEqual(p.nativeSizeMm,[1000,800,16]);assert.equal(p.edges.length,0);assert.equal(p.localDrilling.length,16);
 assert.ok(packet.parts.every(p=>p.blankSizeMm===null&&p.blankSizeVerified===false));
 assert.equal(packet.productionDocumentsApproved,false);assert.equal(packet.nativeDrawingsVerified,false);assert.equal(packet.published,false);
 assert.throws(()=>verifySectionExtensionReport(recipe,out.report,{packetSource:{...source,candidateModelSha256:'e'.repeat(64)}}),/provenance/);
});
test('private extension preserves an accepted hinged common carcass and rejects consistent hinge mesh corruption',()=>{
 const {f,rear,inspection}=prepare(hingedSectionFixture()),out=f.runExtension(rear,inspection);
 const recipe={plan:f.recipe.plan,inspection,rear,transfer:null};
 assert.equal(out.report.status,'SectionExtensionCompleted',JSON.stringify({stage:out.report.stage,message:out.report.message,diagnostic:out.report.diagnostic?.field,restored:out.report.restored}));assert.equal(out.report.panels,11);
 assert.equal(verifySectionExtensionReport(recipe,out.report).privateEvidenceVerified,true);
 const report=JSON.parse(JSON.stringify(out.report));
 for(const s of [report.sourceEvidence.base,report.numberingTransition.before,report.numberingTransition.after,report.inspection,report.restoredInspection]){
  const h=s.rows.find(r=>r.name==='Blum 71B3550');assert.ok(h);
  h.mesh.sha256='f'.repeat(64);
 }
 assert.throws(()=>verifySectionExtensionReport(recipe,report),/Accepted base hinge hierarchy\/mesh differs/);
});
