// Calculated workshop drilling. No synthesized catalog pin, native fitting
// or permission to write a model. Local mounting axes are rotated exactly once.
import {linearAssembly,rotateFitting,rotateVector} from './measured-corner.mjs';
import {panelSemantics} from './measured-panel-semantics.mjs';
import {checkBoreSubstrate,requireNativeCalibration} from './measured-fittings.mjs';
import {PLATE_173L6100_SETBACK_MM,avoidShelfLevels} from './measured-hardware-bindings.mjs';
import {resolveSeamFrame} from './measured-joinery.mjs';
import {carcassContacts,surfaceMap,headExposure,narrowSeam,edgeLimits} from './carcass-contacts.mjs';
import {evaluateProductionCompliance} from './gost-rules.mjs';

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
  const nominal=row.levelsMm??Array.from({length:hingeCount},(_,i)=>
    mm(endOffsetMm+(h-2*endOffsetMm)*i/(hingeCount-1)));
  const levels=row.levelsMm??avoidShelfLevels(assembly,door,nominal.map(y=>mm(y+y0)),
    options.shelfClearanceMm,front).map(y=>mm(y-y0));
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
      ...(nominal[i]===level?{}:{shelfAvoidanceMm:mm(level-nominal[i])}),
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

// A loose shelf bears on the pin, without a housing bored into the shelf.
// The full lateral play can migrate to one side. A glass pad's height,
// protrusion and drilling must come from the selected support.
function looseShelfSites(ctx,shelf,row) {
  const {assembly,front,put,issue,unverified}=ctx;
  const {identity,article,frontInsetMm:f,rearInsetMm:r,seat}=row;
  fields(row,['identity','article','frontInsetMm','rearInsetMm','source','seat']);
  const glass=article==='glass',collar=article==='D5-collar';
  check(role(shelf)==='shelf' && (glass || collar || article==='D5-smooth') &&
    ['project','shop','catalog'].includes(row.source),'shelf support or source');
  flat(shelf,1);
  check(positive(f) && positive(r) && f+r<span(shelf,2),'support spacing');
  fields(seat,['projectionMm','collarMm','minBearingMm','boreDepthMm','axisDropMm','diameterMm']);
  const {projectionMm,collarMm,minBearingMm,boreDepthMm,axisDropMm,diameterMm}=seat;
  check([projectionMm,minBearingMm,boreDepthMm,axisDropMm,diameterMm].every(positive) &&
    (collarMm===0 || positive(collarMm)) && projectionMm>collarMm &&
    (glass || diameterMm===5 && axisDropMm===2.5 && collarMm===(collar?1:0)) &&
    (!collar || projectionMm===9 && boreDepthMm===9),'support dimensions');
  if (glass) {
    check([f,r].every(v=>v>=30 && v<=40) && !shelf.bands?.length && !shelf.plastics?.length,
      'glass requires 30–40 mm pin insets and no tape or veneer');
    const audit=evaluateProductionCompliance({glassShelves:[{id:identity,spanMm:span(shelf,0),thicknessMm:span(shelf,1)}]});
    for (const violation of audit.gostIssues) issue(shelf,violation.code);
    unverified(shelf,'GLASS_PAD_AND_RETENTION_UNVERIFIED');
  } else if (!collar) unverified(shelf,'D5_INSERTION_STOP_UNVERIFIED');
  const y=mm(shelf.worldMinMm[1]-axisDropMm);
  const face=p=>front>0?p.worldMaxMm[2]:p.worldMinMm[2];
  const frontZ=mm(face(shelf)-front*f),rearZ=mm(face(shelf)-front*(span(shelf,2)-r));
  let total=0;
  for (const left of [true,false]) {
    const x=p=>left?p.worldMaxMm[0]:p.worldMinMm[0];
    const gap=p=>mm(left?shelf.worldMinMm[0]-x(p):x(p)-shelf.worldMaxMm[0]);
    const sides=assembly.panels.filter(p=>['side','partition'].includes(role(p)) &&
      gap(p)>=0 && gap(p)<projectionMm && y>=p.worldMinMm[1] && shelf.worldMaxMm[1]<=p.worldMaxMm[1]);
    check(sides.length===1,'shelf bearing carrier');
    const side=sides[0];
    flat(side,0);
    total+=gap(side);
    if (gap(side)<collarMm) issue(shelf,'SHELF_COLLAR_INTERFERENCE');
    if (glass && mm(front*(face(side)-face(shelf)))!==10) issue(shelf,'GLASS_FRONT_SETBACK');
    for (const z of [frontZ,rearZ]) {
      const pin=bore(side,[x(side),y,z],[left?-1:1,0,0],diameterMm,boreDepthMm);
      put(site(identity+'/'+(left?'left':'right')+'/'+(z===frontZ?'front':'rear'),
        'shelfSupport',article,side,shelf,[pin]));
    }
  }
  if (mm(projectionMm-total)<minBearingMm) issue(shelf,'SHELF_BEARING_TOO_SHORT');
}

function shelfSites(ctx,shelf,row,rows) {
  const {assembly,front,put,issue,edgeWall}=ctx;
  const {identity,article,frontInsetMm:f,rearInsetMm:r,reserve}=row;
  if (['D5-collar','D5-smooth','glass'].includes(article)) return looseShelfSites(ctx,shelf,row);
  fields(row,['identity','article','frontInsetMm','rearInsetMm','reserve','housingArticle']);
  check(row.housingArticle===undefined || article==='2574 50' && ['2574 20','2574 23'].includes(row.housingArticle),
    'FLIPPER housing requires a smooth stud');
  const smooth=article==='2574 50';
  check(role(shelf)==='shelf' && (smooth || article==='2574 36'),'shelf and support');
  flat(shelf,1);
  check(span(shelf,1)>=14 && positive(f) && positive(r) && f>=7.5 && r>=7.5 &&
    mm(span(shelf,2)-f-r)>=15,'FLIPPER dimensions');
  const bottom=shelf.worldMinMm[1],yMm=mm(bottom+7);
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
        const pin=bore(carrier,[face(carrier),y,z],[-s,0,0],5,smooth?13:9);
        const margin=Math.min(y-carrier.worldMinMm[1],carrier.worldMaxMm[1]-y,
          z-carrier.worldMinMm[2],carrier.worldMaxMm[2]-z);
        const base=mm(bottom+y-yMm);
        if (mm(margin)<Math.max(minEdgeMm??0,2.5+edgeWall) || base<carrier.worldMinMm[1] ||
            mm(base+span(shelf,1))>carrier.worldMaxMm[1])
          issue(carrier,'SHELF_ROW_EDGE',pin.at);
        if (y===yMm) {
          // The whole faceFace mount follows the carrier. The shelf gap
          // changes the width of the pocket opening at the finished edge.
          const cup={...bore(shelf,[face(carrier)+s*6.5,bottom,z],[0,1,0],15,12),edgeOpen:true};
          put({...site(id,'shelfSupport',article,carrier,shelf,[pin,cup]),
            ...(row.housingArticle?{housingArticle:row.housingArticle}:{})});
        } else {
          put(site(id+'/reserve/'+y,'reserve',article,carrier,shelf,[pin]));
        }
      }
    }
  }
  if (reserve) rows.push({identity,yMm,pitchMm,below,above,levelsMm,carrierIds});
}

function jointSites(ctx,edge,row) {
  fields(row,['identity','receiverId','article','offsetsMm','dowelOffsetsMm','cam','cupFace','dowelArticle','dowelSeatMm']);
  const {assembly,front,put,issue,unverified}=ctx;
  const {article,offsetsMm,dowelOffsetsMm,cam}=row;
  const side=assembly.panels.find(p=>p.identity===row.receiverId);
  check(side && ['side','partition'].includes(role(side)) &&
    ['bottom','top','shelf'].includes(role(edge)),'carcass joint panels');
  flat(side,0);
  flat(edge,1);
  const selected=ctx.choices?.get(edge.identity+'|'+side.identity);
  const cupFace=row.cupFace??selected?.cupFace;
  check(row.cupFace===undefined || cam && ['+Z','-Z'].includes(row.cupFace),'invalid cup face');
  const high=cupFace?(cupFace==='+Z')===(edge.localZ[1]===1):role(edge)==='bottom';
  const frame=resolveSeamFrame(side,edge,high?'high':'low');
  const {seamPlaneCoord:x,normalSign:s,edgeMid:y,seamMax,seamMin,mountCoord,thicknessDir}=frame;
  const legacy=article==='KON 7x50';
  const kon=legacy || ['KON 7x50 IB','KON 7x50 N','KON 7x70 IB'].includes(article);
  const dowel=row.dowelArticle??'8x30',seat=row.dowelSeatMm??10;
  const long=article==='KON 7x70 IB';
  const offsets=a=>Array.isArray(a) && a.length>0 && a.length<=32 &&
    Array.from(a).every(positive) && new Set(a).size===a.length;
  check(offsets(offsetsMm),'connector offsets');
  const length=mm(seamMax-seamMin),depth=assembly.spec?.depthMm??span(side,2);
  const narrow=narrowSeam(length) && narrowSeam(depth);
  const paired=offsets(dowelOffsetsMm) && dowelOffsetsMm.length===offsetsMm.length &&
    ['8x30','10x30'].includes(dowel) && [10,12].includes(seat);
  if (kon) {
    check(cam===undefined && (legacy?[16,18]:[long?25:16]).includes(span(side,0)) &&
      (narrow?dowelOffsetsMm===undefined && row.dowelArticle===undefined && row.dowelSeatMm===undefined:
        paired),
      'KON requires matching carrier and dowel');
    if (legacy) unverified(side,'KON_SUFFIX_UNVERIFIED');
    else unverified(side,'KON_COUNTERSINK_UNVERIFIED');
    if (dowel==='10x30' && edge.coreThicknessMm<=16) unverified(edge,'DOWEL_10_THIN_CORE_TRIAL_REQUIRED');
  } else {
    const eccentric=['MINIFIX','RASTEX'].includes(article);
    const bare=dowelOffsetsMm===undefined && row.dowelArticle===undefined && row.dowelSeatMm===undefined;
    check((eccentric || ['VB','RAFIX'].includes(article)) && (bare || eccentric && !narrow && paired),
      'concealed joint');
    if (ctx.niche && !eccentric) issue(edge,'NICHE_ECCENTRIC_REQUIRED');
    if ((ctx.full || ctx.niche) && !narrow && !paired) issue(edge,'JOINT_DOWEL_REQUIRED');
    if (ctx.choices && !selected?.cupFace) issue(edge,'CUP_VISIBILITY_OR_ACCESS');
    fields(cam,['studDiameterMm','studDepthMm','pocketDiameterMm','pocketDepthMm','setbackMm','edgeDiameterMm']);
    const {studDiameterMm:d,studDepthMm:t,pocketDiameterMm:D,pocketDepthMm:T,setbackMm:a,edgeDiameterMm:b}=cam;
    check([d,t,D,T,a].every(positive) && T>span(edge,1)/2 && T<span(edge,1) && t<span(side,0) &&
      d<span(edge,1) && (eccentric?a>D/2 && positive(b) && b<D && b<span(edge,1):
        a<D/2 && b===undefined),'cam machining dimensions');
  }
  if ((ctx.full || ctx.niche || narrow || offsetsMm.length>1) && !edgeLimits(offsetsMm,length,dowelOffsetsMm,depth).ok)
    issue(edge,'JOINT_EDGE_DISTANCE');
  if ((ctx.full || ctx.niche) && !narrow && [...offsetsMm,...dowelOffsetsMm??[]].some(d=>mm(d-offsetsMm[0])%32!==0))
    issue(edge,'JOINT_PITCH');
  if (narrow && offsetsMm.some(d=>Math.min(d,length-d)<(cam?.pocketDiameterMm??10)/2+ctx.edgeWall))
    issue(edge,'JOINT_EDGE_WALL');
  const id=edge.identity+'/'+side.panelId;
  for (const [mode,distances] of [['connector',offsetsMm],['dowel',dowelOffsetsMm??[]]]) {
    for (const [i,distance] of distances.entries()) {
      const z=mm(front>0?seamMax-distance:seamMin+distance);
      const end=(d,t)=>bore(edge,[x,y,z],[s,0,0],d,t);
      const face=(d,t)=>bore(side,[x,y,z],[-s,0,0],d,t);
      const key=id+'/'+mode+'/'+(i+1);
      let bores;
      if (mode==='dowel') {
        const d=dowel==='10x30'?10:8;
        bores=d===8 && seat===10?[face(8,10),end(8,22)]:[face(d,seat),end(d,30-seat+2)];
      } else if (kon) {
        const width=span(side,0);
        // The supplier sheet specifies a 35/46 mm pilot for the exact
        // 16/25 mm receiver. Keep the older unsuffixed draft separate.
        bores=[bore(side,[frame.receiverOppositeCoord,y,z],[s,0,0],8,width,1),
          legacy?end(5,53-width):end(5,long?46:35)];
        if (!legacy && (z-5<seamMin || z+5>seamMax)) issue(side,'KON_HEAD_OVERHANG',bores[0].at);
      } else {
        const {studDiameterMm:d,studDepthMm:t,pocketDiameterMm:D,pocketDepthMm:T,setbackMm:a,edgeDiameterMm:b}=cam;
        const pocket=bore(edge,[x+s*a,mountCoord,z],[0,thicknessDir,0],D,T);
        if (!b) pocket.edgeOpen=true;
        bores=[face(d,t),...(b?[end(b,a)]:[]),pocket];
      }
      const mount=site(key,mode,mode==='dowel'?dowel:article,side,edge,bores);
      if (kon && !legacy && mode==='connector') Object.assign(mount,{headDiameterMm:10,countersinkDepthMm:1.5});
      put(mount);
    }
  }
}

// Keep the cabinet-side volume of a CLIP hinge clear at every proposed
// shelf level, even when none of the two pilots hits the shelf directly.
function hingeClearance(assembly,sites,rows,front,issue,options,report) {
  const panels=new Map(assembly.panels.map(p=>[p.identity,p]));
  for (const hinge of sites.filter(f=>f.kind==='hinge')) {
    const [sideId,doorId]=hinge.panelIds;
    const side=panels.get(sideId),door=panels.get(doorId);
    const cup=hinge.bores.find(b=>b.panelId===doorId && b.d===35);
    if (!door || !side || !cup) continue;
    const s=panelSemantics(door).hingeSide==='left'?1:-1;
    const straight=hinge.plateArticle==='175H3100' || hinge.requiredMemberPatterns?.includes('175H3100');
    // The straight plate is only 18.7 high. Keep at least the cup envelope.
    // On the cross assembly allow 57 overall, including the 53 mm plate.
    const half=straight?17.5:28.5;
    const x=s>0?side.worldMaxMm[0]:side.worldMinMm[0], y=cup.at[1], z=cup.at[2];
    for (const p of assembly.panels) {
      if (!['shelf','bottom','top','rail-front'].includes(role(p))) continue;
      const minX=s>0?p.worldMinMm[0]-x:x-p.worldMaxMm[0];
      const minZ=front>0?z-p.worldMaxMm[2]:p.worldMinMm[2]-z;
      if (minX<0 || minX>=31 || minZ>=66.5) continue;
      const row=rows.find(r=>r.identity===p.identity);
      for (const dy of row?row.levelsMm.map(v=>v-row.yMm):[0]) {
        const clearance=role(p)==='shelf'?Math.max(half,options.shelfClearanceMm??0):half;
        if (mm(p.worldMaxMm[1]+dy)>mm(y-clearance) && mm(p.worldMinMm[1]+dy)<mm(y+clearance))
          issue(p,dy?'HINGE_RESERVE_CLEARANCE':'HINGE_SHELF_CLEARANCE',[x,y,z]);
      }
    }
    for (const item of sites) {
      if (!['connector','dowel','reserve','shelfSupport'].includes(item.kind)) continue;
      for (const b of item.bores) {
        if (b.panelId!==sideId || b.axis[0]!==-s && b.drillMode!==1) continue;
        const dz=front*(z-b.at[2]);
        if (Math.abs(b.at[1]-y)<half+b.d/2 && dz>=0 && dz<66.5+b.d/2)
          issue(side,'HINGE_PLATE_CLEARANCE',b.at);
      }
    }
  }
  if (options.drawerSetbackMm===undefined) return;
  for (const door of assembly.panels.filter(p=>role(p)==='door' && p.hingeSide!=='top')) {
    const drawers=assembly.panels.filter(p=>p.drawerId && (!door.sectionId || p.sectionId===door.sectionId) &&
      p.worldMinMm[0]<door.worldMaxMm[0] && p.worldMaxMm[0]>door.worldMinMm[0]);
    const hinges=sites.filter(f=>f.kind==='hinge' && f.panelIds[1]===door.identity);
    const carrier=panels.get(hinges[0]?.panelIds[0])??assembly.panels.find(p=>p.panelId==='side-left');
    const levels=hinges.map(h=>h.position[1]).sort((a,b)=>a-b);
    const pitchOK=levels.length>=2 && levels.every((v,i)=>!i ||
      mm(v-levels[i-1])>=500 && mm(v-levels[i-1])<=600);
    for (const drawerId of new Set(drawers.map(p=>p.drawerId))) {
      const parts=drawers.filter(p=>p.drawerId===drawerId);
      const setbackMm=mm(Math.min(...parts.map(p=>front>0?
        carrier.worldMaxMm[2]-p.worldMaxMm[2]:p.worldMinMm[2]-carrier.worldMinMm[2])));
      const low=Math.min(...parts.map(p=>p.worldMinMm[1])),high=Math.max(...parts.map(p=>p.worldMaxMm[1]));
      const clear=pitchOK && hinges.every(h=>{
        const half=h.plateArticle==='175H3100'?17.5:28.5;
        return h.position[1]+half<=low || h.position[1]-half>=high;
      });
      const id=door.identity,requiredMm=options.drawerSetbackMm;
      if (setbackMm<requiredMm && !clear)
        report.issues.push({id,drawerId,code:'INTERNAL_DRAWER_HINGE_ZONE',setbackMm,requiredMm,levels});
      report.unverified.push({id,drawerId,code:'INTERNAL_DRAWER_TRAVEL_UNVERIFIED',setbackMm});
    }
  }
}

// A through screw is visible on the face opposite the mating panel.
// Either end may have been used as the drilling datum. Use the actual
// world joint, even if a different assembly owns the first fitting panel.
function checkExposure(recipe,sites,exposure,report) {
  const panels=new Map(recipe.assemblies.flatMap(a=>a.panels.map(p=>[p.identity,p])));
  const surfaces=recipe.assemblyAccess?surfaceMap(recipe):null;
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
      const atMm=[...b.at];
      if (low!==high) atMm[k]=(low?p.worldMinMm:p.worldMaxMm)[k];
      const radius=(f.headDiameterMm??b.d)/2;
      const head=headExposure(recipe,surfaces,p,k,low,atMm,radius,exposure.get(p.identity));
      if (!head.accessible) report.issues.push({id:p.identity,code:'TOOL_INACCESSIBLE',atMm});
      if (low===high || head.visible)
        report.issues.push({id:p.identity,code:'VISIBLE_CONFIRMAT',atMm});
      else report.unverified.push({id:p.identity,code:'SIDE_CONCEALMENT_UNVERIFIED'});
    }
  }
}

// Reserve the complete rear strip until a pinned hanger supplies its footprint.
// No catalog drill pattern or adjustable travel is inferred from this clearance.
function mountingChoices(rows,assemblies,allSites,front,report) {
  const available=new Map(assemblies.map(a=>[a.id,a]));
  return rows.map(row=>{
    const a=available.get(row?.assemblyId);
    check(a && available.delete(a.id),'unknown or duplicate mounting');
    const {assemblyId:id,kind}=row;
    const pending={assemblyId:id,kind,catalogCalibrationRequired:true};
    const issue=code=>report.issues.push({id,code});
    const sides=a.panels.filter(p=>role(p)==='side');
    const bottom=a.panels.find(p=>role(p)==='bottom');
    check(sides.length===2 && bottom,'mounting frame');
    if (kind==='floor') {
      fields(row,['assemblyId','kind','seat','legMm']);
      const {seat='bottom',legMm}=row;
      check(['bottom','upright-end'].includes(seat) && a.kitchenUse!=='wall','floor mounting seat');
      if (seat==='upright-end' && sides.some(p=>!(p.coreThicknessMm>=18))) issue('INTEGRATO_UPRIGHT_MIN_18');
      const z=span(bottom,1)>=25;
      if (legMm!==undefined && (z || !positive(legMm) || legMm<12 || legMm>25)) issue('INTEGRATO_LEG_RANGE');
      return {...pending,seat,article:z?'Integrato-Z':'Integrato',
        ...(!z?{adjustmentMm:[12,25],...(legMm===undefined?{}:{legMm})}:{})};
    }
    fields(row,['assemblyId','kind','hanger','backMaterial']);
    const {hanger='LIBRA',backMaterial}=row;
    check(['wall-upper','wall-lower'].includes(kind) &&
      typeof hanger==='string' && (['LIBRA','CAMAR'].includes(hanger) || /^LIBRA H(?:[1-9]|10|11)$/.test(hanger)) &&
      ['DVP','LHDF','MDF','ДВП','ЛХДФ','МДФ'].includes(backMaterial),'hanger or back material');
    const back=a.spec?.back,panel=a.panels.find(p=>role(p)==='back');
    const rear=p=>front>0?p.worldMinMm[2]:p.worldMaxMm[2];
    const origin=rear(bottom);
    if (!panel || back?.mode!=='grooved' || ![3,4].includes(back.thicknessMm) ||
        ![4,5].includes(back.grooveWidthMm) || back.grooveWidthMm<back.thicknessMm ||
        back.grooveDepthMm!==8 || back.rearOffsetMm!==16 ||
        mm(front*(rear(panel)-origin))!==16 || span(panel,2)!==back.thicknessMm)
      issue('HANGER_BACK_GEOMETRY');
    const material=panel?.material?.split(/\s/)[0]?.toUpperCase();
    const names={ДВП:'DVP',ЛХДФ:'LHDF',МДФ:'MDF'};
    if ((names[material]??material)!==(names[backMaterial]??backMaterial)) issue('HANGER_BACK_MATERIAL');
    const frame=a.panels.filter(p=>['side','top','rail-rear','bottom'].includes(role(p)));
    if (frame.length!==4 || frame.some(p=>rear(p)!==origin || !p.grooves?.some(g=>
      g.role==='rear' && g.depthMm===8 && g.widthMm===back?.grooveWidthMm))) issue('HANGER_GROOVE_LAYOUT');
    const ids=new Set(frame.map(p=>p.identity));
    for (const site of allSites.get(a)) for (const b of site.bores) {
      if (!ids.has(b.panelId)) continue;
      const start=front*(b.at[2]-origin),end=start+front*b.axis[2]*b.t;
      const radius=b.axis[2]?0:Math.max(b.d,site.headDiameterMm??0)/2;
      if (mm(Math.min(start,end)-radius)<16+(back?.grooveWidthMm??0))
        report.issues.push({id,site:site.id,code:'HANGER_BORE_CONFLICT'});
    }
    return {...pending,article:hanger,backMaterial,rearClearanceMm:16};
  });
}

export function workshopLayout(recipe,options,report,geometry) {
  const spec=recipe.workshopHardware;
  const doors=(recipe.doorHardware??[]).filter(d=>d.hingeArticle);
  const physical=recipe.fittings??[];
  for (const b of recipe.hardwareBindings??[]) if (b.article==='D5-collar')
    report.unverified.push({id:b.panelId,code:'D5_COLLAR_AND_SEAT_UNVERIFIED'});
  for (const f of physical) {
    if (f.diagnosticStud) report.unverified.push({id:f.id,code:'FLIPPER_SMOOTH_CALIBRATION_REQUIRED'});
    try { requireNativeCalibration([f]); }
    catch { report.unverified.push({id:f.id,code:'catalogCalibrationRequired'}); }
  }
  // A pinned FLIPPER supplies only the installed pin. Keep prospective
  // rows on its actual world axis, including manual depth adjustments,
  // out of native fittings, calculated machining and purchase quantities.
  for (const {article,panelId:id,reserveLevels,diagnosticStud} of recipe.hardwareBindings??[]) {
    if (article!=='FLIPPER' || reserveLevels===undefined) continue;
    const pins=physical.filter(f=>f.kind==='shelfSupport' && f.panelIds[1]===id)
      .map(f=>f.bores.find(b=>b.panelId===f.panelIds[0]));
    const pinDepth=diagnosticStud==='2574 50'?13:9;
    check(pins.length===4 && pins.every(b=>b?.d===5 && b.t===pinDepth),'FLIPPER reserve requires four installed pins');
    const bores=pins.flatMap(({panelId,at:[x,y,z],axis,d,t})=>
      reserveLevels.map(dy=>({panelId,at:[x,mm(y+dy),z],axis:[...axis],d,t})));
    report.unverified.push({id,code:'FLIPPER_RESERVE_NOT_DRILLED',bores});
  }
  if (recipe.doorHardware && !doors.length) report.unverified.push({code:'catalogCalibrationRequired'});
  if (spec===undefined && !doors.length && !physical.length && options.drawerSetbackMm===undefined) return;
  if (spec!==undefined) {
    fields(spec,['shelves','joints','sideVisibility','mounts']);
    check(Object.keys(spec).length>0 && Object.values(spec).every(list=>Array.isArray(list) &&
      list.length>0 && list.length<=1024),'hardware list');
  }
  const layout={sites:[],rows:[],catalogCalibrationRequired:true};
  const exposure=new Map(),claimed=new Set();
  const assemblies=recipe.assemblies.map(a=>({...linearAssembly(a),quarterTurn:a.quarterTurn??0}));
  const owners=new Map(assemblies.flatMap(a=>a.panels.map(p=>[p.identity,[a,p]])));
  check(!recipe.assemblyAccess || !spec?.sideVisibility,'conflicting surface and side visibility');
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
  // Resolve the mounting face in world space before placing calculated holes.
  const niche=recipe.assemblyAccess?.stage==='in-niche';
  const choices=recipe.assemblyAccess && spec?.joints?.some(j=>j.cam)?
    new Map(carcassContacts({...recipe,craft:{engineering:options}}).contacts.map(c=>[c.edgeId+'|'+c.receiverId,c.choice])):null;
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
    const unverified=(p,code)=>report.unverified.push({id:p.identity,code});
    return {assembly,front,put,issue,edgeWall,unverified,choices,niche,full:recipe.orderScope==='full-order'};
  };
  for (const row of doors) {
    const [a,p]=owners.get(row.identity);
    if ([32,33].includes(span(p,2))) continue;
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
  for (const [a,sites] of allSites) hingeClearance(a,sites,layout.rows,front,context(a).issue,options,report);
  checkExposure(recipe,[...physical,...layout.sites],exposure,report);
  if (choices || recipe.assemblyAccess && physical.some(f=>f.kind==='connector')) {
    const replay=carcassContacts({...recipe,craft:{engineering:options,layout}});
    for (const c of replay.contacts) if (c.blockers.includes('CUP_VISIBILITY_OR_ACCESS'))
      report.issues.push({id:c.edgeId,code:'CUP_VISIBILITY_OR_ACCESS',receiverId:c.receiverId});
  }
  if (spec?.mounts) layout.mounts=mountingChoices(spec.mounts,assemblies,allSites,front,report);
  if (layout.sites.length || layout.mounts) {
    report.unverified.push({code:'catalogCalibrationRequired'});
    return layout;
  }
}
