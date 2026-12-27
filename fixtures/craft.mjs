// Entirely synthetic, millimetres. Calculated quantities only, no catalogue pins.
export function craftExample() {
  const width=906,height=1186,depth=303,assemblyId='bay/wall';
  const cabinet={depthMm:270,panelThicknessMm:18,shelfCount:2,
    back:{mode:'overlay',thicknessMm:8,perimeterInsetMm:1},
    niche:{widthMm:width,depthMm:depth,topGapMm:3,bottomGapMm:3},
    doors:{mode:'overlay-double',thicknessMm:22,gapMm:3},
    finish:{door:'enamel',body:'ldsp'}};
  const doorHardware=['left','right'].map((side,i)=>({
    identity:assemblyId+'/door-'+side,hingeCount:3,tbMm:6,mdMm:0,
    ejector:{type:'magnet-adhesive',centerMm:[width/2+(i?42:-42),12,depth-22],widthMm:18,heightMm:13}
  }));
  const accessories=[
    ['Монтажная планка',6],['Заглушка чашки',6],['Заглушка плеча',6],
    ['Саморез петли',24],['Ответная пластина',2],
    ['Полкодержатель',8],['Стяжка',8],['Шкант',8],['Саморез задника',16],['Подвес',2]
  ].map(([name,qty],i)=>({name,qty,assemblyId,article:'S-'+(101+i),scope:i<5?'door':'body'}));
  const measured={source:'Синтетический пример',width,height,depth,doorHardware,accessories,
    runs:[{id:'bay',width,levels:[{id:'wall',height,cabinet}]}]};
  const shopProfile={preset:'standard-rf',sheetSizeMm:[2800,2070],kerfMm:4,trimMm:10,
    minEdgeBandablePartMm:60,stockPolicy:{allowedCoreThicknessesMm:[8,16,18,22],
      bodyMaterial:'particleboard',doorMaterial:'mdf',densityKgM3:740,extraMassKg:0.25},
    reveals:{nicheGapMm:3},edgePolicy:{bodyBandMm:1},
    machiningPolicy:{minWallMm:{mdf:3,particleboard:3},driftMm:0.25,tipMm:0.5},
    shelfPolicy:{sideGapMm:1,maxUnsupportedShelfSpanMm:{16:900,18:900}},
    jointPreferences:{kind:'concealed'},hingePreferences:{table:'clip-110'},
    openingPreferences:{kind:'magnet-adhesive'}};
  return {measured,shopProfile};
}
