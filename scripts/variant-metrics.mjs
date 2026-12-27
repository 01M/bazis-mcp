import {isDeepStrictEqual} from 'node:util';
import {computeDrawingBom} from './measured-drawings-model.mjs';
import {planSheetCuts,areaUm2,areaM2} from './measured-cutting.mjs';
import {workshopSchedule} from './drawing-workshop.mjs';
import {roofDropMm} from './kitchen-carcass.mjs';
import {cornerFrame,rotateVector} from './measured-corner.mjs';

// A batch may redistribute widths but must leave both wall spans and every
// measured reserve in place. Installation observations cannot be edited.
export function sameMeasuredSite(a,b) {
  function niches(plan) {
    return (plan.transfer??[]).filter(e=>e.spec.niche).map(({id,spec,layout,wing})=>{
      const {widthMm,depthMm,leftGapMm=0}=spec.niche;
      const left=Math.min(...layout.placements.map(p=>p.worldMinMm[0]))-leftGapMm;
      const {turn,shift}=wing?cornerFrame(plan.corner,wing,plan.frontFacing):{turn:0,shift:[0,0,0]};
      const anchor=rotateVector([left,layout.blockOriginMm[1],0],turn)
        .map((v,i)=>Math.round((v+shift[i])*1000));
      return {id,wing,widthMm,depthMm,anchor};
    });
  }
  const fixed=p=>[p.width,p.height,p.depth,p.frontFacing,p.corner?.turn,
    p.corner?.A.depthMm,p.corner?.B.depthMm,p.roomEnvelope,p.deliveryAndErection,p.ceilingYMm,
    niches(p),p.boxes.filter(box=>box.role!=='panel'),p.openings,p.constraints.filter(c=>c.id==='site')];
  return isDeepStrictEqual(fixed(a),fixed(b));
}

// Rectangular storage only. For a drawer compartment count box interiors
// instead of also charging the enclosing void. No credit for appliances,
// ventilation shafts, unsupported voids around drawers or unmodelled bowls.
export function storageVolume(assemblies) {
  let volume=0;
  const excluded=[];
  for (const {spec:s,id,panels,blockOriginMm} of assemblies) {
    if (s.dishwasher) continue;
    if (panels.some(p=>p.curve || p.mitreCuts?.length) || s.countertop?.cutouts?.length) {
      excluded.push(id);
      continue;
    }
    const {panelThicknessMm:t,back,applianceStack:stack}=s;
    if (stack) {
      for (const bay of stack.bays) if (bay.kind==='open')
        volume+=bay.widthMm*bay.heightMm*(s.depthMm-stack.shaftDepthMm-(stack.openBackThicknessMm??0));
      continue;
    }
    const depth=s.depthMm-(back?.mode==='grooved' ? back.rearOffsetMm+(back.grooveWidthMm??back.thicknessMm)
      : back?.mode==='inset' ? back.thicknessMm : s.top?.rear.orientation==='vertical' ? s.top.rear.thicknessMm : 0);
    const innerBottom=(s.plinth?.heightMm??0)+t;
    const height=s.heightMm-innerBottom-roofDropMm(s);
    for (const part of s.sections??[s]) {
      const width=part.openingWidthMm??s.widthMm-2*t;
      const usableDepth=depth-(part.shelfFrontInsetMm??0);
      if (part.drawers?.length) {
        for (const dr of part.drawers) {
          const bottom=panels.find(p=>p.role==='drawer-bottom' && p.drawerId===dr.id);
          const [w,d]=bottom.faceSizeMm;
          volume+=w*(d-2*dr.frontBackThicknessMm)*(dr.boxHeightMm-dr.bottomRecessMm-dr.bottomThicknessMm);
        }
        // An isolated shelf bay above or below a drawer is still storage.
        // A drawer crossing a bay excludes the whole bay, not just its wood.
        const shelves=panels.filter(p=>p.role==='shelf' && p.sectionId===part.id)
          .sort((a,b)=>a.worldMinMm[1]-b.worldMinMm[1]);
        let floor=blockOriginMm[1]+innerBottom;
        for (const shelf of [...shelves,null]) {
          const top=shelf?shelf.worldMinMm[1]:blockOriginMm[1]+s.heightMm-roofDropMm(s);
          const occupied=panels.some(p=>p.drawerId && p.sectionId===part.id &&
            p.worldMinMm[1]<top && p.worldMaxMm[1]>floor);
          if (!occupied) volume+=width*(top-floor)*usableDepth;
          if (shelf) floor=shelf.worldMaxMm[1];
        }
      } else {
        volume+=width*(height-part.shelfCount*(s.shelfThicknessMm??t))*usableDepth;
      }
    }
  }
  if (!Number.isFinite(volume) || volume<0) throw Error('Invalid storage dimensions');
  return {litres:Math.round(volume/1000)/1000,excluded};
}

export function checkedBlankAreaM2(panels,total,partCount) {
  const blankAreaM2=areaM2(panels.reduce((sum,p)=>sum+areaUm2(p.cutLengthMm,p.cutWidthMm),0n));
  if (total && (total.partCount!==partCount || blankAreaM2!==total.blankAreaM2))
    throw Error('Sheet inventory mismatch');
  return blankAreaM2;
}

export function variantMetrics({recipe,kinematics},profile) {
  const bom=computeDrawingBom(recipe,null,kinematics);
  let cuts=null, cuttingIssue=null;
  try { cuts=planSheetCuts(bom.panels,profile); }
  catch (error) { cuttingIssue=error.message.slice(0,256); }
  const {boards,finish,edges,hardware,memberPatterns,golaProfiles=[],total,sheets}=workshopSchedule(bom,cuts,recipe);
  const blankAreaM2=checkedBlankAreaM2(bom.panels,total,recipe.totals.panels);
  const storage=storageVolume(recipe.assemblies);
  const equipment={};
  if (recipe.wardrobeRails) equipment.wardrobe=recipe.wardrobeRails.map(r=>({
    identity:r.identity,kind:r.kind,use:r.use,cutLengthMm:r.cutLengthMm,designLoadKg:r.designLoadKg,
    depthMm:r.depthMm,railToBottomMm:r.railToBottomMm,railHeightFromFloorMm:r.railHeightFromFloorMm,
    status:r.status}));
  if (recipe.ledChannels) equipment.lighting={
    profiles:recipe.ledChannels.map(({assemblyId,opId,profileRef,stripRef,lengthMm,cable,status})=>
      ({assemblyId,opId,profileRef,article:stripRef.article,lengthMm,cableMm:cable.lengthMm,status})),
    drivers:recipe.ledDrivers.map(({assemblyId,id,article,ratedW,loadW,status})=>
      ({assemblyId,id,article,ratedW,loadW,status}))};
  return {storage,partCount:bom.panels.length,shelfCount:bom.panels.filter(p=>p.role==='shelf').length,
    cutting:total,cuttingIssue,sheets,boards,blankAreaM2,
    finish:finish.map(({marks,...layer})=>({...layer,count:marks.length})),
    edges,edgeLengthM:recipe.totals.totalBandLengthMm/1000,
    gola:golaProfiles.map(({pieces,...profile})=>({...profile,count:pieces.length})),
    ...equipment,hardware,memberPatterns};
}
