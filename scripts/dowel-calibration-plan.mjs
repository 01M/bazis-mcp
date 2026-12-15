// Deliberately bounded diagnostic on the already accepted 2-section carcass.
// No general spacing policy, no claim of compatible stock or approved hardware.
import {collectReferenceJoints,jointContact,compileBareDowelCalibrationSet} from './reference-joints.mjs';
import {compileSectionDraft,verifySectionDraftEvidence} from './sectioned-worker-plan.mjs';
import {equivalent} from './reference-plan.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const near=(a,b)=>Math.abs(a-b)<0.001;
export function compileDowelCalibration(plan,inspection,donor){
 const compiled=compileSectionDraft(plan.spec,plan.projectId);
 check(equivalent(compiled.plan,plan)&&verifySectionDraftEvidence(plan,inspection),'Invalid accepted geometry draft.');
 // This experiment intentionally covers the exact accepted eight-panel
 // product. The second geometry-only acceptance need not be repeated.
 check(plan.spec.widthMm===1000&&plan.spec.heightMm===800&&plan.spec.depthMm===400&&
  plan.panels===8&&plan.spec.sections.length===2,'Expected accepted eight-panel calibration carcass.');
 const panels=compiled.layout.placements.map(p=>({id:p.panelId,normal:p.localZ,thickness:16,veneerCount:0,
  bounds:{min:[p.worldMinMm[0]-1000,...p.worldMinMm.slice(1)],max:[p.worldMaxMm[0]-1000,...p.worldMaxMm.slice(1)]}}));
 check(donor.family==='hinged','Expected numbered hinged donor.');
 const candidates=collectReferenceJoints(donor).candidates.filter(c=>c.fitting.name==='Шкант 8х30'&&
  [c.receiver,c.edge].every(s=>near(s.coreThicknessMm,16)&&near(s.physicalThicknessMm,16.5)&&s.veneerCount===1));
 const selected=[72,296].map(z=>{
  // Stable donor choice, preserving the actual measured offset/orientation.
  const possible=candidates.filter(c=>c.bores.length===2&&c.bores.every(h=>near(h.position[2]-c.contact.origin[2],z)))
    .sort((a,b)=>a.source.fittingId.localeCompare(b.source.fittingId));
  check(possible.length>0,'Missing measured dowel at '+z+' mm.');
  return possible[0];
 });
 const sites=[],contactPairs=[];
 for(let i=0;i<panels.length;i++)for(let j=i+1;j<panels.length;j++){
  const a=panels[i],b=panels[j];
  try{jointContact(a,b);}catch{continue;}
  contactPairs.push([a.id,b.id]);
  for(const [k,candidate] of selected.entries())sites.push({a:a.id,b:b.id,candidate,fittingId:'joint-'+contactPairs.length+'-'+(k+1)});
 }
 check(contactPairs.length===12&&sites.length===24,'Unexpected calibration contact inventory.');
 const set=compileBareDowelCalibrationSet(panels,sites);
 check(set.bores.length===48,'Unexpected calibration bore inventory.');
 return {schemaVersion:1,policy:set.calibration,plan,layout:compiled.layout,baseline:inspection.panelEvidence,
  contacts:contactPairs,recipes:set.recipes,bores:set.bores,donors:selected.map(c=>({id:c.source.fittingId,fitting:c.fitting})),
  nativeMountVerified:false,engineeringApproved:false};
}
