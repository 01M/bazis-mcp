// Private API 9 reference evidence. A match is limited to the specified fields.
import {measureBend} from './curved-panel.mjs';
const check = (v, message) => { if (!v) throw Error(message); };
const near = (a,b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b)<0.001;
const vector = (a,n=3) => Array.isArray(a) && a.length===n && a.every(Number.isFinite);
const same = (a,b) => vector(a) && vector(b) && a.every((v,i)=>near(v,b[i]));
const sub = (a,b) => a.map((v,i)=>v-b[i]);
const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
const text = s => typeof s==='string' && s.trim().length>0;
function frame(p) {
  check(p?.length===4 && p.every(v=>vector(v)), 'Invalid reference pose');
  const axes=p.slice(1).map(v=>sub(v,p[0]));
  const [[a,b,c],[d,e,f],z]=axes;
  check(axes.every((u,i)=>axes.every((v,j)=>near(dot(u,v),Number(i===j)))) &&
    same([b*f-c*e,c*d-a*f,a*e-b*d],z),'Invalid reference axes');
  return (v,point)=>p[0].map((x,i)=>(point?x:0)+axes.reduce((s,u,j)=>s+u[i]*v[j],0));
}

// Explicit bindings for an axis-aligned +Z product. Do not infer joint membership
// from proximity or from the presence of a fitting elsewhere in the order.
function reviewMechanisms(rows,bindings,issues){
  const part=(uid,kind,code)=>{
    const x=rows.get(uid);
    check(x?.kind===kind && (!code || x.name.split('\r').at(-1).split(/\s/)[0]===code),
      'Incorrect mechanism binding');
    return x;
  };
  const panel=uid=>{
    const p=part(uid,'panel');
    check(!p.bent,'Flat panels required for hardware envelope review');
    return p.bounds;
  };
  check(Array.isArray(bindings),'Expected mechanism bindings');
  for(const spec of bindings){
    if(spec.type==='magnetic-tip-on'){
      part(spec.ejector,'fastener','956A1002');
      const hinge=part(spec.hinge,'fastener');
      const front=panel(spec.front),body=panel(spec.body);
      check(spec.front!==spec.body && [0,1].every(i=>Math.min(front.max[i],body.max[i])>
        Math.max(front.min[i],body.min[i])),'Front and body do not overlap');
      const gap=front.min[2]-body.max[2];
      if(gap<1.5-1e-6) issues.push({code:'TIP_ON_GAP',uid:spec.front,gap});
      const article=hinge.name.split('\r').at(-1).split(/\s/)[0];
      issues.push({code:article==='71B3550'?'SPRUNG_HINGE_WITH_MAGNET':'VERIFY_UNSPRUNG_HINGE',uid:spec.hinge});
    }else if(spec.type==='movento-400'){
      part(spec.runner,'purchasedAssembly','760H4000B');
      const ids=[spec.leftWall,spec.leftSide,spec.rightSide,spec.rightWall];
      check(new Set(ids).size===4,'Duplicate MOVENTO panels');
      const [a,b,c,d]=ids.map(panel);
      check(a.max[0]<=b.min[0] && b.max[0]<c.min[0] && c.max[0]<=d.min[0],
        'Incorrect MOVENTO side order');
      for(const uid of [spec.leftSide,spec.rightSide]){
        const side=panel(uid),size=sub(side.max,side.min);
        check(near(size[0],rows.get(uid).localSize[2]),'Expected vertical drawer side');
        if(size[0]>16+1e-6) issues.push({code:'MOVENTO_FINISHED_SIDE',uid,mm:size[0]});
        if(!near(size[2],390)) issues.push({code:'MOVENTO_LENGTH',uid,mm:size[2]});
      }
      const expected=d.min[0]-a.max[0]-42,actual=c.min[0]-b.max[0];
      if(actual>expected+1e-6 || actual<expected-1.5-1e-6)
        issues.push({code:'MOVENTO_WIDTH',uid:spec.runner,expected,actual});
    }else throw Error('Unsupported mechanism binding');
  }
}

export function inspectReference(r,bindings=[]) {
  check(r?.purpose==='read-only-order-reference' && r.schemaVersion===1 && r.apiVersion===9 &&
    r.units==='mm' && r.sourceUnchanged===true && r.readIssues?.length===0 &&
    r.summary?.readIssues===0 && Array.isArray(r.rows) && Array.isArray(r.calculatedDrilling),
    'Incomplete reference');
  const rows=new Map(r.rows.map(x=>[x.uid,x]));
  check(rows.size===r.rows.length && r.rows.every(x=>text(x.uid)),'Duplicate or empty object UID');
  const bodies=r.rows.filter(x=>x.kind==='panel');
  const drilling=new Map(r.calculatedDrilling.map(x=>[x.panelUid,x.holes]));
  check(bodies.length>0 && bodies.length===drilling.size && drilling.size===r.calculatedDrilling.length,
    'Missing or duplicate drilling body');
  const issues=[], panels=[];
  const carriers=new Map();
  for(const row of r.rows.filter(x=>x.kind==='fastener')){
    check(Array.isArray(row.holeDefinitions),'Missing fastener definitions');
    carriers.set(row.uid,{name:row.name,holes:[]});
  }
  for(const p of bodies){
    const holes=drilling.get(p.uid);
    check(Array.isArray(holes) && text(p.material) && Number.isFinite(p.thickness) && p.thickness>0 &&
      vector(p.bounds?.min) && vector(p.bounds.max) && p.bounds.min.every((v,i)=>v<p.bounds.max[i]) &&
      typeof p.bent==='boolean' && vector(p.localSize) && p.localSize.every(x=>x>0) &&
      Array.isArray(p.contour) && p.contour.length>0 &&
      Array.isArray(p.bands) && p.bands.length===p.bandCount &&
      Array.isArray(p.cuts) && p.cuts.length===p.cutCount &&
      Array.isArray(p.plastics) && p.plastics.length===p.plasticCount,'Incomplete panel evidence');
    let bendMetrics;
    if(p.bent){
      if(p.bend) {
        bendMetrics=measureBend(p.bend);
        // The flat contour can include arcs or holes. Only compare the span
        // when all extrema are known to be endpoints of straight segments.
        if(p.contour.every(x=>x.type==='line')){
          let min=Infinity,max=-Infinity;
          for(const edge of p.contour)for(const point of [edge.start,edge.end]){
            check(vector(point,2),'Invalid developed contour point');
            min=Math.min(min,point[0]);max=Math.max(max,point[0]);
          }
          bendMetrics.contourSpanMm=max-min;
          if(!near(max-min,bendMetrics.lengthMm))issues.push({code:'BEND_SPAN_MISMATCH',uid:p.uid});
        }
      }
      else issues.push({code:'BEND_TRAJECTORY_REQUIRED',uid:p.uid});
    }
    let finished=p.thickness;
    for(const layer of p.plastics){
      check([0,1].includes(layer.Side) && text(layer.Material) && Number.isFinite(layer.Thickness) &&
        layer.Thickness>0,'Invalid face layer');
      finished+=layer.Thickness;
    }
    if(!p.bent && !near(finished,p.localSize[2])) issues.push({code:'LAYER_STACK_MISMATCH',uid:p.uid});
    for(const band of p.bands){
      check(text(band.Material) && Number.isFinite(band.Thickness) && band.Thickness>=0 &&
        Number.isFinite(band.Width),'Invalid band');
      if(band.Thickness===0 || band.Width<=0) issues.push({code:'VERIFY_EDGE_PROCESS',uid:p.uid,edge:band.ElemIndex});
    }
    const transform=frame(p.worldPose);
    const bores=holes.map(h=>{
      const carrier=rows.get(h.fastenerUid);
      check(carrier?.kind==='fastener' && text(carrier.name) && vector(h.localEntry) && vector(h.localDirection) &&
        near(Math.hypot(...h.localDirection),1) && same(transform(h.localEntry,true),h.position) &&
        same(transform(h.localDirection,false),h.direction) && Number.isFinite(h.diameterMm) &&
        h.diameterMm>0 && Number.isFinite(h.depthMm) && h.depthMm>0 && Number.isInteger(h.drillMode),
        'Invalid bore, carrier or local/world transform');
      carriers.get(carrier.uid).holes.push({panel:p.uid,...h});
      return {...h,hardware:carrier.name};
    });
    panels.push({uid:p.uid,name:p.name,bounds:p.bounds,material:p.material,coreMm:p.thickness,
      ...(bendMetrics?{bendMetrics}:{}),
      layerSumMm:finished,bent:p.bent,bend:p.bend??null,contour:p.contour,cuts:p.cuts,
      bands:p.bands,faces:p.plastics,bores});
  }
  check(r.summary.panels===panels.length &&
    r.summary.calculatedHoles===panels.reduce((s,p)=>s+p.bores.length,0),'Reference totals mismatch');
  for(const [uid,{name,holes}] of carriers){
    const f=rows.get(uid);
    if(f.holeDefinitions.length){
      const transform=frame(f.worldPose);
      const remaining=holes.slice();
      for(const h of f.holeDefinitions){
        check(vector(h.position) && vector(h.direction) && near(Math.hypot(...h.direction),1) &&
          Number.isFinite(h.diameterMm) && h.diameterMm>0 && Number.isFinite(h.depthMm) &&
          h.depthMm>=0 && Number.isInteger(h.drillMode),'Invalid drilling definition');
        const origin=transform(h.position,true),axis=transform(h.direction,false);
        const matches=remaining.filter(k=>{
          const delta=sub(k.position,origin),travel=dot(delta,axis);
          return near(k.diameterMm,h.diameterMm) && same(k.direction,axis) &&
            same(delta,axis.map(v=>v*travel)) && travel>=-0.001 &&
            (h.drillMode!==2 || travel+k.depthMm<=h.depthMm+0.001);
        });
        if(matches.length===1) remaining.splice(remaining.indexOf(matches[0]),1);
        else issues.push({code:matches.length?'AMBIGUOUS_DRILLING':'UNPAIRED_DEFINITION',
          uid,name,origin,axis,diameterMm:h.diameterMm,depthMm:h.depthMm});
      }
      for(const hole of remaining) issues.push({code:'UNPAIRED_BORE',uid,name,hole});
    }else if(holes.length) issues.push({code:'NO_DEFINITIONS',uid});
    if(!/шкант\s*8\s*[xх×]\s*30\b/iu.test(name)) continue;
    const [a,b]=holes;
    if(holes.length!==2 || a.panel===b.panel || !near(a.diameterMm,8) || !near(b.diameterMm,8) ||
      !same(a.direction,b.direction.map(x=>-x)) || !same(a.position,b.position) ||
      a.depthMm+b.depthMm<30-0.001) issues.push({code:'CHECK_DOWEL_PAIR',uid});
  }
  reviewMechanisms(rows,bindings,issues);
  return {panels,issues,mechanismsReviewed:bindings.length,engineeringApproved:false,productionApproved:false,
    attachmentVerified:false,manufacturingBlankSizesVerified:false};
}

// Compare world-space drilling only for explicitly paired panels in the same project frame.
// UID and record order are local to each native file.
export function compareDrilling(reference,candidate,pairs) {
  check(Array.isArray(pairs) && pairs.length>0 && pairs.length===reference.panels.length &&
    pairs.length===candidate.panels.length,'Require complete panel mapping');
  const left=new Map(reference.panels.map(p=>[p.uid,p])),right=new Map(candidate.panels.map(p=>[p.uid,p]));
  const differences=[];
  for(const {expected,actual} of pairs){
    const a=left.get(expected),b=right.get(actual);
    check(a && b && left.delete(expected) && right.delete(actual),'Invalid or duplicate panel mapping');
    if(!same(a.bounds.min,b.bounds.min)||!same(a.bounds.max,b.bounds.max))
      differences.push({expected,actual,code:'PANEL_BOUNDS'});
    const remaining=b.bores.slice();
    for(const h of a.bores){
      const matches=remaining.filter(k=>h.hardware===k.hardware && h.drillMode===k.drillMode &&
        near(h.diameterMm,k.diameterMm) && near(h.depthMm,k.depthMm) &&
        same(h.position,k.position) && same(h.direction,k.direction));
      if(matches.length!==1) differences.push({expected,actual,code:matches.length?'AMBIGUOUS':'MISSING',bore:h});
      else remaining.splice(remaining.indexOf(matches[0]),1);
    }
    for(const bore of remaining) differences.push({expected,actual,code:'EXTRA',bore});
  }
  return {drillingAndBoundsMatch:differences.length===0,differences};
}
