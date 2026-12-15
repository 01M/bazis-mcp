import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeSectionFixture} from '../fixtures/sectioned-native.mjs';
import {joinedFixtureRecipe} from '../fixtures/joined-native.mjs';
import {verifySectionExtensionReport} from '../scripts/section-extension-evidence.mjs';
import {compileRearSection} from '../scripts/rear-section-plan.mjs';
function prepare(){
 const r=joinedFixtureRecipe(),f=nativeSectionFixture(r),inspection=JSON.parse(JSON.stringify(f.run().inspection)),
  source={file:{sha256:r.plan.calibrationId},selected:r.jointRecipe.donors.map(d=>({
   source:{fittingId:d.id,componentId:r.plan.calibrationId},fitting:d.fitting}))};
 const rear=compileRearSection(r.plan,inspection,source);
 return {f,rear,inspection};
}
test('private native rear extension preserves accepted carcass and adds measured drilling through save and reload',()=>{
 const {f,rear,inspection}=prepare(),out=f.runExtension(rear,inspection);
 assert.equal(out.report.status,'SectionExtensionCompleted',JSON.stringify(out.report));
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
  assert.equal(out.report.status,'SectionExtensionFailed',fault+' '+JSON.stringify(out.report));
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
