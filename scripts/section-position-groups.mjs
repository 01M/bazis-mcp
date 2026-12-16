// A native article position may group identical manufactured parts, never
// different local geometry, finish or machining. Conservative comparison:
// no rotated/mirrored equivalence without a calibrated shop rule.
import {equivalent} from './reference-plan.mjs';
export function verifySectionPositionGroups(parts){
 const groups=new Map();
 for(const p of parts){
  if(typeof p.articlePosition!=='string'||!p.articlePosition.trim()||!p.profile||!Array.isArray(p.drilling))throw Error('Missing part position profile.');
  const key=p.articlePosition.trim(),previous=groups.get(key);
  if(previous){
   const left=previous.drilling.slice();
   const matching=p.drilling.length===left.length&&p.drilling.every(h=>{
    const i=left.findIndex(k=>equivalent(h,k));if(i<0)return false;left.splice(i,1);return true;
   });
   if(!equivalent(p.profile,previous.profile)||!matching)throw Error('Different native part profiles share article position: '+key);
  }else groups.set(key,p);
 }
 return true;
}
export const localMachining=h=>({localEntry:h.localEntry,localDirection:h.localDirection,diameterMm:h.diameterMm,depthMm:h.depthMm,drillMode:h.drillMode});
