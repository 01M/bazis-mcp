import {isDeepStrictEqual} from 'node:util';

// Index native-independent identities. Re-numbering an unrelated part must
// not change a panel's machining diff.
function indexRecipe(recipe) {
  const panels=new Map(), holes=new Map(), grooves=new Map(), hardware=new Map();
  for (const assembly of recipe.assemblies) for (const p of assembly.panels) {
    const {designation,grooves:slots,...body}=p;
    panels.set(p.identity,body);
    (slots??[]).forEach((g,i)=>{
      const key=p.identity+'/groove/'+(g.opId??i);
      if (grooves.has(key)) throw Error('Duplicate groove identity '+key);
      grooves.set(key,g);
    });
  }
  for (const fitting of recipe.fittings??[]) {
    const {bores,...body}=fitting;
    hardware.set(fitting.id,body);
    bores.forEach((b,i)=>holes.set(fitting.id+'/'+b.panelId+'/'+i,b));
  }
  return {panels,holes,grooves,hardware};
}

export function diffMeasuredRecipes(before,after) {
  const a=indexRecipe(before), b=indexRecipe(after);
  const result={};
  for (const [index,recipe] of [[a,before],[b,after]]) {
    index.construction=new Map();
    for (const {id,spec} of recipe.assemblies) {
      const fields=['top','gola','dishwasher','applianceStack','ledChannels','ledDrivers','wardrobeRails']
        .filter(k=>spec?.[k]!==undefined);
      const sectionRails=(spec?.sections??[]).flatMap((s,i)=>s.wardrobeRails ?
        [{section:s.id??i,wardrobeRails:s.wardrobeRails}] : []);
      if (fields.length || sectionRails.length) {
        const construction=Object.fromEntries(fields.map(k=>[k,spec[k]]));
        if (sectionRails.length) construction.sectionRails=sectionRails;
        const adapters=[spec,...(spec.sections??[])].flatMap(s=>s.drawers??[])
          .filter(d=>d.front?.adapter).map(d=>({drawerId:d.id,...d.front.adapter}));
        if (adapters.length) construction.adapters=adapters;
        index.construction.set(id,construction);
      }
    }
  }
  for (const kind of Object.keys(a)) {
    if (kind==='construction' && !a[kind].size && !b[kind].size) continue;
    const group={added:[],removed:[],changed:[],unchanged:[]};
    for (const [id,prev] of a[kind]) {
      if (!b[kind].has(id)) group.removed.push({id,before:prev});
      else if (isDeepStrictEqual(prev,b[kind].get(id))) group.unchanged.push(id);
      else group.changed.push({id,before:prev,after:b[kind].get(id)});
    }
    for (const [id,next] of b[kind]) if (!a[kind].has(id)) group.added.push({id,after:next});
    result[kind]=group;
  }
  return result;
}
