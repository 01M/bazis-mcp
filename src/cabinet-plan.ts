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
const plinthSchema = z.strictObject({
  heightMm: z.number().int().min(10).max(500),
  frontInsetMm: exactMm,
  thicknessMm: legacyCabinetSpecSchema.shape.panelThicknessMm.optional(),
  sideMode: z.enum(['between-sides', 'under-sides']).optional()
});
const groovedBackSchema = z.strictObject({
  mode: z.literal('grooved'),
  thicknessMm: z.number().int().min(3).max(16),
  rearOffsetMm: posExactMm,
  grooveDepthMm: posExactMm,
  grooveWidthMm: posExactMm.optional(),
  clearanceMm: exactMm.optional(),
  stoppedSides: z.boolean().optional(),
  name: z.string().trim().min(1).max(64).optional(),
  sign: z.string().trim().min(1).max(32).optional()
});
const doorSchema = z.strictObject({
    mode: z.enum(['overlay-single-left', 'overlay-single-right', 'overlay-double']),
    thicknessMm: legacyCabinetSpecSchema.shape.panelThicknessMm,
    gapMm: doorGapDimension.optional(),
    perimeterGapMm: doorGapDimension.optional(),
    centerGapMm: doorGapDimension.optional()
  });
const allowance = z.number().int().min(0).max(3000);
const stockThickness = legacyCabinetSpecSchema.shape.panelThicknessMm;
const builtInFields = {
  fillers: z.array(z.strictObject({
    side:z.enum(['left','right']), widthMm:exteriorDimension,
    thicknessMm:stockThickness.optional(), setbackMm:allowance.optional()
  })).min(1).max(2).optional(),
  countertop: z.strictObject({
    thicknessMm:stockThickness, leftMm:allowance.optional(), rightMm:allowance.optional(),
    frontMm:allowance.optional(), rearMm:allowance.optional(),
    cutouts:z.array(z.strictObject({
      id:z.string().regex(/^[a-z][a-z0-9-]{0,15}$/),
      xMm:allowance, frontMm:allowance, widthMm:exteriorDimension, depthMm:exteriorDimension,
      clearanceBelowMm:allowance.optional()
    })).max(16).optional()
  }).optional(),
  niche:z.strictObject({
    widthMm:exteriorDimension, depthMm:exteriorDimension,
    leftGapMm:allowance.optional(),rightGapMm:allowance.optional(),
    frontGapMm:allowance.optional(),rearGapMm:allowance.optional()
  }).optional()
};
export const cabinetSpecSchema = legacyCabinetSpecSchema.extend({
  ...builtInFields,
  shelfThicknessMm: legacyCabinetSpecSchema.shape.panelThicknessMm.optional(),
  plinth: plinthSchema.optional(),
  sections: z.array(z.strictObject({
    id: z.string().regex(/^[a-z][a-z0-9-]{0,15}$/),
    openingWidthMm: exteriorDimension,
    shelfCount: z.number().int().min(0).max(32),
    shelfFrontInsetMm: z.number().int().min(0).max(2999).optional(),
    doors: doorSchema.optional(),
    clearHeights: z.array(posExactMm).min(1).max(33).optional(),
    drawers: z.array(cabinetDrawerSchema).min(1).max(12).optional()
  })).min(2).max(4).optional(),
  back: z.union([z.literal('overlay6'), z.strictObject({
    mode: z.enum(['overlay', 'inset']),
    perimeterInsetMm: doorGapDimension.optional(),
    thicknessMm: legacyCabinetSpecSchema.shape.panelThicknessMm
  }), groovedBackSchema]).optional(),
  doors: z.union([z.literal('overlay-double16'), doorSchema]).optional(),
  drawers: z.array(cabinetDrawerSchema).min(1).max(12).optional()
});

type Millimetres = { x: number; y: number; z: number };
type Role = 'filler' | 'countertop' | 'side' | 'top' | 'bottom' | 'partition' | 'shelf' | 'back' | 'door' | 'plinth'
  | 'drawer-side' | 'drawer-front' | 'drawer-back' | 'drawer-bottom' | 'drawer-facade';
type Panel = {
  id: string;
  role: Role;
  originMm: Millimetres;
  sizeMm: Millimetres;
};
type BackGroove = {
  through?: true;
  panelId: string;
  name: string;
  sign: string;
  widthMm: number;
  depthMm: number;
  rearOffsetMm: number;
  stopped: boolean;
  worldMinMm: [number, number, number];
  worldMaxMm: [number, number, number];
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
    fillers=[], countertop, niche, widthMm, heightMm, depthMm, panelThicknessMm: t, shelfThicknessMm: shelfT = t, plinth, shelfCount: legacyShelfCount, sections,
    shelfFrontInsetMm: inset = 0, frontEdgeBandThicknessMm: band = 0, carcassJoinery, back, doors, drawers
  } = cabinetSpecSchema.parse(input);
  const invalid = (message: string): never => { throw new CabinetGeometryError(message); };
  const roundMm = (n: number) => Math.round(n * 1000) / 1000;
  const toUm = (n: number) => Math.round(n * 1000);
  if ((sections === undefined) === (legacyShelfCount === undefined))
    invalid('Specify either legacy shelfCount or explicit sections, not both.');
  if (sections && (inset !== 0 || back === 'overlay6' || doors === 'overlay-double16' || drawers))
    invalid('Sectioned carcass uses per-section shelf insets/drawers and structured back/doors options.');
  if (sections && new Set(sections.map(s=>s.id)).size !== sections.length)
    invalid('Section identities must be unique.');
  const shelfCount = legacyShelfCount ?? 0;
  const plinthH = plinth?.heightMm ?? 0;
  const plinthT = plinth ? (plinth.thicknessMm ?? t) : 0;
  const plinthSideMode = plinth?.sideMode ?? 'between-sides';
  const carcassBottomY = plinthH;
  const carcassSideStartY = plinth && plinthSideMode === 'under-sides' ? carcassBottomY : 0;
  const carcassSideHeight = heightMm - carcassSideStartY;
  const innerWidth = widthMm - 2 * t;
  const innerHeight = heightMm - carcassBottomY - 2 * t;
  const backThickness = back === 'overlay6' ? 6 : back?.thicknessMm ?? 0;
  const insetBack = typeof back === 'object' && back.mode === 'inset';
  const groovedBack = typeof back === 'object' && back.mode === 'grooved';
  if (carcassJoinery && (plinth || groovedBack)) {
    invalid('Legacy dowel8x30 fixture does not support plinth or grooved back.');
  }
  if (plinth) {
    if (toUm(plinth.frontInsetMm) + plinthT * 1000 > depthMm * 1000) {
      invalid('Plinth front inset and thickness exceed cabinet depth.');
    }
    if (innerHeight < 1) {
      invalid('Height must leave positive carcass interior above plinth.');
    }
  }
  let grooveW = 0, grooveD = 0, grooveRearOff = 0, grooveClear = 0, grooveMinZ = depthMm, grooveMaxZ = depthMm;
  let grooveStoppedSides = true, grooveName = '', grooveSign = '';
  if (groovedBack) {
    grooveW = back.grooveWidthMm ?? backThickness;
    grooveD = back.grooveDepthMm;
    grooveRearOff = back.rearOffsetMm;
    grooveClear = back.clearanceMm ?? 0;
    grooveStoppedSides = back.stoppedSides ?? true;
    grooveName = back.name ?? 'Паз под заднюю стенку';
    grooveSign = back.sign ?? `П${grooveW}x${grooveD}`;
    if (grooveW < backThickness - 1e-6 || grooveW > backThickness + 2 + 1e-6) {
      invalid('Groove width must be between back thickness and back thickness + 2 mm.');
    }
    if (grooveD < 2 - 1e-6 || t - grooveD < 4 - 1e-6) {
      invalid('Groove depth must be at least 2 mm and leave at least 4 mm remaining panel wall.');
    }
    if (grooveRearOff < 4 - 1e-6) {
      invalid('Groove rear offset must leave at least 4 mm rear lip behind the groove.');
    }
    if (grooveClear < 0 || grooveClear > 2 + 1e-6 || grooveClear >= grooveD - 1e-6) {
      invalid('Groove clearance must be in [0, 2] mm and strictly smaller than groove depth.');
    }
    grooveMaxZ = roundMm(depthMm - grooveRearOff);
    grooveMinZ = roundMm(grooveMaxZ - grooveW);
    if (grooveMinZ <= 0) {
      invalid('Grooved back position leaves non-positive usable cabinet depth.');
    }
  }
  const extraDepth = (insetBack || groovedBack) ? 0 : backThickness;
  const usableDepth = groovedBack ? grooveMinZ : insetBack ? depthMm - backThickness : depthMm;
  const shelfDepth = roundMm(usableDepth - inset);
  const totalClearHeight = innerHeight - shelfCount * shelfT;
  const openingCount = shelfCount + 1;
  if (innerWidth <= 0) throw new CabinetGeometryError('Width must exceed twice the panel thickness.');
  if (totalClearHeight < openingCount) {
    throw new CabinetGeometryError('Height must leave at least 1 mm in every opening after all panels.');
  }
  if ((insetBack || groovedBack) && shelfDepth <= 0) invalid('Rear panel leaves non-positive shelf depth.');
  if (inset >= usableDepth) throw new CabinetGeometryError('Shelf front inset must be smaller than usable cabinet depth.');
  if (shelfCount === 0 && inset !== 0) throw new CabinetGeometryError('Shelf front inset requires at least one shelf.');
  if (band >= depthMm || (shelfCount > 0 && band >= shelfDepth)) {
    throw new CabinetGeometryError('Front band must leave positive core depth on every panel.');
  }
  if (sections && sections.reduce((sum,s)=>sum+s.openingWidthMm,0) + (sections.length-1)*t !== innerWidth)
    invalid('Section opening widths plus shared partitions must exactly equal the inner carcass width.');
  if (sections) for(const s of sections){
    const setback=s.shelfFrontInsetMm??0;
    if(s.clearHeights){
      if(s.clearHeights.length!==s.shelfCount+1)
        invalid('Section '+s.id+' clearHeights count must equal shelfCount + 1.');
      const sumUm=s.clearHeights.reduce((acc,v)=>acc+toUm(v),0)+s.shelfCount*shelfT*1000;
      if(sumUm!==innerHeight*1000)
        invalid('Section '+s.id+' clearHeights do not close inner carcass height.');
    } else if(innerHeight-s.shelfCount*shelfT<s.shelfCount+1)
      invalid('Section '+s.id+' has insufficient clear height for its shelves.');
    if(setback>=usableDepth || (!s.shelfCount&&setback!==0) || (s.shelfCount>0&&band>=usableDepth-setback))
      invalid('Section '+s.id+' has an invalid shelf inset or remaining core depth.');
  }
  const dowelJoints = carcassJoinery ? carcassDowelJoints(widthMm, heightMm, depthMm, t) : [];

  function panel(id: string, role: Role, x: number, y: number, z: number,
                 dx: number, dy: number, dz: number): Panel {
    return { id, role, originMm: { x, y, z }, sizeMm: { x: dx, y: dy, z: dz } };
  }
  const panels = [
    panel('side-left', 'side', 0, carcassSideStartY, 0, t, carcassSideHeight, depthMm),
    panel('side-right', 'side', widthMm - t, carcassSideStartY, 0, t, carcassSideHeight, depthMm),
    panel('bottom', 'bottom', t, carcassBottomY, 0, innerWidth, t, depthMm),
    panel('top', 'top', t, heightMm - t, 0, innerWidth, t, depthMm)
  ];
  if (plinth) {
    const plinthX = plinthSideMode === 'under-sides' ? 0 : t;
    const plinthW = plinthSideMode === 'under-sides' ? widthMm : innerWidth;
    panels.push(panel('plinth', 'plinth', plinthX, 0, plinth.frontInsetMm, plinthW, plinthH, plinthT));
  }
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
        panels.push(panel(id,'partition',x,carcassBottomY+t,0,t,innerHeight,usableDepth));
        contact(id,'bottom','y',carcassBottomY+t,{x,y:carcassBottomY+t,z:0},{x:x+t,y:carcassBottomY+t,z:usableDepth});
        contact(id,'top','y',heightMm-t,{x,y:heightMm-t,z:0},{x:x+t,y:heightMm-t,z:usableDepth});
        x+=t;
      }
    }
    x=t;
    for(const [i,s] of sections.entries()){
      const leftPanelId=i===0?'side-left':'partition-'+i;
      const rightPanelId=i===sections.length-1?'side-right':'partition-'+(i+1);
      const setback=s.shelfFrontInsetMm??0;
      const secShelfDepth=roundMm(usableDepth-setback);
      const shelfPanelIds=Array.from({length:s.shelfCount},(_,j)=>'section-'+s.id+'-shelf-'+(j+1));
      const openings:typeof resolvedSections[number]['openings']=[];
      const gaps=s.clearHeights??allocate(s.shelfCount);
      let yUm=(carcassBottomY+t)*1000;
      for(const [j,gap] of gaps.entries()){
        const y=yUm/1000;
        const gapUm=toUm(gap);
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
          minMm:{x,y,z},maxMm:{x:x+s.openingWidthMm,y:(yUm+gapUm)/1000,z:usableDepth},
          clearSizeMm:{x:s.openingWidthMm,y:gap,z:roundMm(usableDepth-z)}});
        yUm+=gapUm;
        if(j<s.shelfCount){
          const shelfY=yUm/1000;
          const id=upperPanelId,right=x+s.openingWidthMm;
          panels.push(panel(id,'shelf',x,shelfY,setback,s.openingWidthMm,shelfT,secShelfDepth));
          contact(id,leftPanelId,'x',x,{x,y:shelfY,z:setback},{x,y:roundMm(shelfY+shelfT),z:usableDepth});
          contact(id,rightPanelId,'x',right,{x:right,y:shelfY,z:setback},{x:right,y:roundMm(shelfY+shelfT),z:usableDepth});
          yUm+=shelfT*1000;
        }
      }
      resolvedSections.push({id:s.id,openingWidthMm:s.openingWidthMm,leftPanelId,rightPanelId,shelfPanelIds,openings});
      x+=s.openingWidthMm+t;
    }
  }else{
    let y=carcassBottomY+t;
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
  const doorSpec = isLegacyDoors ? {perimeterGapMm:2,gapMm:2,mode:'overlay-double',centerGapMm:2} : doors;

  const margin = typeof back === 'object' && back.mode !== 'grooved' ? back.perimeterInsetMm : undefined;
  if (margin !== undefined && (insetBack || margin >= t))
    invalid('Overlay back perimeter inset must retain overlap on all four carcass edges.');
  let rearWidth = 0, rearHeight = 0;
  const backGrooves: BackGroove[] = [];
  if (groovedBack) {
    const backX = roundMm(t - grooveD + grooveClear);
    const backY = roundMm(carcassBottomY + t - grooveD + grooveClear);
    const backZ = roundMm(grooveMinZ + (grooveW - backThickness) / 2);
    rearWidth = roundMm(innerWidth + 2 * (grooveD - grooveClear));
    rearHeight = roundMm(innerHeight + 2 * (grooveD - grooveClear));
    panels.push(panel('back', 'back', backX, backY, backZ, rearWidth, rearHeight, backThickness));
    const sideMinY = grooveStoppedSides ? roundMm(carcassBottomY + t - grooveD) : carcassSideStartY;
    const sideMaxY = grooveStoppedSides ? roundMm(heightMm - t + grooveD) : heightMm;
    backGrooves.push(
      {
        panelId: 'side-left', name: grooveName, sign: grooveSign,
        widthMm: grooveW, depthMm: grooveD, rearOffsetMm: grooveRearOff, stopped: grooveStoppedSides,
        worldMinMm: [roundMm(t - grooveD), sideMinY, grooveMinZ],
        worldMaxMm: [t, sideMaxY, grooveMaxZ]
      },
      {
        panelId: 'side-right', name: grooveName, sign: grooveSign,
        widthMm: grooveW, depthMm: grooveD, rearOffsetMm: grooveRearOff, stopped: grooveStoppedSides,
        worldMinMm: [roundMm(widthMm - t), sideMinY, grooveMinZ],
        worldMaxMm: [roundMm(widthMm - t + grooveD), sideMaxY, grooveMaxZ]
      },
      {
        panelId: 'bottom', name: grooveName, sign: grooveSign,
        widthMm: grooveW, depthMm: grooveD, rearOffsetMm: grooveRearOff, stopped: false,
        worldMinMm: [t, roundMm(carcassBottomY + t - grooveD), grooveMinZ],
        worldMaxMm: [roundMm(widthMm - t), roundMm(carcassBottomY + t), grooveMaxZ]
      },
      {
        panelId: 'top', name: grooveName, sign: grooveSign,
        widthMm: grooveW, depthMm: grooveD, rearOffsetMm: grooveRearOff, stopped: false,
        worldMinMm: [t, roundMm(heightMm - t), grooveMinZ],
        worldMaxMm: [roundMm(widthMm - t), roundMm(heightMm - t + grooveD), grooveMaxZ]
      }
    );
  } else if (back) {
    const rearOffset = insetBack ? t : margin ?? 0;
    rearWidth = (widthMm * 1000 - 2 * Math.round(rearOffset * 1000)) / 1000;
    rearHeight = ((heightMm - carcassBottomY) * 1000 - 2 * Math.round(rearOffset * 1000)) / 1000;
    panels.push(panel('back', 'back', rearOffset, roundMm(carcassBottomY + rearOffset),
      insetBack ? depthMm - backThickness : depthMm, rearWidth, rearHeight, backThickness));
  }

  const hasDoors = !!doors || sections?.some(sec => sec.doors);
  if (doors && sections?.some(sec => sec.doors)) invalid('Duplicate door coverage.');
  const fronts = [{ doors, start: 0, span: widthMm as number, suffix: '' }];
  let cursor = 0;
  for (const [i, sec] of (sections ?? []).entries()) {
    const span = sec.openingWidthMm + t + (i === 0 || i === sections!.length - 1 ? t / 2 : 0);
    if (sec.doors) {
      if (sec.drawers?.some(dr => dr.front?.mode === 'overlay')) invalid('Overlapping section fronts.');
      fronts.push({ doors:sec.doors, start:cursor, span, suffix:'-' + sec.id });
    }
    cursor += span;
  }
  for (const { doors, start, span, suffix } of fronts) {
    if (!doors) continue;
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
    const doorBottomYUm = carcassBottomY * 1000 + doorPerimUm;
    const doorHeightUm = (heightMm - carcassBottomY) * 1000 - 2 * doorPerimUm;
    const doubleSpanUm = span * 1000 - 2 * doorPerimUm - doorCenterUm;
    const doorLeftUm = isLegacyDoors ? Math.floor(doubleSpanUm / 2000) * 1000 : Math.floor(doubleSpanUm / 2);
    const doorRightUm = doubleSpanUm - doorLeftUm;
    const singleDoorWidthUm = span * 1000 - 2 * doorPerimUm;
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
    const doorFrontZUm = -(doorStandOffUm + doorThickness * 1000);
    if (doorSpec) {
      if (doorSpec.mode === 'overlay-double') {
        panels.push(panel('door-left'+suffix, 'door', roundMm(start + doorPerimUm / 1000), doorBottomYUm / 1000, doorFrontZUm / 1000,
          doorLeftUm / 1000, doorHeightUm / 1000, doorThickness));
        panels.push(panel('door-right'+suffix, 'door', roundMm(start + (doorPerimUm + doorLeftUm + doorCenterUm) / 1000),
          doorBottomYUm / 1000, doorFrontZUm / 1000, doorRightUm / 1000, doorHeightUm / 1000, doorThickness));
      } else {
        const id = doorSpec.mode === 'overlay-single-left' ? 'door-left' : 'door-right';
        panels.push(panel(id+suffix, 'door', roundMm(start + doorPerimUm / 1000), doorBottomYUm / 1000, doorFrontZUm / 1000,
          singleDoorWidthUm / 1000, doorHeightUm / 1000, doorThickness));
      }
    }
  }
  let overlayDrawerFrontZUm = 0;
  const drawerGroups: { list: z.infer<typeof cabinetDrawerSchema>[]; sectionX: number; sectionWidth: number;
    overlayLeftX: number; overlayRightX: number }[] = [];
  if (drawers) {
    drawerGroups.push({ list: drawers, sectionX: t, sectionWidth: innerWidth, overlayLeftX: 0, overlayRightX: widthMm });
  } else if (sections) {
    let sx = t;
    for (const [i, s] of sections.entries()) {
      if (s.drawers?.length) {
        drawerGroups.push({
          list: s.drawers,
          sectionX: sx,
          sectionWidth: s.openingWidthMm,
          overlayLeftX: i === 0 ? 0 : roundMm(sx - t / 2),
          overlayRightX: i === sections.length - 1 ? widthMm : roundMm(sx + s.openingWidthMm + t / 2)
        });
      }
      sx += s.openingWidthMm + t;
    }
  }
  if (drawerGroups.length > 0) {
    const seenDrawerIds = new Set<string>();
    const availDepth = usableDepth;
    let overlayEnvelope: { thicknessMm: number; gapMm: number } | null = null;
    for (const group of drawerGroups) {
      for (const dr of group.list) {
        if (seenDrawerIds.has(dr.id)) invalid('Drawer identities must be unique.');
        seenDrawerIds.add(dr.id);
        const skw = group.sectionWidth - 42;
        const skl = dr.nominalLengthMm - 10;
        const outerW = skw + 2 * dr.sideThicknessMm;
        const sideClear = (group.sectionWidth - outerW) / 2;
        const boxFrontZ = dr.boxFrontZmm ?? 0;
        const depthReserve = dr.minDepthReserveMm ?? 3;
        const innerDepth = skl - 2 * dr.frontBackThicknessMm;
        if (skw <= 0 || innerDepth <= 0) invalid(`Drawer ${dr.id} opening too small.`);
        if (availDepth < dr.nominalLengthMm + depthReserve + boxFrontZ) {
          invalid(`Drawer ${dr.id} exceeds available cabinet depth.`);
        }
        if (dr.boxBottomYmm < carcassBottomY + t || dr.boxBottomYmm + dr.boxHeightMm > heightMm - t) {
          invalid(`Drawer ${dr.id} box exceeds vertical carcass opening.`);
        }
        if (dr.bottomRecessMm + dr.bottomThicknessMm >= dr.boxHeightMm) {
          invalid(`Drawer ${dr.id} bottom exceeds box height.`);
        }
        const x0 = roundMm(group.sectionX + sideClear);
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
            const fx = roundMm(group.overlayLeftX + perim);
            const fw = roundMm(group.overlayRightX - group.overlayLeftX - 2 * perim);
            if (fw <= 2 * band || dr.front.heightMm <= 2 * band ||
                dr.front.bottomYmm < carcassBottomY || dr.front.bottomYmm + dr.front.heightMm > heightMm) {
              invalid(`Drawer ${dr.id} overlay front dimensions invalid.`);
            }
            if (overlayEnvelope && (overlayEnvelope.thicknessMm !== dr.front.thicknessMm || overlayEnvelope.gapMm !== gap)) {
              invalid('Overlay drawer fronts must share thickness and standoff gap.');
            }
            overlayEnvelope = { thicknessMm: dr.front.thicknessMm, gapMm: gap };
            const fzUm = -(Math.round(gap * 1000) + dr.front.thicknessMm * 1000);
            overlayDrawerFrontZUm = Math.min(overlayDrawerFrontZUm, fzUm);
            panels.push(panel(`${dr.id}-facade`, 'drawer-facade', fx, dr.front.bottomYmm, fzUm / 1000, fw, dr.front.heightMm, dr.front.thicknessMm));
          } else {
            const gap = dr.front.gapMm ?? 2;
            const perim = dr.front.perimeterGapMm ?? 1.5;
            const fw = roundMm(group.sectionWidth - 2 * perim);
            if (fw <= 2 * band || dr.front.heightMm <= 2 * band ||
                dr.front.bottomYmm < carcassBottomY + t + perim || dr.front.bottomYmm + dr.front.heightMm > heightMm - t - perim) {
              invalid(`Drawer ${dr.id} inset front dimensions invalid.`);
            }
            if (boxFrontZ < dr.front.thicknessMm + gap) {
              invalid(`Drawer ${dr.id} boxFrontZmm must clear inset front thickness and gap.`);
            }
            panels.push(panel(`${dr.id}-facade`, 'drawer-facade', roundMm(group.sectionX + perim), dr.front.bottomYmm, 0, fw, dr.front.heightMm, dr.front.thicknessMm));
          }
        }
      }
    }
  }
  const left = Math.max(countertop?.leftMm ?? 0, fillers.find(f=>f.side==='left')?.widthMm ?? 0);
  const right = Math.max(countertop?.rightMm ?? 0, fillers.find(f=>f.side==='right')?.widthMm ?? 0);
  if (new Set(fillers.map(f=>f.side)).size!==fillers.length) invalid('Duplicate filler side');
  for (const f of fillers) {
    const z=f.setbackMm??0, ft=f.thicknessMm??t;
    if (z+ft>depthMm) invalid('Filler exceeds carcass depth');
    panels.push(panel('filler-'+f.side,'filler',f.side==='left'?-f.widthMm:widthMm,
      carcassBottomY,z,f.widthMm,heightMm-carcassBottomY,ft));
  }
  const openings:BackGroove[]=[];
  if (countertop) {
    const {leftMm:l=0,rightMm:r=0,frontMm:f=0,rearMm:b=0,thicknessMm:ct}=countertop;
    panels.push(panel('countertop','countertop',-l,heightMm,-f,widthMm+l+r,ct,depthMm+b+f));
    const seen=new Set<string>();
    for (const hole of countertop.cutouts??[]) {
      const x=hole.xMm-l,z=hole.frontMm-f,x1=x+hole.widthMm,z1=z+hole.depthMm;
      const clearance=hole.clearanceBelowMm??0;
      if (seen.has(hole.id) || x<=t || x1>=widthMm-t || z<=band || z1>=usableDepth ||
          clearance>innerHeight || openings.some(g=>x<=g.worldMaxMm[0] && x1>=g.worldMinMm[0] &&
            z<=g.worldMaxMm[2] && z1>=g.worldMinMm[2])) invalid('Invalid or overlapping countertop opening');
      seen.add(hole.id);
      for (const part of panels) {
        if (part.id==='top' || part.id==='countertop') continue;
        const o=part.originMm,d=part.sizeMm;
        if ((o.y+d.y>=heightMm-t && part.role==='partition') || o.y+d.y>heightMm-t-clearance) {
          if (x<o.x+d.x && x1>o.x && z<o.z+d.z && z1>o.z)
            invalid('Countertop opening obstructed by '+part.id);
        }
      }
      for (const [panelId,y,depth] of [['countertop',heightMm,ct],['top',heightMm-t,t]] as const) {
        openings.push({panelId,through:true,name:'Cutout '+hole.id,
          sign:['RECT',hole.id,hole.xMm,hole.frontMm,hole.widthMm,hole.depthMm,depth].join('-'),
          widthMm:hole.depthMm,depthMm:depth,rearOffsetMm:depthMm-z1,stopped:true,
          worldMinMm:[x,y,z],worldMaxMm:[x1,y+depth,z1]});
      }
    }
  }
  const doorPanels = panels.filter(p => p.role === 'door');
  const drawerFacadePanels = panels.filter(p => p.role === 'drawer-facade');
  const plinthPanel = panels.find(p => p.role === 'plinth') ?? null;
  const cutList = [
    ...panels.filter(p=>p.role==='countertop'||p.role==='filler').map(p=>({
      part:p.id,quantity:1,faceLengthMm:p.sizeMm.x,
      faceDepthMm:p.role==='countertop'?p.sizeMm.z:p.sizeMm.y,
      thicknessMm:p.role==='countertop'?p.sizeMm.y:p.sizeMm.z
    })),
    { part: 'side', quantity: 2, faceLengthMm: carcassSideHeight, faceDepthMm: depthMm, thicknessMm: t },
    { part: 'top-bottom', quantity: 2, faceLengthMm: innerWidth, faceDepthMm: depthMm, thicknessMm: t },
    ...(plinthPanel ? [{ part: 'plinth', quantity: 1, faceLengthMm: plinthPanel.sizeMm.x, faceDepthMm: plinthPanel.sizeMm.y, thicknessMm: plinthPanel.sizeMm.z }] : []),
    ...(sections ? [
      {part:'partition',quantity:sections.length-1,faceLengthMm:innerHeight,faceDepthMm:usableDepth,thicknessMm:t},
      ...sections.filter(s=>s.shelfCount>0).map(s=>({part:'section-'+s.id+'-shelf',quantity:s.shelfCount,
        faceLengthMm:s.openingWidthMm,faceDepthMm:roundMm(usableDepth-(s.shelfFrontInsetMm??0)),thicknessMm:shelfT}))
    ] : shelfCount === 0 ? [] : [
      { part: 'shelf', quantity: shelfCount, faceLengthMm: innerWidth, faceDepthMm: shelfDepth, thicknessMm: shelfT }
    ]),
    ...(back ? [{part:'back',quantity:1,faceLengthMm:rearHeight,faceDepthMm:rearWidth,thicknessMm:backThickness}] : []),
    ...doorPanels.map(p => ({
      part: p.id, quantity: 1, faceLengthMm: p.sizeMm.y, faceDepthMm: p.sizeMm.x, thicknessMm: p.sizeMm.z
    })),
    ...drawerFacadePanels.map(p => ({
      part: p.id, quantity: 1, faceLengthMm: p.sizeMm.y, faceDepthMm: p.sizeMm.x, thicknessMm: p.sizeMm.z
    }))
  ];
  const carcassPanels = panels.filter(p=>p.role!=='filler' && p.role!=='back' && p.role!=='door' && p.role!=='plinth' && !p.role.startsWith('drawer-'));
  const doorBands = band === 0 ? [] : [...doorPanels, ...drawerFacadePanels].flatMap(p=>
    (['left','right','bottom','top'] as const).map(edge=>({
      panelId:p.id,edge,thicknessMm:band,widthMm:p.sizeMm.z,
      lengthMm:edge==='left'||edge==='right' ? p.sizeMm.y : p.sizeMm.x
    })));
  const frontProjUm = Math.max(-overlayDrawerFrontZUm, ...doorPanels.map(p => -Math.round(p.originMm.z * 1000)));
  const frontExtent=Math.max(frontProjUm/1000,countertop?.frontMm??0);
  const rearExtent=depthMm+Math.max(extraDepth,countertop?.rearMm??0);
  const totalDepth=roundMm(frontExtent+rearExtent);
  const totalWidth=widthMm+left+right, totalHeight=heightMm+(countertop?.thicknessMm??0);
  if (niche && (totalWidth+(niche.leftGapMm??0)+(niche.rightGapMm??0)!==niche.widthMm ||
      toUm(totalDepth+(niche.frontGapMm??0)+(niche.rearGapMm??0))!==toUm(niche.depthMm)))
    invalid('Niche width or depth does not close');
  return {
    schemaVersion: 1,
    purpose: 'geometry-draft-only',
    construction,
    units: 'mm',
    axes: { x: 'left-to-right', y: 'bottom-to-top', z: 'front-to-back' },
    ...(openings.length ? {countertopOpenings:openings} : {}),
    overallMm: { x: totalWidth, y: totalHeight, z: totalDepth },
    ...(plinth ? { plinthDraft: { heightMm: plinthH, frontInsetMm: plinth.frontInsetMm, thicknessMm: plinthT, sideMode: plinthSideMode } } : {}),
    ...(backGrooves.length ? { backGrooves } : {}),
    ...(countertop || fillers.length || back || hasDoors || overlayDrawerFrontZUm < 0 ? {carcassMm:{x:widthMm,y:heightMm,z:depthMm},
      finishedEnvelopeMm:{min:{x:left?-left:0,y:0,z:frontExtent?-frontExtent:0},
        max:{x:widthMm+right,y:totalHeight,z:rearExtent}},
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
        originMm: p.role==='filler' || p.role==='back' || p.role==='plinth' ? {...p.originMm} : p.role==='door'
          ? {...p.originMm,x:roundMm(p.originMm.x+band),y:roundMm(p.originMm.y+band)}
          : {...p.originMm,z:roundMm(p.originMm.z+band)},
        sizeMm: p.role==='filler' || p.role==='back' || p.role==='plinth' ? {...p.sizeMm} : p.role==='door'
          ? {...p.sizeMm,x:roundMm(p.sizeMm.x-2*band),y:roundMm(p.sizeMm.y-2*band)}
          : {...p.sizeMm,z:roundMm(p.sizeMm.z-band)}
      })),
      coreCutList: cutList.map(p => p.part.startsWith('filler-') || p.part==='back' || p.part==='plinth' ? {...p} : p.part.startsWith('door-')
        ? {...p,faceDepthMm:roundMm(p.faceDepthMm-2*band),faceLengthMm:roundMm(p.faceLengthMm-2*band)}
        : {...p,faceDepthMm:roundMm(p.faceDepthMm-band)}),
      ...(hasDoors ? {doorBands} : {}),
      frontBands: band === 0 ? [] : carcassPanels.map(p => ({
        panelId: p.id, edge: 'front' as const, thicknessMm: band,
        lengthMm: p.role === 'side' || p.role==='partition' ? p.sizeMm.y : p.sizeMm.x, widthMm: p.role === 'shelf' ? shelfT : t
      })),
      dowelJoints
    } } : {}),
    exclusions: [...exclusions.filter(item =>
      !(band && item === 'edge banding') && !(carcassJoinery && item === 'drilling') &&
      !(back && item==='back') && !(hasDoors && item==='doors') && !(plinth && item==='plinth')),
      ...(back ? ['back mounting and fasteners', ...(groovedBack ? [] : ['back grooves'])] : []),
      ...(hasDoors ? ['hinge selection and drilling','door mounting','door swing and hardware clearance'] : []),
      ...(band ? ['non-front edge banding', 'machining allowances'] : []),
      ...(carcassJoinery ? ['shelf drilling', 'strength and fitting approval'] : []),
      ...(sections ? ['partition and shelf attachment schemes','section hardware clearances','internal joint drilling','engineering approval'] : [])]
  };
}
