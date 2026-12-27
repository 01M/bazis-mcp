const stock='L1 LED identity, local cutter limits and clipped stock bind the actual face';
const spacing='L2 LED bridges to cuts, opposing pockets and blind bores retain the local minimum';
const wire='L3 cable entry passes the whole plug along every leg and through the turn';
const access='L4 supply, ventilation and service volumes include plug access and removal';
const load='L5 passport power, supply derating and voltage use every strip on a driver';
const socket='L4 measured socket contact is restricted to the actual plug projection';
const signed='L6 signed returns rotate cable paths, extractor sweep and connector entry together';
export const ledChannelMutations=[
  ['face',stock,"['high','low'].includes(c.face)",'true'],
  ['duplicate',stock,'!used.has(c.opId)','true'],
  ['curve',stock,'p && !p.curve &&','p &&'],
  ['bevel',stock,'!p.mitreCuts?.length','true'],
  ['layers',stock,'!p.plastics.length','true'],
  ['back',stock,"['back','stack-back','door'", "['stack-back','door'"],
  ['clip',stock,'if (b.clipPanel)','if (false)'],
  ['low-end',stock,'lo-min>=(openLow?0:web)-eps','true'],
  ['entry-binding',stock,'same(c,actual.find(g=>g.opId===c.opId))','true'],
  ['profile',spacing,'Math.max(4,minWebMm)','4'],
  ['edge',spacing,'Math.hypot(...separation(other))>=limit-eps','true'],
  ['cup',spacing,'Math.hypot(radial,gap[k])>=web-eps','true'],
  ['cup-axis',spacing,'v+b.t*b.axis[k]','v-b.t*b.axis[k]'],
  ['recovered',spacing,"const pad=actual && ['led','cable-entry']","const pad=false && ['led','cable-entry']"],
  ['plug-edge',wire,'v-half>=driver.minMm[i]-eps','true'],
  ['socket-floor',access,'z.minMm[1]>=(recipe.roomEnvelope?.floorYMm??0)-eps','true'],
  ['sink-volume',access,'minMm[1]-=hole.clearanceBelowMm','minMm[1]-=0'],
  ['socket-projection',socket,'Math.abs(plug.maxMm[i]-v-z.plugProjectionMm)<eps','true'],
  ['socket-width',socket,'v>=z.minMm[i]-eps','true'],
  ['entry-width',wire,'Math.min(b.maxMm[k],stock.maxMm[k])<=entry.g.worldMaxMm[k]+eps','true'],
  ['disconnected',wire,'Math.abs(v-driver.maxMm[i]-half)<=eps','true'],
  ['exit',wire,"exit==='start'?g.startMm:g.endMm",'g.endMm'],
  ['orthogonal',wire,'delta.filter(Boolean).length===1','true'],
  ['bend',wire,'run>=turns*r-eps','true'],
  ['connector-corner',wire,'Math.max(half,Math.hypot(...size)/2)','half'],
  ['connector-leg',wire,'const leg=box(prev,next,half)','const leg=box(prev,next,d/2)'],
  ['self-crossing',wire,'!legs.slice(0,-1).some','!legs.slice(0,0).some'],
  ['parked',access,'!doorBlocksService(door,p.openingAngleDeg,z)','true'],
  ['arc-length',wire,'length-=(2-Math.PI/2)*r','length-=0'],
  ['extraction',access,"reserve('service/'+d.id,v,s,h,true)","reserve('service/'+d.id,v,s,h,false)"],
  ['plug',access,"reserve('service/plug/'+d.id,e.socketMm,e.plugSizeMm,h,true)","reserve('service/plug/'+d.id,e.socketMm,e.plugSizeMm,h,false)"],
  ['vent',access,"reserve('vent/'+d.id,v,s,vent.clearanceMm)","reserve('vent/'+d.id,v,s)"],
  ['vent-data',access,'triple(v.clearanceMm,positive)','true'],
  ['ceiling',access,'z.maxMm[1]<=cfg.ceilingYMm+eps','true'],
  ['voltage',load,'strip.voltageV===source.e.voltageV','true'],
  ['derating',load,'e.ratedW*e.maxUtilization+1e-10','e.ratedW+1e-10'],
  ['power-sum',load,'source.load+=','source.load='],
  ['strip-alias',load,'stripRef:{...c.stripRef}','stripRef:c.stripRef'],
  ['entry-alias',load,'entry?{...c.cable.entryRef}:c.cable.entryRef','c.cable.entryRef'],
  ['replay',load,'same(schedule[key],recipe[key])','true'],
  ['rotate',signed,'rotateVector(e.plugSizeMm,a.quarterTurn)','e.plugSizeMm'],
  ['service-turn',signed,'a.spec.depthMm+size[2]+gap[2]','a.spec.depthMm+size[0]+gap[2]'],
  ['obstacles',signed,"'ledDrivers','ledObstacles'","'ledDrivers'"]
].map(([id,title,from,to])=>['led-'+id,'scripts/led-channels.mjs','tests/led-channels.test.mjs',title,[[from,to]]]);
