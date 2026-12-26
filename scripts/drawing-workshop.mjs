// Tables for review and procurement, not a machine program. Group physical
// instances, never profile representatives. Units in the file are explicit.
export function workshopSchedule(bom,cutting,recipe) {
  const faces=new Map(), panels=[], banding=[];
  for (const p of bom.panels) {
    for(const b of Object.values(p.bandSides)) if(b) {
      banding.push({mark:p.mark,edge:b.code,material:b.material,widthMm:b.widthMm,
        thicknessMm:b.thicknessMm,lengthMm:b.lengthMm,deduct:Boolean(b.clipPanel)});
    }
    const ordinal=[0,0];
    for (const layer of p.plastics) {
      const {material,thicknessMm,textureOrientation,side}=layer;
      if (![0,1].includes(side) || ![0,1,2].includes(textureOrientation) ||
          !Number.isFinite(thicknessMm) || thicknessMm<0 || !material?.trim())
        throw new TypeError('Incomplete face layer');
      const face=side===0?'Z+':'Z−', order=++ordinal[side];
      const key=JSON.stringify([material,thicknessMm,textureOrientation,face,order]);
      if(!faces.has(key)) faces.set(key,{material,thicknessMm,textureOrientation,face,order,
        marks:[],grossAreaM2:0});
      const row=faces.get(key);
      row.marks.push(p.mark);
      row.grossAreaM2+=p.finishedLengthMm*p.finishedWidthMm;
    }
    panels.push({identity:p.identity,designation:p.designation,mark:p.mark,position:p.articlePosition,
      module:p.assemblyName,name:p.name,material:p.material,coreMm:p.coreThicknessMm,
      finishedMm:[p.finishedLengthMm,p.finishedWidthMm,p.finishedThicknessMm],
      blankMm:[p.cutLengthMm,p.cutWidthMm],textureOrientation:p.textureOrientation,
      edges:p.bandSummary,operations:p.machiningNote});
  }
  const finish=Array.from(faces.values());
  for(const row of finish) row.grossAreaM2=Math.round(row.grossAreaM2*1e3)/1e9;
  const sheets=[];
  let total=null;
  if(cutting) {
    const {lengthMm,widthMm}=cutting;
    const area=lengthMm*widthMm;
    let used=0, count=0;
    function totals(partCount,mm2,sheetCount) {
      return {partCount,blankAreaM2:Math.round(mm2*1000)/1e9,
        stockAreaM2:Math.round(area*sheetCount*1000)/1e9,
        utilizationPct:Math.round(mm2*10000/(area*sheetCount))/100};
    }
    for(const [i,sheet] of cutting.sheets.entries()){
      const mm2=sheet.parts.reduce((sum,b)=>sum+b.w*b.h,0);
      used+=mm2;
      count+=sheet.parts.length;
      sheets.push({sheet:i+1,material:sheet.material,coreMm:sheet.thicknessMm,lengthMm,widthMm,
        ...totals(sheet.parts.length,mm2,1)});
    }
    if(sheets.length) total={sheetCount:sheets.length,...totals(count,used,sheets.length)};
  }
  // A pattern is a lookup key, not a verified purchasing SKU. Count repeated
  // mounting kits and each kit's component multiplicity exactly once.
  const patterns=new Map();
  for(const f of recipe.fittings??[]) for(const member of f.requiredMemberPatterns??[]) {
    const pattern=typeof member==='string'?member:member.pattern;
    const count=typeof member==='string'?1:member.count??1;
    if(!pattern?.trim() || !Number.isSafeInteger(count) || count<1) throw Error('Invalid hardware member');
    patterns.set(pattern,(patterns.get(pattern)??0)+count);
  }
  return {version:1,engineeringApproved:false,productionApproved:false,
    manufacturingBlankSizesVerified:false,attachmentVerified:false,
    panels,banding,finish,sheets,total,
    memberPatterns:Array.from(patterns,([pattern,qty])=>({pattern,qty})),
    boards:bom.materials.map(({material,code,coreThicknessMm,panelCount,cutAreaM2})=>
      ({material,code,coreThicknessMm,panelCount,cutAreaM2})),
    edges:bom.edgeBands.map(({material,code,thicknessMm,widthMm,count,lengthMm})=>
      ({material,code,thicknessMm,widthMm,count,lengthMm})),
    hardware:bom.hardware.map(({name,article,qty,boreCount})=>({name,article,qty,boreCount}))};
}
