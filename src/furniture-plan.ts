import { z } from 'zod';
import { legacyCabinetSpecSchema as cabinetSpecSchema, planCabinet, CabinetGeometryError } from './cabinet-plan.js';
import { drawerSpecSchema, planDrawer } from './drawer-plan.js';

const sectionId=z.string().regex(/^[a-z][a-z0-9-]{0,15}$/);
const openingId=z.string().regex(/^[a-z][a-z0-9-]{0,15}-opening-[1-9][0-9]?$/);
const frontSchema=z.strictObject({sectionId,hingeSide:z.enum(['left','right']),
  policy:z.literal('outer-overlay-71B3550-candidate')});
const drawerConstruction=drawerSpecSchema.omit({openingWidthMm:true,openingHeightMm:true,openingDepthMm:true});
const drawerIntent=z.union([
  z.strictObject({openingId,family:z.literal('tandem'),construction:drawerConstruction}),
  z.strictObject({openingId,family:z.literal('movento'),componentId:z.string().regex(/^[a-f0-9]{64}$/)})
]);
export const furnitureIntentSchema=z.strictObject({
  cabinet:cabinetSpecSchema,fronts:z.array(frontSchema).max(2),drawers:z.array(drawerIntent).max(8),
  back:z.enum(['open','overlay6','calibrated-rear-overlay16-v1'])
});
export class FurnitureIntentError extends Error {}
type Vec={x:number;y:number;z:number};
type Box={id:string;originMm:Vec;sizeMm:Vec};
type Bore={panelId:string;entryMm:Vec;direction:Vec;diameterMm:number;depthMm:number};
const axes=['x','y','z'] as const;
const v=(x:number,y:number,z:number):Vec=>({x,y,z});
const add=(a:Vec,b:Vec)=>v(a.x+b.x,a.y+b.y,a.z+b.z);
const check=(ok:unknown,message:string)=>{if(!ok)throw new FurnitureIntentError(message);};
const box=(id:string,x:number,y:number,z:number,w:number,h:number,d:number):Box=>({id,originMm:v(x,y,z),sizeMm:v(w,h,d)});
function boreEnvelope(h:Bore,body:Box,others:Box[]){
  const radius=h.diameterMm/2,end=add(h.entryMm,v(h.direction.x*h.depthMm,h.direction.y*h.depthMm,h.direction.z*h.depthMm));
  const min=v(0,0,0),max=v(0,0,0);
  for(const a of axes){
    const r=h.direction[a]===0?radius:0;
    min[a]=Math.min(h.entryMm[a],end[a])-r;max[a]=Math.max(h.entryMm[a],end[a])+r;
    check(min[a]>=body.originMm[a]&&max[a]<=body.originMm[a]+body.sizeMm[a],'Hinge bore envelope leaves target panel: '+body.id);
  }
  check(!others.some(p=>p.id!==body.id&&axes.every(a=>Math.min(max[a],p.originMm[a]+p.sizeMm[a])-Math.max(min[a],p.originMm[a])>0)),
    'Hinge bore intersects a non-target panel.');
  return {minMm:min,maxMm:max};
}

/** The existing carcass and drawer compilers own their geometry. This is a
 * semantic design/clearance draft, not permission to build or a new CAD engine.
 * Only outer full-overlay hinge candidates use the previously measured lab
 * 71B3550 / 173L6100 mounting pattern; no internal hinge variant is guessed. */
export function planFurnitureIntent(input:unknown){
  const s=furnitureIntentSchema.parse(input);
  let carcass:ReturnType<typeof planCabinet>;
  try{carcass=planCabinet(s.cabinet);}catch(e){if(e instanceof CabinetGeometryError)throw new FurnitureIntentError(e.message);throw e;}
  // planCabinet returns a legacy or a sectioned shape. Narrow the actual
  // result before reading the section-only fields; never assert the type.
  if(!('sectionLayout' in carcass)||!carcass.sectionLayout||!s.cabinet.sections||s.cabinet.carcassJoinery!==undefined)
    throw new FurnitureIntentError('Use explicit shared-carcass sections without synthetic joinery.');
  const layout=carcass.sectionLayout;
  const {widthMm:W,heightMm:H,depthMm:D,panelThicknessMm:t}=s.cabinet;
  const bySection=new Map(layout.sections.map(section=>[section.id,section]));
  const openingIndex=new Map(layout.sections.flatMap(section=>section.openings.map(o=>[o.id,{section,o}] as const)));
  check(new Set(s.fronts.map(f=>f.sectionId)).size===s.fronts.length,'Duplicate front section.');
  check(new Set(s.drawers.map(d=>d.openingId)).size===s.drawers.length,'Duplicate drawer opening.');
  const panels:Box[]=[...carcass.panels];
  const fronts=s.fronts.map(f=>{
    const section=bySection.get(f.sectionId);
    if(!section)throw new FurnitureIntentError('Unknown front section: '+f.sectionId);
    const left=f.hingeSide==='left',hostId=left?section.leftPanelId:section.rightPanelId;
    check(t===16&&s.cabinet.frontEdgeBandThicknessMm===1&&H>=400&&hostId===(left?'side-left':'side-right'),
      'Measured hinge candidate supports only the outer side, MDF16/1 mm band and height >=400 mm.');
    const first=section.openings[0];
    if(!first)throw new FurnitureIntentError('Missing front opening.');
    // 2 mm perimeter and centre gap; inner edge at the shared divider
    // midplane minus 1 mm. This is nominal overlay geometry, not swing proof.
    const x0=section.leftPanelId==='side-left'?2:first.minMm.x-t/2+1;
    const x1=section.rightPanelId==='side-right'?W-2:first.maxMm.x+t/2-1;
    check(x1-x0>2&&H-4>2,'Front has no positive finished face.');
    const panel=box('front-'+section.id,x0,2,-18,x1-x0,H-4,16);
    const host=carcass.panels.find(p=>p.id===hostId);
    if(!host)throw new FurnitureIntentError('Missing hinge support.');
    const sign=left?1:-1,x=left?t:W-t;
    const hinges=[100,H-100].map((y,i)=>{
      const site=v(x,y,-2);
      const h=(panelId:string,entryMm:Vec,direction:Vec,diameterMm:number,depthMm:number):Bore=>({panelId,entryMm,direction,diameterMm,depthMm});
      const bores=[
        h(panel.id,v(x+sign*6.5,y,-2),v(0,0,-1),35,13),
        ...[-22.5,22.5].map(d=>h(panel.id,v(x+sign*16,y+d,-2),v(0,0,-1),2,10)),
        ...[-16,16].map(d=>h(hostId,v(x,y+d,35),v(-sign,0,0),2,10))
      ];
      return {id:panel.id+'-hinge-'+(i+1),siteMm:site,articleCandidates:['71B3550','173L6100'],
        expectedBores:bores.map(b=>({...b,clearanceEnvelope:boreEnvelope(b,b.panelId===panel.id?panel:host,[...carcass.panels,panel])})),
        nativeMountVerified:false};
    });
    panels.push(panel);
    return {sectionId:section.id,supportPanelId:hostId,hingeSide:f.hingeSide,policy:f.policy,panel,
      bands:[{edge:'left',lengthMm:H-4},{edge:'right',lengthMm:H-4},{edge:'bottom',lengthMm:x1-x0},{edge:'top',lengthMm:x1-x0}]
        .map(b=>({...b,thicknessMm:1,widthMm:16})),hinges,motionClearanceVerified:false,attachmentVerified:false};
  });
  const drawers=s.drawers.map(d=>{
    const opening=openingIndex.get(d.openingId);
    if(!opening)throw new FurnitureIntentError('Unknown drawer opening: '+d.openingId);
    const {section,o}=opening;
    check(!fronts.some(f=>f.sectionId===section.id),'Drawer behind a hinged front requires unverified motion clearance.');
    const mountInterface={openingId:o.id,sectionId:section.id,originMm:o.minMm,clearSizeMm:o.clearSizeMm,
      leftPanelId:section.leftPanelId,rightPanelId:section.rightPanelId,lowerPanelId:o.lowerPanelId,upperPanelId:o.upperPanelId};
    if(d.family==='movento')return {family:d.family,componentId:d.componentId,mountInterface,
      geometry:null,sourceBindingVerified:false,attachmentVerified:false,motionClearanceVerified:false};
    const geometry=planDrawer({...d.construction,openingWidthMm:o.clearSizeMm.x,openingHeightMm:o.clearSizeMm.y,openingDepthMm:o.clearSizeMm.z});
    // Groove overlaps within a drawer are intentional. The existing drawer
    // compiler owns those checks; only translate its coordinate frame.
    const translate=<T extends {originMm:Vec}>(p:T)=>({...p,originMm:add(p.originMm,o.minMm)});
    return {family:d.family,mountInterface,geometry:{...geometry,panels:geometry.panels.map(translate),grooves:geometry.grooves.map(translate),
      coordinates:'cabinet'},sourceBindingVerified:false,attachmentVerified:false,motionClearanceVerified:false};
  });
  const rear16=s.back==='calibrated-rear-overlay16-v1';
  if(rear16)check(t===16&&s.cabinet.frontEdgeBandThicknessMm===1,'Calibrated rear overlay requires MDF16/1 mm candidate stock.');
  const back=s.back!=='open'?{panel:box(rear16?'rear-overlay16':'back',0,0,D,W,H,rear16?16:6),attachmentVerified:false,
    ...(rear16?{policy:'calibrated-rear-overlay16-v1',engineeringApproved:false}:{}),
    contactPanelIds:carcass.panels.filter(p=>p.originMm.z+p.sizeMm.z===D).map(p=>p.id)}:null;
  if(back)panels.push(back.panel);
  // All closed-state nominal exterior parts must remain distinct. This is
  // not clearance for moving hardware or a calculated native drilling set.
  for(const [i,p] of panels.entries())for(const q of panels.slice(i+1))
    check(!axes.every(a=>Math.min(p.originMm[a]+p.sizeMm[a],q.originMm[a]+q.sizeMm[a])-Math.max(p.originMm[a],q.originMm[a])>0),
      'Nominal cabinet panels overlap: '+p.id+' / '+q.id);
  return {schemaVersion:1,purpose:'furniture-component-intent',units:'mm',carcass,fronts,drawers,back,
    finishedEnvelopeMm:{min:v(0,0,fronts.length?-18:0),max:v(W,H,D+(back?.panel.sizeMm.z??0))},
    nativeBuildReady:false,nativeBuildAuthorized:false,engineeringApproved:false,manufacturingBlankSizesVerified:false,
    joineryConflictVerified:false,productionDocumentsVerified:false,
    pending:['native component/source binding','complete combined native bore conflict check','hardware and moving clearances',
      'real materials and production rules','native document verification']};
}
