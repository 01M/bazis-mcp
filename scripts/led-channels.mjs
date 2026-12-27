import {rotateVector} from './measured-corner.mjs';
import {operationSign,verifyGrooveLayout} from './panel-finish-geometry.mjs';
import {doorBlocksService} from './opening-kinematics.mjs';
import {verifyKitchenHardware,kitchenKeepouts} from './kitchen-carcass.mjs';
import {golaObstacles} from './kitchen-gola.mjs';

const eps=1e-7;
const requireLed=(ok,message)=>{if (!ok) throw Error('LED '+message)};
const mm=n=>Math.round(n*1000)/1000;
const dim=n=>Number.isFinite(n) && Math.abs(n)<=100000 && mm(n)===n;
const positive=n=>dim(n) && n>0;
const triple=(v,test=dim)=>Array.isArray(v) && v.length===3 && [0,1,2].every(k=>test(v[k]));
const ref=v=>typeof v==='string' && v.length<=128 && !!v.trim() && !/[\u0000-\u001f]/.test(v);
const id=v=>ref(v) && /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/.test(v);
const fields=(v,keys)=>v && typeof v==='object' && !Array.isArray(v) &&
  Object.keys(v).every(k=>keys.split(' ').includes(k));
const extent='panelId axis centerMm startMm endMm widthMm';
const validSlot=g=>ref(g.panelId) && [0,1].includes(g.axis) && positive(g.widthMm) &&
  positive(g.centerMm) && dim(g.startMm) && g.startMm>=0 && positive(g.endMm) && g.endMm>g.startMm;
const isLed=g=>g.role==='led' || g.role==='cable-entry';

export function validateLedIntent(spec) {
  const {ledChannels:channels,ledDrivers:drivers}=spec;
  if (channels===undefined && drivers===undefined) return;
  requireLed(Array.isArray(channels) && channels.length>0 && channels.length<=64 &&
    Array.isArray(drivers) && drivers.length>0 && drivers.length<=32,'channel and driver inventory');
  const power=new Map(), used=new Set();
  for (const d of drivers) {
    requireLed(fields(d,'id article sourceRef positionMm sizeMm serviceClearanceMm ventilationRef electricalProfileRef') &&
      id(d.id) && !power.has(d.id) && ref(d.article) && ref(d.sourceRef) &&
      triple(d.positionMm) && triple(d.sizeMm,positive) && triple(d.serviceClearanceMm,positive),'driver or service dimensions');
    const {ventilationRef:v,electricalProfileRef:e}=d;
    requireLed(fields(v,'sourceRef clearanceMm') && ref(v.sourceRef) && triple(v.clearanceMm,positive),'ventilation profile');
    requireLed(fields(e,'sourceRef voltageV ratedW maxUtilization socketMm plugSizeMm') &&
      ref(e.sourceRef) && positive(e.voltageV) && positive(e.ratedW) && positive(e.maxUtilization) &&
      e.maxUtilization<=1 && triple(e.socketMm) && triple(e.plugSizeMm,positive),'electrical profile and plug');
    power.set(d.id,{e,load:0});
  }
  for (const c of channels) {
    requireLed(fields(c,extent+' opId face depthMm endMode profileRef stripRef driverId cable') &&
      id(c.opId) && !used.has(c.opId) && validSlot(c) && ['high','low'].includes(c.face) &&
      positive(c.depthMm) && c.depthMm>=2 && ref(c.profileRef) &&
      ['stopped','open-start','open-end','open-both'].includes(c.endMode),'channel identity, end mode or dimensions');
    used.add(c.opId);
    const source=power.get(c.driverId), strip=c.stripRef;
    requireLed(source && fields(strip,'article sourceRef wattsPerM voltageV') && ref(strip.article) &&
      ref(strip.sourceRef) && positive(strip.wattsPerM) && strip.voltageV===source.e.voltageV,'incompatible strip and driver');
    source.load+=strip.wattsPerM*mm(c.endMm-c.startMm)/1000;
    const w=c.cable;
    requireLed(fields(w,'exit routeMm cableDiameterMm connectorSizeMm minBendRadiusMm entryRef') &&
      ['start','end'].includes(w.exit) && positive(w.cableDiameterMm) && positive(w.minBendRadiusMm) &&
      triple(w.connectorSizeMm,positive) && Array.isArray(w.routeMm) && w.routeMm.length>=2 &&
      w.routeMm.length<=32 && w.routeMm.every(p=>triple(p)),'cable and connector dimensions');
    const a=w.entryRef;
    requireLed(ref(a) || (fields(a,extent+' article') && ref(a.article) && validSlot(a)),'entry reference');
  }
  for (const {e,load} of power.values())
    requireLed(load>0 && load<=e.ratedW*e.maxUtilization+1e-10,'unused or overloaded driver');
  return power;
}

// Cabinet coordinates are right, up, forward from the back. Panel coordinates
// always follow the final native local basis, including a clipped or moved shelf.
function world(a,facing,v) {
  const r=rotateVector([v[0],v[1],facing==='+Z'?v[2]:a.spec.depthMm-v[2]],a.quarterTurn);
  return r.map((x,k)=>mm(x+a.blockOriginMm[k]));
}
function box(x,y,pad=0) {
  return {minMm:x.map((v,k)=>Math.min(v,y[k])-pad),maxMm:x.map((v,k)=>Math.max(v,y[k])+pad)};
}
function intersects(a,b) {
  return a.minMm.every((v,i)=>v<b.maxMm[i]-eps && b.minMm[i]<a.maxMm[i]-eps);
}
function panelBox(p) {
  return {minMm:p.worldMinMm,maxMm:p.worldMaxMm};
}
function localPoint(a,p,v) {
  return a.blockOriginMm.map((x,k)=>mm(x+p.panelOriginMm[k]+
    p.localX[k]*v[0]+p.localY[k]*v[1]+p.localZ[k]*v[2]));
}
function cutter(a,p,c,opId,entry) {
  requireLed(p && !p.curve && !p.mitreCuts?.length && !p.plastics.length &&
    !['back','stack-back','door','dishwasher-facade'].includes(p.role) && !p.drawerId,'unsupported panel '+c.panelId);
  const {axis,centerMm,startMm,endMm,widthMm}=c, other=1-axis;
  const t=p.finishedThicknessMm,highFace=entry || c.face==='high',depthMm=entry?t:c.depthMm;
  const endMode=entry?'stopped':c.endMode;
  const lo=[],hi=[];
  lo[axis]=startMm; hi[axis]=endMm;
  lo[other]=centerMm-widthMm/2; hi[other]=centerMm+widthMm/2;
  lo[2]=highFace?t-depthMm:0; hi[2]=lo[2]+depthMm;
  requireLed([...lo,...hi].every(v=>Math.abs(v-mm(v))<eps),'fractional micrometre cutter');
  const {minMm,maxMm}=box(localPoint(a,p,lo),localPoint(a,p,hi));
  const g={role:entry?'cable-entry':'led',opId,name:(entry?'Cable ':'LED ')+opId,
    highFace,depthMm,widthMm,startMm,endMm,centerMm,axis,endMode,stopped:endMode==='stopped',
    ...(entry?{through:true}:{}),worldMinMm:minMm,worldMaxMm:maxMm};
  g.sign=operationSign(g);
  return g;
}

function checkStock(p,g,web) {
  const limits=p.faceSizeMm.slice(0,2).map(n=>[0,n]);
  for (const b of p.bands) if (b.clipPanel) {
    const front=p.frontAxis??2;
    const axis=b.edge==='front'?(p.localX[front]?0:1):Number(['top','bottom'].includes(b.edge));
    const hi=b.edge==='front'?
      ((axis?p.localY:p.localX)[front]>0)===(Math.abs(p.frontPlaneZ-p.worldMaxMm[front])<eps):
      ['right','top'].includes(b.edge);
    limits[axis][+hi]+=hi?-b.thicknessMm:b.thicknessMm;
  }
  for (const [k,[min,max]] of limits.entries()) {
    const lo=k===g.axis?g.startMm:g.centerMm-g.widthMm/2;
    const hi=k===g.axis?g.endMm:g.centerMm+g.widthMm/2;
    const openLow=k===g.axis && ['open-start','open-both'].includes(g.endMode);
    const openHigh=k===g.axis && ['open-end','open-both'].includes(g.endMode);
    requireLed(lo-min>=(openLow?0:web)-eps && max-hi>=(openHigh?0:web)-eps,
      'insufficient clipped substrate at '+p.identity);
  }
}
function checkSpacing(p,g,all,web,golaWeb) {
  const separation=other=>[0,1].map(k=>{
    const span=r=>k===r.axis?[r.startMm,r.endMm]:[r.centerMm-r.widthMm/2,r.centerMm+r.widthMm/2];
    const [a,b]=span(g),[c,d]=span(other);
    return Math.max(a-d,c-b,0);
  });
  for (const other of all) {
    if (g===other || (!g.through && !other.through && g.highFace!==other.highFace)) continue;
    const limit=other.role==='gola'?Math.max(web,golaWeb??0):web;
    requireLed(Math.hypot(...separation(other))>=limit-eps,'insufficient ligament to '+other.opId+' on '+p.identity);
  }
}

function route(c,a,p,g,entry,driver,point,add,panels) {
  const {routeMm:path,connectorSizeMm:size,cableDiameterMm:d,minBendRadiusMm:r,exit}=c.cable;
  const points=path.map(point),half=Math.max(...size,d)/2;
  const start=[];
  start[g.axis]=exit==='start'?g.startMm:g.endMm;
  start[1-g.axis]=g.centerMm;
  start[2]=g.highFace?p.finishedThicknessMm+half:-half;
  requireLed(localPoint(a,p,start).every((v,i)=>Math.abs(v-points[0][i])<=eps),'disconnected channel exit');
  const end=points.at(-1),beforeEnd=points.at(-2);
  const approach=end.findIndex((v,k)=>v!==beforeEnd[k]);
  requireLed(approach>=0 && end.every((v,i)=>i!==approach?
    v-half>=driver.minMm[i]-eps && v+half<=driver.maxMm[i]+eps:
    (v>beforeEnd[i]?Math.abs(v-driver.minMm[i]+half)<=eps:Math.abs(v-driver.maxMm[i]-half)<=eps)),
    'disconnected driver');
  const segments=[],axes=[],legs=[];
  let length=0,passed=false;
  function sweep(b,from,to) {
    for (const panel of panels) {
      const stock=panelBox(panel);
      if (!intersects(b,stock)) continue;
      requireLed(entry && panel===entry.panel && b.minMm.every((v,k)=>
        Math.max(v,stock.minMm[k])>=entry.g.worldMinMm[k]-eps &&
        Math.min(b.maxMm[k],stock.maxMm[k])<=entry.g.worldMaxMm[k]+eps),'connector obstructed by '+panel.identity);
      const axis=panel.localZ.findIndex(Boolean);
      if (Math.min(from[axis],to[axis])+half<=stock.minMm[axis]+eps &&
          Math.max(from[axis],to[axis])-half>=stock.maxMm[axis]-eps) passed=true;
    }
    add('cable/'+c.opId+'/'+segments.length,b);
    segments.push(b);
  }
  for (let i=1;i<points.length;i++) {
    const prev=points[i-1],next=points[i],delta=next.map((v,k)=>v-prev[k]);
    const k=delta.findIndex(Boolean);
    requireLed(delta.filter(Boolean).length===1 && k!==axes.at(-1),'expected nonzero orthogonal route legs');
    axes.push(k);
    const run=Math.abs(delta[k]),turns=Number(i>1)+Number(i<points.length-1);
    requireLed(run>=turns*r-eps && r>=d/2,'insufficient bend radius or tangent length');
    length+=run;
    const leg=box(prev,next,half);
    requireLed(!legs.slice(0,-1).some(other=>intersects(leg,other)),'self-crossing cable');
    legs.push(leg);
    sweep(leg,prev,next);
    if (i>1) {
      // A connector turning through 90 degrees can project its diagonal.
      // Enclose the whole fillet between both tangent points.
      const before=points[i-2],j=axes.at(-2);
      const u=prev.slice(),v=prev.slice();
      u[j]+=Math.sign(before[j]-prev[j])*r;
      v[k]+=Math.sign(delta[k])*r;
      sweep(box(u,v,Math.max(half,Math.hypot(...size)/2)),u,v);
      length-=(2-Math.PI/2)*r;
    }
  }
  requireLed(!entry || passed,'route misses cable entry');
  return {...c.cable,entryRef:entry?{...c.cable.entryRef}:c.cable.entryRef,
    connectorSizeMm:rotateVector(size,a.quarterTurn).map(Math.abs),
    routeMm:points,lengthMm:mm(length)};
}


// The same intent is replayed on admission. Never infer a channel from the
// received inventory, a sign, or a missing depth. Match by semantic operation.
function resolveLighting(assemblies,facing,minWebMm,same) {
  const ledChannels=[],ledDrivers=[],ledObstacles=[],planned=new Map();
  const panels=assemblies.flatMap(a=>a.panels);
  const web=minWebMm===undefined?4:Math.max(4,minWebMm);
  requireLed(minWebMm===undefined || positive(minWebMm),'minimum web');
  let added=0;
  for (const a of assemblies) {
    const power=validateLedIntent(a.spec??{});
    if (!power) continue;
    const point=v=>world(a,facing,v);
    const drivers=new Map();
    function add(name,b) {
      const zone={assemblyId:a.id,id:a.id+'/'+name,...b};
      ledObstacles.push(zone);
      return zone;
    }
    function reserve(name,position,size,gap=[0,0,0],front=false) {
      const lo=position.map((v,k)=>v-gap[k]);
      const hi=position.map((v,k)=>v+size[k]+gap[k]);
      if (front) hi[2]=Math.max(hi[2],a.spec.depthMm+size[2]+gap[2]);
      return add(name,box(point(lo),point(hi)));
    }
    for (const d of a.spec.ledDrivers) {
      const {e,load}=power.get(d.id);
      const {positionMm:v,sizeMm:s,serviceClearanceMm:h,ventilationRef:vent}=d;
      const body=reserve('driver/'+d.id,v,s);
      drivers.set(d.id,body);
      reserve('vent/'+d.id,v,s,vent.clearanceMm);
      reserve('service/'+d.id,v,s,h,true);
      const plug=reserve('plug/'+d.id,e.socketMm,e.plugSizeMm);
      reserve('service/plug/'+d.id,e.socketMm,e.plugSizeMm,h,true);
      const sizeMm=body.maxMm.map((x,i)=>mm(x-body.minMm[i]));
      ledDrivers.push({...d,assemblyId:a.id,positionMm:body.minMm,sizeMm,
        serviceClearanceMm:rotateVector(h,a.quarterTurn).map(Math.abs),
        ventilationRef:{...vent,clearanceMm:rotateVector(vent.clearanceMm,a.quarterTurn).map(Math.abs)},
        electricalProfileRef:{...e,socketMm:plug.minMm,plugSizeMm:rotateVector(e.plugSizeMm,a.quarterTurn).map(Math.abs)},
        ratedW:e.ratedW,loadW:Math.round(load*1e9)/1e9,status:'unverified'});
    }
    function cut(c,opId,entry) {
      const panel=a.panels.find(p=>p.panelId===c.panelId);
      const g=cutter(a,panel,c,opId,entry);
      if (!planned.has(panel)) planned.set(panel,[]);
      planned.get(panel).push(g);
      added++;
      add(g.role+'/'+opId,panelBox(g));
      return {panel,g};
    }
    for (const c of a.spec.ledChannels) {
      const {panel,g}=cut(c,c.opId,false),aRef=c.cable.entryRef;
      const entry=typeof aRef==='string'?null:cut(aRef,c.opId+'-entry',true);
      const cable=route(c,a,panel,g,entry,drivers.get(c.driverId),point,add,panels);
      ledChannels.push({...c,stripRef:{...c.stripRef},assemblyId:a.id,cable,
        lengthMm:mm(c.endMm-c.startMm),status:'unverified'});
    }
  }
  for (const a of assemblies) for (const p of a.panels) {
    const cuts=planned.get(p)??[],prior=p.grooves??[];
    if (same) {
      const actual=prior.filter(isLed);
      requireLed(actual.length===cuts.length && cuts.every(c=>same(c,actual.find(g=>g.opId===c.opId))),
        'machining differs from design on '+p.identity);
    } else {
      requireLed(!prior.some(isLed),'undeclared machining in transfer');
      if (cuts.length) {
        p.grooves=[...prior,...cuts];
        for (const g of p.grooves) g.sign=operationSign(g);
      }
    }
    if (!p.grooves?.length || (!cuts.length && minWebMm===undefined)) continue;
    verifyGrooveLayout(p.grooves,p.faceSizeMm,web);
    for (const g of p.grooves.filter(isLed)) {
      checkStock(p,g,web);
      checkSpacing(p,g,p.grooves,web,a.spec.gola?.minWebMm);
    }
  }
  const schedule=minWebMm===undefined?{}:{minWebMm};
  if (ledChannels.length) Object.assign(schedule,{ledChannels,ledDrivers,ledObstacles});
  return {schedule,added};
}

export function compileLedChannels(assemblies,frontFacing,minWebMm) {
  return resolveLighting(assemblies,frontFacing,minWebMm);
}

export function verifyLedChannels(recipe,same) {
  const {schedule}=resolveLighting(recipe.assemblies,recipe.frontFacing,recipe.minWebMm,same);
  for (const key of ['ledChannels','ledDrivers','ledObstacles'])
    requireLed(same(schedule[key],recipe[key]),'inconsistent '+key);
}

function verifyExtraction(z,p,a,recipe) {
  const hingeSide=a.quarterTurn===1 && p.hingeSide!=='top'?(p.hingeSide==='left'?'right':'left'):p.hingeSide;
  const cfg=recipe.liftMotion??recipe.kitchenMotion;
  const pull=Math.max(recipe.corner?.handleMm[a.wing]??0,cfg.handleProjectionMm);
  const hingeKinematics=cfg.hingeKinematics?.find(h=>h.identity===p.identity);
  const door={id:p.identity,...panelBox(p),hingeSide,hingeKinematics,frontFacing:a.frontFacing??recipe.frontFacing,handleProjectionMm:pull};
  requireLed(!doorBlocksService(door,p.openingAngleDeg,z),'service path blocked by open door '+p.identity);
}

// Only the exact surveyed projection occupied by this plug is a legitimate
// contact. Neither the supply nor a foreign socket inherits that exemption.
export function socketForLed(recipe,room,box) {
  const key=box.id.slice(box.assemblyId.length+1);
  if (!room || !/^(service\/)?plug\//.test(key)) return;
  const plug=recipe.ledObstacles.find(b=>b.id===box.assemblyId+'/'+key.replace(/^service\//,''));
  if (!plug) return;
  return room.zones.find(z=>{
    if (z.kind!=='socket') return false;
    const k='XYZ'.indexOf(z.plugAxis[1]),positive=z.plugAxis[0]==='+';
    const origin=positive?z.maxMm[k]:z.minMm[k];
    return plug.minMm.every((v,i)=>i===k?
      Math.abs((positive?v:plug.maxMm[i])-origin)<eps && Math.abs(plug.maxMm[i]-v-z.plugProjectionMm)<eps:
      v>=z.minMm[i]-eps && plug.maxMm[i]<=z.maxMm[i]+eps);
  })?.id;
}

export function verifyLedClearance(recipe,actual) {
  const zones=recipe.ledObstacles;
  if (!zones) return;
  // Includes actual recovered meshes on readback, mount datums, runner
  // volumes and all bore barrels independently of their semantic labels.
  const web=Math.max(4,recipe.minWebMm??0);
  const kindOf=z=>z.id.slice(z.assemblyId.length+1).split('/')[0];
  verifyKitchenHardware(recipe,zones.map(z=>{
    // An observed metal body also requires the unmachined web. The blind
    // cylinder clearance below uses the actual radius and axial interval.
    const pad=actual && ['led','cable-entry'].includes(kindOf(z))?web:0;
    return {id:z.id,min:z.minMm.map(n=>n-pad),max:z.maxMm.map(n=>n+pad),
      socketId:socketForLed(recipe,recipe.roomEnvelope?.survey,z)};
  }),actual,recipe.roomEnvelope);
  if (actual) return;
  const cfg=recipe.liftMotion??recipe.kitchenMotion;
  const keepouts=kitchenKeepouts(recipe).map(({min:minMm,max:maxMm})=>({minMm,maxMm}))
    .concat(recipe.assemblies.flatMap(a=>golaObstacles(a,true)));
  // A solid roof has a second through cut. Reserve the bowl below it
  // independently of the worktop overhang and the signed cabinet frame.
  for (const a of recipe.assemblies) if (!a.spec?.top) {
    for (const hole of a.spec?.countertop?.cutouts??[]) {
      const cut=a.panels.find(p=>p.panelId==='top')?.grooves?.find(g=>g.opId==='countertop-'+hole.id);
      if (hole.clearanceBelowMm>0) {
        requireLed(cut,'missing roof opening');
        const minMm=cut.worldMinMm.slice();
        minMm[1]-=hole.clearanceBelowMm;
        keepouts.push({minMm,maxMm:cut.worldMaxMm});
      }
    }
  }
  const parts=recipe.wardrobeRails?.flatMap(r=>r.parts)??[];
  for (const [i,z] of zones.entries()) {
    const type=kindOf(z);
    requireLed(z.minMm[1]>=(recipe.roomEnvelope?.floorYMm??0)-eps &&
      (cfg.ceilingYMm===undefined || z.maxMm[1]<=cfg.ceilingYMm+eps) &&
      !keepouts.some(o=>intersects(z,o)),'blocked clearance '+z.id);
    if (type==='led' || type==='cable-entry') {
      for (const f of recipe.fittings??[]) for (const b of f.bores) {
        const end=b.at.map((v,k)=>v+b.t*b.axis[k]);
        const bore=box(b.at,end);
        const gap=z.minMm.map((v,k)=>Math.max(0,v-bore.maxMm[k],bore.minMm[k]-z.maxMm[k]));
        const k=b.axis.findIndex(Boolean);
        const radial=Math.max(0,Math.hypot(...gap.filter((v,j)=>j!==k))-b.d/2);
        requireLed(Math.hypot(radial,gap[k])>=web-eps,'insufficient wall to bore '+f.id);
      }
      continue;
    }
    if (type==='cable') {
      for (let j=0;j<i;j++) {
        const other=zones[j];
        if (kindOf(other)!=='cable' || other.id.slice(0,other.id.lastIndexOf('/'))===
            z.id.slice(0,z.id.lastIndexOf('/'))) continue;
        requireLed(!intersects(z,other),'crossing cable runs');
      }
      continue; // Stock was checked against the complete entry in route().
    }
    if (type==='service') requireLed(!parts.some(p=>intersects(z,p)),'service blocked by rail');
    for (const a of recipe.assemblies) for (const p of a.panels) {
      if (type==='service' && p.role==='door') verifyExtraction(z,p,a,recipe);
      else requireLed(!intersects(z,panelBox(p)),type+' obstructed by '+p.identity);
    }
    for (const other of zones) {
      if (other===z || !intersects(z,other)) continue;
      const [kind,key]=other.id.slice(other.assemblyId.length+1).split('/');
      if (kind==='service' || kind==='vent') continue;
      const own=z.assemblyId===other.assemblyId && z.id.endsWith('/'+key);
      if (own && (type==='vent' || type==='service') &&
        kind===(z.id.includes('/service/plug/')?'plug':'driver')) continue;
      if (kind==='cable' && (type==='vent' || type==='service') &&
          recipe.ledChannels.some(c=>c.assemblyId===z.assemblyId && c.assemblyId===other.assemblyId &&
            c.opId===key && z.id.endsWith('/'+c.driverId) && !z.id.includes('/service/plug/'))) continue;
      throw Error('LED '+type+' obstructed by '+other.id);
    }
  }
}
