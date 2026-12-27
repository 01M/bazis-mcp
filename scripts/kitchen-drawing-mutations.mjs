const model='scripts/measured-drawings-model.mjs',verify='scripts/measured-drawings-verify.mjs';
const workshop='scripts/drawing-workshop.mjs',render='scripts/measured-drawings-render.mjs';
const gola='Gola profiles, open notches and rails survive both card orientations and the vector renderers';
const bays='appliance drawings keep the lowered toe board, shared ownership and the actual shaft section';
export const kitchenDrawingMutations=[
  ['profile-length',workshop,gola,'row.lengthM*1000+widthMm','row.lengthM*1000+widthMm-32'],
  ['profile-wall',model,gola,'[D-T,H-T]','[D,H-T]'],
  ['profile-ink',verify,gola,'Math.abs(q.points[i]?.[j]-u)<.000501','true'],
  ['rail-plan',model,gola,'railPlans(s,ordered);',''],
  ['rail-ink',verify,gola,"['x','y','w','h'].some(n=>mark[n]!==plan[n])","false"],
  ['notch-closure',model,gola,'if(Math.abs(b[i]-at)<.012)','if(false)'],
  ['notch-ink',verify,gola,'r.segments.length!==expected.length ||','false ||'],
  ['notch-svg',render,gola,'for(const [x1,y1,x2,y2] of r.segments)','for(const [x1,y1,x2,y2] of [])'],
  ['notch-dxf',render,gola,'for(const segment of r.segments) addLine(...segment,r.layer,r.style);',''],
  ['shaft-height',model,bays,"rect('shaft',z-d*sc,0,shaft,h+","rect('shaft',z-d*sc,0,shaft,h-16+"],
  ['shaft-area',workshop,bays,'outletAreaMm2:width*shaftDepthMm','outletAreaMm2:width*inletHeightMm'],
  ['support-height',workshop,bays,'p.worldMaxMm[1]-asm.blockOriginMm[1]','p.worldMinMm[1]-asm.blockOriginMm[1]'],
  ['shared-label',verify,bays,'if(refs && (refs.length','if(false && (refs.length'],
  ['shared-drop',model,bays,'p.worldMaxMm[1]-drop,p.worldMaxMm[2]','p.worldMaxMm[1],p.worldMaxMm[2]'],
  ['relief-ink',verify,bays,'m.w-(g.worldMaxMm[0]-g.worldMinMm[0])*sc','0'],
  ['relief-section',model,bays,'h:round2((upper-lower)*sc)','h:round2((p.worldMaxMm[1]-p.worldMinMm[1])*sc)']
].map(([id,file,name,before,after])=>['kitchen-drawing-'+id,file,'tests/kitchen-drawings.test.mjs',name,[[before,after]]]);
