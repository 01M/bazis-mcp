import {syntheticCurvedPanels} from './curved-panel.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from './measured-draft-plan.mjs';

// Keep probe geometry out of customer inputs and all real material databases.
export function compilePanelLab(projectId){
  const curves=syntheticCurvedPanels();
  const layer=(side,material,thicknessMm)=>({side,material,thicknessMm,textureOrientation:0});
  const mdf='LAB MDF 16',oak='LAB oak 0.5';
  const materialByPanel={};
  const placements=['bend','round','stack','leather'].map((panelId,i)=>{
    const x=i*500,t=[16,16,33,17][i];
    const layers=i===2?[layer(1,mdf,16),layer(0,oak,0.5),layer(1,oak,0.5)]
      :i===3?[layer(0,'LAB leather 1',1)]:undefined;
    materialByPanel['probe/'+panelId]={material:mdf,coreMm:16,...(layers?{layers}:{})};
    return {panelId,localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],
      faceSizeMm:[300,200,t],ownerOriginMm:[x,0,0],worldMinMm:[x,0,0],
      worldMaxMm:[x+300,200,t],frontPlaneZ:0};
  });
  const plan={orderScope:'diagnostic',frontFacing:'-Z',source:'Synthetic API 9 panel diagnostics',width:1800,height:200,depth:200,
    zones:[{id:'probe',status:'diagnostic'}],
    unresolved:['Diagnostic geometry only. No manufacturing or tooling approval.'],
    transfer:[{id:'probe',spec:{depthMm:200},layout:{blockOriginMm:[0,0,0],placements}}]};
  const {recipe,compliance}=compileMeasuredDraftRecipe(plan,{projectId,frontEdgeBand:null,materialByPanel});
  recipe.panelLab=true;
  curves.forEach((spec,i)=>{recipe.assemblies[0].panels[i].curve=spec;});
  validateMeasuredDraftRecipe(recipe);
  return {plan,recipe,compliance};
}
