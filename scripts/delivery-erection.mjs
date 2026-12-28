import {installedPanelBounds} from './room-envelope.mjs';

// Delivery is a constructive test of one declared route. Every dimension is
// a clear minimum. Reserve is the total loss per axis, including protection.
function check(ok, reason) {
  if (!ok) throw Error('deliveryAndErection: '+reason);
}

function um(n, field, min=0.001) {
  check(Number.isFinite(n) && n>=min && n<=100000 && Math.round(n*1000)/1000===n,field);
  return Math.round(n*1000);
}

function fields(row, keys, name) {
  check(row && typeof row==='object' && !Array.isArray(row) &&
    Object.keys(row).every(k=>keys.includes(k)),name);
}

export function validateDelivery(survey) {
  fields(survey,['minCeilingMm','clearanceMm','doors','turns','elevator'],'survey');
  um(survey.minCeilingMm,'minCeilingMm');
  um(survey.clearanceMm,'clearanceMm',0);
  const opening=['widthMm','heightMm'];
  function gate(row, keys, name, extra=[]) {
    fields(row,[...keys,...extra],name);
    for (const k of keys) um(row[k],name+'.'+k);
  }
  check(Array.isArray(survey.doors) && survey.doors.length>0 && survey.doors.length<=64,'doors');
  for (const [i,d] of survey.doors.entries()) gate(d,opening,'doors.'+i);
  const space=[...opening,'depthMm'];
  if (survey.turns!==undefined) {
    check(Array.isArray(survey.turns) && survey.turns.length<=64,'turns');
    for (const [i,t] of survey.turns.entries())
      gate(t,[...space,'entryWidthMm','exitWidthMm'],'turns.'+i);
  }
  if (survey.elevator!==undefined) {
    gate(survey.elevator,space,'elevator',['door']);
    gate(survey.elevator.door,opening,'elevator.door');
  }
  return survey;
}

// max(a cos θ + b sin θ), 0 ≤ θ ≤ π/2. Compare integer squares before
// taking the square root for display. A negative free span never fits.
function diagonalFits(a,b,limit) {
  const squared=a*a+b*b;
  check(Number.isSafeInteger(squared),'diagonal exceeds exact range');
  return limit>=0 && squared<=limit*limit;
}

function routeGates({doors,turns,elevator},reserve) {
  const gates=[];
  function straight(id,row,inside=false) {
    const width=um(row.widthMm)-reserve, height=um(row.heightMm)-reserve;
    const depth=inside ? um(row.depthMm)-reserve : Infinity;
    gates.push({id,fits:([w,h,d])=>w<=width && h<=height && d<=depth});
  }
  doors.forEach((d,i)=>straight('door-'+(i+1),d));
  if (elevator) {
    straight('elevator-door',elevator.door);
    straight('elevator',elevator,true);
  }
  for (const [i,t] of (turns??[]).entries()) {
    // Straight in to the centre, rotate about Y, straight out. Both full
    // horizontal projections attain the diagonal during a quarter turn.
    const lane=Math.min(um(t.entryWidthMm),um(t.exitWidthMm))-reserve;
    const span=Math.min(um(t.widthMm),um(t.depthMm))-reserve;
    const height=um(t.heightMm)-reserve;
    gates.push({id:'turn-'+(i+1),fits:([w,h,d])=>w<=lane && h<=height && diagonalFits(w,d,span)});
  }
  return gates;
}

const mm=n=>n/1000;
function passage([x,y,z],gates) {
  // Cross-track, vertical, along-track. Yaw follows the corridor without
  // assuming an unmeasured space to roll or tilt between any two gates.
  const choices=[[x,y,z],[z,y,x],[x,z,y],[z,x,y],[y,z,x],[y,x,z]];
  const orientation=choices.find(dims=>gates.every(g=>g.fits(dims)));
  const blockers=orientation ? [] : gates.filter(g=>!choices.some(g.fits)).map(g=>g.id);
  if (!orientation && !blockers.length) blockers.push('orientation');
  return {ok:!!orientation,orientation:orientation ? orientation.map(mm) : null,blockers};
}

const separate=['countertop','filler','corner-filler','corner-plinth','corner-support'];
const split='split-or-replan-required', standing='assemble-upright-required', lift='lift-ok';

export function evaluateDelivery(survey,recipe,siteCeilingYMm,handleProjectionMm) {
  validateDelivery(survey);
  const reserve=um(survey.clearanceMm,'clearanceMm',0), gates=routeGates(survey,reserve);
  let clear=um(survey.minCeilingMm);
  const motion=recipe.liftMotion??recipe.kitchenMotion??recipe.roomMotion??recipe.hingeMotion;
  const projection=Math.max(um(handleProjectionMm??0,'handleProjectionMm',0),
    um(motion?.handleProjectionMm??0,'motion.handleProjectionMm',0));
  const room=recipe.roomEnvelope;
  const floor=room===undefined ? 0 : um(room?.floorYMm,'floorYMm',-100000);
  // minCeilingMm is already clear height. All Y coordinates are elevations
  // on the common datum, including a floor entirely below zero.
  const elevations=[];
  if (room!==undefined) elevations.push(um(room.ceilingYMm,'ceilingYMm'));
  if (siteCeilingYMm!==undefined) elevations.push(um(siteCeilingYMm,'siteCeilingYMm'));
  if (motion?.ceilingYMm!==undefined) elevations.push(um(motion.ceilingYMm,'motion.ceilingYMm'));
  const ceiling=elevations.length ? Math.min(...elevations) : undefined;
  if (ceiling!==undefined) clear=Math.min(clear,ceiling-floor);
  const headroom=clear-reserve;
  const parts=[], modules=[], issues=[], warnings=[], blocked=new Set();
  check(Array.isArray(recipe.assemblies) && recipe.assemblies.length,'assemblies');
  for (const {id,spec,panels,quarterTurn,wing,frontFacing} of recipe.assemblies) {
    const axes=quarterTurn ? [2,1,0] : [0,1,2];
    const outward=(frontFacing??recipe.frontFacing??'-Z')[0]==='+';
    const pull=Math.max(projection,um(recipe.corner?.handleMm[wing]??0,'corner.handleMm',0));
    const low=[Infinity,Infinity,Infinity], high=[-Infinity,-Infinity,-Infinity];
    check(panels.length,'empty module '+id);
    for (const p of panels) {
      check(p.curve?.kind!=='bend','bent panel needs measured transport bounds '+p.identity);
      const attached=!separate.includes(p.role) && !p.sharedAssemblyIds;
      const face=p.role==='door' || p.role==='drawer-facade';
      const {minMm,maxMm}=installedPanelBounds({spec,frontFacing},p,recipe.frontFacing);
      const size=axes.map((axis,i)=>{
        const a=um(minMm[axis],p.identity,-100000), b=um(maxMm[axis],p.identity,-100000);
        check(a<b,'panel extent '+p.identity);
        if (attached) {
          // Installed pulls follow the same signed outward normal as motion.
          // Loose panels travel before fitting their pulls.
          const extra=face && i===2 ? pull : 0;
          low[i]=Math.min(low[i],a-(outward?0:extra));
          high[i]=Math.max(high[i],b+(outward?extra:0));
        }
        return b-a;
      });
      const route=passage(size,gates);
      parts.push({id:p.identity,sizeMm:size.map(mm),route});
      if (!route.ok) {
        issues.push({code:'DELIVERY_PART_BLOCKED',id:p.identity});
        blocked.add(id);
        for (const owner of p.sharedAssemblyIds??[]) blocked.add(owner);
      }
    }
    // Transport the unloaded mechanism in its raised position. For knockdown,
    // check each rigid part independently. A cable route, clothing volume
    // and the approach for driver service are not rigid carried components.
    const equipment=(recipe.wardrobeRails??[]).filter(r=>r.assemblyId===id)
      .flatMap(r=>r.parts.filter(p=>p.kind!=='clothing'));
    for (const item of recipe.ledObstacles??[]) if (item.assemblyId===id &&
      ['led','driver'].includes(item.id.slice(id.length+1).split('/')[0])) equipment.push(item);
    for (const item of equipment) {
      const size=axes.map((axis,i)=>{
        // Outward rounding also covers half-micron bracket centre lines.
        const a=Math.floor(item.minMm[axis]*1000),b=Math.ceil(item.maxMm[axis]*1000);
        check(Number.isSafeInteger(a) && Number.isSafeInteger(b) && a<b,'equipment extent '+item.id);
        low[i]=Math.min(low[i],a);
        high[i]=Math.max(high[i],b);
        return b-a;
      });
      const route=passage(size,gates);
      parts.push({id:item.id,sizeMm:size.map(mm),route});
      if (!route.ok) {
        issues.push({code:'DELIVERY_PART_BLOCKED',id:item.id});
        blocked.add(id);
      }
    }
    if (spec.dishwasher) continue; // The only physical panel is its applied front.
    // Preserve nominal height through missing/shared toes. Include finished
    // door and rear projections in the union of the carried module panels.
    const size=[spec.widthMm,spec.heightMm,spec.depthMm].map((n,i)=>
      Math.max(um(n,id),high[i]-low[i]));
    const [w,h,d]=size, route=passage(size,gates);
    const depthLiftOk=diagonalFits(h,d,headroom), widthLiftOk=diagonalFits(h,w,headroom);
    if (h>headroom) issues.push({code:'ERECTION_HEIGHT_EXCEEDED',id});
    modules.push({id,sizeMm:size.map(mm),route,
      depthDiagonalMm:Math.sqrt((h*h+d*d)/1e6),widthDiagonalMm:Math.sqrt((h*h+w*w)/1e6),
      depthLiftOk,widthLiftOk,verdict:h>headroom ? split : depthLiftOk || widthLiftOk ? lift : standing});
  }
  // Spanning worktops or plinths can be owned by a later assembly.
  for (const m of modules) {
    if (blocked.has(m.id)) m.verdict=split;
    if (m.verdict===split) continue;
    if (!m.route.ok) warnings.push({code:'DELIVERY_KNOCKDOWN_REQUIRED',id:m.id});
    if (m.verdict===standing) warnings.push({code:'ASSEMBLE_UPRIGHT_REQUIRED',id:m.id});
  }
  const ok=!issues.length;
  const verdict=!ok ? split : modules.some(m=>m.verdict===standing) ? standing : lift;
  return {survey,...(siteCeilingYMm===undefined ? {} : {siteCeilingYMm}),
    ...(ceiling===undefined ? {} : {ceilingYMm:mm(ceiling)}),
    ...(projection ? {handleProjectionMm:mm(projection)} : {}),ok,verdict,
    clearHeightMm:mm(clear),clearanceMm:survey.clearanceMm,parts,modules,issues,warnings};
}

export function verifyDelivery(recipe,same) {
  const report=recipe.deliveryAndErection;
  if (report===undefined) return;
  check(report && same(report,evaluateDelivery(report.survey,recipe,report.siteCeilingYMm,report.handleProjectionMm)),
    'route or erection evidence mismatch');
}
