// Calculated workshop drilling. No synthesized catalog pin, native fitting
// or permission to write a model. Local mounting axes are rotated exactly once.
import {linearAssembly,rotateFitting,rotateVector} from './measured-corner.mjs';
import {panelSemantics} from './measured-panel-semantics.mjs';
import {checkBoreSubstrate,requireNativeCalibration} from './measured-fittings.mjs';
import {PLATE_173L6100_SETBACK_MM} from './measured-hardware-bindings.mjs';
import {resolveSeamFrame} from './measured-joinery.mjs';
import {coversReturnOutlet,revealStop} from './room-envelope.mjs';

const mm=n=>Math.round(n*1e6)/1e6;
const positive=n=>Number.isFinite(n) && n>0 && n<=100000 && n===mm(n);
const span=(p,k)=>mm(p.worldMaxMm[k]-p.worldMinMm[k]);
const role=p=>panelSemantics(p).role;
function check(ok,why) {
  if (!ok) throw Error('Workshop hardware: '+why);
}
function fields(row,keys) {
  check(row && typeof row==='object' && !Array.isArray(row) &&
    Object.keys(row).every(k=>keys.includes(k)),'unexpected field');
}
function flat(p,k) {
  check(!p.curve && !p.mitreCuts?.length && Math.abs(p.localZ[k])===1 &&
    [0,1,2].every(i=>positive(span(p,i))),'flat mounting face required');
}
const bore=(p,at,axis,d,t,drillMode=2)=>({panelId:p.identity,at:at.map(mm),axis,d,t,drillMode});
const site=(id,kind,article,a,b,bores)=>({id,kind,article,panelIds:[a.identity,b.identity],
  position:bores[0].at,bores});

function doorSites({assembly,front,put,issue},door,row,g,options) {
  const {hingeArticle,plateArticle,hingeCount,tbMm,mdMm,endOffsetMm,ejector:e}=row;
  const {carrier,left,edge,half,faMm}=g;
  flat(door,2);
  flat(carrier,0);
  const s=left?1:-1, x=left?carrier.worldMaxMm[0]:carrier.worldMinMm[0];
  const rear=front>0?door.worldMinMm[2]:door.worldMaxMm[2];
  const h=span(door,1),y0=door.worldMinMm[1];
  const levels=row.levelsMm??Array.from({length:hingeCount},(_,i)=>
    mm(endOffsetMm+(h-2*endOffsetMm)*i/(hingeCount-1)));
  const unsprung=hingeArticle==='70T3550.TL';
  const type=e?.type??options.openingKind;
  if (type?.startsWith('magnet-') && !unsprung) issue(door,'MAGNET_SPRUNG_HINGE');
  if (type==='buffer' && unsprung) issue(door,'BUFFER_UNSPRUNG_HINGE');
  if (half || mdMm!==0 || !Number.isInteger(tbMm) || faMm!==11+tbMm-mdMm)
    issue(door,'HINGE_ARTICLE_DATUM');
  if (![16,18,19,22].includes(span(door,2))) issue(door,'HINGE_FRONT_THICKNESS');
  if (levels.some((v,i)=>v<60 || v>h-60 || i && mm(v-levels[i-1])<80))
    issue(door,'HINGE_LEVEL_SPACING');
  const straight=plateArticle==='175H3100';
  const setback=PLATE_173L6100_SETBACK_MM;
  for (const [i,level] of levels.entries()) {
    const y=mm(y0+level), cup=mm(edge+s*(17.5+tbMm));
    const face=(dx,dy,d,t)=>bore(door,[cup+s*dx,y+dy,rear],[0,0,front],d,t);
    // Screw-on cup pattern. The two plate patterns have perpendicular
    // mounting lines. Their setbacks refer to the cabinet front edge.
    const z=front>0?carrier.worldMaxMm[2]:carrier.worldMinMm[2];
    const plate=(dy,dz)=>bore(carrier,[x,y+dy,z-front*dz],[-s,0,0],2,10);
    const bores=[face(0,0,35,13),face(9.5,-22.5,2,10),face(9.5,22.5,2,10),
      ...(straight?[plate(0,20),plate(0,52)]:[plate(-16,setback),plate(16,setback)])];
    put({...site(door.identity+'/hinge/'+(i+1),'hinge',hingeArticle,carrier,door,bores),
      plateArticle,mechanism:unsprung?'unsprung':'sprung',position:[x,y,rear]});
  }
  if (!e) return;
  const body=assembly.panels.find(p=>p.panelId==='bottom');
  flat(body,1);
  const [bx,by]=rotateVector(e.centerMm,-(assembly.quarterTurn??0));
  const bz=front>0?body.worldMaxMm[2]:body.worldMinMm[2];
  const hole=bore(body,[bx,by,bz],[0,0,-front],10,e.depthMm);
  const push=site(door.identity+'/ejector','ejector',e.article,body,door,[hole]);
  if (e.article==='K-PUSH TECH') {
    push.flangeDiameterMm=12;
    if ([bx,by].some((v,i)=>v-6<body.worldMinMm[i] || v+6>body.worldMaxMm[i]))
      issue(body,'EJECTOR_FLANGE_OVERHANG',hole.at);
  }
  put({...push,mechanism:e.type});
}

function shelfSites(ctx,shelf,row,rows) {
  const {assembly,front,put,issue,edgeWall}=ctx;
  const {identity,article,frontInsetMm:f,rearInsetMm:r,reserve}=row;
  fields(row,['identity','article','frontInsetMm','rearInsetMm','reserve']);
  const smooth=article==='2574 50';
  check(role(shelf)==='shelf' && (smooth || article==='2574 36'),'shelf and support');
  flat(shelf,1);
  check(span(shelf,1)>=14 && positive(f) && positive(r) && f>=7.5 && r>=7.5 &&
    mm(span(shelf,2)-f-r)>=15,'FLIPPER dimensions');
  const bottom=shelf.worldMinMm[1],yMm=mm(bottom+(smooth?6:7));
  const {below=0,above=0,pitchMm,minEdgeMm}=reserve??{};
  if (reserve!==undefined) {
    fields(reserve,['below','above','pitchMm','minEdgeMm']);
    check(smooth && [below,above].every(n=>Number.isInteger(n) && n>=0) &&
      below+above>=2 && below+above<=4 && [30,32].includes(pitchMm) &&
      (minEdgeMm===undefined || positive(minEdgeMm)),'adjustable reserve levels');
  }
  const levelsMm=Array.from({length:above+below+1},(_,i)=>mm(yMm+(i-below)*(pitchMm??0)));
  for (const y of levelsMm) {
    if (y===yMm) continue;
    const shift=[0,y-yMm,0];
    for (const panel of assembly.panels) {
      if (panel===shelf || !['shelf','bottom','top','rail-front','rail-rear','appliance-support',
        'drawer-side','drawer-bottom'].includes(role(panel))) continue;
      if (shift.every((v,k)=>mm(shelf.worldMaxMm[k]+v)>panel.worldMinMm[k] &&
          mm(shelf.worldMinMm[k]+v)<panel.worldMaxMm[k]))
        issue(shelf,'SHELF_ROW_OCCUPIED',[shelf.worldMinMm[0],y,shelf.worldMinMm[2]]);
    }
  }
  const zs=front>0?[shelf.worldMaxMm[2]-f,shelf.worldMinMm[2]+r]:
    [shelf.worldMinMm[2]+f,shelf.worldMaxMm[2]-r];
  const carrierIds=[];
  for (const s of [1,-1]) {
    const x=s>0?shelf.worldMinMm[0]:shelf.worldMaxMm[0];
    const face=p=>s>0?p.worldMaxMm[0]:p.worldMinMm[0];
    const candidates=assembly.panels.filter(p=>{
      if (!['side','partition'].includes(role(p))) return false;
      const gap=mm(s*(x-face(p)));
      return gap>=0 && gap<=(smooth?1:0) && bottom>=p.worldMinMm[1] && shelf.worldMaxMm[1]<=p.worldMaxMm[1];
    });
    check(candidates.length===1,'shelf contact');
    const carrier=candidates[0];
    flat(carrier,0);
    carrierIds.push(carrier.identity);
    for (const [j,z] of zs.entries()) {
      const id=identity+'/'+(s>0?'left':'right')+'/'+(j?'rear':'front');
      for (const y of levelsMm) {
        const pin=bore(carrier,[face(carrier),y,z],[-s,0,0],5,9);
        const margin=Math.min(y-carrier.worldMinMm[1],carrier.worldMaxMm[1]-y,
          z-carrier.worldMinMm[2],carrier.worldMaxMm[2]-z);
        const base=mm(bottom+y-yMm);
        if (mm(margin)<Math.max(minEdgeMm??0,2.5+edgeWall) || base<carrier.worldMinMm[1] ||
            mm(base+span(shelf,1))>carrier.worldMaxMm[1])
          issue(carrier,'SHELF_ROW_EDGE',pin.at);
        if (y===yMm) {
          const cup={...bore(shelf,[x+s*6.5,bottom,z],[0,1,0],15,12),edgeOpen:true};
          put(site(id,'shelfSupport',article,carrier,shelf,[pin,cup]));
        } else {
          put(site(id+'/reserve/'+y,'reserve',article,carrier,shelf,[pin]));
        }
      }
    }
  }
  if (reserve) rows.push({identity,yMm,pitchMm,below,above,levelsMm,carrierIds});
}

function jointSites(ctx,edge,row) {
  fields(row,['identity','receiverId','article','offsetsMm','dowelOffsetsMm','cam']);
  const {assembly,front,put,issue}=ctx;
  const {article,offsetsMm,dowelOffsetsMm,cam}=row;
  const side=assembly.panels.find(p=>p.identity===row.receiverId);
  check(side && ['side','partition'].includes(role(side)) &&
    ['bottom','top','shelf'].includes(role(edge)),'carcass joint panels');
  flat(side,0);
  flat(edge,1);
  const frame=resolveSeamFrame(side,edge,role(edge)==='bottom'?'high':'low');
  const {seamPlaneCoord:x,normalSign:s,edgeMid:y,seamMax,seamMin,mountCoord,thicknessDir}=frame;
  const kon=article==='KON 7x50';
  const offsets=a=>Array.isArray(a) && a.length>0 && a.length<=32 &&
    Array.from(a).every(positive) && new Set(a).size===a.length;
  check(offsets(offsetsMm),'connector offsets');
  if (kon) {
    check(cam===undefined && [16,18].includes(span(side,0)) && offsets(dowelOffsetsMm) &&
      dowelOffsetsMm.length===offsetsMm.length,'KON requires a matching 8x30 dowel');
  } else {
    check(['VB','RAFIX','MINIFIX'].includes(article) && dowelOffsetsMm===undefined,'concealed joint');
    fields(cam,['studDiameterMm','studDepthMm','pocketDiameterMm','pocketDepthMm','setbackMm','edgeDiameterMm']);
    const {studDiameterMm:d,studDepthMm:t,pocketDiameterMm:D,pocketDepthMm:T,setbackMm:a,edgeDiameterMm:b}=cam;
    check([d,t,D,T,a].every(positive) && T>span(edge,1)/2 && T<span(edge,1) && t<span(side,0) &&
      d<span(edge,1) && (article==='MINIFIX'?a>D/2 && positive(b) && b<D && b<span(edge,1):
        a<D/2 && b===undefined),'cam machining dimensions');
  }
  const id=edge.identity+'/'+side.panelId;
  for (const [mode,distances] of [['connector',offsetsMm],['dowel',dowelOffsetsMm??[]]]) {
    for (const [i,distance] of distances.entries()) {
      const z=mm(front>0?seamMax-distance:seamMin+distance);
      const end=(d,t)=>bore(edge,[x,y,z],[s,0,0],d,t);
      const face=(d,t)=>bore(side,[x,y,z],[-s,0,0],d,t);
      const key=id+'/'+mode+'/'+(i+1);
      let bores;
      if (mode==='dowel') {
        bores=[face(8,10),end(8,22)];
      } else if (kon) {
        const width=span(side,0);
        bores=[bore(side,[frame.receiverOppositeCoord,y,z],[s,0,0],8,width,1),end(5,53-width)];
      } else {
        const {studDiameterMm:d,studDepthMm:t,pocketDiameterMm:D,pocketDepthMm:T,setbackMm:a,edgeDiameterMm:b}=cam;
        const pocket=bore(edge,[x+s*a,mountCoord,z],[0,thicknessDir,0],D,T);
        if (!b) pocket.edgeOpen=true;
        bores=[face(d,t),...(b?[end(b,a)]:[]),pocket];
      }
      put(site(key,mode,mode==='dowel'?'8x30':article,side,edge,bores));
    }
  }
}

// Keep the cabinet-side volume of a CLIP hinge clear at every proposed
// shelf level, even when none of the two pilots hits the shelf directly.
function hingeClearance(assembly,sites,rows,front,issue) {
  const panels=new Map(assembly.panels.map(p=>[p.identity,p]));
  for (const hinge of sites.filter(f=>f.kind==='hinge')) {
    const [sideId,doorId]=hinge.panelIds;
    const side=panels.get(sideId),door=panels.get(doorId);
    const cup=hinge.bores.find(b=>b.panelId===doorId && b.d===35);
    if (!door || !side || !cup) continue;
    const s=panelSemantics(door).hingeSide==='left'?1:-1;
    const x=s>0?side.worldMaxMm[0]:side.worldMinMm[0], y=cup.at[1], z=cup.at[2];
    for (const p of assembly.panels) {
      if (!['shelf','bottom','top','rail-front'].includes(role(p))) continue;
      const minX=s>0?p.worldMinMm[0]-x:x-p.worldMaxMm[0];
      const minZ=front>0?z-p.worldMaxMm[2]:p.worldMinMm[2]-z;
      if (minX<0 || minX>=31 || minZ>=66.5) continue;
      const row=rows.find(r=>r.identity===p.identity);
      for (const dy of row?row.levelsMm.map(v=>v-row.yMm):[0]) {
        if (p.worldMaxMm[1]+dy>y-17.5 && p.worldMinMm[1]+dy<y+17.5)
          issue(p,dy?'HINGE_RESERVE_CLEARANCE':'HINGE_SHELF_CLEARANCE',[x,y,z]);
      }
    }
    for (const item of sites) {
      if (!['connector','dowel','reserve','shelfSupport'].includes(item.kind)) continue;
      for (const b of item.bores) {
        if (b.panelId!==sideId || b.axis[0]!==-s && b.drillMode!==1) continue;
        const dz=front*(z-b.at[2]);
        if (Math.abs(b.at[1]-y)<17.5+b.d/2 && dz>=0 && dz<66.5+b.d/2)
          issue(side,'HINGE_PLATE_CLEARANCE',b.at);
      }
    }
  }
}

// A through screw is visible on the face opposite the mating panel.
// Either end may have been used as the drilling datum. Use the actual
// world joint, even if a different assembly owns the first fitting panel.
function checkExposure(recipe,sites,exposure,report) {
  const panels=new Map(recipe.assemblies.flatMap(a=>a.panels.map(p=>[p.identity,p])));
  const room=recipe.roomEnvelope?.survey;
  for (const f of sites) {
    if (f.kind!=='connector') continue;
    for (const b of f.bores) {
      if ((b.calculatedDrillMode??b.drillMode)!==1) continue;
      const p=panels.get(b.panelId);
      if (!['side','partition'].includes(role(p))) continue;
      const k=p.localZ.findIndex(v=>v!==0);
      if (!b.axis[k]) continue;
      const mate=panels.get(f.panelIds.find(id=>id!==p.identity));
      const low=Math.abs(p.worldMaxMm[k]-mate.worldMinMm[k])<=.001;
      const high=Math.abs(p.worldMinMm[k]-mate.worldMaxMm[k])<=.001;
      // Paired through drills on two parallel sides form a cabinet tie.
      if (f.datumMode==='parallelFaces' && low!==high && mate.localZ[k] &&
          role(mate)==='side' && role(p)==='side' && f.bores.length===2 &&
          f.bores.every(h=>h.d===5 && h.axis[k] && (h.calculatedDrillMode??h.drillMode)===1 &&
            h.at.every((v,i)=>i===k || v===b.at[i]))) continue;
      const atMm=[...b.at],cover=exposure.get(p.identity);
      if (low!==high) atMm[k]=(low?p.worldMinMm:p.worldMaxMm)[k];
      const hand=low?'left':'right';
      const plus=recipe.frontFacing==='+Z',length=recipe.projectBoundsMm?.depth;
      const stop=room && k===0 && revealStop(room,hand,plus,length,-room.toleranceMm);
      const depth=stop && stop.sign*atMm[2];
      if (low===high || !['wall','niche','adjacent'].includes(cover) || cover!=='adjacent' && room &&
          (k===2 ? !coversReturnOutlet(room,plus,length,atMm,low?-1:1,b.d/2) :
            stop && !(mm(depth+b.d/2)<=stop.zMm)))
        report.issues.push({id:p.identity,code:'VISIBLE_CONFIRMAT',atMm});
      else report.unverified.push({id:p.identity,code:'SIDE_CONCEALMENT_UNVERIFIED'});
    }
  }
}

export function workshopLayout(recipe,options,report,geometry) {
  const spec=recipe.workshopHardware;
  const doors=(recipe.doorHardware??[]).filter(d=>d.hingeArticle);
  const physical=recipe.fittings??[];
  for (const f of physical) {
    try { requireNativeCalibration([f]); }
    catch { report.unverified.push({id:f.id,code:'catalogCalibrationRequired'}); }
  }
  // The pinned 2574 36 supplies only the installed pin. Keep prospective
  // rows on its actual world axis, including manual depth adjustments,
  // out of native fittings, calculated machining and purchase quantities.
  for (const {article,panelId:id,reserveLevels} of recipe.hardwareBindings??[]) {
    if (article!=='FLIPPER' || reserveLevels===undefined) continue;
    const pins=physical.filter(f=>f.kind==='shelfSupport' && f.panelIds[1]===id)
      .map(f=>f.bores.find(b=>b.panelId===f.panelIds[0]));
    check(pins.length===4 && pins.every(b=>b?.d===5 && b.t===9),'FLIPPER reserve requires four installed pins');
    const bores=pins.flatMap(({panelId,at:[x,y,z],axis,d,t})=>
      reserveLevels.map(dy=>({panelId,at:[x,mm(y+dy),z],axis:[...axis],d,t})));
    report.unverified.push({id,code:'FLIPPER_RESERVE_NOT_DRILLED',bores});
  }
  if (recipe.doorHardware && !doors.length) report.unverified.push({code:'catalogCalibrationRequired'});
  if (spec===undefined && !doors.length && !physical.length) return;
  if (spec!==undefined) {
    fields(spec,['shelves','joints','sideVisibility']);
    check(Object.keys(spec).length>0 && Object.values(spec).every(list=>Array.isArray(list) &&
      list.length>0 && list.length<=1024),'hardware list');
  }
  const layout={sites:[],rows:[],catalogCalibrationRequired:true};
  const exposure=new Map(),claimed=new Set();
  const assemblies=recipe.assemblies.map(a=>({...linearAssembly(a),quarterTurn:a.quarterTurn??0}));
  const owners=new Map(assemblies.flatMap(a=>a.panels.map(p=>[p.identity,[a,p]])));
  for (const row of spec?.sideVisibility??[]) {
    fields(row,['identity','exposure']);
    const p=owners.get(row.identity)?.[1];
    check(p && role(p)==='side' && !exposure.has(row.identity) &&
      ['visible','open','niche','wall','adjacent'].includes(row.exposure),'side visibility');
    exposure.set(row.identity,row.exposure);
  }
  const front=recipe.frontFacing==='+Z'?1:-1;
  const allSites=new Map(assemblies.map(a=>[a,physical.filter(f=>owners.get(f.panelIds[0])?.[0]===a)
    .map(f=>rotateFitting(f,-a.quarterTurn))]));
  const context=assembly=>{
    const issue=(p,code,at)=>report.issues.push({id:p.identity,code,...(at?{atMm:rotateVector(at,assembly.quarterTurn)}:{})});
    const put=f=>{
      check(layout.sites.length<8192,'too many calculated sites');
      for (const b of f.bores) {
        const p=owners.get(b.panelId)[1];
        const k=b.axis.findIndex(v=>v!==0);
        const bad=!b.edgeOpen && b.at.some((v,i)=>i!==k &&
          (mm(v-b.d/2)<p.worldMinMm[i] || mm(v+b.d/2)>p.worldMaxMm[i]));
        if (bad || b.drillMode!==1 && b.t>=span(p,k)) issue(p,'WORKSHOP_BORE_OUTSIDE',b.at);
        const mate=b.edgeOpen && owners.get(f.panelIds[0])[1];
        checkBoreSubstrate(p,b,mate,f.article==='2574 50'?1:0);
      }
      allSites.get(assembly).push(f);
      layout.sites.push(rotateFitting(f,assembly.quarterTurn));
    };
    const edgeWall=(options.minWallMm?.[options.bodyMaterial]??0)+(options.driftMm??0);
    return {assembly,front,put,issue,edgeWall};
  };
  for (const row of doors) {
    const [a,p]=owners.get(row.identity);
    doorSites(context(a),p,row,geometry(a,p),options);
  }
  for (const [shelf,items] of [[true,spec?.shelves??[]],[false,spec?.joints??[]]]) {
    for (const row of items) {
      const [a,p]=owners.get(row?.identity)??[];
      check(p,'unknown panel');
      const key=shelf?p.identity:p.identity+'|'+row.receiverId;
      check(!claimed.has(p.identity) && !claimed.has(key) &&
        !physical.some(f=>['shelfSupport','connector','dowel'].includes(f.kind) &&
          f.panelIds.includes(p.identity) && (shelf || f.panelIds.includes(row.receiverId))),
        'duplicate or conflicting site');
      claimed.add(key);
      if (shelf) shelfSites(context(a),p,row,layout.rows);
      else jointSites(context(a),p,row);
    }
  }
  for (const [a,sites] of allSites) hingeClearance(a,sites,layout.rows,front,context(a).issue);
  checkExposure(recipe,[...physical,...layout.sites],exposure,report);
  if (layout.sites.length) {
    report.unverified.push({code:'catalogCalibrationRequired'});
    return layout;
  }
}
