import { z } from 'zod';

const exteriorDimension = z.number().int().min(1).max(3000);
export const legacyCabinetSpecSchema = z.strictObject({
  widthMm: exteriorDimension,
  heightMm: exteriorDimension,
  depthMm: exteriorDimension,
  panelThicknessMm: z.number().int().min(1).max(100),
  // Legacy single opening or explicit shared-carcass sections, never both.
  shelfCount: z.number().int().min(0).max(32).optional(),
  sections: z.array(z.strictObject({
    id: z.string().regex(/^[a-z][a-z0-9-]{0,15}$/),
    openingWidthMm: exteriorDimension,
    shelfCount: z.number().int().min(0).max(32),
    shelfFrontInsetMm: z.number().int().min(0).max(2999).optional()
  })).min(2).max(4).optional(),
  shelfFrontInsetMm: z.number().int().min(0).max(2999).optional(),
  frontEdgeBandThicknessMm: z.literal([0.5, 1, 2]).optional(),
  carcassJoinery: z.literal('dowel8x30').optional(),
  back: z.literal('overlay6').optional(),
  doors: z.literal('overlay-double16').optional()
});

const doorGapDimension = z.number().min(0).max(20).refine(n => Math.round(n * 1000) / 1000 === n);
const exactMm = z.number().min(0).max(3000).refine(n => Math.round(n * 1000) / 1000 === n);
const posExactMm = z.number().positive().max(3000).refine(n => Math.round(n * 1000) / 1000 === n);
const drawerFrontSchema = z.strictObject({
  mode: z.enum(['overlay', 'inset']),
  bottomYmm: exactMm,
  heightMm: posExactMm,
  thicknessMm: legacyCabinetSpecSchema.shape.panelThicknessMm,
  gapMm: doorGapDimension.optional(),
  perimeterGapMm: doorGapDimension.optional()
});
const cabinetDrawerSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,15}$/),
  runner: z.enum(['blum-movento-760h', 'blum-tandem-560h']),
  nominalLengthMm: z.literal([250, 270, 300, 320, 350, 380, 400, 420, 450, 480, 500, 520, 550, 600]),
  boxBottomYmm: exactMm,
  boxHeightMm: z.number().int().min(40).max(600),
  sideThicknessMm: z.number().int().min(11).max(16),
  frontBackThicknessMm: z.number().int().min(8).max(32),
  bottomThicknessMm: z.number().int().min(4).max(20),
  bottomRecessMm: z.number().int().min(12).max(15),
  boxFrontZmm: exactMm.optional(),
  minDepthReserveMm: z.number().int().min(3).max(50).optional(),
  front: drawerFrontSchema.optional()
});
export const cabinetSpecSchema = legacyCabinetSpecSchema.extend({
  shelfThicknessMm: legacyCabinetSpecSchema.shape.panelThicknessMm.optional(),
  back: z.union([z.literal('overlay6'), z.strictObject({
    mode: z.enum(['overlay', 'inset']),
    perimeterInsetMm: doorGapDimension.optional(),
    thicknessMm: legacyCabinetSpecSchema.shape.panelThicknessMm
  })]).optional(),
  doors: z.union([z.literal('overlay-double16'), z.strictObject({
    mode: z.enum(['overlay-single-left', 'overlay-single-right', 'overlay-double']),
    thicknessMm: legacyCabinetSpecSchema.shape.panelThicknessMm,
    gapMm: doorGapDimension.optional(),
    perimeterGapMm: doorGapDimension.optional(),
    centerGapMm: doorGapDimension.optional()
  })]).optional(),
  drawers: z.array(cabinetDrawerSchema).min(1).max(12).optional()
});

type Millimetres = { x: number; y: number; z: number };
type Role = 'side' | 'top' | 'bottom' | 'partition' | 'shelf' | 'back' | 'door'
  | 'drawer-side' | 'drawer-front' | 'drawer-back' | 'drawer-bottom' | 'drawer-facade';
type Panel = {
  id: string;
  role: Role;
  originMm: Millimetres;
  sizeMm: Millimetres;
};

const construction = 'full-height-sides-between-sides-top-and-bottom';
const exclusions = [
  'doors', 'back', 'plinth', 'edge banding', 'drilling', 'hardware',
  'shelf fitting clearance', 'grain direction', 'sheet nesting'
];

export class CabinetGeometryError extends Error {}

type Hole = {
  panelId: string;
  entryMm: Millimetres;
  direction: Millimetres;
  diameterMm: number;
  depthMm: number;
};

function carcassDowelJoints(width: number, height: number, depth: number, t: number) {
  // Synthetic D8×30 fixture: 32 mm combined bore length. Keep 4 mm of board
  // outside each side-face bore and 4 mm between opposed end bores.
  const sideDepth = 12;
  const endDepth = 20;
  const offset = 40;
  if (t < sideDepth + 4) {
    throw new CabinetGeometryError('Dowel fixture needs at least 16 mm panel thickness.');
  }
  if (width - 2 * t < 2 * endDepth + 4) {
    throw new CabinetGeometryError('Dowel fixture needs at least 44 mm between the sides.');
  }
  if (depth < 3 * offset) {
    throw new CabinetGeometryError('Dowel fixture needs at least 120 mm cabinet depth.');
  }

  return (['left', 'right'] as const).flatMap(side => (['bottom', 'top'] as const).flatMap(horizontal =>
    (['front', 'rear'] as const).map(position => {
      const left = side === 'left';
      const entryMm = {
        x: left ? t : width - t,
        y: horizontal === 'bottom' ? t / 2 : height - t / 2,
        z: position === 'front' ? offset : depth - offset
      };
      const sideDirection = left ? -1 : 1;
      const holes: [Hole, Hole] = [
        { panelId: 'side-' + side, entryMm, direction: { x: sideDirection, y: 0, z: 0 },
          diameterMm: 8, depthMm: sideDepth },
        { panelId: horizontal, entryMm, direction: { x: -sideDirection, y: 0, z: 0 },
          diameterMm: 8, depthMm: endDepth }
      ];
      return { id: [side, horizontal, position].join('-'),
        dowel: { diameterMm: 8, lengthMm: 30 }, holes };
    })));
}

/** Nominal rectangular parts only; never accesses or mutates a BAZIS model. */
export function planCabinet(input: unknown) {
  const {
    widthMm, heightMm, depthMm, panelThicknessMm: t, shelfThicknessMm: shelfT = t, shelfCount: legacyShelfCount, sections,
    shelfFrontInsetMm: inset = 0, frontEdgeBandThicknessMm: band = 0, carcassJoinery, back, doors, drawers
  } = cabinetSpecSchema.parse(input);
  const invalid = (message: string): never => { throw new CabinetGeometryError(message); };
  if ((sections === undefined) === (legacyShelfCount === undefined))
    invalid('Specify either legacy shelfCount or explicit sections, not both.');
  if (sections && (inset !== 0 || back || doors || drawers))
    invalid('Sectioned carcass uses per-section shelf insets and currently supports open fronts/back only.');
  if (sections && new Set(sections.map(s=>s.id)).size !== sections.length)
    invalid('Section identities must be unique.');
  const shelfCount = legacyShelfCount ?? 0;
  const innerWidth = widthMm - 2 * t;
  const innerHeight = heightMm - 2 * t;
  const backThickness = back === 'overlay6' ? 6 : back?.thicknessMm ?? 0;
  const insetBack = typeof back === 'object' && back.mode === 'inset';
  const extraDepth = insetBack ? 0 : backThickness;
  const shelfDepth = depthMm - inset - (insetBack ? backThickness : 0);
  const totalClearHeight = innerHeight - shelfCount * shelfT;
  const openingCount = shelfCount + 1;
  if (innerWidth <= 0) throw new CabinetGeometryError('Width must exceed twice the panel thickness.');
  if (totalClearHeight < openingCount) {
    throw new CabinetGeometryError('Height must leave at least 1 mm in every opening after all panels.');
  }
  if (insetBack && shelfDepth <= 0) invalid('Inset back must leave positive depth.');
  if (inset >= depthMm) throw new CabinetGeometryError('Shelf front inset must be smaller than cabinet depth.');
  if (shelfCount === 0 && inset !== 0) throw new CabinetGeometryError('Shelf front inset requires at least one shelf.');
  if (band >= depthMm || (shelfCount > 0 && band >= shelfDepth)) {
    throw new CabinetGeometryError('Front band must leave positive core depth on every panel.');
  }
  if (sections && sections.reduce((sum,s)=>sum+s.openingWidthMm,0) + (sections.length-1)*t !== innerWidth)
    invalid('Section opening widths plus shared partitions must exactly equal the inner carcass width.');
  if (sections) for(const s of sections){
    const setback=s.shelfFrontInsetMm??0;
    if(innerHeight-s.shelfCount*shelfT<s.shelfCount+1)
      invalid('Section '+s.id+' has insufficient clear height for its shelves.');
    if(setback>=depthMm || (!s.shelfCount&&setback!==0) || (s.shelfCount>0&&band>=depthMm-setback))
      invalid('Section '+s.id+' has an invalid shelf inset or remaining core depth.');
  }
  const dowelJoints = carcassJoinery ? carcassDowelJoints(widthMm, heightMm, depthMm, t) : [];

  function panel(id: string, role: Role, x: number, y: number, z: number,
                 dx: number, dy: number, dz: number): Panel {
    return { id, role, originMm: { x, y, z }, sizeMm: { x: dx, y: dy, z: dz } };
  }
  const panels = [
    panel('side-left', 'side', 0, 0, 0, t, heightMm, depthMm),
    panel('side-right', 'side', widthMm - t, 0, 0, t, heightMm, depthMm),
    panel('bottom', 'bottom', t, 0, 0, innerWidth, t, depthMm),
    panel('top', 'top', t, heightMm - t, 0, innerWidth, t, depthMm)
  ];
  // Both legacy and new sections use the same integer gap allocation.
  const allocate = (count:number) => {
    const clear=innerHeight-count*shelfT, n=count+1, base=Math.floor(clear/n);
    return Array.from({length:n},(_,i)=>base+Number(i<clear%n));
  };
  const openingHeightsMm = allocate(shelfCount);
  const resolvedSections: {id:string;openingWidthMm:number;leftPanelId:string;rightPanelId:string;
    shelfPanelIds:string[];openings:{id:string;lowerPanelId:string;upperPanelId:string;
      minMm:Millimetres;maxMm:Millimetres;clearSizeMm:Millimetres}[]}[] = [];
  const unresolvedContacts: {a:string;b:string;axis:'x'|'y';planeMm:number;
    minMm:Millimetres;maxMm:Millimetres;attachment:'unresolved'}[] = [];
  const contact=(a:string,b:string,axis:'x'|'y',planeMm:number,minMm:Millimetres,maxMm:Millimetres)=>{
    unresolvedContacts.push({a,b,axis,planeMm,minMm,maxMm,attachment:'unresolved'});
  };
  if(sections){
    // One top, one bottom, two outer sides and one physical partition at each
    // internal boundary. The partition is shared, never two abutting walls.
    let x=t;
    for(const [i,s] of sections.entries()){
      x+=s.openingWidthMm;
      if(i<sections.length-1){
        const id='partition-'+(i+1);
        panels.push(panel(id,'partition',x,t,0,t,innerHeight,depthMm));
        contact(id,'bottom','y',t,{x,y:t,z:0},{x:x+t,y:t,z:depthMm});
        contact(id,'top','y',heightMm-t,{x,y:heightMm-t,z:0},{x:x+t,y:heightMm-t,z:depthMm});
        x+=t;
      }
    }
    x=t;
    for(const [i,s] of sections.entries()){
      const leftPanelId=i===0?'side-left':'partition-'+i;
      const rightPanelId=i===sections.length-1?'side-right':'partition-'+(i+1);
      const setback=s.shelfFrontInsetMm??0;
      const shelfPanelIds=Array.from({length:s.shelfCount},(_,j)=>'section-'+s.id+'-shelf-'+(j+1));
      const openings:typeof resolvedSections[number]['openings']=[];
      let y=t;
      for(const [j,gap] of allocate(s.shelfCount).entries()){
        // Common supporting depth is the intersection of floor and ceiling
        // faces. It is not a hardware clearance or rated usable volume.
        const z=(j===0&&j===s.shelfCount)?0:setback;
        const lowerPanelId=j===0?'bottom':shelfPanelIds[j-1];
        const upperPanelId=j===s.shelfCount?'top':shelfPanelIds[j];
        // noUncheckedIndexedAccess is intentional: never silently emit a
        // missing support identity, even if the gap allocator changes later.
        if(lowerPanelId===undefined||upperPanelId===undefined)
          throw new CabinetGeometryError('Missing support panel in section '+s.id);
        openings.push({id:s.id+'-opening-'+(j+1),
          lowerPanelId,upperPanelId,
          minMm:{x,y,z},maxMm:{x:x+s.openingWidthMm,y:y+gap,z:depthMm},
          clearSizeMm:{x:s.openingWidthMm,y:gap,z:depthMm-z}});
        y+=gap;
        if(j<s.shelfCount){
          const id=upperPanelId,right=x+s.openingWidthMm;
          panels.push(panel(id,'shelf',x,y,setback,s.openingWidthMm,shelfT,depthMm-setback));
          contact(id,leftPanelId,'x',x,{x,y,z:setback},{x,y:y+shelfT,z:depthMm});
          contact(id,rightPanelId,'x',right,{x:right,y,z:setback},{x:right,y:y+shelfT,z:depthMm});
          y+=shelfT;
        }
      }
      resolvedSections.push({id:s.id,openingWidthMm:s.openingWidthMm,leftPanelId,rightPanelId,shelfPanelIds,openings});
      x+=s.openingWidthMm+t;
    }
  }else{
    let y=t;
    for(const [i,gap] of openingHeightsMm.entries()){
      y+=gap;
      if(i<shelfCount){
        panels.push(panel('shelf-'+(i+1),'shelf',t,y,inset,innerWidth,shelfT,shelfDepth));
        y+=shelfT;
      }
    }
  }

  // Optional external overlays. depthMm describes the carcass, not the
  // finished envelope. Legacy overlay-double16 keeps exact 2 mm integer gaps;
  // structured doors use exact micrometre gaps and stay unmounted until fitted.
  const isLegacyDoors = doors === 'overlay-double16';
  const doorSpec = doors === undefined ? null : isLegacyDoors
    ? { mode: 'overlay-double' as const, thicknessMm: 16, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 }
    : {
        mode: doors.mode,
        thicknessMm: doors.thicknessMm,
        gapMm: doors.gapMm ?? 2,
        perimeterGapMm: doors.perimeterGapMm ?? 2,
        centerGapMm: doors.centerGapMm
      };
  if (doorSpec && doorSpec.mode !== 'overlay-double' && doorSpec.centerGapMm !== undefined) {
    throw new CabinetGeometryError('Single door does not accept centerGapMm.');
  }
  const doorThickness = doorSpec?.thicknessMm ?? 16;
  const doorStandOffUm = doorSpec ? Math.round(doorSpec.gapMm * 1000) : 2000;
  const doorPerimUm = doorSpec ? Math.round(doorSpec.perimeterGapMm * 1000) : 2000;
  const doorCenterUm = doorSpec ? Math.round((doorSpec.centerGapMm ?? 2) * 1000) : 2000;
  const doorHeightUm = heightMm * 1000 - 2 * doorPerimUm;
  const doubleSpanUm = widthMm * 1000 - 2 * doorPerimUm - doorCenterUm;
  const doorLeftUm = isLegacyDoors ? Math.floor(doubleSpanUm / 2000) * 1000 : Math.floor(doubleSpanUm / 2);
  const doorRightUm = doubleSpanUm - doorLeftUm;
  const singleDoorWidthUm = widthMm * 1000 - 2 * doorPerimUm;
  const minDoorWidthUm = doorSpec?.mode === 'overlay-double'
    ? Math.min(doorLeftUm, doorRightUm)
    : singleDoorWidthUm;
  const bandUm = Math.round(band * 1000);
  if (doorSpec && (
    (isLegacyDoors && (widthMm < 12 || heightMm < 8)) ||
    doorHeightUm <= 2 * bandUm ||
    minDoorWidthUm <= 2 * bandUm
  )) {
    throw new CabinetGeometryError('Door dimensions too small for gaps and edge bands.');
  }
  const margin = typeof back === 'object' ? back.perimeterInsetMm : undefined;
  if (margin !== undefined && (insetBack || margin >= t))
    invalid('Overlay back perimeter inset must retain overlap on all four carcass edges.');
  const rearOffset = insetBack ? t : margin ?? 0;
  const rearWidth = (widthMm * 1000 - 2 * Math.round(rearOffset * 1000)) / 1000;
  const rearHeight = (heightMm * 1000 - 2 * Math.round(rearOffset * 1000)) / 1000;
  if (back) panels.push(panel('back','back',rearOffset,rearOffset,
    insetBack ? depthMm-backThickness : depthMm,rearWidth,rearHeight,backThickness));
  const doorFrontZUm = -(doorStandOffUm + doorThickness * 1000);
  if (doorSpec) {
    if (doorSpec.mode === 'overlay-double') {
      panels.push(panel('door-left', 'door', doorPerimUm / 1000, doorPerimUm / 1000, doorFrontZUm / 1000,
        doorLeftUm / 1000, doorHeightUm / 1000, doorThickness));
      panels.push(panel('door-right', 'door', (doorPerimUm + doorLeftUm + doorCenterUm) / 1000,
        doorPerimUm / 1000, doorFrontZUm / 1000, doorRightUm / 1000, doorHeightUm / 1000, doorThickness));
    } else {
      const id = doorSpec.mode === 'overlay-single-left' ? 'door-left' : 'door-right';
      panels.push(panel(id, 'door', doorPerimUm / 1000, doorPerimUm / 1000, doorFrontZUm / 1000,
        singleDoorWidthUm / 1000, doorHeightUm / 1000, doorThickness));
    }
  }
  const roundMm = (n: number) => Math.round(n * 1000) / 1000;
  let overlayDrawerFrontZUm = 0;
  if (drawers) {
    if (new Set(drawers.map(d => d.id)).size !== drawers.length) {
      invalid('Drawer identities must be unique.');
    }
    const availDepth = depthMm - (insetBack ? backThickness : 0);
    let overlayEnvelope: { thicknessMm: number; gapMm: number } | null = null;
    for (const dr of drawers) {
      const skw = innerWidth - 42;
      const skl = dr.nominalLengthMm - 10;
      const outerW = skw + 2 * dr.sideThicknessMm;
      const sideClear = (innerWidth - outerW) / 2;
      const boxFrontZ = dr.boxFrontZmm ?? 0;
      const depthReserve = dr.minDepthReserveMm ?? 3;
      const innerDepth = skl - 2 * dr.frontBackThicknessMm;
      if (skw <= 0 || innerDepth <= 0) invalid(`Drawer ${dr.id} opening too small.`);
      if (availDepth < dr.nominalLengthMm + depthReserve + boxFrontZ) {
        invalid(`Drawer ${dr.id} exceeds available cabinet depth.`);
      }
      if (dr.boxBottomYmm < t || dr.boxBottomYmm + dr.boxHeightMm > heightMm - t) {
        invalid(`Drawer ${dr.id} box exceeds vertical carcass opening.`);
      }
      if (dr.bottomRecessMm + dr.bottomThicknessMm >= dr.boxHeightMm) {
        invalid(`Drawer ${dr.id} bottom exceeds box height.`);
      }
      const x0 = roundMm(t + sideClear);
      const y0 = dr.boxBottomYmm;
      const z0 = boxFrontZ;
      const frontBackBottomY = roundMm(y0 + dr.bottomRecessMm + dr.bottomThicknessMm);
      const frontBackHeight = roundMm(dr.boxHeightMm - dr.bottomRecessMm - dr.bottomThicknessMm);
      if (frontBackHeight <= 0) invalid(`Drawer ${dr.id} bottom exceeds box height.`);
      panels.push(
        panel(`${dr.id}-side-left`, 'drawer-side', x0, y0, z0, dr.sideThicknessMm, dr.boxHeightMm, skl),
        panel(`${dr.id}-side-right`, 'drawer-side', roundMm(x0 + outerW - dr.sideThicknessMm), y0, z0, dr.sideThicknessMm, dr.boxHeightMm, skl),
        panel(`${dr.id}-front`, 'drawer-front', roundMm(x0 + dr.sideThicknessMm), frontBackBottomY, z0, skw, frontBackHeight, dr.frontBackThicknessMm),
        panel(`${dr.id}-back`, 'drawer-back', roundMm(x0 + dr.sideThicknessMm), frontBackBottomY, roundMm(z0 + skl - dr.frontBackThicknessMm), skw, frontBackHeight, dr.frontBackThicknessMm),
        panel(`${dr.id}-bottom`, 'drawer-bottom', roundMm(x0 + dr.sideThicknessMm), roundMm(y0 + dr.bottomRecessMm), z0, skw, dr.bottomThicknessMm, skl)
      );
      if (dr.front) {
        if (dr.front.mode === 'overlay') {
          if (doorSpec) invalid('Cannot combine cabinet doors with overlay drawer fronts.');
          const gap = dr.front.gapMm ?? 2;
          const perim = dr.front.perimeterGapMm ?? 2;
          const fw = roundMm(widthMm - 2 * perim);
          if (fw <= 2 * band || dr.front.heightMm <= 2 * band || dr.front.bottomYmm + dr.front.heightMm > heightMm) {
            invalid(`Drawer ${dr.id} overlay front dimensions invalid.`);
          }
          if (overlayEnvelope && (overlayEnvelope.thicknessMm !== dr.front.thicknessMm || overlayEnvelope.gapMm !== gap)) {
            invalid('Overlay drawer fronts must share thickness and standoff gap.');
          }
          overlayEnvelope = { thicknessMm: dr.front.thicknessMm, gapMm: gap };
          const fzUm = -(Math.round(gap * 1000) + dr.front.thicknessMm * 1000);
          overlayDrawerFrontZUm = Math.min(overlayDrawerFrontZUm, fzUm);
          panels.push(panel(`${dr.id}-facade`, 'drawer-facade', perim, dr.front.bottomYmm, fzUm / 1000, fw, dr.front.heightMm, dr.front.thicknessMm));
        } else {
          const gap = dr.front.gapMm ?? 2;
          const perim = dr.front.perimeterGapMm ?? 1.5;
          const fw = roundMm(innerWidth - 2 * perim);
          if (fw <= 2 * band || dr.front.heightMm <= 2 * band ||
              dr.front.bottomYmm < t + perim || dr.front.bottomYmm + dr.front.heightMm > heightMm - t - perim) {
            invalid(`Drawer ${dr.id} inset front dimensions invalid.`);
          }
          if (boxFrontZ < dr.front.thicknessMm + gap) {
            invalid(`Drawer ${dr.id} boxFrontZmm must clear inset front thickness and gap.`);
          }
          panels.push(panel(`${dr.id}-facade`, 'drawer-facade', roundMm(t + perim), dr.front.bottomYmm, 0, fw, dr.front.heightMm, dr.front.thicknessMm));
        }
      }
    }
  }
  const doorPanels = panels.filter(p => p.role === 'door');
  const drawerFacadePanels = panels.filter(p => p.role === 'drawer-facade');
  const cutList = [
    { part: 'side', quantity: 2, faceLengthMm: heightMm, faceDepthMm: depthMm, thicknessMm: t },
    { part: 'top-bottom', quantity: 2, faceLengthMm: innerWidth, faceDepthMm: depthMm, thicknessMm: t },
    ...(sections ? [
      {part:'partition',quantity:sections.length-1,faceLengthMm:innerHeight,faceDepthMm:depthMm,thicknessMm:t},
      ...sections.filter(s=>s.shelfCount>0).map(s=>({part:'section-'+s.id+'-shelf',quantity:s.shelfCount,
        faceLengthMm:s.openingWidthMm,faceDepthMm:depthMm-(s.shelfFrontInsetMm??0),thicknessMm:shelfT}))
    ] : shelfCount === 0 ? [] : [
      { part: 'shelf', quantity: shelfCount, faceLengthMm: innerWidth, faceDepthMm: shelfDepth, thicknessMm: shelfT }
    ]),
    ...(back ? [{part:'back',quantity:1,faceLengthMm:rearHeight,faceDepthMm:rearWidth,thicknessMm:backThickness}] : []),
    ...doorPanels.map(p => ({
      part: p.id, quantity: 1, faceLengthMm: p.sizeMm.y, faceDepthMm: p.sizeMm.x, thicknessMm: doorThickness
    })),
    ...drawerFacadePanels.map(p => ({
      part: p.id, quantity: 1, faceLengthMm: p.sizeMm.y, faceDepthMm: p.sizeMm.x, thicknessMm: p.sizeMm.z
    }))
  ];
  const carcassPanels = panels.filter(p=>p.role!=='back' && p.role!=='door' && !p.role.startsWith('drawer-'));
  const doorBands = band === 0 ? [] : [...doorPanels, ...drawerFacadePanels].flatMap(p=>
    (['left','right','bottom','top'] as const).map(edge=>({
      panelId:p.id,edge,thicknessMm:band,widthMm:p.sizeMm.z,
      lengthMm:edge==='left'||edge==='right' ? p.sizeMm.y : p.sizeMm.x
    })));
  const frontProjUm = doorSpec ? doorStandOffUm + doorThickness * 1000 : -overlayDrawerFrontZUm;
  const totalDepth = (depthMm * 1000 + extraDepth * 1000 + frontProjUm) / 1000;
  return {
    schemaVersion: 1,
    purpose: 'geometry-draft-only',
    construction,
    units: 'mm',
    axes: { x: 'left-to-right', y: 'bottom-to-top', z: 'front-to-back' },
    overallMm: { x: widthMm, y: heightMm, z: totalDepth },
    ...(back || doors || overlayDrawerFrontZUm < 0 ? {carcassMm:{x:widthMm,y:heightMm,z:depthMm},
      finishedEnvelopeMm:{min:{x:0,y:0,z:doorSpec ? doorFrontZUm / 1000 : overlayDrawerFrontZUm / 1000},
        max:{x:widthMm,y:heightMm,z:depthMm+extraDepth}},
      overlayDraft:{back:back??null,doors:doors??null,doorGapMm:doorSpec?doorSpec.perimeterGapMm:null,
        doorStandOffMm:doorSpec?doorSpec.gapMm:null,
        ...(doorSpec && !isLegacyDoors && doorSpec.mode === 'overlay-double'
          ? { doorCenterGapMm: doorSpec.centerGapMm ?? 2 } : {}),
        mounted:false}} : {}),
    ...(sections ? {sectionLayout:{schemaVersion:1,kind:'shared-carcass-open-sections',
      units:'mm',sections:resolvedSections,unresolvedContacts,
      attachmentVerified:false,engineeringApproved:false,manufacturingBlankSizesVerified:false}} : {openingHeightsMm}),
    panels,
    cutList,
    ...(band || carcassJoinery ? { fabricationDraft: {
      partCores: panels.map(p => ({
        panelId: p.id,
        originMm: p.role==='back' ? {...p.originMm} : p.role==='door'
          ? {...p.originMm,x:roundMm(p.originMm.x+band),y:roundMm(p.originMm.y+band)}
          : {...p.originMm,z:roundMm(p.originMm.z+band)},
        sizeMm: p.role==='back' ? {...p.sizeMm} : p.role==='door'
          ? {...p.sizeMm,x:roundMm(p.sizeMm.x-2*band),y:roundMm(p.sizeMm.y-2*band)}
          : {...p.sizeMm,z:roundMm(p.sizeMm.z-band)}
      })),
      coreCutList: cutList.map(p => p.part==='back' ? {...p} : p.part.startsWith('door-')
        ? {...p,faceDepthMm:roundMm(p.faceDepthMm-2*band),faceLengthMm:roundMm(p.faceLengthMm-2*band)}
        : {...p,faceDepthMm:roundMm(p.faceDepthMm-band)}),
      ...(doors ? {doorBands} : {}),
      frontBands: band === 0 ? [] : carcassPanels.map(p => ({
        panelId: p.id, edge: 'front' as const, thicknessMm: band,
        lengthMm: p.role === 'side' || p.role==='partition' ? p.sizeMm.y : p.sizeMm.x, widthMm: p.role === 'shelf' ? shelfT : t
      })),
      dowelJoints
    } } : {}),
    exclusions: [...exclusions.filter(item =>
      !(band && item === 'edge banding') && !(carcassJoinery && item === 'drilling') &&
      !(back && item==='back') && !(doors && item==='doors')),
      ...(back ? ['back mounting and fasteners','back grooves'] : []),
      ...(doors ? ['hinge selection and drilling','door mounting','door swing and hardware clearance'] : []),
      ...(band ? ['non-front edge banding', 'machining allowances'] : []),
      ...(carcassJoinery ? ['shelf drilling', 'strength and fitting approval'] : []),
      ...(sections ? ['partition and shelf attachment schemes','section hardware clearances','internal joint drilling','engineering approval'] : [])]
  };
}
