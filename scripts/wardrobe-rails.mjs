import {analyzeWardrobeMotion} from './opening-kinematics.mjs';
import {checkStorageCompartment} from './gost-rules.mjs';
import {installedPanelBounds} from './room-envelope.mjs';

// These are calculated envelopes, never native fittings. A reference identifies
// one supplied mechanical data sheet, including the actual profile and limits.
const mm=n=>Math.round(n*1000)/1000;
const dim=(n,min=0.001)=>Number.isFinite(n) && n>=min && n<=100000 && mm(n)===n;
const token=s=>typeof s==='string' && s.trim().length>0 && s.length<=256 && !/[\x00-\x1f]/.test(s);
const keys=(o,names)=>o && typeof o==='object' && !Array.isArray(o) && Object.keys(o).every(k=>names.includes(k));
function check(ok,what) {
  if (!ok) throw Error('wardrobeRails: '+what);
}

export function validateRailProfile(rail,width) {
  const {kind,productRef:p,supportRefs:s,hangingEnvelope:h,motionProfileRef:m,designLoadKg:load}=rail;
  check(keys(rail,['id','kind','use','lowerPanelId','upperPanelId','axisYmm','frontInsetMm','productRef',
    'supportRefs','hangingEnvelope','designLoadKg','motionProfileRef']) && token(rail.id) &&
    /^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(rail.id) && ['fixed','pantograph'].includes(kind) &&
    ['long-clothing','short-clothing'].includes(rail.use) && dim(rail.axisYmm) && dim(rail.frontInsetMm),'rail declaration');
  check(keys(p,['kind','article','sourceRef','profileHeightMm','profileDepthMm','minWidthMm','maxWidthMm',
    'minLoadKg','maxLoadKg']) && token(p.article) && token(p.sourceRef) && p.kind===kind &&
    dim(p.profileHeightMm) && dim(p.profileHeightMm/2) && dim(p.profileDepthMm),'product profile '+rail.id);
  check(dim(p.minWidthMm) && dim(p.maxWidthMm) && p.minWidthMm<=width && width<=p.maxWidthMm,
    'opening width outside product range '+rail.id);
  check(dim(load) && dim(p.minLoadKg,0) && dim(p.maxLoadKg) && p.minLoadKg<=load && load<=p.maxLoadKg,
    'design load outside product range '+rail.id);
  check(Array.isArray(s) && s.length===2 && [s[0],s[1]].every(v=>
    keys(v,['article','sourceRef','widthMm','heightMm','depthMm']) && token(v.article) && token(v.sourceRef) &&
    dim(v.widthMm) && dim(v.depthMm) && dim(v.heightMm)),'two support profiles '+rail.id);
  const length=mm(width-s[0].widthMm-s[1].widthMm);
  check(keys(h,['widthMm','heightMm','depthMm']) && dim(h.widthMm) && dim(h.depthMm) && dim(h.heightMm) &&
    h.widthMm<=length,'hanging envelope exceeds rail span '+rail.id);
  if (kind==='fixed') check(m===undefined,'fixed rail has a motion profile');
  else {
    check(keys(m,['productArticle','sourceRef','armLengthMm','armWidthMm','armDepthMm','sweepDeg',
      'handleLengthMm','handleDiameterMm']) && token(m.sourceRef) && m.productArticle===p.article &&
      dim(m.armLengthMm) && dim(m.armWidthMm) && dim(m.armDepthMm) && dim(m.sweepDeg) && m.sweepDeg<=180 &&
      dim(m.handleLengthMm) && dim(m.handleDiameterMm) && m.handleDiameterMm<=length &&
      s.every(v=>m.armWidthMm<=v.widthMm),'unverified pantograph profile '+rail.id);
  }
  return length;
}

// Bind to actual finished side/partition planes and the two adjacent horizontal
// faces. A reduced removable shelf is not a support for either bracket.
function opening(asm,index,facing,rail) {
  const {spec,panels}=asm,sections=spec.sections;
  const section=sections?.[index],sectionId=section?.id;
  const byId=id=>panels.find(p=>p.panelId===id);
  const sides=[byId(index>0?'partition-'+index:'side-left'),
    byId(index>=0 && index+1<sections.length?'partition-'+(index+1):'side-right')];
  check(sides.every(p=>p && ['side','partition'].includes(p.role) && !p.curve && !p.mitreCuts?.length),
    'missing planar supports');
  const k=facing[1]==='X'?0:2,w=2-k,sign=facing[0]==='+'?1:-1;
  const reverse=sides[0].worldMinMm[w]>sides[1].worldMinMm[w];
  const low=sides[+reverse].worldMaxMm[w],high=sides[+!reverse].worldMinMm[w];
  const width=mm(high-low);
  check(dim(width) && (!section || width===section.openingWidthMm),'inconsistent support separation');
  const floors=panels.filter(p=>['bottom','top'].includes(p.role) || p.role==='shelf' && p.sectionId===sectionId)
    .sort((a,b)=>a.worldMinMm[1]-b.worldMinMm[1]);
  const i=floors.findIndex(p=>p.panelId===rail.lowerPanelId);
  const bottom=floors[i],top=floors[i+1];
  check(bottom && top && top.panelId===rail.upperPanelId &&
    [bottom,top].every(p=>!p.curve && !p.mitreCuts?.length && p.worldMinMm[w]<high && p.worldMaxMm[w]>low),
    'expected adjacent lower and upper panels in the same section');
  const front=sign>0?sides[0].worldMaxMm[k]:sides[0].worldMinMm[k];
  const depth=mm(front-sign*rail.frontInsetMm);
  check(sides.every(p=>p.worldMinMm[k]<depth && p.worldMaxMm[k]>depth) &&
    [bottom,top].every(p=>p.worldMinMm[k]<=depth && p.worldMaxMm[k]>=depth),'rail outside bound panels');
  const back=byId('back');
  const doors=panels.filter(p=>p.role==='door' && (!p.sectionId || p.sectionId===sectionId));
  check(back && !back.curve && doors.length && doors.every(p=>!p.curve),'depth needs finished back and closed door');
  const rear=sign>0?back.worldMaxMm[k]:back.worldMinMm[k];
  const clear=mm(Math.min(...doors.map(p=>{
    const {minMm,maxMm}=installedPanelBounds(asm,p,facing);
    return sign>0?minMm[k]-rear:rear-maxMm[k];
  })));
  check(clear>0,'invalid clear depth');
  return {k,w,sign,depth,width,low,high,reverse,sides,bottom,top,clear,sectionId,doorIds:doors.map(p=>p.identity)};
}

function resolve(asm,index,facing,rail,floorYMm) {
  check(rail && ['+X','-X','+Z','-Z'].includes(facing),'missing rail or facing');
  const {k,w,sign,depth,width,low,high,reverse,sides,bottom,top,clear,sectionId,doorIds}=
    opening(asm,index,facing,rail);
  const cutLengthMm=validateRailProfile(rail,width);
  const {productRef:p,hangingEnvelope:h,supportRefs:s,motionProfileRef:m}=rail;
  const identity=asm.id+'/wardrobe/'+rail.id;
  const y=mm(asm.blockOriginMm[1]+rail.axisYmm),railTopYmm=mm(y+p.profileHeightMm/2);
  const lowerYmm=bottom.worldMaxMm[1],upperYmm=top.worldMinMm[1];
  check(y-p.profileHeightMm/2>lowerYmm && railTopYmm<upperYmm && railTopYmm>floorYMm,
    'axis outside opening '+identity);
  const left=reverse?high:low,right=reverse?low:high,d=reverse?-1:1;
  const a=mm(left+d*s[0].widthMm),b=mm(right-d*s[1].widthMm),mid=(a+b)/2;
  const point=(u,v,z)=>w===0?[u,v,z]:[z,v,u];
  const box=(kind,u,v,z,xSize,ySize,zSize)=>{
    const half=point(xSize/2,ySize/2,zSize/2),centre=point(u,v,z);
    return {id:identity+'/'+kind,kind,minMm:centre.map((n,j)=>n-half[j]),maxMm:centre.map((n,j)=>n+half[j])};
  };
  const pivotY=mm(y-(m?.armLengthMm??0));
  const parts=s.map((support,j)=>{
    const {widthMm:x,heightMm:t,depthMm:z}=support;
    const part=box(j?'support-right':'support-left',j?right-d*x/2:left+d*x/2,pivotY,depth,x,t,z);
    check([1,k].every(axis=>part.minMm[axis]>=sides[j].worldMinMm[axis] &&
      part.maxMm[axis]<=sides[j].worldMaxMm[axis]),'support outside mounting face '+identity);
    return part;
  });
  if (m) {
    for (const [kind,u] of [['arm-left',a-d*m.armWidthMm/2],['arm-right',b+d*m.armWidthMm/2]])
      parts.push(box(kind,u,(pivotY+y)/2,depth,m.armWidthMm,m.armLengthMm,m.armDepthMm));
    parts.push(box('handle',mid,y-m.handleLengthMm/2,depth,m.handleDiameterMm,m.handleLengthMm,m.handleDiameterMm));
  }
  parts.push(box('rail',mid,y,depth,cutLengthMm,p.profileHeightMm,p.profileDepthMm));
  parts.push(box('clothing',mid,railTopYmm-h.heightMm/2,depth,h.widthMm,h.heightMm,h.depthMm));
  const axisMm=point(mid,y,depth);
  const data={...rail,productRef:{...p},hangingEnvelope:{...h},supportRefs:s.map(v=>({...v})),
    ...(m?{motionProfileRef:{...m}}:{}),identity,assemblyId:asm.id,...(sectionId?{sectionId}:{}),frontFacing:facing,
    axisMm,axisStartMm:point(a,y,depth),axisEndMm:point(b,y,depth),railTopYmm,openingWidthMm:width,
    cutLengthMm,depthMm:clear,lowerYmm,upperYmm,floorYMm,railToBottomMm:mm(railTopYmm-lowerYmm),
    railToTopShelfMm:mm(upperYmm-railTopYmm),railHeightFromFloorMm:mm(railTopYmm-floorYMm),
    hasPantograph:!!m,status:'calculated-unverified',doorIds,parts};
  if (m) {
    const angle=m.sweepDeg*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
    const z=depth+sign*m.armLengthMm*sin,v=pivotY+m.armLengthMm*cos;
    // This endpoint is also the drawing datum. The motion solver below
    // evaluates the full interval independently, including interior extrema.
    const loweredParts=parts.map(part=>{
      if (part.kind.startsWith('support-')) return part;
      const bounds=[part.minMm,part.maxMm].map(q=>[...q]);
      if (part.kind.startsWith('arm-')) {
        const dz=m.armDepthMm*Math.abs(cos)/2,dy=m.armDepthMm*Math.abs(sin)/2;
        bounds[0][k]=Math.min(depth,z)-dz; bounds[1][k]=Math.max(depth,z)+dz;
        bounds[0][1]=Math.min(pivotY,v)-dy; bounds[1][1]=Math.max(pivotY,v)+dy;
      } else for (const q of bounds) {q[k]+=z-depth; q[1]+=v-y;}
      return {...part,minMm:bounds[0],maxMm:bounds[1]};
    });
    data.motion={pivotMm:point(mid,pivotY,depth),loweredAxisMm:point(mid,v,z),loweredParts,
      sweepDeg:m.sweepDeg,armLengthMm:m.armLengthMm};
  }
  return data;
}

export function compileWardrobeRails(assemblies,frontFacing,room) {
  const rows=[];
  for (const asm of assemblies) {
    const s=asm.spec,ids=new Set();
    for (const [i,scope] of [s,...(s?.sections??[])].entries()) {
      const rails=scope?.wardrobeRails;
      if (rails===undefined) continue;
      check(Array.isArray(rails) && rails.length>0 && rails.length<=32,'rail list');
      for (const rail of rails) {
        check(!ids.has(rail?.id) && rows.length<512,'duplicate id or too many rails');
        ids.add(rail?.id);
        const floor=room===undefined?0:mm(Math.min(...room.levels.map(row=>row.floorYMm))+
          (room.floorBuildUpMm??0)-room.toleranceMm);
        check(Number.isFinite(floor),'invalid floor datum');
        let index=i-1;
        if (!i && s.sections?.length) {
          // Cabinet-level references may identify a section by one of its
          // shelves. Global bottom/top alone cannot choose among partitions.
          const shelf=asm.panels.find(p=>p.role==='shelf' &&
            [rail?.lowerPanelId,rail?.upperPanelId].includes(p.panelId));
          index=s.sections.findIndex(sec=>sec.id===shelf?.sectionId);
          check(index>=0,'bind each rail to a single opening');
        }
        rows.push(resolve(asm,index,asm.frontFacing??frontFacing,rail,floor));
      }
    }
  }
  return rows;
}

export function verifyWardrobeRails(recipe,same) {
  const expected=compileWardrobeRails(recipe.assemblies,recipe.frontFacing,recipe.roomEnvelope?.survey);
  check(same(recipe.wardrobeRails,expected.length?expected:undefined),'rail geometry or profile mismatch');
  for (const r of expected) {
    const result=checkStorageCompartment({id:r.identity,type:r.use,depthMm:r.depthMm,
      railToBottomMm:r.railToBottomMm,railToTopShelfMm:r.railToTopShelfMm,
      railHeightFromFloorMm:r.railHeightFromFloorMm,hasPantograph:r.hasPantograph});
    if (!result.ok) check(recipe.verdict?.status==='blocked' && recipe.verdict.ok===false &&
      recipe.verdict.complianceOk===false,'inconsistent storage verdict');
  }
}

export function wardrobeObstacles(recipe) {
  return (recipe.wardrobeRails??[]).flatMap(r=>r.parts);
}

export function wardrobeMotion(recipe,cfg,result,{derivedDoors,derivedDrawers,fixedPanels,sideWalls,reveals}) {
  if (!recipe.wardrobeRails?.length) return;
  const rails=recipe.wardrobeRails;
  const own=new Set(wardrobeObstacles(recipe).map(p=>p.id));
  // Straight cabinets always use the legacy -Z sweep frame. Rotated wings
  // (and all surveyed corners) use signed world coordinates throughout.
  const reflect=!recipe.corner && recipe.frontFacing==='+Z';
  const report=analyzeWardrobeMotion({rails,mirrorDepthMm:reflect?recipe.projectBoundsMm.depth:undefined,
    doors:[...derivedDoors,...(cfg.extraDoors??[])],doorLimiters:cfg.doorLimiters,
    drawers:[...derivedDrawers,...(cfg.drawers??[])],
    obstacles:[...fixedPanels.filter(p=>!own.has(p.id)),...(cfg.obstacles??[])],
    sideWalls,reveals,siteCeilingYMm:recipe.roomEnvelope?.siteCeilingYMm,
    ceilingYMm:cfg.ceilingYMm,floorYMm:recipe.roomEnvelope?.floorYMm??0});
  result.wardrobeSweeps=report.sweeps;
  if (report.conflicts.length) {
    result.ok=false;
    result.independentConflicts.push(...report.conflicts);
    result.conflicts.push(...report.conflicts);
  }
}
