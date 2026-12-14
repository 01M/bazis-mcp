import { z } from 'zod';

const dim = z.number().int().min(1).max(3000);
const mm = z.number().finite().min(0).max(3000);
export const drawerSpecSchema = z.strictObject({
  runner: z.literal('blum-tandem-560h'),
  openingWidthMm: dim,
  openingDepthMm: dim,
  openingHeightMm: dim,
  nominalLengthMm: z.literal([250,270,300,320,350,380,400,420,450,480,500,520,550,600]),
  sideThicknessMm: z.number().int().min(11).max(16),
  frontBackThicknessMm: z.number().int().min(8).max(32),
  boxHeightMm: dim,
  bottomThicknessMm: z.number().int().min(4).max(16),
  bottomRecessMm: z.number().int().min(12).max(15),
  grooveDepthMm: z.number().int().min(1).max(8),
  grooveClearanceMm: z.number().min(0).max(1),
  boxBottomYmm: mm,
  boxFrontZmm: mm
});
export class DrawerGeometryError extends Error {}
type Vec = {x:number;y:number;z:number};
const v=(x:number,y:number,z:number):Vec=>({x,y,z});

/**
 * Four-sided wooden box on concealed TANDEM 560H runners.
 * Vendor envelope: SKW=LW-42, SKL=NL-10, normal installation depth NL+3.
 * Construction (grooved bottom, front/back between sides) is an explicit
 * draft assumption, not a vendor-confirmed machining or fitting plan.
 * Reference: https://publications.blum.com/2024/catalogue/en/435/
 */
export function planDrawer(input:unknown) {
  const s=drawerSpecSchema.parse(input);
  const check=(ok:boolean,message:string)=>{if(!ok)throw new DrawerGeometryError(message);};
  const w=s.openingWidthMm-42, d=s.nominalLengthMm-10, t=s.sideThicknessMm,
    f=s.frontBackThicknessMm,h=s.boxHeightMm,g=s.grooveDepthMm,b=s.bottomThicknessMm,
    outer=w+2*t,innerDepth=d-2*f;
  const x=(s.openingWidthMm-outer)/2,y=s.boxBottomYmm,z=s.boxFrontZmm;
  const by=y+s.bottomRecessMm;
  check(w>0&&innerDepth>0,'Drawer opening too small.');
  check(s.openingDepthMm>=s.nominalLengthMm+3+z,'Insufficient depth for standard runner envelope.');
  check(y+h<=s.openingHeightMm,'Drawer box exceeds opening height.');
  check(s.bottomRecessMm+b+s.grooveClearanceMm<h,'Bottom groove does not fit box height.');
  check(g<t&&g<f,'Groove would cut through a drawer wall.');
  const part=(id:string,originMm:Vec,sizeMm:Vec)=>({id,originMm,sizeMm});
  const panels=[
    part('drawer-side-left',v(x,y,z),v(t,h,d)),
    part('drawer-side-right',v(x+outer-t,y,z),v(t,h,d)),
    part('drawer-front',v(x+t,y,z),v(w,h,f)),
    part('drawer-back',v(x+t,y,z+d-f),v(w,h,f)),
    part('drawer-bottom',v(x+t-g,by,z+f-g),v(w+2*g,b,innerDepth+2*g))
  ];
  // Define the intended groove in opening coordinates, independently of
  // BAZIS local panel axes. Intersections with the bottom are intentional.
  const grooveWidthMm=b+s.grooveClearanceMm;
  const grooves=[
    {panelId:'drawer-side-left',originMm:v(x+t-g,by,z),sizeMm:v(g,grooveWidthMm,d)},
    {panelId:'drawer-side-right',originMm:v(x+outer-t,by,z),sizeMm:v(g,grooveWidthMm,d)},
    {panelId:'drawer-front',originMm:v(x+t,by,z+f-g),sizeMm:v(w,grooveWidthMm,g)},
    {panelId:'drawer-back',originMm:v(x+t,by,z+d-f),sizeMm:v(w,grooveWidthMm,g)}
  ];
  return {
    schemaVersion:1,purpose:'drawer-geometry-draft-only',units:'mm',
    axes:{x:'left-to-right',y:'bottom-to-top',z:'front-to-back'},
    runner:{family:s.runner,nominalLengthMm:s.nominalLengthMm,quantity:2,
      lockingDevicesRequired:2,articleVerified:false,
      planningSource:'https://publications.blum.com/2024/catalogue/en/435/'},
    openingMm:v(s.openingWidthMm,s.openingHeightMm,s.openingDepthMm),
    internalWidthMm:w,boxWidthMm:outer,boxDepthMm:d,boxHeightMm:h,sideClearanceMm:x,
    construction:'four-sided-wooden-box-with-grooved-bottom',panels,grooves,
    cutList:[
      {part:'drawer-side',quantity:2,lengthMm:d,widthMm:h,thicknessMm:t},
      {part:'drawer-front-back',quantity:2,lengthMm:w,widthMm:h,thicknessMm:f},
      {part:'drawer-bottom',quantity:1,lengthMm:w+2*g,widthMm:innerDepth+2*g,thicknessMm:b}
    ],
    exclusions:['runner placement and articles','locking device mounting','rear hook holes and notches',
      'decorative front','wall joinery','edge treatment','load and motion clearance','native machining verification']
  };
}
