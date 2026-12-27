const input='delivery rejects unmeasured gates and invalid or submicron dimensions';
const lift='erection compares both exact peaks to the lowest site, room and assembly headroom';
const carry='one carry orientation must pass the whole door and elevator chain';
const turn='continuous corridor yaw checks the landing diagonal, both lanes and ceiling';
const parts='carcass uses finished faces in both corner axes while spanning stock travels once';
const assembly='knockdown remains conditional on every part and stale delivery evidence is rejected';
const pull='assembled pulls follow the signed front of each wing without enlarging loose boards';

export const deliveryMutations=[
  ['empty-route',input,'survey.doors.length>0','true'],
  ['fractional',input,'Math.round(n*1000)/1000===n','true'],
  ['no-exit',input,'for (const k of keys) um(row[k]','for (const k of keys) if(k!=="exitWidthMm") um(row[k]'],
  ['flat-bend',input,"p.curve?.kind!=='bend'",'true'],
  ['ceiling',lift,'clear-reserve','clear'],
  ['floor',lift,"clear,ceiling-floor","clear,ceiling"],
  ['site',lift,"um(siteCeilingYMm,'siteCeilingYMm')",'100000000'],
  ['motion-floor',lift,"um(motion.ceilingYMm,'motion.ceilingYMm')","um(motion.ceilingYMm,'motion.ceilingYMm')+floor"],
  ['motion-elevation',lift,'if (motion?.ceilingYMm!==undefined)','if (false)'],
  ['both-axes',lift,'depthLiftOk || widthLiftOk','depthLiftOk && widthLiftOk'],
  ['width',lift,'diagonalFits(h,w,headroom)','diagonalFits(h,d,headroom)'],
  ['depth',lift,'diagonalFits(h,d,headroom)','diagonalFits(h,w,headroom)'],
  ['overhead',lift,'if (h>headroom)','if (false)'],
  ['rounded',lift,'squared<=limit*limit','squared<=(limit+1)*(limit+1)'],
  ['negative',lift,'limit>=0 && squared','squared'],
  ['rotate-in-door',carry,'gates.every(g=>g.fits(dims))','gates.every(g=>choices.some(g.fits))'],
  ['cabin',carry,'inside ? um(row.depthMm)-reserve','false ? um(row.depthMm)-reserve'],
  ['lift-door',carry,"straight('elevator-door',elevator.door);",''],
  ['first-door',carry,'doors.forEach','doors.slice(0,1).forEach'],
  ['entry',turn,'Math.min(um(t.entryWidthMm),um(t.exitWidthMm))','um(t.exitWidthMm)'],
  ['exit',turn,'Math.min(um(t.entryWidthMm),um(t.exitWidthMm))','um(t.entryWidthMm)'],
  ['turning',turn,'diagonalFits(w,d,span)','Math.max(w,d)<=span'],
  ['landing',turn,'Math.min(um(t.widthMm),um(t.depthMm))','Math.max(um(t.widthMm),um(t.depthMm))'],
  ['head',turn,'um(t.heightMm)-reserve','um(t.heightMm)'],
  ['face',parts,'high[i]-low[i]','0'],
  ['nominal-toe',parts,'Math.max(um(n,id),high[i]-low[i])','high[i]-low[i]'],
  ['corner',parts,'quarterTurn ? [2,1,0]','false ? [2,1,0]'],
  ['worktop',parts,"['countertop','filler'","['filler'"],
  ['common-toe',parts,' && !p.sharedAssemblyIds',''],
  ['support',parts,'of p.sharedAssemblyIds??[]','of []'],
  ['appliance',parts,'if (spec.dishwasher) continue;',''],
  ['normal',pull,"[0]==='+'","[0]==='-'"],
  ['default-normal',pull,"frontFacing??recipe.frontFacing??'-Z'","frontFacing??'-Z'"],
  ['false-wing',pull,'handleMm[wing]',"handleMm['A']"],
  ['flush-drawer',pull," || p.role==='drawer-facade'",''],
  ['reduce-pull',pull,'motion?.handleProjectionMm??0','0'],
  ['knockdown',assembly,'if (!m.route.ok)','if (false)'],
  ['skip-panel',assembly,'for (const p of panels)','for (const p of panels.slice(1))'],
  ['evidence',assembly,'report && same(report,','report || same(report,']
].map(([id,title,from,to])=>['delivery-'+id,'scripts/delivery-erection.mjs',
  'tests/delivery-erection.test.mjs',title,[[from,to]]]);
