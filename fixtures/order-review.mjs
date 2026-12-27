import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {verifyFittingEvidence} from '../scripts/measured-fittings.mjs';
import {makeAssemblyTransfer} from './measured-transfer.mjs';
import {fittingSite} from './measured-fittings.mjs';
import {exactSnapshotFromRecipe} from './measured-snapshot.mjs';
import {referenceFromReceipt} from './order-snapshot.mjs';

export function sampleOrder({width=600,heights=[200,300,236],dowel=false,material='board',frontFacing='-Z',sections,turn}={}) {
  const transfer=[makeAssemblyTransfer({id:'a',widthMm:width,clearHeights:sections?null:heights})];
  if (sections) {
    const [{spec,layout}]=transfer;
    spec.sections=sections.map((id,i)=>({id,openingWidthMm:i===2?width-424:180,shelfCount:0}));
    for (const [i,x] of [196,392].entries()) layout.placements.push({
      ...layout.placements[0],panelId:'partition-'+(i+1),faceSizeMm:[360,768,16],
      ownerOriginMm:[x+16,16,0],worldMinMm:[x,16,0],worldMaxMm:[x+16,784,360]
    });
  }
  const plan={source:'example',width,height:800,depth:360,transfer,
    ...(dowel?{fittings:[fittingSite('dowel')]}:{})};
  if (turn) {
    // Two equal open cabinets. A's filler covers the 16 mm end of B's.
    const lengthMm=width+360+60, left=turn==='left';
    const wall=anchorId=>({anchorId,lengthMm,spanMm:width,depthMm:360,faceMm:360});
    plan.width=plan.depth=lengthMm;
    plan.frontFacing=frontFacing;
    plan.corner={turn,A:wall('a'),B:wall('b'),fillerMm:{A:60,B:60},handleMm:{A:0,B:0},
      clearanceMm:2,datumMm:[left?0:lengthMm,0,frontFacing==='+Z'?0:lengthMm]};
    transfer[0].wing='A';
    transfer.push({...structuredClone(transfer[0]),id:'b',wing:'B'});
    for (const {wing,layout} of transfer) {
      const length=wing==='A'?76:60, x=(wing==='A')===left?-length:width;
      layout.placements.push({panelId:'corner-filler',faceSizeMm:[length,800,16],
        localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],ownerOriginMm:[x,0,0],
        worldMinMm:[x,0,0],worldMaxMm:[x+length,800,16],frontPlaneZ:0});
    }
  }
  const {recipe}=compileMeasuredDraftRecipe(plan,{materialName:material,frontFacing});
  const inspection=exactSnapshotFromRecipe(recipe);
  if (dowel) {
    const [f]=recipe.fittings;
    inspection.rootCount++;
    inspection.fittings=[{id:f.id,datumMode:f.datumMode,definitions:structuredClone(f.bores),vertices:[],frame:'none'}];
    inspection.bores=f.bores.map(b=>({...b,fittingId:f.id}));
    inspection.calculatedHoles=inspection.bores.length;
    inspection.placement=verifyFittingEvidence(recipe.fittings,recipe.assemblies,inspection.fittings,inspection.bores);
  }
  const receipt={schemaVersion:1,status:'MeasuredDraftReopened',projectId:recipe.projectId,
    file:{bytes:12,sha256:'b'.repeat(64)},totals:recipe.totals,anchorRestored:true,inspection,
    engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false,
    numberingEvidence:['numbering','numbering-check','reload-candidate','reload-published'].map(
      (phase,i)=>({phase,mode:i?'check':'allObjects',verified:true}))};
  return JSON.parse(JSON.stringify({recipe,receipt,snapshot:referenceFromReceipt(receipt)}));
}
