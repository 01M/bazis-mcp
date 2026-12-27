// Shared vertical board. Change staggerMm to 0 to reproduce opposed pins.
export function partitionRack({thickness=18,staggerMm=16,pitchMm=32}={}) {
  const width=1040,height=1160,depth=328,openingWidthMm=(width-3*thickness)/2;
  const sections=['a','b'].map(id=>({id,openingWidthMm,shelfCount:2}));
  const cabinet={depthMm:320,panelThicknessMm:thickness,sections,back:{mode:'overlay',thicknessMm:8,perimeterInsetMm:1}};
  const shelves=sections.flatMap(({id},index)=>[1,2].map(n=>({
    identity:'bay/rack/section-'+id+'-shelf-'+n,article:'2574 50',
    frontInsetMm:37+index*staggerMm,rearInsetMm:37+index*staggerMm,
    reserve:{below:1,above:1,pitchMm,minEdgeMm:15}
  })));
  return {measured:{width,height,depth,source:'Стеллаж с общей перегородкой',workshopHardware:{shelves},
    runs:[{id:'bay',width,levels:[{id:'rack',height,cabinet}]}]},
    shopProfile:{preset:'standard-rf',stockPolicy:{bodyMaterial:'particleboard'},
      machiningPolicy:{tipMm:0.5,minWebMm:4,driftMm:0.2,minWallMm:{particleboard:3}},
      shelfPolicy:{sideGapMm:1,beam:{loadKgM2:45,modulusMPa:{particleboard:2000}}}}};
}
