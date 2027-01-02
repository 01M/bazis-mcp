import {drawerSlots,decodePanelSlot} from './measured-panel-semantics.mjs';
import {resolveCraftDefaults} from './craft-defaults.mjs';
import {DEFAULT_FRONT_FACING,validateShelfDetails} from './measured-draft-plan.mjs';
import {validateRoomEnvelope,nicheWidthDeductionMm} from './room-envelope.mjs';
import {validateDelivery} from './delivery-erection.mjs';
import {MAX_HARDWARE_BINDINGS,validateHardwareBindings} from './measured-hardware-bindings.mjs';
import {MAX_FITTINGS,validateFittingIntent} from './measured-fittings.mjs';
import {validateJoinerySpec} from './measured-joinery.mjs';
import {OPENING_STEP_LIMITS} from './opening-kinematics.mjs';
import {z} from 'zod';
import {cabinetSpecSchema,planCornerJoint} from '../dist/cabinet-plan.js';
import {cornerFrame,rotateVector} from './measured-corner.mjs';
import {roofDropMm} from './kitchen-carcass.mjs';
import {dishwasherPlan,spanDishwashers} from './dishwasher-plan.mjs';
import {cabinetProbeLayout,panelLayout} from './cabinet-probe-layout.mjs';
import {comparePanelLayout,placeMeasuredCarcass,measuredFrontOffsetUm} from './measured-transfer.mjs';

// Exact integer micrometres keep decimal measurement chains deterministic.
const mm=z.number().min(0).max(100000).refine(n=>Math.round(n*1000)/1000===n)
  .transform(n=>Math.round(n*1000));
const length=mm.refine(n=>n>0);
const id=z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/);
const unique=s=>z.array(s).min(1).max(64).refine(a=>new Set(a.map(v=>v.id)).size===a.length);
const bay=z.strictObject({id,x:mm,y:mm,width:length,height:length});
const evidence=z.string().trim().min(1).max(512);
const term=z.strictObject({id,length,count:z.number().int().min(1).max(1000),
  source:evidence,assumed:z.boolean()});
const chain=z.strictObject({id,axis:z.enum(['width','height','depth']),terms:unique(term)});
const site=z.strictObject({height:length,source:evidence,commonDatum:z.boolean(),
  minGap:mm,maxGap:mm}).refine(s=>s.minGap<=s.maxGap);
const dim=z.number().positive().max(3000).refine(n=>Math.round(n*1000)/1000===n);
const gap=z.number().min(0).max(500).refine(n=>Math.round(n*1000)/1000===n);
export const dishwasherSchema=z.strictObject({
  openingWidthMm:z.literal([450,600]),minHeightMm:dim,minDepthMm:dim,
  pivotHeightMm:dim,pivotInsetMm:gap,clearanceMm:dim,plinthDropMm:gap,
  facade:z.strictObject({thicknessMm:cabinetSpecSchema.shape.panelThicknessMm,
    gapMm:gap,sideGapMm:dim,topGapMm:dim,bottomGapMm:gap})
});
const stock=cabinetSpecSchema.shape.panelThicknessMm;
const pack=z.number().refine(n=>Number.isInteger(n)||n===16.5,'FRACTIONAL_PACK_UNVERIFIED')
  .pipe(stock.or(z.literal(16.5)));
const treatment={bays:unique(bay).optional(),reserve:z.literal(true).optional(),
  checks:unique(chain).optional(),
  cabinet:z.strictObject({shelfThicknessMm:pack.optional(),
    shelfFrontInsetMm:cabinetSpecSchema.shape.shelfFrontInsetMm,
    ledChannels:cabinetSpecSchema.shape.ledChannels,ledDrivers:cabinetSpecSchema.shape.ledDrivers,
    wardrobeRails:cabinetSpecSchema.shape.wardrobeRails,
    top:cabinetSpecSchema.shape.top,gola:cabinetSpecSchema.shape.gola,
    applianceStack:cabinetSpecSchema.shape.applianceStack,dishwasher:dishwasherSchema.optional(),
    kitchenUse:z.enum(['base','wall']).optional(),alignFrontWith:evidence.optional(),
    shadowGap:mm.optional(),liftOffClearanceMm:mm.optional(),
    plinth:cabinetSpecSchema.shape.plinth,
    fillers:cabinetSpecSchema.shape.fillers,countertop:cabinetSpecSchema.shape.countertop,niche:cabinetSpecSchema.shape.niche,
    back:cabinetSpecSchema.shape.back,doors:cabinetSpecSchema.shape.doors,
    drawers:cabinetSpecSchema.shape.drawers,
    sections:cabinetSpecSchema.shape.sections,
    panelThicknessMm:pack,shelfCount:z.number().int().nonnegative().optional(),
    clearHeights:z.array(length).min(1).max(33).optional(),
    depthMm:z.number().int().positive(),front:z.strictObject({thickness:length,gap:length,source:evidence}).optional()})
    .refine(c=>(c.sections===undefined)!==(c.shelfCount===undefined),'Specify either shelfCount or sections, not both')
    .refine(c=>!(c.sections&&c.clearHeights),'Use per-section clearHeights inside sections').optional()};
const exclusive=l=>[l.bays,l.reserve,l.cabinet,l.modules].filter(Boolean).length<=1;
const unit=z.strictObject({id,width:length,...treatment}).refine(exclusive);
const level=z.strictObject({id,height:length,depth:length.optional(),
  cornerFillerMm:z.number().int().min(1).max(3000).optional(),cornerInsetMm:mm.optional(),
  ...treatment,modules:unique(unit).optional()}).refine(exclusive);
const rowSchema=unique(z.strictObject({id,width:length,levels:unique(level)}));
const both=s=>z.strictObject({A:s,B:s});
const cornerSchema=z.strictObject({turn:z.enum(['left','right']),width:length,depth:length,runs:rowSchema,
  fillerMm:both(z.number().int().min(1).max(3000)),handleMm:both(mm),clearanceMm:length});
const kinObstacle=z.strictObject({id:z.string().trim().min(1).max(64),
  minMm:z.tuple([z.number().finite(),z.number().finite(),z.number().finite()]),
  maxMm:z.tuple([z.number().finite(),z.number().finite(),z.number().finite()])});
const kinematicsSchema=z.strictObject({
  hingeKinematics:z.array(z.unknown()).min(1).max(1024).optional(),
  enforce:z.boolean().optional(),
  nativeAnimation:z.boolean().optional(),
  ceilingYMm:z.number().finite().positive().max(100000).optional(),
  handleProjectionMm:z.number().finite().min(0).max(100000).optional(),
  doorMaxAngleDeg:z.number().finite().min(1).max(180).optional(),
  stepDeg:z.number().finite().min(OPENING_STEP_LIMITS.min).max(OPENING_STEP_LIMITS.maxDeg).optional(),
  travelStepMm:z.number().finite().min(OPENING_STEP_LIMITS.min).max(OPENING_STEP_LIMITS.maxMm).optional(),
  // z.record silently drops this JSON key before the door identity check.
  doorLimiters:z.unknown().refine(v=>v!=null&&!Object.hasOwn(v,'__proto__'),'Invalid doorLimiters key')
    .pipe(z.record(z.string().min(1),z.number().finite().min(1).max(180))).optional(),
  obstacles:z.array(kinObstacle).max(64).optional()
});
const schema=z.strictObject({fittings:z.array(z.unknown()).max(MAX_FITTINGS).optional(),
  orderScope:z.enum(['full-order','diagnostic','calibration']).default('full-order'),
  shelfRoles:z.array(z.strictObject({panelId:evidence,role:z.enum(['fixed','removable'])})).max(1024).optional(),
  assemblyAccess:z.record(z.string(),z.unknown()).optional(),
  shelfDetails:z.array(z.unknown()).optional(),
  doorHardware:z.array(z.unknown()).min(1).max(1024).optional(),
  workshopHardware:z.unknown().refine(v=>v && typeof v==='object' && !Array.isArray(v),'Invalid workshop hardware').optional(),
  accessories:z.array(z.unknown()).min(1).max(512).optional(),
  hardwareBindings:z.array(z.unknown()).max(MAX_HARDWARE_BINDINGS).optional(),
  joinery:z.array(z.unknown()).max(64).optional(),
  mitreCuts:z.array(z.unknown()).max(256).optional(),
  panelCurves:z.array(z.unknown()).max(64).optional(),
  kinematics:kinematicsSchema.optional(),
  width:length,height:length,depth:length,source:z.string().trim().min(1).max(2048),
  roomEnvelope:z.unknown().optional(),deliveryAndErection:z.unknown().optional(),
  site:site.optional(),runs:rowSchema,corner:cornerSchema.optional()});
const vec=(x,y,z)=>({x:x/1000,y:y/1000,z:z/1000});
const check=(ok,message)=>{if(!ok)throw Error(message)};

// All run widths are net installed spans. Only the two cabinets adjoining
// the inside corner carry the joint. Their inner extensions are derived.
function resolveCorner(input,frontFacing,constraints) {
  const {corner:c}=input;
  check(!input.fittings?.length,'Corner mounts require declarative bindings or joinery');
  check(new Set([...input.runs,...c.runs].map(r=>r.id)).size===input.runs.length+c.runs.length,
    'Corner run IDs must be unique across both walls');
  const anchors={};
  function wing(key,row,left) {
    const run=row.runs.at(left?0:-1), level=run.levels[0], unit=level.modules?.at(left?0:-1)??level;
    const body=unit.cabinet,side=left?'left':'right';
    check(body && !body.dishwasher && !body.niche && !body.fillers?.some(f=>f.side===side) &&
      !body.countertop?.[side+'Mm'],'Corner requires a physical base cabinet with a free inner edge');
    const anchorId=run.id+'/'+level.id+(unit===level?'':'/unit/'+unit.id);
    const offset=measuredFrontOffsetUm(body,row.depth,body.front,anchorId);
    const spanMm=row.runs.reduce((sum,r)=>sum+r.width,0)/1000;
    anchors[key]={body,side,left,height:level.height};
    return {anchorId,spanMm,lengthMm:row.width/1000,depthMm:row.depth/1000,faceMm:(row.depth-offset)/1000};
  }
  const A=wing('A',input,c.turn==='left'),B=wing('B',c,c.turn==='right');
  const corner={turn:c.turn,A,B,fillerMm:c.fillerMm,handleMm:{A:c.handleMm.A/1000,B:c.handleMm.B/1000},
    clearanceMm:c.clearanceMm/1000,datumMm:[c.turn==='left'?0:A.lengthMm,0,frontFacing==='+Z'?0:B.lengthMm]};
  const {A:a,B:b}=anchors;
  check(a.height===b.height && (a.body.plinth?.heightMm??0)===(b.body.plinth?.heightMm??0) &&
    (a.body.countertop?.thicknessMm??0)===(b.body.countertop?.thicknessMm??0),
    'Corner heights, plinths and worktops must mate');
  const joints=new Map();
  for (const [key,other] of [['A','B'],['B','A']]) {
    const own=corner[key], across=corner[other],{body,side,left}=anchors[key];
    const peer=anchors[other].body, filler=c.fillerMm[key];
    const reach=across.faceMm+filler;
    check(Math.round((reach+own.spanMm)*1000)===Math.round(own.lengthMm*1000),'Corner wall '+key+' width residual');
    constraints.push({id:'corner/'+key,axis:'width',totalMm:own.lengthMm,returnMm:across.faceMm,
      fillerMm:filler,runMm:own.spanMm,status:'closed',residualMm:0});
    const ct=body.countertop, toe=peer.plinth;
    const extension=key==='A'?reach:filler-(peer.countertop?.frontMm??0);
    if (ct) check(own.faceMm===body.depthMm+(ct.rearMm??0) &&
      Number.isSafeInteger(extension) && extension>=0,'Worktops must close against walls and meet at the seam');
    const toeInset=toe?.frontInsetMm??0, toeT=toe?.thicknessMm??peer.panelThicknessMm;
    const bearing=ct && key==='A'?{length:across.faceMm-Math.max(peer.panelThicknessMm,toeInset+toeT),
      reach,at:-(ct.frontMm??0)}:undefined;
    joints.set(own.anchorId,{side,extension,left,bearing,
      filler:filler+(key==='A'?peer.panelThicknessMm:0),
      plinth:filler+toeInset+(key==='A'?toeT:0)});
  }
  // Only the inner run changes width. Its opposite end and every other
  // run stay on the surveyed datum, even on a reversed return.
  const tiers=new Map(), spans=new Map(), thickness=new Map();
  for (const [key,row] of [['A',input],['B',c]]) {
    const {left,side}=anchors[key], run=row.runs.at(left?0:-1);
    let bottom=0;
    for (const l of run.levels) {
      const y=bottom;
      bottom+=l.height;
      if (l.cornerFillerMm===undefined && l.cornerInsetMm===undefined) continue;
      check(y>0 && (l.cornerFillerMm===undefined || l.cornerInsetMm===undefined),
        'Choose one upper corner treatment');
      const u=l.modules?.at(left?0:-1)??l, body=u.cabinet;
      check(body && !body.niche && !body.plinth && !body.countertop &&
        !body.fillers?.some(f=>f.side===side),'Upper corner requires a free inner side');
      const anchorId=run.id+'/'+l.id+(u===l?'':'/unit/'+u.id);
      const depth=l.depth??row.depth;
      const face=depth-measuredFrontOffsetUm(body,depth,body.front,anchorId,!l.depth);
      const tier=tiers.get(y)??{bottomMm:y/1000};
      tier[key]={anchorId,faceMm:face/1000,heightMm:l.height/1000,
        ...(l.cornerFillerMm?{fillerMm:l.cornerFillerMm}:{startMm:l.cornerInsetMm/1000})};
      tiers.set(y,tier);
      thickness.set(anchorId,body.panelThicknessMm);
      spans.set(l,{key,tier,run,left});
    }
  }
  for (const [level,{key,tier,run,left}] of spans) {
    const own=tier[key], other=tier[key==='A'?'B':'A'], wall=corner[key];
    if (own.fillerMm) {
      check(other?.fillerMm && own.heightMm===other.heightMm,'Upper corner fillers must mate at both elevations');
      own.startMm=(Math.round(other.faceMm*1000)+own.fillerMm*1000)/1000;
      joints.set(own.anchorId,{left,filler:own.fillerMm+(key==='A'?thickness.get(other.anchorId):0)});
    }
    const delta=Math.round((wall.lengthMm-wall.spanMm-own.startMm)*1000);
    check(run.width+delta>0,'No space for upper corner');
    spans.set(level,{x:left?-delta:0,width:run.width+delta});
    constraints.push({id:own.anchorId+'/return',axis:'width',totalMm:wall.lengthMm,
      returnMm:own.startMm,runMm:(Math.round(wall.spanMm*1000)+delta)/1000,status:'closed',residualMm:0});
  }
  if (tiers.size) corner.tiers=[...tiers.values()];
  return {corner,joints,spans};
}

export function planMeasured(input,options={}){
  const {frontFacing=DEFAULT_FRONT_FACING}=options;
  check(['+Z','-Z'].includes(frontFacing),'Invalid front orientation');
  const resolved=resolveCraftDefaults(input,options);
  const parsed=schema.parse(resolved.input);
  const details=validateShelfDetails(parsed.shelfDetails);
  const {craft,appliedDefaults}=resolved;
  check(craft || options.shopProfile?.shelfPolicy?.beam===undefined,'Shelf beam policy requires a craft preset');
  const {roomEnvelope,deliveryAndErection}=parsed;
  if(roomEnvelope!==undefined) validateRoomEnvelope(roomEnvelope);
  if(deliveryAndErection!==undefined) validateDelivery(deliveryAndErection);
  const {width,height,source,site,fittings,hardwareBindings,joinery,mitreCuts,panelCurves,kinematics}=parsed;
  let depth=parsed.depth, wing='A';
  if(fittings)validateFittingIntent(fittings);
  if(hardwareBindings)validateHardwareBindings(hardwareBindings);
  if(joinery)validateJoinerySpec(joinery);
  const boxes=[],openings=[],unresolved=[],constraints=[],transfer=[],zones=[];
  const {corner,joints,spans}=parsed.corner?resolveCorner(parsed,frontFacing,constraints):{};
  if(site){
    const gap=site.height-height;
    constraints.push({id:'site',source:site.source,gapMm:site.commonDatum?gap/1000:null,
      minGapMm:site.minGap/1000,maxGapMm:site.maxGap/1000,
      status:!site.commonDatum?'datumUnknown':gap<site.minGap||gap>site.maxGap?'outsideRange':'withinRange'});
  }
  function place(l,key,x,y,w,h,tierDepth){
      const available=tierDepth??depth;
      check(available<=depth,key+' tier exceeds wing depth');
      if (!l.modules) zones.push({id:key,status:l.cabinet?'planned':l.bays?'previewOnly':l.reserve?'reserved':'unresolved'});
      for(const c of l.checks??[]){
        const total={width:w,height:h,depth:available}[c.axis];
        const used=c.terms.reduce((sum,t)=>sum+t.length*t.count,0);
        const residual=total-used;
        constraints.push({id:key+'/check/'+c.id,axis:c.axis,totalMm:total/1000,
          terms:c.terms.map(({length,...t})=>({...t,lengthMm:length/1000})),
          residualMm:residual/1000,status:residual<0?'overrun':residual>0?'unallocated':
            c.terms.some(t=>t.assumed)?'assumed':'closed'});
      }
      function add(suffix,role,u,v,a,b){
        if(!a||!b)return;
        const item={id:key+suffix,role,originMm:vec(x+u,y+v,0),sizeMm:vec(a,b,available)};
        (role==='opening'?openings:boxes).push(item);
      }
      if(l.modules){
        let start=x;
        for(const m of l.modules){
          place(m,key+'/unit/'+m.id,start,y,m.width,h,tierDepth);
          start+=m.width;
        }
        check(start===x+w,key+' module width residual mm '+(x+w-start)/1000);
      }else if(l.cabinet){
        check(l.cabinet.depthMm*1000<=depth,key+' exceeds available depth');
        const {front,clearHeights,kitchenUse,shadowGap,liftOffClearanceMm,alignFrontWith,...body}=l.cabinet;
        check(roomEnvelope || (shadowGap===undefined && liftOffClearanceMm===undefined),
          key+' shadowGap and liftOffClearanceMm require roomEnvelope');
        const joint=joints?.get(key);
        const setback=!tierDepth && ((y>0 && !front) || (!!corner && !joint));
        const offset=depth-available+measuredFrontOffsetUm(body,available,front,key,setback);
        const allDrawers=[...(body.drawers??[]),...(body.sections??[]).flatMap(s=>s.drawers??[])];
        const overlayDrawer=allDrawers.find(d=>d.front?.mode==='overlay')?.front??null;
        const doors=body.doors??body.sections?.find(s=>s.doors)?.doors;
        const doorMeta=body.dishwasher?.facade??(doors==='overlay-double16'?{thicknessMm:16,gapMm:2}:doors
          ?{thicknessMm:doors.thicknessMm,...(doors.modelGapMm===undefined?{gapMm:doors.gapMm??2}:
            {modelGapMm:doors.modelGapMm,workingGapMm:doors.workingGapMm})}
          :overlayDrawer?{thicknessMm:overlayDrawer.thicknessMm,gapMm:overlayDrawer.gapMm??2}:null);
        constraints.push({id:key+'/front',offsetMm:offset/1000,
          ...(front?{source:front.source,thicknessMm:front.thickness/1000,gapMm:front.gap/1000}:doorMeta??{}),
          status:front?'frontEnvelope':doorMeta?'doorsEnvelope':'frontUnknown'});
        const n=body.niche, top=body.countertop;
        if (n && n.widthDeductionMm===undefined && n.leftGapMm!==undefined && n.rightGapMm!==undefined &&
            ['workshop-v1','italian-2-4'].includes(input.preset??options.preset??options.shopProfile?.preset)) {
          n.widthDeductionMm=nicheWidthDeductionMm(n);
        }
        const margin=side=>Math.max(top?.[side+'Mm']??0,body.fillers?.find(f=>f.side===side)?.widthMm??0)
          +(n?.[side+'GapMm']??0);
        const left=margin('left'),right=margin('right');
        const installed=!!(n||top||body.fillers);
        if(n) check(n.widthMm===w/1000 && n.depthMm===depth/1000,key+' niche width/depth mismatch');
        if((installed || corner) && front && !doorMeta) throw Error('Built-in front requires physical panels');
        if(n && (n.heightMm!==undefined || n.topGapMm!==undefined || n.bottomGapMm!==undefined)){
          check(n.heightMm===undefined || n.heightMm===h/1000,key+' niche height mismatch');
          n.heightMm=h/1000;
          y+=(n.bottomGapMm??0)*1000;
          h-=((n.bottomGapMm??0)+(n.topGapMm??0))*1000;
        }
        const spec={...body,widthMm:w/1000-left-right,heightMm:h/1000-(top?.thicknessMm??0)};
        x+=left*1000;
        h=spec.heightMm*1000;
        if (joint && top) {
          spec.countertop={...top,[joint.side+'Mm']:joint.extension};
          if (joint.left && top.cutouts) spec.countertop.cutouts=top.cutouts.map(hole=>
            ({...hole,xMm:hole.xMm+joint.extension}));
        }
        check(!body.applianceStack || !clearHeights,'Use appliance bay heights for equipment');
        check(!body.dishwasher || (!clearHeights && !joint && !kitchenUse && y===0),'Invalid dishwasher zone');
        const fractional=body.panelThicknessMm===16.5 || body.shelfThicknessMm===16.5;
        if (fractional) check(!body.dishwasher && (options.veneer?.faceVisibility || options.veneerByPanel),
          'FRACTIONAL_PACK_UNVERIFIED');
        const nominal=body.dishwasher?panelLayout(spec,dishwasherPlan(spec)):
          cabinetProbeLayout(spec,joint?planCornerJoint(spec,joint):[],fractional),plan=nominal.plan;
        if(n) {
          const wallPanels={};
          for(const [wall,axis,high] of [['left','x',false],['right','x',true],['front','z',false],['rear','z',true]]) {
            const edge=p=>Math.round((p.originMm[axis]+(high?p.sizeMm[axis]:0))*1000);
            const extreme=(high?Math.max:Math.min)(...plan.panels.map(edge));
            wallPanels[wall]=plan.panels.filter(p=>edge(p)===extreme).map(p=>p.id);
          }
          constraints.push({id:key+'/niche',status:'closed',widthMm:n.widthMm,depthMm:n.depthMm,wallPanels,
            widthDeductionMm:nicheWidthDeductionMm(n),
            ...(n.heightMm!==undefined?{heightMm:n.heightMm,bottomGapMm:n.bottomGapMm??0,topGapMm:n.topGapMm??0}:{}),
            leftGapMm:n.leftGapMm??0,rightGapMm:n.rightGapMm??0,frontGapMm:n.frontGapMm??0,rearGapMm:n.rearGapMm??0});
        }
        const first=boxes.length;
        // Only reposition plain review shelves. Existing native plans and drilling stay untouched.
        const shelfY=new Map();
        if(clearHeights){
          const shelves=plan.panels.filter(p=>p.role==='shelf').sort((a,b)=>a.originMm.y-b.originMm.y);
          check(clearHeights.length===shelves.length+1,key+' opening count mismatch');
          const t=body.panelThicknessMm*1000;
          let cursor=(body.plinth?.heightMm??0)*1000+t;
          for(const [i,shelf] of shelves.entries()){
            cursor+=clearHeights[i];
            shelfY.set(shelf.id,(y+cursor)/1000);
            cursor+=(body.shelfThicknessMm??body.panelThicknessMm)*1000;
          }
          check(cursor+clearHeights.at(-1)+roofDropMm(spec)*1000===h,key+' opening height mismatch');
        }
        const boxFrontZ=(tierDepth||corner||installed||doors||overlayDrawer||body.top||body.applianceStack||alignFrontWith)?depth-offset:depth;
        for(const p of plan.panels){
          const o=p.originMm;
          boxes.push({id:key+'/'+p.id,role:'panel',originMm:{x:x/1000+o.x,y:shelfY.get(p.id)??y/1000+o.y,
            z:boxFrontZ/1000-o.z-p.sizeMm.z},sizeMm:p.sizeMm});
        }
        const layout=placeMeasuredCarcass(nominal,[x/1000,y/1000,offset/1000],clearHeights);
        const compare=target=>comparePanelLayout(key,boxes.slice(first),vec(x,y,boxFrontZ),target);
        check(compare(layout).nominalBoundsMatch,key+' measured placement mismatch');
        // Keep the accepted probe placement format intact. Transfer the planner's
        // physical roles only after comparing the independently placed boxes.
        const roles = new Map(plan.panels.map(p => [p.id,p.role]));
        const slots = drawerSlots(spec);
        for (const p of layout.placements) {
          const part = decodePanelSlot(p.panelId, slots);
          check((part.role.startsWith('corner-')?'filler':part.role) === roles.get(p.panelId),
            'Planner and measured role differ on ' + p.panelId);
          Object.assign(p, part);
        }
        transfer.push({id:key,spec,...compare(nominal),layout,...(fractional?{measuredVeneer:true}:{}),...(kitchenUse?{kitchenUse}:{}),
          ...(alignFrontWith===undefined?{}:{alignFrontWith}),
          ...(shadowGap!==undefined?{shadowGap:shadowGap/1000}:{}),
          ...(liftOffClearanceMm!==undefined?{liftOffClearanceMm:liftOffClearanceMm/1000}:{}),
          ...(corner?{wing}:{})});
      }else if(l.bays){
        // Horizontal members span the run. Uprights terminate at the adjacent rails.
        let bottom=0;
        for(const [v,row] of [...Map.groupBy(l.bays,b=>b.y)].sort(([a],[b])=>a-b)){
          const size=row[0].height;
          check(v>=bottom && v+size<=h,key+' invalid row extent');
          row.sort((a,b)=>a.x-b.x);
          const prefix='/row/'+row[0].id;
          add(prefix+'/below','horizontal',0,bottom,w,v-bottom);
          let edge=0;
          for(const b of row){
            check(b.height===size && b.x>=edge && b.x+b.width<=w,key+' invalid bay '+b.id);
            add('/before/'+b.id,'upright',edge,v,b.x-edge,size);
            add('/bay/'+b.id,'opening',b.x,v,b.width,size);
            edge=b.x+b.width;
          }
          add(prefix+'/end','upright',edge,v,w-edge,size);
          bottom=v+size;
        }
        add('/cap','horizontal',0,bottom,w,h-bottom);
      }else{
        if(!l.reserve)unresolved.push(key);
        add('',l.reserve?'reserve':'unresolved',0,0,w,h);
      }
  }
  for (const row of [parsed,...(parsed.corner?[parsed.corner]:[])]) {
    wing=row===parsed?'A':'B';
    depth=row.depth;
    const start=boxes.length,holes=openings.length,firstAssembly=transfer.length;
    let x=0;
    for(const run of row.runs){
      let y=0;
      for(const l of run.levels){
        const span=spans?.get(l);
        check(span || (l.cornerFillerMm===undefined && l.cornerInsetMm===undefined),
          'Upper corner treatment requires an inner run');
        place(l,run.id+'/'+l.id,x+(span?.x??0),y,span?.width??run.width,l.height,l.depth);
        y+=l.height;
      }
      check(y===height,run.id+' height residual mm '+(height-y)/1000);
      x+=run.width;
    }
    spanDishwashers(transfer.slice(firstAssembly),boxes,corner?.[wing].anchorId);
    if (!corner) check(x===width,'width residual mm '+(width-x)/1000);
    else {
      const {turn,shift}=cornerFrame(corner,wing,frontFacing);
      for (const item of [...boxes.slice(start),...openings.slice(holes)]) {
        const {x,y,z}=item.originMm, s=item.sizeMm;
        const localZ=frontFacing==='+Z'?z:depth/1000-z-s.z;
        const a=rotateVector([x,y,localZ],turn), b=rotateVector([s.x,s.y,s.z],turn);
        item.originMm=vec(...a.map((n,i)=>Math.round((n+Math.min(0,b[i])+shift[i])*1000)));
        item.sizeMm=vec(...b.map(n=>Math.round(Math.abs(n)*1000)));
      }
    }
  }
  const shelves=details.size && new Map(transfer.flatMap(a=>a.layout.placements.map(p=>[a.id+'/'+p.panelId,p])));
  for (const [id,row] of details) {
    const shelf=shelves.get(id);
    check(shelf?.role==='shelf' && shelf.faceSizeMm[0]>row.totalDeductionMm,'Invalid shelf detail target or width: '+id);
    constraints.push({id,source:row.source,axis:'width',totalMm:shelf.faceSizeMm[0],leftMm:row.sideGapMm,
      rightMm:row.sideGapMm,totalDeductionMm:row.totalDeductionMm,
      finishedMm:Math.round((shelf.faceSizeMm[0]-row.totalDeductionMm)*1000)/1000,status:'closed'});
  }
  return {source,width:width/1000,height:height/1000,depth:corner?.B.lengthMm??depth/1000,
    orderScope:parsed.orderScope,
    ...(parsed.shelfRoles?{shelfRoles:parsed.shelfRoles}:{}),
    ...(parsed.assemblyAccess?{assemblyAccess:parsed.assemblyAccess}:{}),
    ...(details.size?{shelfDetails:parsed.shelfDetails}:{}),
    ...(craft?{craft,appliedDefaults}:{}),
    ...(parsed.doorHardware?{doorHardware:parsed.doorHardware}:{}),
    ...(parsed.workshopHardware?{workshopHardware:parsed.workshopHardware}:{}),
    ...(parsed.accessories?{accessories:parsed.accessories}:{}),
    ...(roomEnvelope?{roomEnvelope}:{}),...(deliveryAndErection?{deliveryAndErection}:{}),
    ...(site?.commonDatum?{ceilingYMm:site.height/1000}:{}),
    ...(corner?{corner}:{}),frame:corner?'world mm, Y up, corner.datumMm at wall intersection':
      'mm, lower left rear, +Z toward viewer',frontFacing,zones,boxes,openings,unresolved,
    constraints,transfer,...(hardwareBindings?.length?{hardwareBindings}:{}),...(fittings?.length?{fittings}:{}),...(joinery?.length?{joinery}:{}),...(mitreCuts?.length?{mitreCuts}:{}),...(panelCurves?.length?{panelCurves}:{}),...(kinematics?{kinematics}:{}),nativeBuildReady:false,siteFitVerified:false,nativeVerified:false,productionApproved:false,engineeringApproved:false,
    manufacturingBlankSizesVerified:false,attachmentVerified:false};
}
