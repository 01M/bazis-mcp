// Guillotine best short side fit, decreasing area. Coordinates in micrometres.
export function planSheetCuts(panels, profile) {
  function um(mm) {
    const n = Math.round(mm*1000);
    if (!Number.isFinite(mm) || n < 0 || n > 10000000 || n/1000 !== mm)
      throw Error('Invalid cutting dimension');
    return n;
  }
  const size = profile.sheetSizeMm;
  const length = um(size.lengthMm ?? size[0]), width = um(size.widthMm ?? size[1]);
  const trim = um(profile.trimMm ?? 0), kerf = um(profile.kerfMm ?? 0);
  if (Math.min(length,width) <= 2*trim) throw Error('No usable sheet after trim');
  const sheets = [];
  let used = 0;
  const sorted = [...panels].sort((a,b)=>b.cutLengthMm*b.cutWidthMm-a.cutLengthMm*a.cutWidthMm);
  for (const p of sorted) {
    const l=um(p.cutLengthMm), w=um(p.cutWidthMm);
    if (!l || !w) throw Error('Empty blank');
    const material=p.material, thicknessMm=p.coreThicknessMm;
    const grain=profile.grainByMaterial?.[material] ?? profile.grain ?? ['y','x','none'][p.textureOrientation];
    if (!['x','y','none'].includes(grain)) throw Error('Missing grain direction');
    const orientations=grain==='none' ? [false,true] : [grain==='y'];
    let best;
    for (let i=0; i<=sheets.length; i++) {
      if (i===sheets.length && best) break;
      const sheet=sheets[i] ?? {material, thicknessMm, grain, parts:[], free:[
        {x:trim,y:trim,w:length-2*trim,h:width-2*trim}]};
      if (sheet.material!==material || sheet.thicknessMm!==thicknessMm) continue;
      for (const [j,r] of sheet.free.entries()) for (const rotate of orientations) {
        const a=rotate?w:l, b=rotate?l:w;
        const dx=r.w-a, dy=r.h-b;
        if (dx<0 || dy<0) continue;
        const short=Math.min(dx,dy), long=Math.max(dx,dy);
        if (!best || short<best.short || (short===best.short && long<best.long))
          best={sheet,i,j,r,rotate,a,b,short,long};
      }
    }
    if (!best) throw Error('Oversize blank: '+p.identity);
    const {sheet,i,j,r,rotate,a,b}=best;
    if (i===sheets.length) sheets.push(sheet);
    sheet.free.splice(j,1);
    const dx=r.w-a-kerf, dy=r.h-b-kerf;
    // Keep the larger full-height or full-width offcut intact.
    const vertical=dx*r.h>=dy*r.w;
    if (dx>0) sheet.free.push({x:r.x+a+kerf,y:r.y,w:dx,h:vertical?r.h:b});
    if (dy>0) sheet.free.push({x:r.x,y:r.y+b+kerf,w:vertical?a:r.w,h:dy});
    sheet.parts.push({identity:p.identity,position:p.articlePosition,rotate,
      x:r.x/1000,y:r.y/1000,w:a/1000,h:b/1000});
    used+=a*b;
  }
  return {lengthMm:length/1000,widthMm:width/1000,kerfMm:kerf/1000,trimMm:trim/1000,
    sheetCount:sheets.length,wastePercent:sheets.length?Math.round(10000*(1-used/(sheets.length*length*width)))/100:0,
    sheets:sheets.map(({free,...sheet})=>sheet)};
}
