const levels='FLIPPER checks the full shelf height and keeps optional rows outside native drilling';
const frame='property: FLIPPER reserve diagnostics follow the installed local pin across signed frames';
export const flipperBindingMutations=[
  ['height','p.worldMaxMm[1] >= shelf.worldMaxMm[1]','p.worldMaxMm[1] >= y+16'],
  ['shelf','(d5?[16,18,25]:[16,18]).includes(size(shelf,1))','true'],
  ['carrier',"[16,18].includes(size(side,0)),'FLIPPER","true,'FLIPPER"],
  ['pitch','[30,32].includes(levels[1])','true'],
  ['symmetric','levels[0]===-levels[1]','true'],
  ['lower','mm(y+dy)>=side.worldMinMm[1]','true'],
  ['upper','mm(shelf.worldMaxMm[1]+dy)<=side.worldMaxMm[1]','true'],
  ['missing-pin','pins.length===4 && ','','hardware-layout'],
  ['not-drilled','FLIPPER_RESERVE_NOT_DRILLED','FLIPPER_RESERVE_DRILLED','hardware-layout'],
  ['datum','at:[x,mm(y+dy),z]','at:[x,mm(y+dy-1),z]','hardware-layout',frame],
  ['axis','axis:[...axis],d,t','axis:axis.map(v=>-v),d,t','hardware-layout',frame]
].map(([id,from,to,file='measured-hardware-bindings',title=levels])=>
  ['bound-flipper-'+id,'scripts/'+file+'.mjs','tests/flipper-bindings.test.mjs',title,[[from,to]]]);
