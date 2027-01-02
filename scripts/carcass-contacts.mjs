// Required seams come from the finished panels, never from a list of fasteners.
// A choice here is a proposal. Only a replayed catalog binding can fill a seam.
import {compileCarcassJoinery,resolveSeamFrame} from './measured-joinery.mjs';
import {bindingOwns} from './measured-hardware-bindings.mjs';
import {cornerFrame,linearAssembly,rotateVector} from './measured-corner.mjs';
import {panelSemantics} from './measured-panel-semantics.mjs';
import {coversReturnOutlet,revealStop} from './room-envelope.mjs';

const mm=n=>Math.round(n*1000)/1000;
const finite=n=>Number.isFinite(n) && Math.abs(n)<=100000 && mm(n)===n;
const role=p=>panelSemantics(p).role;
const faces=['-Z','+Z','-X','+X','-Y','+Y'];
const cover=['wall','niche','adjacent','ceiling','plinth','floor'];
const check=(ok,message)=>{if (!ok) throw Error('Carcass: '+message);};
const fields=(o,keys)=>o && typeof o==='object' && !Array.isArray(o) && Object.keys(o).every(k=>keys.includes(k));

export function resolveShelfRoles(rows=[],fixedShelfIds=[]) {
  check(Array.isArray(rows) && rows.length<=1024,'invalid shelf roles');
  const roles=new Map();
  for (const row of rows) {
    check(fields(row,['panelId','role']) && typeof row.panelId==='string' && row.panelId &&
      !roles.has(row.panelId) && ['fixed','removable'].includes(row.role),'invalid or duplicate shelf role');
    roles.set(row.panelId,row.role);
  }
  // Compatibility at the input boundary only. The beam model consumes the
  // resolved role, including an explicit fixed shelf with no beam policy.
  for (const id of fixedShelfIds) {
    check(roles.get(id)!=='removable','contradictory shelf role '+id);
    roles.set(id,'fixed');
  }
  return roles;
}

export const narrowSeam=length=>length>=100 && length<=150;
export function edgeLimits(offsets,length,dowels=[],depth=length) {
  const frontMm=Math.min(...offsets),rearMm=mm(length-Math.max(...offsets));
  const minMm=narrowSeam(length) && narrowSeam(depth)?25:30;
  const ok=[frontMm,rearMm].every(v=>v>=minMm && v<=60) &&
    dowels.every(d=>d>=minMm && mm(length-d)>=minMm);
  return {frontMm,rearMm,minMm,ok};
}

// Surface names are local. Coverage intervals use the two remaining world
// axes in XYZ order. An explicit whole-face cover is clipped by tolerance.
export function surfaceMap(recipe) {
  const a=recipe.assemblyAccess;
  check(a===undefined || fields(a,['stage','surfaces','eyeHeightMm','finishedFloorYMm']) &&
    ['pre-assembled','in-situ','in-niche'].includes(a.stage) &&
    (a.eyeHeightMm===undefined || finite(a.eyeHeightMm) && a.eyeHeightMm>0) &&
    (a.finishedFloorYMm===undefined || finite(a.finishedFloorYMm)) &&
    Array.isArray(a.surfaces) && a.surfaces.length<=6144,'invalid assembly access');
  const rows=new Map();
  for (const row of a?.surfaces??[]) {
    check(fields(row,['panelId','face','source','toleranceMm','coverageMm','toolAccess']) &&
      faces.includes(row.face) && typeof row.panelId==='string' &&
      [...cover,'visible','open','unknown'].includes(row.source) &&
      (row.toolAccess===undefined || typeof row.toolAccess==='boolean') &&
      (row.toleranceMm===undefined || finite(row.toleranceMm) && row.toleranceMm>=0) &&
      (row.coverageMm===undefined || Array.isArray(row.coverageMm) && row.coverageMm.length===2 &&
        Array.from(row.coverageMm).every(pair=>Array.isArray(pair) && pair.length===2 &&
          finite(pair[0]) && finite(pair[1]) && pair[0]<pair[1])),'invalid surface');
    const key=row.panelId+'/'+row.face;
    check(!rows.has(key),'duplicate surface '+key);
    rows.set(key,row);
  }
  const result=new Map();
  for (const asm of recipe.assemblies) for (const p of asm.panels) {
    const list=faces.map(face=>{
      const key=p.identity+'/'+face,row=rows.get(key);
      rows.delete(key);
      const normal=p['local'+face[1]].map(n=>face[0]==='+'?n:-n);
      const k=normal.findIndex(n=>n!==0);
      const source=row?.source??'unknown';
      const covered=cover.includes(source);
      const coverageMm=row?.coverageMm??[0,1,2].filter(i=>i!==k).map(i=>[p.worldMinMm[i],p.worldMaxMm[i]]);
      const accessible=row?.toolAccess===true && !(a.stage==='in-situ' && covered) &&
        !(a.stage==='in-niche' && role(p)==='side' && covered);
      const planeMm=(normal[k]>0?p.worldMaxMm:p.worldMinMm)[k];
      return {face,normal,planeMm,source,accessible,toleranceMm:row?.toleranceMm??null,...(covered?{coverageMm}:{})};
    });
    result.set(p.identity,list);
  }
  check(!rows.size,'unknown surface target '+rows.keys().next().value);
  return result;
}

function faceAt(map,p,k,sign) {
  return map.get(p.identity).find(s=>s.normal[k]===sign);
}
function hidden(s,point,radius) {
  if (!s.coverageMm || s.toleranceMm===null) return false;
  const r=radius+s.toleranceMm;
  return point.filter((_,i)=>!s.normal[i]).every((v,i)=>
    mm(v-r)>=s.coverageMm[i][0] && mm(v+r)<=s.coverageMm[i][1]);
}
export function headExposure(recipe,map,p,k,low,atMm,radius,legacy) {
  const surface=map && faceAt(map,p,k,low?-1:1);
  const cover=surface?(hidden(surface,atMm,radius)?surface.source:'visible'):legacy;
  const room=recipe.roomEnvelope?.survey,hand=low?'left':'right';
  const plus=recipe.frontFacing==='+Z',length=recipe.projectBoundsMm?.depth;
  const stop=room && k===0 && revealStop(room,hand,plus,length,-room.toleranceMm);
  const depth=stop && stop.sign*atMm[2];
  const visible=!['wall','niche','adjacent'].includes(cover) || cover!=='adjacent' && room &&
    (k===2 ? !coversReturnOutlet(room,plus,length,atMm,low?-1:1,radius) :
      stop && !(mm(depth+radius)<=stop.zMm));
  return {visible:!!visible,accessible:recipe.assemblyAccess?.stage==='in-niche'?false:surface?.accessible??true};
}

// Offset proposals are measured from the actual common front. Do not drill a
// reserve row or round an out-of-range rear inset up to the next system hole.
function propose(length,depth) {
  const narrow=narrowSeam(length) && narrowSeam(depth);
  const last=37+32*Math.floor((length-(narrow?25:30)-37)/32);
  if (last<37+(narrow?32:96) || !edgeLimits([37,last],length).ok) return null;
  return {offsetsMm:[37,last],dowelOffsetsMm:narrow?[]:[69,last-32]};
}

function choose(recipe,map,receiver,edge,frame,front,section,eyeY,sites) {
  const {n,t,seamAxis:k,seamMin,seamMax,normalSign:s,receiverOppositeCoord,edgeMid}=frame;
  const length=mm(seamMax-seamMin),grid=propose(length,mm(receiver.worldMaxMm[k]-receiver.worldMinMm[k]));
  const outer=faceAt(map,receiver,n,-s);
  const reasons=[];
  const point=offset=>{
    const v=[];
    v[n]=receiverOppositeCoord;
    v[t]=edgeMid;
    v[k]=front>0?seamMax-offset:seamMin+offset;
    return v;
  };
  if (!grid || role(receiver)!=='side' || t!==1 || receiver.coreThicknessMm!==16 ||
      edge.coreThicknessMm!==16 || receiver.finishedThicknessMm!==16 || edge.finishedThicknessMm!==16 ||
      receiver.curve || edge.curve || receiver.mitreCuts || edge.mitreCuts) reasons.push('KON_GEOMETRY');
  const niche=recipe.assemblyAccess?.stage==='in-niche';
  if (niche || !outer.accessible) reasons.push('TOOL_INACCESSIBLE');
  if (grid && grid.offsetsMm.some(d=>headExposure(recipe,map,receiver,n,s>0,point(d),5).visible))
    reasons.push('VISIBLE_CONFIRMAT');
  const axes=sites.map(f=>mm(f.position[k]));
  if (new Set(axes).size!==axes.length) reasons.push('JOINT_AXIS_CONFLICT');
  const cups=[];
  for (const sign of [-1,1]) {
    const surface=faceAt(map,edge,t,sign);
    const y=surface.planeMm;
    const away=t===1 && sign*(y-eyeY)>0;
    // No pocket diameter is assumed for an unselected cam. Partial cover
    // requires an actual pocket and must include its complete footprint.
    const pockets=sites.flatMap(f=>f.bores.filter(h=>h.panelId===edge.identity && h.axis[t]===-sign));
    const covered=pockets.length?pockets.every(h=>hidden(surface,h.at,h.d/2)):
      hidden(surface,edge.worldMinMm,0) && hidden(surface,edge.worldMaxMm,0);
    const outside=niche && t===1 && (role(edge)==='top' && sign>0 || role(edge)==='bottom' && sign<0);
    const blocked=!surface.accessible || ['unknown','visible'].includes(surface.source) || surface.coverageMm && !covered ||
      !covered && !away && section==='open';
    cups.push({face:surface.face,source:surface.source,accessible:surface.accessible,
      view:covered?'covered':away?'away':section==='open'?'direct':'intermittent',
      rank:blocked?null:covered?0:away?1:outside?2:niche?3:2});
  }
  const least=cups.filter(c=>c.rank!==null).sort((a,b)=>a.rank-b.rank)[0];
  const decision={headFace:outer.face,headSource:outer.source,headAccessible:!niche && outer.accessible,
    section,cups,reasons};
  if (!reasons.length) return {...decision,option:'KON 7x50 IB',...grid,
    dowelArticle:grid.dowelOffsetsMm.length?'8x30':null,headPointsMm:grid.offsetsMm.map(point),insideCups:0};
  return {...decision,option:least?'concealed':'ask',cupFace:least?.face??null,
    ...(least?{article:'MINIFIX',catalogCalibrationRequired:true,...grid,
      dowelArticle:grid?.dowelOffsetsMm.length?'8x30':null}:{})};
}

function seamRecord(recipe,map,asm,receiver,edge,frontVector,eyeY,physical,calculated,bindings) {
  const frame=resolveSeamFrame(receiver,edge,'mid');
  const {n,t,seamAxis:k,seamMin,seamMax,normalSign:s}=frame;
  const face=faceAt(map,receiver,n,s).face,end=faceAt(map,edge,n,-s).face;
  const purpose=role(edge)==='shelf'?'fixed-shelf':role(edge);
  const key=[receiver.identity,face,edge.identity,end,purpose].join('|');
  const front=frontVector[k]||1;
  const shields=p=>t===1 && p.worldMinMm[n]<=frame.seamPlaneCoord && p.worldMaxMm[n]>=frame.seamPlaneCoord &&
    p.worldMinMm[1]<=frame.edgeMid && p.worldMaxMm[1]>=frame.edgeMid;
  const section=asm.panels.some(p=>role(p)==='door' && shields(p))?'door':
    asm.panels.some(p=>role(p)==='drawer-facade' && shields(p))?'drawer':'open';
  const sites=[...physical,...calculated];
  const choice=choose(recipe,map,receiver,edge,frame,front,section,eyeY,sites);
  const connectors=sites.filter(f=>f.kind==='connector');
  const offsetsMm=connectors.map(f=>mm(front>0?seamMax-f.position[k]:f.position[k]-seamMin)).sort((a,b)=>a-b);
  const lengthMm=mm(seamMax-seamMin);
  const dowelOffsetsMm=sites.filter(f=>f.kind==='dowel').map(f=>mm(front>0?seamMax-f.position[k]:f.position[k]-seamMin));
  const depth=asm.spec?.depthMm??mm(receiver.worldMaxMm[k]-receiver.worldMinMm[k]);
  const range=offsetsMm.length?edgeLimits(offsetsMm,lengthMm,dowelOffsetsMm,depth):null;
  const blockers=[];
  if (!connectors.length) blockers.push('MISSING_CONNECTOR');
  if (range && (!range.ok || offsetsMm.length<2)) blockers.push('JOINT_EDGE_DISTANCE');
  const narrow=narrowSeam(depth) && narrowSeam(lengthMm);
  if (narrow && sites.some(f=>f.kind==='dowel')) blockers.push('NARROW_DOWEL');
  if (recipe.orderScope==='full-order' && !narrow && calculated.length) {
    if (dowelOffsetsMm.length!==offsetsMm.length) blockers.push('JOINT_DOWEL_REQUIRED');
    if ([...offsetsMm,...dowelOffsetsMm].some(d=>mm(d-offsetsMm[0])%32!==0))
      blockers.push('JOINT_PITCH');
  }
  function checkCup(bore) {
    const surface=bore && faceAt(map,edge,t,-bore.axis[t]);
    const candidate=choice.cups.find(c=>c.face===surface?.face);
    if (!candidate || candidate.rank===null || choice.cups.some(c=>c.rank!==null && c.rank<candidate.rank) ||
        surface.coverageMm && !hidden(surface,bore.at,bore.d/2)) blockers.push('CUP_VISIBILITY_OR_ACCESS');
  }
  if (recipe.assemblyAccess) for (const f of calculated) if (f.kind==='connector') {
    const cup=f.bores.find(h=>h.panelId===edge.identity && h.axis[t]);
    if (cup) checkCup(cup);
  }
  if (choice.reasons.includes('JOINT_AXIS_CONFLICT')) blockers.push('JOINT_AXIS_CONFLICT');
  if (calculated.length) blockers.push('CALIBRATION_REQUIRED');
  // The donor is a pair of dedicated articles on the proposed hidden-head
  // grid. Never label the generic witnessed screw as a specific branded SKU.
  const donors=physical.filter(f=>f.donor);
  if (donors.length) {
    const screws=donors.filter(f=>f.kind==='connector'),pins=donors.filter(f=>f.kind==='dowel');
    const exact=(actual,expected)=>expected?.length===2 &&
      JSON.stringify([...actual].sort((a,b)=>a-b))===JSON.stringify(expected);
    if (choice.reasons.length || recipe.assemblyAccess?.stage!=='pre-assembled' ||
        !exact(offsetsMm,choice.offsetsMm) || !exact(dowelOffsetsMm,choice.dowelOffsetsMm) ||
        donors.length!==sites.length || screws.length!==2 || pins.length!==2 ||
        !donors.every(f=>f.catalogId===donors[0].catalogId && f.sha256===donors[0].sha256 &&
          f.panelIds[0]===receiver.identity && f.panelIds[1]===edge.identity))
      blockers.push('DONOR_CONTACT_MISMATCH');
    else {
      choice.option=screws[0].donor.name;
      choice.dowelArticle=pins[0].donor.name;
      choice.dowelBottomClearanceMm=pins[0].bores[1].t-20;
    }
  }
  const articles=[];
  for (const f of physical) {
    if (f.donor) {
      articles.push(f.donor.name);
      continue;
    }
    const b=bindings.get(f.id);
    if (!b || b.panelId!==edge.identity || f.kind!=='connector' || f.catalogId!==b.catalogId ||
        f.sha256!==b.sha256 || !f.requiredMemberPatterns?.includes(b.article)) {
      blockers.push('UNVERIFIED_CONNECTOR');
      continue;
    }
    articles.push(b.article);
    if (b.article==='TARGETJ10/P16/M6') {
      const bore=f.bores.find(h=>h.panelId===edge.identity && h.axis[t]);
      checkCup(bore);
    } else if (!faceAt(map,receiver,n,s).accessible) blockers.push('TOOL_INACCESSIBLE');
  }
  return {key,receiverId:receiver.identity,edgeId:edge.identity,face,end,purpose,lengthMm,choice,
    offsetsMm,dowelOffsetsMm,range,articles,siteIds:sites.map(f=>f.id),blockers:[...new Set(blockers)]};
}

export function carcassContacts(recipe) {
  const {orderScope,assemblyAccess:a}=recipe;
  check(['full-order','diagnostic','calibration'].includes(orderScope),'missing or invalid order scope');
  const map=surfaceMap(recipe);
  const roles=resolveShelfRoles(recipe.shelfRoles,recipe.craft?.engineering.shelfBeam?.fixedShelfIds);
  const eyeY=mm((a?.finishedFloorYMm??recipe.roomEnvelope?.floorYMm??0)+(a?.eyeHeightMm??1600));
  const contacts=[],unresolved=[],bindings=new Map();
  for (const b of recipe.hardwareBindings??[]) if (['2 16230 10 BL','TARGETJ10/P16/M6'].includes(b.article))
    for (const hand of ['left','right']) for (const end of ['front','rear']) bindings.set(b.id+'-'+hand+'-'+end,b);
  const pairs=new Map();
  const pairKey=(a,b)=>[a,b].sort().join('|');
  for (const [kind,sites] of [['physical',recipe.fittings],['calculated',recipe.craft?.layout?.sites]]) {
    for (const f of sites??[]) if (['connector','dowel','shelfSupport'].includes(f.kind)) {
      const key=pairKey(...f.panelIds);
      if (!pairs.has(key)) pairs.set(key,{physical:[],calculated:[]});
      pairs.get(key)[kind].push(f);
    }
  }
  for (const asm of recipe.assemblies) {
    const panels=asm.panels,front=rotateVector([0,0,recipe.frontFacing==='+Z'?1:-1],asm.quarterTurn);
    const sides=panels.filter(p=>role(p)==='side'),partitions=panels.filter(p=>role(p)==='partition');
    const fixed=panels.filter(p=>['bottom','top','rail-front','rail-rear','rail-upright','appliance-support'].includes(role(p)));
    if (sides.length!==2 || !fixed.some(p=>role(p)==='bottom') ||
        !fixed.some(p=>['top','rail-front'].includes(role(p)))) unresolved.push(asm.id+'/incomplete-frame');
    for (const p of panels.filter(p=>role(p)==='shelf')) {
      const expected=roles.get(p.identity)??'removable';
      check(p.shelfRole===expected && (expected!=='fixed' || p.appliedSideGapMm===0),'shelf role mismatch '+p.identity);
      roles.delete(p.identity);
      if (expected==='fixed') fixed.push(p);
      else if (!recipe.hardwareBindings?.some(b=>b.panelId===p.identity &&
          ['FLIPPER','D5-collar'].includes(b.article))) unresolved.push(p.identity+'/unbound-supports');
      for (const side of [...sides,...partitions]) {
        const pair=pairs.get(pairKey(side.identity,p.identity));
        if (pair && [...pair.physical,...pair.calculated].some(f=>(f.kind==='shelfSupport')!==(expected==='removable')))
          unresolved.push(p.identity+'/shelf-role-conflict');
      }
    }
    function add(receiver,edge) {
      const {physical=[],calculated=[]}=pairs.get(pairKey(receiver.identity,edge.identity))??{};
      const contact=seamRecord(recipe,map,asm,receiver,edge,front,eyeY,physical,calculated,bindings);
      contacts.push(contact);
      if (contact.blockers.length) unresolved.push(contact.key);
    }
    for (const edge of fixed) {
      const shelf=role(edge)==='shelf';
      const before=contacts.length;
      for (const side of shelf?[...sides,...partitions]:sides) {
        const k=side.localZ.findIndex(n=>n!==0);
        if (shelf && mm(side.worldMaxMm[k]-edge.worldMinMm[k])!==0 &&
            mm(edge.worldMaxMm[k]-side.worldMinMm[k])!==0) continue;
        add(side,edge);
      }
      if (contacts.length-before!==2) unresolved.push(edge.identity+'/incomplete-ends');
      if (['bottom','top','rail-front','rail-rear'].includes(role(edge)))
        for (const partition of partitions) add(edge,partition);
    }
  }
  check(!roles.size,'unknown shelf identity '+roles.keys().next().value);
  return {orderScope,stage:a?.stage??'unknown',eyeYMm:eyeY,
    surfaces:[...map].map(([panelId,faces])=>({panelId,faces})),contacts,unresolved:[...new Set(unresolved)]};
}

// The inputs to package preparation can be supplied independently. A complete
// recipe from a different plan must not erase a partition or a shelf.
function samePanelInventory(plan,recipe) {
  return Array.isArray(plan.transfer) && plan.transfer.length===recipe.assemblies.length &&
    plan.transfer.every((entry,i)=>{
      const asm=recipe.assemblies[i],ids=asm.panels.map(p=>p.panelId).sort();
      const match=rows=>rows.length===ids.length && rows.sort().every((id,j)=>id===ids[j]);
      return entry.id===asm.id && match(entry.layout.placements.map(p=>p.panelId)) &&
        (entry.panels===undefined || match(entry.panels.map(p=>p.id))) &&
        JSON.stringify(entry.spec)===JSON.stringify(asm.spec);
    });
}

// Manual sites are expressed in the original -Z frame, including overrides
// of a binding. Compare the mounted points and drill axes back to that frame.
function requireFittingGeometry(plan,recipe) {
  const plus=recipe.frontFacing==='+Z',sites=new Map((recipe.fittings??[]).map(f=>[f.id,f]));
  const required=new Set((plan.hardwareBindings??[]).flatMap(b=>b.manualSites??[]));
  const problem='different planned geometry: manual ';
  function point(actual,raw) {
    return Array.isArray(raw) && raw.length===3 && [0,1,2].every(k=>Number.isFinite(raw[k]) &&
      (plus && k===2?mm(plan.depth-raw[k]):raw[k])===actual[k]);
  }
  for (const f of plan.fittings??[]) {
    const fit=sites.get(f.id);
    check(fit && !fit.donor && !plan.corner,problem+f.id);
    sites.delete(f.id);
    required.delete(f.id);
    const {position,bores,rotate180Y,...spec}=f;
    const {position:at,bores:holes,rotate180Y:rotated,...mounted}=fit;
    check(JSON.stringify(spec)===JSON.stringify(mounted) &&
      rotated===(plus && f.kind==='runner'?!rotate180Y:rotate180Y),problem+f.id+' fitting');
    check(point(at,position),problem+f.id+' position ['+at+'] vs ['+position+']');
    check(Array.isArray(bores) && bores.length===holes.length,problem+f.id+' bores');
    for (const [i,hole] of holes.entries()) {
      const {at:entry,axis,...drill}=bores[i],{at:tip,axis:direction,...actual}=hole;
      check(point(tip,entry) && Array.isArray(axis) && axis.length===3 &&
        direction.every((n,k)=>axis[k]===(plus && k===2?-n:n)) &&
        JSON.stringify(drill)===JSON.stringify(actual),problem+f.id+' bore '+i+' ['+tip+'] vs ['+entry+']');
    }
  }
  check(!required.size,problem+'site missing '+required.values().next().value);
  // Recipe validation has already replayed the bindings and donor sites.
  // Match ordinary seam groups against the plan before allowing any remainder.
  const joints=(plan.joinery??[]).filter(g=>!g.donor);
  if (joints.length) for (const site of compileCarcassJoinery(recipe.assemblies,joints,{frontFacing:recipe.frontFacing})) {
    check(JSON.stringify(sites.get(site.id))===JSON.stringify(site),'different planned geometry: joint '+site.id);
    sites.delete(site.id);
  }
  for (const f of sites.values())
    check(f.donor || plan.hardwareBindings?.some(b=>bindingOwns(b,f,recipe.assemblies)),
      'different planned geometry: unplanned fitting '+f.id);
}

// Compare finished envelopes in the transfer's wing frame. The layout is
// before shelf trimming and before reflecting depth for a +Z front. Edge tape
// is inside the envelope. Only the core datum moves for a back veneer.
function requirePlannedGeometry(plan,recipe) {
  const {corner}=plan,plus=recipe.frontFacing==='+Z';
  const problem='different planned geometry: ';
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const grid=n=>Number.isFinite(n) && Math.abs(n)<=100000 && Math.abs(n*1000-Math.round(n*1000))<=1e-6;
  const equal=(actual,expected)=>grid(actual) && grid(expected) && mm(actual)===mm(expected);
  function vector(id,field,actual,expected) {
    check(Array.isArray(actual) && actual.length===3 && Array.isArray(expected) && expected.length===3 &&
      [0,1,2].every(k=>equal(actual[k],expected[k])),problem+id+' '+field+' ['+actual+'] vs ['+expected+']');
  }
  check(same(plan.shelfDetails,recipe.shelfDetails),problem+'shelfDetails');
  check(same(corner,recipe.corner) && ['+Z','-Z'].includes(recipe.frontFacing) &&
    (!(corner || plan.roomEnvelope && plan.frontFacing) || plan.frontFacing===recipe.frontFacing),
    problem+'project frame');
  for (const key of ['width','height','depth'])
    check(equal(recipe.projectBoundsMm?.[key],plan[key]),problem+'project '+key);
  const boxes=plan.boxes===undefined?null:new Map();
  if (boxes) for (const box of plan.boxes) if (box.role==='panel') {
    check(!boxes.has(box.id),problem+box.id+' duplicate panel box');
    boxes.set(box.id,box);
  }
  for (const [i,entry] of plan.transfer.entries()) {
    const asm=recipe.assemblies[i],{id,layout,wing}=entry;
    const frame=corner && cornerFrame(corner,wing,recipe.frontFacing);
    check(asm.wing===wing && asm.quarterTurn===(frame?.turn||undefined) && asm.frontFacing===frame?.facing,
      problem+id+' wing');
    const local=frame?linearAssembly(asm,frame.shift):asm;
    const depth=corner?corner[wing].depthMm:plan.depth;
    const block=layout.blockOriginMm;
    const spec=entry.spec;
    const installed=frame || entry.alignFrontWith || spec.niche || spec.countertop || spec.fillers ||
      spec.top || spec.applianceStack || [spec,...(spec.sections??[])].some(section=>
        section.doors || section.drawers?.some(d=>d.front?.mode==='overlay'));
    let boxDepth=installed?depth:undefined;
    check(Array.isArray(block) && block.length===3 && [0,1,2].every(k=>grid(block[k])),problem+id+' blockOriginMm');
    const z=plus?depth-block[2]-entry.spec.depthMm:block[2];
    vector(id,'blockOriginMm',local.blockOriginMm,[block[0],block[1],z]);
    const panels=new Map(local.panels.map(p=>[p.panelId,p]));
    const preview=entry.panels && new Map(entry.panels.map(p=>[p.id,p]));
    for (const row of layout.placements) {
      const p=panels.get(row.panelId),key=id+'/'+row.panelId;
      const gap=p.appliedSideGapMm;
      check(p.identity===key && same(row.sharedAssemblyIds,p.sharedAssemblyIds),problem+key+' owner');
      check(grid(gap) && gap>=0 && (!gap || p.shelfRole==='removable' && role(p)==='shelf'),
        problem+key+' side gap');
      for (const axis of ['localX','localY','localZ']) vector(key,axis,p[axis],row[axis]);
      const lo=row.worldMinMm,hi=row.worldMaxMm,size=row.faceSizeMm;
      for (const v of [lo,hi,size]) check(Array.isArray(v) && v.length===3 &&
        [0,1,2].every(k=>grid(v[k])),problem+key+' non-grid placement');
      const min=[lo[0]+gap,lo[1],plus?depth-hi[2]:lo[2]];
      const max=[hi[0]-gap,hi[1],plus?depth-lo[2]:hi[2]];
      vector(key,'worldMinMm',p.worldMinMm,min);
      vector(key,'worldMaxMm',p.worldMaxMm,max);
      vector(key,'faceSizeMm',p.faceSizeMm,[size[0]-2*gap,size[1],size[2]]);
      check(grid(row.frontPlaneZ) && equal(p.frontPlaneZ,plus?depth-row.frontPlaneZ:row.frontPlaneZ),
        problem+key+' frontPlaneZ '+p.frontPlaneZ+' vs '+row.frontPlaneZ);
      if (preview) {
        const box=preview.get(row.panelId);
        vector(key,'minMm',box.minMm,lo.map((n,k)=>n-block[k]));
        vector(key,'maxMm',box.maxMm,hi.map((n,k)=>n-block[k]));
      }
      if (boxes) {
        const box=boxes.get(key);
        check(boxes.delete(key),problem+key+' missing panel box');
        const xyz=v=>[v.x,v.y,v.z];
        const span=rotateVector(hi.map((n,k)=>n-lo[k]),frame?.turn);
        vector(key,'box size',xyz(box.sizeMm),span.map(Math.abs));
        // Straight previews face +Z even on a -Z build. A plain run can
        // show the uninstalled front at the project edge. The entire module
        // must use one datum. Corner previews are already in world space.
        if (boxDepth===undefined) {
          boxDepth=box.originMm.z+hi[2];
          check(equal(boxDepth,depth) || equal(boxDepth,depth+block[2]),problem+key+' box depth');
        }
        const base=frame && !plus?lo:[lo[0],lo[1],boxDepth-hi[2]];
        const point=rotateVector(base,frame?.turn);
        vector(key,'box origin',xyz(box.originMm),point.map((n,k)=>n+Math.min(0,span[k])+(frame?.shift[k]??0)));
      }
      // A negative local axis starts at the high end of its world interval.
      const origin=(low,high,base)=>base.map((n,k)=>
        (p.localX[k]+p.localY[k]+p.localZ[k]<0?high:low)[k]-n);
      vector(key,'ownerOriginMm',row.ownerOriginMm,origin(lo,hi,block));
      vector(key,'panelOriginMm',p.panelOriginMm,origin(min,max,local.blockOriginMm)
        .map((n,k)=>n+p.coreOffsetZMm*p.localZ[k]));
    }
  }
  check(!boxes?.size,problem+'extra panel box');
}

export function requireCarcassContacts(recipe,plan) {
  const {orderScope,carcass}=recipe;
  check(carcass && carcass.orderScope===orderScope && (arguments.length===1 || plan &&
    (plan.orderScope??'full-order')===orderScope &&
    JSON.stringify(plan.craft?.profile.shelfPolicy?.beam?.fixedShelfIds)===
      JSON.stringify(recipe.craft?.engineering.shelfBeam?.fixedShelfIds) &&
    ['shelfRoles','assemblyAccess'].every(k=>JSON.stringify(plan[k])===JSON.stringify(recipe[k]))),
    'missing contact evidence or different plan scope');
  if (arguments.length>1) {
    check(JSON.stringify(plan.workshopHardware)===JSON.stringify(recipe.workshopHardware),
      'different planned workshop hardware');
    check(samePanelInventory(plan,recipe),'different planned panel inventory');
    requirePlannedGeometry(plan,recipe);
    check(JSON.stringify(plan.hardwareBindings??[])===JSON.stringify(recipe.hardwareBindings??[]),
      'different planned hardware bindings');
    check(JSON.stringify((plan.joinery??[]).filter(g=>g.donor))===JSON.stringify(recipe.donorJoinery??[]),
      'different planned donor groups');
    requireFittingGeometry(plan,recipe);
  }
  for (const f of recipe.fittings??[]) if (f.donor)
    check(carcass.contacts.some(c=>!c.blockers.length && c.siteIds.includes(f.id)),
      'unresolved donor contact '+f.id);
  if (orderScope==='full-order' && carcass.unresolved.length)
    throw Error('Unresolved required carcass contacts: '+carcass.unresolved.join(', '));
}
