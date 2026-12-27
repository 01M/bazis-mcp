import {planMeasured} from './measured-design.mjs';
import {compileMeasuredDraftRecipe} from './measured-draft-plan.mjs';
import {compileMeasuredEdit} from './measured-edit.mjs';
import {validateRecipeMaterialsAgainstCatalog} from './workshop-catalog.mjs';
import {sameMeasuredSite,variantMetrics} from './variant-metrics.mjs';

// Reuse the ordinary editor, stock planner and physical instance schedules.
// No handles or publications. Invalid alternatives stay visible without
// displacing a valid sibling or acquiring misleading zero counts.
export function compareMeasuredVariants(measured,variants,options={},catalog) {
  if (!Array.isArray(variants) || variants.length<2 || variants.length>5 ||
      new Set(variants.map(v=>v.id)).size!==variants.length) throw Error('Expected 2–5 distinct variant ids');
  const original=planMeasured(measured,options);
  const base=compileMeasuredDraftRecipe(original,options);
  const rows=variants.map(({id,operations})=>{
    try {
      const {plan,result}=operations.length
        ? compileMeasuredEdit(measured,operations,options,original,base.recipe) : {plan:original,result:base};
      if (!sameMeasuredSite(original,plan)) return {id,ok:false,status:'different-site',metrics:null};
      const {recipe,compliance,verdict,kinematics}=result;
      const stock=catalog ? validateRecipeMaterialsAgainstCatalog(recipe,catalog) : null;
      const metrics=variantMetrics(result,options.shopProfile);
      const issues=[...verdict.issues,...compliance.gostIssues,...compliance.shopIssues,...(stock?.issues??[])];
      const missing=[...compliance.unverified];
      if (!recipe.roomEnvelope) missing.push('ROOM_NOT_MEASURED');
      if (!recipe.deliveryAndErection) missing.push('ROUTE_NOT_MEASURED');
      if (!metrics.cutting && !metrics.cuttingIssue) missing.push('CUTTING_INPUTS_REQUIRED');
      if (metrics.storage.excluded.length) missing.push('PARTIAL_STORAGE_VOLUME');
      if (!metrics.hardware.length) missing.push('NO_HARDWARE_SPECIFIED');
      if (stock && !stock.materialCatalogVerified) missing.push('CATALOG_UNVERIFIED');
      const ok=verdict.ok && stock?.ok!==false && !metrics.cuttingIssue;
      return {id,ok,status:ok?'complete':verdict.status==='partial'?'partial':'blocked',
        issueCount:issues.length,issues:issues.slice(0,16),motionConflictCount:kinematics.conflicts.length,
        roomConflictCount:recipe.roomEnvelope?.issues.length??null,
        shopWarnings:compliance.gostWarnings,
        installation:verdict.installation??null,warnings:recipe.deliveryAndErection?.warnings??[],
        missing,metrics};
    } catch (error) {
      return {id,ok:false,status:'invalid',reason:error.message.slice(0,512),metrics:null};
    }
  });
  return {ok:rows.every(r=>r.ok),variants:rows,engineeringApproved:false,productionApproved:false,
    manufacturingBlankSizesVerified:false,attachmentVerified:false};
}
