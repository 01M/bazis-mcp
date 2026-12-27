import {modernKitchen} from './modern-kitchen.mjs';

// Synthetic clearance study. Neither the instruments nor a shop are calibrated here.
export function installationSurvey() {
  const drawers=modernKitchen().runs[2].levels[0].cabinet;
  const upper={kitchenUse:'wall',depthMm:300,panelThicknessMm:16,shelfCount:1,doors:'overlay-double16',
    back:{mode:'inset',thicknessMm:10},shadowGap:12,liftOffClearanceMm:16};
  const reveal=id=>({id,width:30,levels:[{id:'clear',height:2400,reserve:true}]});
  return {source:'Контрольная ниша',width:2120,height:2400,depth:600,
    runs:[
      {id:'tower',width:700,levels:[{id:'full',height:2400,cabinet:{
        depthMm:582,panelThicknessMm:16,shelfCount:5,doors:'overlay-double16',
        back:{mode:'grooved',thicknessMm:6,grooveDepthMm:6,rearOffsetMm:12},
        fillers:[{side:'left',widthMm:50}]}}]},
      reveal('left'),
      {id:'work',width:600,levels:[{id:'base',height:858,cabinet:drawers},
        {id:'gap',height:742,reserve:true},{id:'upper',height:800,depth:318,cabinet:upper}]},
      reveal('right'),
      {id:'store',width:600,levels:[{id:'base',height:858,cabinet:{
        panelThicknessMm:16,depthMm:560,shelfCount:1,countertop:{thicknessMm:38,frontMm:40},
        plinth:{heightMm:100,frontInsetMm:50},doors:'overlay-double16'}},
        {id:'gap',height:1542,reserve:true}]},
      {id:'pipes',width:160,levels:[{id:'access',height:2400,reserve:true}]}
    ],
    kinematics:{doorMaxAngleDeg:90},
    roomEnvelope:{commonDatum:true,toleranceMm:1,scribeReserveMm:4,leftAngleDeg:88.5,rightAngleDeg:90,
      sections:[{yMm:0,leftMm:1,widthMm:2119},{yMm:1200,leftMm:7,widthMm:2113},
        {yMm:2450,leftMm:4,widthMm:2116}],
      levels:[{xMm:0,zMm:0,floorYMm:-3,ceilingYMm:2455},{xMm:1000,zMm:400,floorYMm:-1,ceilingYMm:2449},
        {xMm:2120,zMm:600,floorYMm:-8,ceilingYMm:2458}],
      zones:[{id:'E1',kind:'socket',minMm:[960,1060,0],maxMm:[1040,1140,12],plugProjectionMm:53,plugAxis:'+Z'},
        {id:'P1',kind:'pipe',minMm:[2010,0,20],maxMm:[2070,2440,80]},
        {id:'V1',kind:'service',minMm:[1990,350,80],maxMm:[2110,710,650]},
        {id:'R1',kind:'rail',minMm:[750,2421,0],maxMm:[1310,2438,320]}]},
    deliveryAndErection:{minCeilingMm:2450,clearanceMm:5,doors:[{widthMm:890,heightMm:2100}],
      turns:[{entryWidthMm:1000,exitWidthMm:1100,widthMm:2600,depthMm:2550,heightMm:2500}],
      elevator:{door:{widthMm:900,heightMm:2100},widthMm:1100,depthMm:2500,heightMm:2300}}};
}

export const installationStock={sheetSizeMm:[2800,2070],grain:'none',kerfMm:4,trimMm:10};

export function installationVariants() {
  const moduleId='tower/full';
  return [
    {id:'base',operations:[]},
    {id:'shelves',operations:[{op:'addShelf',moduleId},{op:'addShelf',moduleId:'store/base'}]},
    {id:'sections',operations:[{op:'setDoors',moduleId,doors:null},
      {op:'addSection',moduleId,section:{id:'linen',openingWidthMm:280,shelfCount:3}},
      {op:'setDoors',moduleId,doors:{mode:'overlay-double',thicknessMm:16}}]},
    {id:'narrow',operations:[{op:'setFillers',moduleId,fillers:[{side:'left',widthMm:18}]}]}
  ];
}
