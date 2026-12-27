import {lighting} from './wardrobe.mjs';

// Finished local frame dimensioned separately from the measured planner.
export function ledStock() {
  return [{id:'case',blockOriginMm:[0,0,0],
    spec:{widthMm:800,heightMm:2350,depthMm:650,panelThicknessMm:18,shelfCount:0,...lighting()},
    panels:[{identity:'case/top',panelId:'top',role:'top',faceSizeMm:[764,650,18],finishedThicknessMm:18,
      panelOriginMm:[18,2332,650],localX:[1,0,0],localY:[0,0,-1],localZ:[0,1,0],
      worldMinMm:[18,2332,0],worldMaxMm:[782,2350,650],frontPlaneZ:650,
      bands:[{edge:'front',clipPanel:true,thicknessMm:1}],plastics:[]}]}];
}
