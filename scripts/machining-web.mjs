// Distances between closed solids in finished world coordinates. A blind
// tip is conservatively enclosed by a full-diameter axial extension.
const triple=v=>Array.isArray(v) && v.length===3 && [0,1,2].every(k=>Number.isFinite(v[k]));
const mm=v=>Math.round(v*1e9)/1e9;
const gap=(lo,hi,x)=>Math.max(0,lo-x,x-hi);
const rangeGap=(a,b,k)=>Math.max(0,a.lo[k]-b.hi[k],b.lo[k]-a.hi[k]);

// Two perpendicular finite barrels. Remove the axial intervals first.
// The remaining distance is from (x,y,z) to the sum of an XZ and a YZ
// disc. At the nearest pair each disc contributes height h, leaving a
// common residual z separation s. For a disc of radius r its horizontal
// contribution u solves x=u+s*u/h, h²+u²=r². Both heights increase in s.
function crossed(x,y,z,rx,ry) {
  const height=(r,u)=>Math.sqrt(Math.max(0,(r-u)*(r+u)));
  if (z<=height(rx,x)+height(ry,y))
    return Math.hypot(Math.max(0,x-rx),Math.max(0,y-ry));
  if (x===0 && y===0) return z-rx-ry;
  function horizontal(d,r,s) {
    let lo=0,hi=Math.min(d,r);
    for (let i=0;i<55;i++) {
      const u=(lo+hi)/2;
      if ((d-u)*height(r,u)>s*u) lo=u;
      else hi=u;
    }
    return (lo+hi)/2;
  }
  let lo=0,hi=z;
  for (let i=0;i<55;i++) {
    const s=(lo+hi)/2;
    if (s+height(rx,horizontal(x,rx,s))+height(ry,horizontal(y,ry,s))<z) lo=s;
    else hi=s;
  }
  return Math.hypot(x-horizontal(x,rx,hi),y-horizontal(y,ry,hi),hi);
}

function clearance(a,b) {
  if (a.box && b.box) return Math.hypot(...a.lo.map((_,k)=>rangeGap(a,b,k)));
  if (a.box) return clearance(b,a);
  const i=a.k,j=b.k;
  if (b.box || i===j) {
    const radial=Math.hypot(...a.at.map((x,k)=>k===i?0:
      b.box?gap(b.lo[k],b.hi[k],x):x-b.at[k]));
    return Math.hypot(rangeGap(a,b,i),Math.max(0,radial-a.r-(b.box?0:b.r)));
  }
  const k=3-i-j;
  return crossed(gap(a.lo[i],a.hi[i],b.at[i]),gap(b.lo[j],b.hi[j],a.at[j]),
    Math.abs(a.at[k]-b.at[k]),b.r,a.r);
}

function barrel(site,index,b,tip) {
  const {at,axis,d,t}=b;
  if (!triple(at) || !triple(axis) || !axis.every(v=>[-1,0,1].includes(v)) ||
      Math.hypot(...axis)!==1 || ![d,t].every(v=>Number.isFinite(v)&&v>0))
    throw Error('Invalid machining bore');
  const k=axis.findIndex(Boolean),r=d/2,through=(b.calculatedDrillMode??b.drillMode)===1;
  const end=at[k]+axis[k]*(t+(through?0:tip));
  return {site,index,at,k,r,axis,t,through,
    lo:at.map((v,i)=>i===k?Math.min(v,end):v-r),
    hi:at.map((v,i)=>i===k?Math.max(v,end):v+r)};
}

// Only the two designed intersecting cuts of one physical connector
// communicate. The mating panel, other mounts and parallel holes do not.
function communicating(a,b) {
  if (a.box || b.box || a.site!==b.site || a.site.kind!=='connector' || a.k===b.k ||
      a.site.bores.length!==3) return false;
  if (a.index>b.index) return communicating(b,a);
  const [u,v]=[a.site.bores[a.index],b.site.bores[b.index]];
  if (['MINIFIX','RASTEX'].includes(a.site.article) && a.index===1 && b.index===2) {
    const travel=(u.at[b.k]-v.at[b.k])*v.axis[b.k];
    return travel>0 && travel<v.t && u.d<v.d &&
      u.at.every((x,k)=>mm(x+u.t*u.axis[k])===mm(v.at[k]+travel*v.axis[k]));
  }
  return a.index===0 && b.index===1 && u.d===10 && v.d===10 && u.t===40 && v.t===8 &&
    a.site.requiredMemberPatterns?.some(p=>(p.pattern??p)==='TARGETJ10/P16/M6') &&
    u.at.every((x,k)=>mm(x+20*u.axis[k])===mm(v.at[k]+8*v.axis[k]));
}

// Recheck the open rim against finished stock, including matched readback.
// Use the pin direction in world space so a quarter turn exchanges X and Z.
function checkSmoothRim(cut,shelf,parts,observedBores,issues) {
  const {site,at,r}=cut,[pin,cup]=site.bores;
  const carrier=parts.get(pin.panelId).p;
  const k=pin.axis.findIndex(Boolean),s=-pin.axis[k],depth=2-k;
  const inner=(s>0?carrier.worldMaxMm:carrier.worldMinMm)[k];
  const edge=(s>0?shelf.worldMinMm:shelf.worldMaxMm)[k];
  const sideGapMm=mm(s*(edge-inner)),edgeOpenMm=mm(r-s*(at[k]-edge));
  const entry=observedBores?observedBores.get(pin):pin;
  // Native transforms introduce sub-micron noise even at a half-millimetre datum.
  const near=(a,b)=>Math.abs(a-b)<=1e-7;
  if (!(cup.edgeOpen===true && k!==1 && cut.axis[1]===1 && !cut.through &&
      near(r,7.5) && near(cut.t,12) && near(at[1],shelf.worldMinMm[1]) &&
      near(entry.d,5) && near(entry.t,13) && near(entry.at[k],inner) &&
      near(entry.at[1],at[1]+7) && near(entry.at[depth],at[depth]) &&
      sideGapMm>=0 && sideGapMm<=1 && near(edgeOpenMm,1+sideGapMm) &&
      cut.lo[depth]>=shelf.worldMinMm[depth]-1e-7 && cut.hi[depth]<=shelf.worldMaxMm[depth]+1e-7 &&
      (s>0?cut.hi[k]<=shelf.worldMaxMm[k]+1e-7:cut.lo[k]>=shelf.worldMinMm[k]-1e-7)))
    issues.push({code:'FLIPPER_POCKET_MISMATCH',id:shelf.identity,sites:[site.id],indices:[cut.index],
      atMm:at,sideGapMm,edgeOpenMm});
}

export function auditPanelMachining(recipe,sites=[],{tipMm=recipe.craft?.engineering?.tipMm??recipe.tipMm,
  minWebMm=recipe.minWebMm??4,observedBores}={}) {
  if (!Number.isFinite(minWebMm) || minWebMm<=0 ||
      (tipMm!==undefined && (!Number.isFinite(tipMm)||tipMm<0))) throw Error('Invalid machining limits');
  const parts=new Map(),issues=[],unverified=[];
  let boreCount=0,grooveCount=0,pairs=0,connections=0;
  for (const p of recipe.assemblies.flatMap(a=>a.panels)) {
    const cuts=[];
    for (const [i,g] of (p.grooves??[]).entries()) {
      const {worldMinMm:lo,worldMaxMm:hi}=g;
      if (!triple(lo) || !triple(hi) || !lo.every((v,k)=>v<hi[k])) throw Error('Invalid machining groove');
      cuts.push({box:true,site:{id:g.opId??'groove-'+i},index:i,lo,hi});
      grooveCount++;
    }
    parts.set(p.identity,{p,cuts});
  }
  for (const site of [...(recipe.fittings??[]),...sites]) for (const [index,b] of site.bores.entries()) {
    const part=parts.get(b.panelId);
    if (!part) throw Error('Unknown machining panel');
    let hole=b;
    if (observedBores) {
      // Re-evaluate the measured holes after one-to-one matching. Enclose
      // any in-tolerance axis tilt instead of silently snapping the tip.
      const actual=observedBores.get(b);
      if (!actual) throw Error('Missing machining observation');
      const tilt=Math.hypot(...actual.axis.map((v,k)=>v-b.axis[k]));
      const pad=(actual.t+(tipMm??0)+actual.d/2)*tilt;
      hole={...b,at:actual.at,t:actual.t+pad,d:actual.d+2*pad};
    }
    const cut=barrel(site,index,hole,tipMm??0);
    part.cuts.push(cut);
    const {p}=part,k=cut.k;
    if (index===1 && site.kind==='shelfSupport' && (site.article==='2574 50' || site.diagnosticStud==='2574 50'))
      checkSmoothRim(cut,p,parts,observedBores,issues);
    if (!cut.through && p.worldMinMm && p.worldMaxMm) {
      const webMm=mm(cut.axis[k]>0?p.worldMaxMm[k]-cut.hi[k]:cut.lo[k]-p.worldMinMm[k]);
      if (webMm<=0) issues.push({code:'MACHINING_BREAKTHROUGH',id:p.identity,sites:[site.id],
        indices:[index],atMm:cut.at,webMm});
    }
    boreCount++;
  }
  for (const [id,{cuts}] of parts) {
    if (tipMm===undefined && cuts.some(c=>!c.box && !c.through))
      unverified.push({id,code:'MACHINING_TIP_UNVERIFIED'});
    if (cuts.length<2) continue;
    pairs+=cuts.length*(cuts.length-1)/2;
    // Sorted AABBs prove separation for distant rows. Never infer a
    // collision from overlapping boxes alone.
    cuts.sort((a,b)=>a.lo[1]-b.lo[1]);
    for (let i=0;i<cuts.length;i++) {
      const a=cuts[i];
      for (let j=i+1;j<cuts.length;j++) {
        const b=cuts[j];
        if (b.lo[1]-a.hi[1]>Math.max(4,minWebMm)) break;
        const limit=a.box || b.box?Math.max(4,minWebMm):minWebMm;
        if (rangeGap(a,b,0)>limit || rangeGap(a,b,2)>limit) continue;
        if (communicating(a,b)) { connections++; continue; }
        const webMm=mm(clearance(a,b));
        if (webMm>=limit) continue;
        const atMm=a.lo.map((x,k)=>mm((Math.max(x,b.lo[k])+Math.min(a.hi[k],b.hi[k]))/2));
        const relation=a.box||b.box?'groove':a.k!==b.k?'crossed':
          a.axis[a.k]===b.axis[b.k]?'parallel':'opposed';
        issues.push({code:webMm===0?'MACHINING_INTERSECTION':'MACHINING_WEB_BELOW_MIN',
          id,sites:[a.site.id,b.site.id],indices:[a.index,b.index],relation,atMm,webMm,minWebMm:limit});
      }
    }
  }
  return {boreCount,grooveCount,pairs,connections,minWebMm,tipMm:tipMm??null,issues,unverified};
}
