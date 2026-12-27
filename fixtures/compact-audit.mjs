import {compactRdExample} from './compact-rd.mjs';
import {planMeasured} from '../scripts/measured-design.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

// Synthetic A3 review cases. Y = 882 mm cuts the counter itself; the upper
// cabinet is separated by a 560 mm service space.
function sink() {
  const cabinet={depthMm:560,panelThicknessMm:16,shelfCount:0,
    niche:{widthMm:1000,depthMm:620,leftGapMm:2,rightGapMm:3,frontGapMm:5,rearGapMm:5},
    fillers:[{side:'left',widthMm:45},{side:'right',widthMm:30,setbackMm:8}],
    countertop:{thicknessMm:38,leftMm:20,rightMm:40,frontMm:35,rearMm:15,
      cutouts:[{id:'sink',xMm:150,frontMm:110,widthMm:400,depthMm:350,clearanceBelowMm:150}]}};
  return {source:'Встроенный шкаф · вырез под мойку',width:1000,height:1960,depth:620,
    runs:[{id:'one',width:1000,levels:[{id:'base',height:900,cabinet},{id:'air',height:560,reserve:true},
      {id:'upper',height:500,cabinet:{depthMm:300,panelThicknessMm:16,shelfCount:0}}]}]};
}

function stacked() {
  const width=900,depth=320,height=1600,thicknessMm=18;
  const tier=(id,gapMm)=>({id,height:800,cabinet:{depthMm:depth-gapMm-thicknessMm,panelThicknessMm:18,
    shelfCount:1,doors:{mode:'overlay-double',thicknessMm,gapMm,perimeterGapMm:2,centerGapMm:3}}});
  return {source:'Двухъярусный шкаф',width,height,depth,
    runs:[{id:'bay',width,levels:[tier('base',2),tier('upper',4)]}],
    doorHardware:[{identity:'bay/upper/door-left',hingeCount:3,tbMm:4,mdMm:0,
      ejector:{type:'magnet-adhesive',centerMm:[370,809,302],widthMm:18,heightMm:13}}],
    kinematics:{doorMaxAngleDeg:86,hingeKinematics:['left','right'].map(side=>({
      identity:'bay/upper/door-'+side,table:'clip-110',tbMm:4,edgeRadiusMm:1}))},
    roomEnvelope:{commonDatum:true,toleranceMm:1,scribeReserveMm:1,leftAngleDeg:90,rightAngleDeg:90,
      revealDepthMm:{left:depth,right:depth},
      sections:[0,800,height].map(yMm=>({leftMm:-19,widthMm:width+39,yMm})),
      levels:[0,width].map(xMm=>({xMm,zMm:0,floorYMm:-4,ceilingYMm:height+10})),zones:[]}};
}

export function compactAuditCases() {
  function prepare(measured,shopProfile,frontFacing='+Z') {
    const opts={layout:'compact-rd',shopProfile,frontFacing};
    const {recipe,kinematics}=compileMeasuredDraftRecipe(planMeasured(measured,opts),opts);
    return {...opts,recipe,kinematics};
  }
  const {measured,shopProfile}=compactRdExample();
  const control=prepare(measured,shopProfile);
  const strict=structuredClone(shopProfile);
  strict.machiningPolicy.minWallMm.particleboard=4;
  const tiers=prepare(stacked(),{preset:'standard-rf'});
  const {recipe}=tiers;
  let position=0;
  tiers.receipt={projectId:recipe.projectId,inspection:{assemblies:recipe.assemblies.map(a=>({
    panels:a.panels.map(({identity,role})=>{
      const articlePosition=String(++position);
      return {identity,articlePosition:role==='door' && a.id==='bay/upper'?'13':articlePosition};
    })
  }))}};
  return {control,blocked:prepare(measured,strict),sink:prepare(sink()),reverse:prepare(sink(),undefined,'-Z'),tiers};
}
