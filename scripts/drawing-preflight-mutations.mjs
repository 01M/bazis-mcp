const model='scripts/measured-drawings-model.mjs', verify='scripts/measured-drawings-verify.mjs';
const cards='mirrored side cards keep all eighteen readable leaders in the detailed album';
const stock='printed stock distinguishes processing variants and enamel from catalog keys';
const body='sections and body axes independently bind fitted parts and projected dimensions';

export const drawingPreflightMutations=[
  ['trapped',model,cards,"if (kind==='bore-index') return null;",""],
  ['priority',model,cards,'order.unshift(...order.splice(stuck,1));','break;'],
  ['stroke',verify,cards,"if (struck) issue('CARD_TEXT_STRUCK');",''],
  ['variants',model,stock,"'Вариантов')+' обработки'","'Профилей')+' обработки'"],
  ['caption',verify,stock,"issue('COVER_CAPTIONS');","void 0;"],
  ['paint',model,stock,'painted.reduce((n,e)=>n+e.lengthMm,0)/1000','painted.length'],
  ['raw-code',model,stock,'p.name,boardCaption(p.material)','p.name,catalogLabel(p.material)'],
  ['board',verify,stock,'r.caption,printedMaterial(r.material,true)','r.caption,printedMaterial(r.material)'],
  ['stamp',model,stock,"cell('Ред. '+titleBlockCfg.revision","cell('Ред. 01'"],
  ['hidden',model,body,"Object.assign(lateral,{layer:'HIDDEN'","Object.assign(lateral,{layer:'CONTOUR'"],
  ['direction',model,body,"arrow('А',station,a+sign*4,1,0)","arrow('А',station,a+sign*4,-1,0)"],
  ['height',model,body,'refX:x,explicitLineX:45','refX:53,explicitLineX:45'],
  ['depth',model,body,'face-rear,inner-face,outer-inner','face-rear,0,outer-inner'],
  ['clearance',model,body,'values[i],cx-2','values[0],cx-2'],
  ['hinge',model,body,"!active.has('Ф'+(i+1)) &&",""],
  ['point',model,body,'cy:bot-Y*sc,r:.55','cy:bot-Y*sc+1,r:.55'],
  ['points-check',verify,body,"issue('RD_WORKING_AXIS');",'void 0;'],
  ['grid-check',verify,body,"if(!data(observed)) issue('RD_DATA',{key});",''],
  ['arrow-check',verify,body,'arrows.length!==12 ||',''],
  ['shelf-check',verify,body,"l?.text!==number(h) ||",""]
].map(([key,path,test,from,to])=>['drawing-preflight-'+key,path,'tests/drawing-preflight.test.mjs',test,[[from,to]]]);
