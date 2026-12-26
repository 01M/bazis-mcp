// First fit decreasing area. Each free rectangle is split across its full
// width first, then vertically within the resulting strip. All arithmetic in µm.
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
    const grain=profile.grainByMaterial?.[material] ?? ['y','x','none'][p.textureOrientation];
    if (!['x','y','none'].includes(grain)) throw Error('Missing grain direction');
    const orientations=grain==='none' ? [false,true] : [grain==='y'];
    let placed=false;
    for (let i=0; i<=sheets.length && !placed; i++) {
      const fresh=i===sheets.length;
      const sheet=sheets[i] ?? {material, thicknessMm, parts:[], free:[
        {x:trim,y:trim,w:length-2*trim,h:width-2*trim}]};
      if (sheet.material!==material || sheet.thicknessMm!==thicknessMm) continue;
      for (const [j,r] of sheet.free.entries()) {
        const rotate=orientations.find(rot=>(rot?w:l)<=r.w && (rot?l:w)<=r.h);
        if (rotate===undefined) continue;
        const a=rotate?w:l, b=rotate?l:w;
        sheet.free.splice(j,1);
        if (r.w>a+kerf) sheet.free.push({x:r.x+a+kerf,y:r.y,w:r.w-a-kerf,h:b});
        if (r.h>b+kerf) sheet.free.push({x:r.x,y:r.y+b+kerf,w:r.w,h:r.h-b-kerf});
        sheet.parts.push({identity:p.identity,position:p.articlePosition,rotate,
          x:r.x/1000,y:r.y/1000,w:a/1000,h:b/1000});
        if (fresh) sheets.push(sheet);
        used+=a*b;
        placed=true;
        break;
      }
      if (fresh && !placed) throw Error('Oversize blank: '+p.identity);
    }
  }
  return {lengthMm:length/1000,widthMm:width/1000,kerfMm:kerf/1000,trimMm:trim/1000,
    sheetCount:sheets.length,wastePercent:sheets.length?Math.round(10000*(1-used/(sheets.length*length*width)))/100:0,
    sheets:sheets.map(({free,...sheet})=>sheet)};
}
