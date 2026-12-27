const model='scripts/measured-drawings-model.mjs', verify='scripts/measured-drawings-verify.mjs';
const workshop='scripts/drawing-workshop.mjs', carcass='scripts/kitchen-carcass.mjs';
const kitchen='tests/kitchen-drawings.test.mjs', tower='tests/kitchen-carcass.test.mjs', cards='tests/audit-cards.test.mjs';
const vent='vent clearance rounds up to a micron and counts only exposed discharge faces';
const grip='Gola profiles, open notches and rails survive both card orientations and the vector renderers';
const label='printed installation datums match the recipe independently of the workshop schedule';
const blank='both workshop blank dimensions remain positive even within the drawing tolerance';

export const workshopAuditMutations=[
  ['vent-round',carcass,tower,vent,'Math.ceil(stack.minVentAreaMm2','Math.floor(stack.minVentAreaMm2'],
  ['vent-ceiling',carcass,tower,vent,'axis===1 && ceiling===max[1]','false'],
  ['vent-closure',carcass,tower,vent,'outlet.outletAreaMm2>=stack.minVentAreaMm2','true'],
  ['vent-obstacle',carcass,tower,vent,'.concat(kitchenObstacles(recipe))',''],
  ['vent-panel',carcass,tower,vent,'recipe.assemblies.flatMap(a=>a.panels.map(p=>({min:p.worldMinMm,max:p.worldMaxMm})))','[]'],
  ['vent-union',carcass,tower,vent,'Math.max(0,y-cursor)','y-cursor'],
  ['vent-bottom',carcass,tower,vent,'[0,1],[1,1],[2,0]','[0,1],[1,0],[1,1],[2,0]'],
  ['vent-shaft-only',workshop,kitchen,label,'width*shaftDepthMm,outletAreaMm2','width*shaftDepthMm,outletAreaMm2:width*shaftDepthMm'],
  ['pivot-height',model,kitchen,label,'fmtMm(d.pivotHeightMm)','fmtMm(d.pivotHeightMm+5)'],
  ['plinth-drop',model,kitchen,label,'fmtMm(d.plinthDropMm)','fmtMm(d.plinthDropMm+10)'],
  ['pivot-inset',model,kitchen,label,'fmtMm(d.pivotInsetMm)','fmtMm(d.pivotInsetMm+1)'],
  ['pivot-datum',workshop,kitchen,label,"pivotInsetDatum:'carcass-front-inward'","pivotInsetDatum:'facade'"],
  ['pivot-export',workshop,kitchen,label,'pivotHeightMm:dw.pivotHeightMm','pivotHeightMm:dw.pivotHeightMm+5'],
  ['pivot-ink',verify,kitchen,label,"if (!same(printed('dishwasher')","if (false && !same(printed('dishwasher')"],
  ['vent-ink',verify,kitchen,label,"issue('VENT_LABEL')","void 0"],
  ['grip-ink',verify,kitchen,grip,"issue('GOLA_LABEL')","void 0"],
  ['grip-drop',model,kitchen,grip,'fmtMm(g.top.frontDropMm)','fmtMm(g.top.frontDropMm+3)'],
  ['grip-gap',model,kitchen,grip,'fmtMm(p.frontGapMm)','fmtMm(p.frontGapMm+2)'],
  ['blank-export',workshop,cards,blank,'Number.isFinite(n) && n>0','Number.isFinite(n) && n>=0'],
  ['blank-recipe-length',verify,cards,blank,'cutLen>0 && cutWid>0','cutWid>0'],
  ['blank-recipe-width',verify,cards,blank,'cutLen>0 && cutWid>0','cutLen>0'],
  ['blank-bom-length',verify,cards,blank,'bp.cutLengthMm<=0','bp.cutLengthMm<0'],
  ['blank-bom-width',verify,cards,blank,'bp.cutWidthMm<=0','bp.cutWidthMm<0']
].map(([id,file,target,title,from,to])=>['work-audit-'+id,file,target,title,[[from,to]]]);
