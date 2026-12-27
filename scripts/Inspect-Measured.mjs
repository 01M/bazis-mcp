import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { planMeasured } from './measured-design.mjs';
import { compileMeasuredDraftRecipe, measuredVerdict } from './measured-draft-plan.mjs';
import { evaluateMeasuredCompliance } from './measured-compliance.mjs';
import { renderMeasured } from './render-measured.mjs';

const [input, out, shopProfilePath] = process.argv.slice(2);
if (!input || !out) throw Error('Provide input JSON and a new private output directory');
const readJson = file => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const shopProfile = shopProfilePath ? readJson(shopProfilePath) : null;
const plan = planMeasured(readJson(input),{shopProfile});
const compiled = plan.transfer.length ? compileMeasuredDraftRecipe(plan,{shopProfile}) : null;
const compliance = compiled?.compliance ?? evaluateMeasuredCompliance(plan,{shopProfile});
const verdict = compiled?.verdict ?? measuredVerdict(plan,{ok:false},null);
const html = renderMeasured(plan);
mkdirSync(out);
writeFileSync(join(out, 'plan.json'), JSON.stringify(compiled?.appliedDefaults
  ? {...plan,appliedDefaults:compiled.appliedDefaults} : plan, null, 2), { flag: 'wx' });
writeFileSync(join(out, 'transfer-review.json'), JSON.stringify({
  source: plan.source, verdict,
  ...(compiled?.appliedDefaults?{appliedDefaults:compiled.appliedDefaults}:{}),
  ...(compiled?.recipe.roomEnvelope ? {roomEnvelope:compiled.recipe.roomEnvelope} : {}),
  ...(compiled?.recipe.deliveryAndErection ? {deliveryAndErection:compiled.recipe.deliveryAndErection} : {}),
  unresolved: plan.unresolved,
  constraints: plan.constraints,
  assemblies: plan.transfer,
  nativeBuildReady: false,
  productionApproved: false
}, null, 2), { flag: 'wx' });
writeFileSync(join(out, 'compliance-report.json'), JSON.stringify(compliance, null, 2), { flag: 'wx' });
writeFileSync(join(out, 'review.html'), html, { flag: 'wx' });
console.log({
  boxes: plan.boxes.length,
  openings: plan.openings.length,
  unresolved: plan.unresolved.length,
  ok:verdict.ok, verdict, complianceOk: compliance.ok,
  gostIssues: compliance.gostIssues.length,
  gostWarnings: compliance.gostWarnings.length,
  shopIssues: compliance.shopIssues.length,
  productionApproved: false
});
