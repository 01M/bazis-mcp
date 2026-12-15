// Compile an explicitly scoped replay of the accepted bare MDF16 calibration.
// The private accepted B3D itself is the donor; no thickness-transition waiver.
import {compileSectionDraft,verifySectionDraftEvidence} from './sectioned-worker-plan.mjs';
import {jointContact,compileReferenceJointSet,verifyJointBores} from './reference-joints.mjs';
import {equivalent} from './reference-plan.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
export const joinedPolicy='calibrated-dowel8x30-v1';
export const calibrationRevision='cdbf840fba40d987d66f2c12fac008d2fea2a071';
const sig={coreThicknessMm:16,physicalThicknessMm:16,veneerCount:0};
const mesh={method:'native-triangle-vertices-v1',triangles:0,surfaces:0,rawBounds:null,
 sha256:'4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945'};
const representation={kind:'native-drilling-only',holeDefinitionCount:2,mesh};
const localHoles=[
 {position:[16.5,0,0],direction:[1,0,0],diameterMm:8,depthMm:22,drillMode:2},
 {position:[16.5,0,0],direction:[-1,0,0],diameterMm:8,depthMm:10,drillMode:2}];
const calibrationSpec={widthMm:1000,heightMm:800,depthMm:400,panelThicknessMm:16,frontEdgeBandThicknessMm:1,
 sections:[{id:'left',openingWidthMm:400,shelfCount:2,shelfFrontInsetMm:20},{id:'right',openingWidthMm:552,shelfCount:1}]};
const geometry=(plan,panelEvidence)=>({fixtureFree:true,positionsVerified:true,attachmentVerified:false,
 construction:plan.construction,panels:plan.panels,calculatedHoles:0,sizeMm:[plan.spec.widthMm,plan.spec.heightMm,plan.spec.depthMm],panelEvidence});
const panelsFor=layout=>layout.placements.map(p=>({id:p.panelId,normal:p.localZ,thickness:16,veneerCount:0,
 bounds:{min:[p.worldMinMm[0]-1000,...p.worldMinMm.slice(1)],max:[p.worldMaxMm[0]-1000,...p.worldMaxMm.slice(1)]}}));
const fittingFields=({name,size,bounds,pose,holeDefinitions,datumMode})=>({name,size,bounds,pose,holeDefinitions,datumMode});
function compileSet(layout,selected){
 const panels=panelsFor(layout),contacts=[],sites=[];
 for(let i=0;i<panels.length;i++)for(let j=i+1;j<panels.length;j++){
  const a=panels[i],b=panels[j];
  try{jointContact(a,b);}catch{continue;}
  contacts.push([a.id,b.id]);
  selected.forEach((candidate,k)=>sites.push({a:a.id,b:b.id,candidate,fittingId:'joint-'+contacts.length+'-'+(k+1)}));
 }
 check(contacts.length===2*panels.length-4,'Unresolved section contacts.');
 const set=compileReferenceJointSet(panels,sites);
 check(set.bores.length===4*contacts.length,'Unexpected joint inventory.');
 return {contacts,recipes:set.recipes,bores:set.bores,donors:selected.map(c=>({id:c.source.fittingId,fitting:c.fitting,representation}))};
}
function verifyFittings(actual,recipes){
 check(Array.isArray(actual)&&actual.length===recipes.length,'Native dowel inventory differs.');
 for(const r of recipes){
  const found=actual.filter(x=>x.id===r.fittingId);
  check(found.length===1,'Missing or duplicate dowel identity.');
  const f=found[0];
  check(equivalent(fittingFields(f),r.fitting)&&equivalent(f.representation,representation)&&
    typeof f.articlePosition==='string'&&f.articlePosition.trim().length>0,'Native calibrated fitting evidence differs: '+r.fittingId);
 }
}
// This is an independent replay against the entire accepted calibration, not
// an admission based only on "Completed" or a count of 48.
export function readCalibratedDowelSource(report){
 check(report?.status==='DowelCalibrationCompleted'&&report.policy==='bare-mdf16-dowel8x30-v1'&&
  report.restored===true&&report.nativeMountVerified===true&&report.physicalMeshVerified===false&&report.published===false&&
  report.engineeringApproved===false&&report.manufacturingBlankSizesVerified===false&&report.contacts===12&&report.plannedFittings===24&&report.plannedHoles===48&&
  report.lastDrilling?.expected===48&&report.lastDrilling.actual===48&&
  Array.isArray(report.lastDrilling.missing)&&report.lastDrilling.missing.length===0&&
  Array.isArray(report.lastDrilling.extra)&&report.lastDrilling.extra.length===0&&
  /^[a-f0-9]{64}$/.test(report.candidateFile?.sha256)&&Number.isSafeInteger(report.candidateFile.bytes)&&
  report.candidateFile.bytes>4&&report.candidateFile.bytes<=64*1024*1024&&
  Array.isArray(report.donorRepresentations)&&report.donorRepresentations.length===2&&
  report.donorRepresentations.every(({id,...r})=>typeof id==='string'&&equivalent(r,representation))&&
  new Set(report.donorRepresentations.map(r=>r.id)).size===2,'Missing accepted private dowel calibration.');
 const {plan,layout}=compileSectionDraft(calibrationSpec,'layout-'+'0'.repeat(32)),ins=report.inspection;
 verifySectionDraftEvidence(plan,geometry(plan,ins?.panelEvidence));
 check(Array.isArray(ins.fittingEvidence)&&ins.fittingEvidence.length===24&&Array.isArray(ins.bores)&&ins.bores.length===48,'Calibration inventory differs.');
 const panels=panelsFor(layout),contact=jointContact(panels.find(p=>p.id==='side-left'),panels.find(p=>p.id==='bottom'));
 const selected=[72,296].map((z,i)=>{
  const id='joint-1-'+(i+1),f=ins.fittingEvidence.find(f=>f.id===id),bores=ins.bores.filter(h=>h.fittingId===id);
  check(f&&f.name==='Шкант 8х30'&&f.datumMode===3&&equivalent(f.size,[32,8,8])&&equivalent(f.holeDefinitions,localHoles)&&
   equivalent(f.representation,representation)&&bores.length===2,'Wrong calibrated source fitting.');
  const at=[16,8.25,z],expected=[{panelId:'side-left',direction:[-1,0,0],depthMm:10},{panelId:'bottom',direction:[1,0,0],depthMm:22}]
   .map(h=>({...h,position:at,fittingId:id,diameterMm:8,drillMode:2}));
  verifyJointBores(bores,expected);
  // Local hole origin 16.5 mm and actual native envelope 10+22 mm.
  const pose=[[-0.5,8.25,z],[0.5,8.25,z],[-0.5,9.25,z],[-0.5,8.25,z+1]];
  check(equivalent(f.pose,pose)&&equivalent(f.bounds,{min:[6,4.25,z-4],max:[38,12.25,z+4]}),'Calibrated source frame differs.');
  return {schemaVersion:1,source:{family:'section-dowel-calibration',componentId:report.candidateFile.sha256,fittingId:id},
   fitting:fittingFields(f),contact,bores,receiver:sig,edge:sig,engineeringApproved:false};
 });
 const set=compileSet(layout,selected);
 check(set.contacts.length===12&&set.recipes.length===24,'Calibration contact inventory differs.');
 verifyFittings(ins.fittingEvidence,set.recipes);verifyJointBores(ins.bores,set.bores);
 return {file:report.candidateFile,selected};
}
export function compileJoinedSection(spec,projectId,source){
 const {plan:base,layout}=compileSectionDraft(spec,projectId),recipe=compileSet(layout,source.selected);
 const plan={...base,schemaVersion:4,jointPolicy:joinedPolicy,calibrationId:source.file.sha256,
  contacts:recipe.contacts.length,fittings:recipe.recipes.length,calculatedHoles:recipe.bores.length};
 return {plan,layout,recipe};
}
export function verifyJoinedSectionEvidence(plan,inspection,source){
 const compiled=compileJoinedSection(plan.spec,plan.projectId,source);
 check(equivalent(plan,compiled.plan)&&inspection?.fixtureFree===true&&inspection.positionsVerified===true&&
  inspection.attachmentVerified===true&&inspection.nativeMountVerified===true&&inspection.physicalMeshVerified===false&&
  inspection.jointPolicy===plan.jointPolicy&&inspection.calibrationId===plan.calibrationId&&
  inspection.construction===plan.construction&&inspection.panels===plan.panels&&inspection.calculatedHoles===plan.calculatedHoles&&
  inspection.contacts===plan.contacts&&inspection.fittings===plan.fittings&&
  equivalent(inspection.sizeMm,[plan.spec.widthMm,plan.spec.heightMm,plan.spec.depthMm]),'Joined section evidence differs.');
 const {plan:base}=compileSectionDraft(plan.spec,plan.projectId);
 verifySectionDraftEvidence(base,geometry(base,inspection.panelEvidence));
 const transition=inspection.numberingTransition;
 check(transition?.schemaVersion===1&&Object.keys(transition).sort().join(',')==='after,before,schemaVersion'&&
  Array.isArray(transition.before)&&transition.before.length===plan.panels&&
  equivalent(transition.after,inspection.panelEvidence),'Missing or changed native numbering transition.');
 for(let i=0;i<plan.panels;i++){
  const before=transition.before[i],after=transition.after[i];
  const {articlePosition:oldPos,designation:oldDesignation,...oldGeometry}=before;
  const {articlePosition:newPos,designation:newDesignation,...newGeometry}=after;
  check((oldPos===null||typeof oldPos==='string')&&typeof oldDesignation==='string'&&
    typeof newPos==='string'&&newPos.trim().length>0&&typeof newDesignation==='string'&&
    equivalent(oldGeometry,newGeometry),'Native numbering changed panel geometry or finish.');
 }
 verifyFittings(inspection.fittingEvidence,compiled.recipe.recipes);verifyJointBores(inspection.bores,compiled.recipe.bores);
 return true;
}
