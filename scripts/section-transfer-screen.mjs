// Screen all explicit immutable source/opening pairs using the existing
// exact admission rule. No source chosen, no native authorization.
import {compileMoventoOpeningTransfer} from './movento-opening-transfer.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
export function sectionFrontIntent(plan){
 return (plan.frontSides??[]).map(side=>({sectionId:plan.spec.sections[side==='left'?0:plan.spec.sections.length-1].id,
  hingeSide:side,policy:'outer-overlay-71B3550-candidate'}));
}
export function screenMoventoTransfers(target,assets,planIntent){
 check(Array.isArray(assets)&&assets.length<=128&&assets.every(a=>a.family==='movento'&&/^[a-f0-9]{64}$/.test(a.file?.sha256??''))&&
  new Set(assets.map(a=>a.file.sha256)).size===assets.length,'Invalid or excessive explicit MOVENTO source inventory.');
 const plan=target.plan,fronts=sectionFrontIntent(plan),base={cabinet:plan.spec,fronts,drawers:[],back:'open'};
 const openings=planIntent(base).carcass.sectionLayout.sections.flatMap(s=>s.openings.map(o=>({id:o.id,sectionId:s.id})));
 check(openings.length>0&&openings.length<=32&&new Set(openings.map(o=>o.id)).size===openings.length,'Invalid target opening inventory.');
 const candidates=[],rejections=[];
 for(const a of assets)for(const opening of openings){
  const componentId=a.file.sha256;
  try{
   const intent=planIntent({...base,drawers:[{family:'movento',componentId,openingId:opening.id}]});
   const transfer=compileMoventoOpeningTransfer(intent.drawers[0],a,target);
   candidates.push({openingId:opening.id,componentId,drawerPanels:transfer.drawerPanels.length,addedHoles:transfer.bores.length,
    translationMm:transfer.translationMm});
  }catch(error){
   rejections.push({openingId:opening.id,componentId,reason:String(error.message).slice(0,240)});
  }
 }
 check(candidates.length+rejections.length===assets.length*openings.length,'Incomplete transfer screening.');
 return {schemaVersion:1,status:'MoventoTransferScreened',openings:openings.length,registeredSources:assets.length,
  checkedPairs:assets.length*openings.length,candidates,rejections,selected:null,nativeMountVerified:false,nativeBuildAuthorized:false,engineeringApproved:false};
}
