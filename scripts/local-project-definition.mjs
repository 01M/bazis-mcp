// Explicit operator-authored local layout: immutable accepted assets, not remote
// paths or arbitrary geometry. Native execution is limited to separated sections.
import path from 'node:path';
import {resolveProjectPlan} from './reference-plan.mjs';
const check=(ok,message)=>{if(!ok)throw Error(message);};
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
export function compileLocalProjectDefinition(def,register,nextId){
  check(keys(def,['schemaVersion','assets','layouts'])&&def.schemaVersion===1&&
    Array.isArray(def.assets)&&def.assets.length>=1&&def.assets.length<=8&&
    Array.isArray(def.layouts)&&def.layouts.length===2,'Invalid local project definition.');
  const byId=new Map(),sources=[];
  for(const a of def.assets){
    check(keys(a,['id','family','runDirectory'])&&typeof a.id==='string'&&/^[a-z][a-z0-9_-]{0,31}$/.test(a.id)&&
      !byId.has(a.id)&&['hinged','movento'].includes(a.family)&&typeof a.runDirectory==='string'&&path.isAbsolute(a.runDirectory),
      'Invalid local project asset.');
    const asset=register(a.family,a.runDirectory);
    check(asset.family===a.family&&!sources.some(s=>s.family===asset.family&&s.file.sha256===asset.file.sha256),'Duplicate or mismatched project asset.');
    byId.set(a.id,asset);sources.push(asset);
  }
  const used=new Set();
  const projectPlans=def.layouts.map(l=>{
    check(keys(l,['sections','gapMm'])&&Array.isArray(l.sections)&&l.sections.length>=2&&l.sections.length<=4&&
      l.sections.every(id=>typeof id==='string'&&byId.has(id))&&Number.isFinite(l.gapMm)&&l.gapMm>=10&&l.gapMm<=100,'Invalid local layout.');
    const selected=l.sections.map(id=>{used.add(id);return byId.get(id);});
    const p={schemaVersion:2,projectId:nextId(),gapMm:l.gapMm,
      components:selected.map((s,i)=>({id:'section-'+(i+1),family:s.family,componentId:s.file.sha256})),
      panels:selected.reduce((n,s)=>n+s.panels,0),calculatedHoles:selected.reduce((n,s)=>n+s.calculatedHoles,0),
      interSectionJoinery:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
    resolveProjectPlan(p,sources);return p;
  });
  check(used.size===sources.length&&new Set(projectPlans.map(p=>p.projectId)).size===2&&
    JSON.stringify(def.layouts[0])!==JSON.stringify(def.layouts[1])&&
    (def.layouts[0].gapMm!==def.layouts[1].gapMm||JSON.stringify(def.layouts[0].sections)!==JSON.stringify(def.layouts[1].sections)),
    'Require two distinct layouts and no unused assets.');
  return {sources,projectPlans};
}
