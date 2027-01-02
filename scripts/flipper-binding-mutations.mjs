const levels='FLIPPER checks the full shelf height and keeps optional rows outside native drilling';
const frame='property: FLIPPER reserve diagnostics follow the installed local pin across signed frames';
export const flipperBindingMutations=[
  ['height','p.worldMaxMm[1] >= shelf.worldMaxMm[1]','p.worldMaxMm[1] >= y+16'],
  ['shelf','(d5?[16,18,25]:smooth?[16,18,19,22,25,33]:[16,18]).includes(size(shelf,1))','true'],
  ['carrier',"[16,18].includes(size(side,0)) || !d5 && veneer16(side,0),'FLIPPER","true,'FLIPPER"],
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

const profile='smooth FLIPPER and D5 reconcile local carriers, drilling, closed rings and shelf clearance';
const depth='smooth pins preserve blind wall, tip, opposed bores and eight virtual axes';
const pocket='smooth pockets stay on the carrier across gaps, returns and independent native drift';
const layout='smooth pocket openings follow both carrier faces in signed workshop frames';
const rim='smooth rim audit rejects excess gap and measured shifts inside the general matching tolerance';
export const supportCalibrationMutations=[
  ['shelf-datum','mm(x+s*6.5)','mm(edgeX+s*6.5)','measured-hardware-bindings',pocket],
  ['seat-datum','inner-sign*6.5','inner-sign*(gap+6.5)','measured-fittings',pocket],
  ['edge-open','Math.abs(b.d/2-margin-(1+gap))<=1e-9','true','measured-fittings',pocket],
  ['gap-limit','clearance===1 && gap>=-1e-9 && gap<=1+1e-9','clearance===1','measured-fittings',pocket],
  ['definition-drift','[item.definitions[0],bores[1]]','[bores[1]]','measured-fittings',pocket],
  ['bore-drift','[item.definitions[0],bores[1]]','[item.definitions[0]]','measured-fittings',pocket],
  ['layout-datum','face(carrier)+s*6.5','x+s*6.5','hardware-layout',layout,'smooth-pocket-layout'],
  ['layout-collar'," || f.kind==='shelfSupport' && f.article==='2574 50'",'','craft-engineering',layout,'smooth-pocket-layout'],
  ['rim-offset','near(edgeOpenMm,1+sideGapMm)','true','machining-web',rim,'smooth-pocket-layout'],
  ['rim-gap','sideGapMm<=1','sideGapMm<=1.001','machining-web',rim,'smooth-pocket-layout'],
  ['rim-pin','near(entry.at[k],inner)','true','machining-web',rim,'smooth-pocket-layout'],
  ['rim-closed','cup.edgeOpen===true','true','machining-web',rim,'smooth-pocket-layout'],
  ['binding-depth','t:smooth?13:9','t:9','measured-hardware-bindings',depth],
  ['reserve-depth',"diagnosticStud==='2574 50'?13:9",'9','hardware-layout',depth],
  ['layout-depth','5,smooth?13:9','5,9','hardware-layout',
    'FLIPPER spare drills share the installed level and preserve distinct pin depths','hardware-layout'],
  ['depth','f.bores[0].t===13','true','measured-fittings',depth],
  ['height','near(f.bores[0].at?.[1]-f.bores[1].at?.[1],7)','true','measured-fittings',depth],
  ['wall-tip','tipMm=recipe.craft?.engineering?.tipMm??recipe.tipMm','tipMm','machining-web',depth],
  ['collar-alert','if (gapMm<1)','if (false)','craft-engineering'],
  ['carrier','m.carrier && m.boreCount===1','m.boreCount===1'],
  ['local-hole','boreMatches(raw,{...bore,at,axis})','true'],
  ['local-pose','axis:transform(raw.axis,false)','axis:bore.axis'],
  ['housing','same(bounds(Math.max),[8.5,0,9])','true'],
  ['shank','[11,2.9]','[10,2.9]'],
  ['rim','[...edges].every(edge=>edges.has(edge.split(\'|\').reverse().join(\'|\')))','true'],
  ['d5-collar','[1,3.5]','[1,3]'],
  ['collision','physicalMeshVerified:!shelfPocket?.intersectingTriangles','physicalMeshVerified:true'],
  ['clipped','onIntersection?.(poly);','','mesh-collisions'],
  ['readback','if (shelfPocket?.intersectingTriangles)','if (false)','measured-draft-plan']
].map(([id,from,to,file='measured-fittings',title=profile,suite='shelf-support-calibration'])=>
  ['smooth-support-'+id,'scripts/'+file+'.mjs','tests/'+suite+'.test.mjs',title,[[from,to]]]);
