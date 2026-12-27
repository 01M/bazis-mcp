import {craftExample} from './craft.mjs';

// Synthetic control for a straight niche with two adjustable shelves.
// The purchased supports replace their generic allowance in the older example.
export function compactRdExample() {
  const {measured,shopProfile}=craftExample();
  shopProfile.shelfPolicy.beam={loadKgM2:30,modulusMPa:{particleboard:2500}};
  const cabinet=measured.runs[0].levels[0].cabinet;
  measured.source='Шкаф в нише · контрольный пример';
  measured.depth=cabinet.niche.depthMm=299;
  cabinet.doors.thicknessMm=18;
  measured.accessories=measured.accessories.filter(a=>
    !['Монтажная планка','Ответная пластина','Полкодержатель'].includes(a.name));
  for(const row of measured.doorHardware) {
    Object.assign(row,{hingeArticle:'70T3550.TL',plateArticle:'173L6100',endOffsetMm:98});
    Object.assign(row.ejector,{article:'K-PUSH TECH',depthMm:70});
  }
  measured.workshopHardware={shelves:[1,2].map(n=>({
    identity:'bay/wall/shelf-'+n,article:'2574 50',frontInsetMm:37,rearInsetMm:37,
    reserve:{below:n,above:n,pitchMm:n===1?32:30}
  }))};
  measured.roomEnvelope={
    commonDatum:true,toleranceMm:1,scribeReserveMm:2,leftAngleDeg:90,rightAngleDeg:90,
    revealDepthMm:{left:299,right:305,top:330,bottom:275},
    sections:[0,590,measured.height].map(yMm=>({leftMm:0,widthMm:measured.width,yMm})),
    levels:[0,measured.width].map(xMm=>({xMm,zMm:0,floorYMm:0,ceilingYMm:measured.height})),zones:[]
  };
  measured.kinematics={doorMaxAngleDeg:86,hingeKinematics:measured.doorHardware.map(({identity,tbMm})=>({
    identity,table:'clip-110',tbMm,edgeRadiusMm:1
  }))};
  return {measured,shopProfile};
}
