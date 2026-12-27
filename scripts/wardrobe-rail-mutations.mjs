const profile='W1 width and load are closed product intervals with a bound two-sided mechanism';
const datum='W2 finished planes, profile top and lowest floor govern clothing compliance';
const gravity='W3 arms rotate continuously while the rail, handle and clothing stay vertical';
const motion='W4 parked owner doors, moving drawers, walls and independent neighbouring rails block travel';
const replay='W5 replay locks references and verdict, installation includes garments but shipping is unloaded';
const opening='scripts/opening-kinematics.mjs',compliance='scripts/measured-compliance.mjs';
const delivery='scripts/delivery-erection.mjs',room='scripts/room-envelope.mjs';

export const wardrobeRailMutations=[
  ['min-span',profile,'p.minWidthMm<=width','true'],
  ['max-span',profile,'width<=p.maxWidthMm','true'],
  ['min-load',profile,'p.minLoadKg<=load','true'],
  ['max-load',profile,'load<=p.maxLoadKg','true'],
  ['source',profile,'token(p.sourceRef)','true'],
  ['kind',profile,'p.kind===kind','true'],
  ['motion-article',profile,'m.productArticle===p.article','true'],
  ['sweep',profile,'m.sweepDeg<=180','true'],
  ['arms-fit',profile,'m.armWidthMm<=v.widthMm','true'],
  ['envelope-width',profile,'h.widthMm<=length','true'],
  ['duplicate',profile,'!ids.has(rail?.id)','true'],
  ['support-source',profile,'token(v.article)','true'],
  ['lowest-floor',datum,'Math.min(...room.levels.map(row=>row.floorYMm))','Math.max(...room.levels.map(row=>row.floorYMm))'],
  ['floor-tolerance',datum,'-room.toleranceMm);','+room.toleranceMm);'],
  ['level',datum,'asm.blockOriginMm[1]+rail.axisYmm','rail.axisYmm'],
  ['door-plane',datum,'rear-p.worldMaxMm[k]','rear-p.worldMinMm[k]'],
  ['bottom-face',datum,'lowerYmm=bottom.worldMaxMm[1]','lowerYmm=bottom.worldMinMm[1]'],
  ['top-face',datum,'upperYmm=top.worldMinMm[1]','upperYmm=top.worldMaxMm[1]'],
  ['ignore-profile',datum,'r.axisMm[1]+r.productRef.profileHeightMm/2','r.axisMm[1]',compliance],
  ['high-floor',datum,'Math.min(...room.levels.map(s=>s.floorYMm))','Math.max(...room.levels.map(s=>s.floorYMm))',compliance],
  ['manual-exemption',datum,"const hasPantograph=r.kind==='pantograph'","const hasPantograph=true || r.kind==='pantograph'",compliance],
  ['drop-measurements',datum,'compartments:[...wardrobe,...manual]','compartments:manual',compliance],
  ['gravity',gravity,'const radius=span.door.translateRadius','const radius=undefined',opening],
  ['rotating-arms',gravity,"part.kind.startsWith('arm-')?undefined:profile?.armLengthMm",'profile?.armLengthMm',opening],
  ['endpoint-only',gravity,'const span=arc(body,0,deg)','const span=arc(body,deg,deg)',opening],
  ['hem',gravity,'railTopYmm-h.heightMm/2','railTopYmm-h.heightMm/2+80'],
  ['handle',gravity,'y-m.handleLengthMm/2','y-m.handleLengthMm/2+100'],
  ['pivot',gravity,'y-(m?.armLengthMm??0)','y-(m?.armLengthMm??0)+1'],
  ['floor',gravity,'bounds.minMm[1]<floorYMm-1e-7','false',opening],
  ['ceiling',gravity,'bounds.maxMm[1]>ceilingYMm+1e-7','false',opening],
  ['door-limit',motion,'end=resolveDoorAngleDeg(d,doorLimiters)','end=resolveDoorAngleDeg(d,{})',opening],
  ['park-all',motion,'deg && rail.doorIds.includes(d.id)','deg',opening],
  ['drawer-stroke',motion,'boxSweepBounds(box,dr.travelMm)','boxSweepBounds(box,0)',opening],
  ['wall',motion,'if (wallContact(span,wall,reserve)) clash','if (false) clash',opening],
  ['neighbour',motion,'other.rail!==rail && possibleContact','false && possibleContact',opening],
  ['signed-depth',motion,'reflect=!recipe.corner && recipe.frontFacing','reflect=recipe.corner && recipe.frontFacing'],
  ['inventory',replay,'same(recipe.wardrobeRails,expected.length?expected:undefined)','true'],
  ['verdict',replay,'if (!result.ok) check','if (false) check'],
  ['static-clothing',replay,'for (const part of rail.parts)','for (const part of [])',room],
  ['ship-dressed',replay,"p=>p.kind!=='clothing'",'p=>true',delivery],
  ['driver-height',replay,"['led','driver'].includes","['led'].includes",delivery]
].map(([id,title,from,to,file='scripts/wardrobe-rails.mjs'])=>['wardrobe-'+id,file,
  'tests/wardrobe-rails.test.mjs',title,[[from,to]]]);
