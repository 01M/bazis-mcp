import {makeAssemblyTransfer} from './measured-transfer.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

export function sitePair({width=1000,height=1150,thickness=22,depth=200,facing='+Z',shelfGap=1,angle=110,modelGap=3,centerGapMm=3}={}) {
 const doors={mode:'overlay-double',thicknessMm:thickness,gapMm:modelGap,perimeterGapMm:2,centerGapMm};
 const t=makeAssemblyTransfer({id:'rack',widthMm:width,heightMm:height,depthMm:depth,doors,
   originMm:[0,0,thickness+3],clearHeights:[height-348,300]});
 if (modelGap!==3) {
   delete doors.gapMm;
   Object.assign(doors,{modelGapMm:modelGap,workingGapMm:3});
 }
 return compileMeasuredDraftRecipe({source:'Synthetic',width,height,depth:depth+thickness+3,transfer:[t]},
  {frontFacing:facing,animateOpenings:true,frontEdgeBand:null,removableShelfSideGapMm:shelfGap,
   kinematics:{doorMaxAngleDeg:angle}}).recipe;
}

export function siteSurvey(){
 const plane=id=>({id,widthsMm:[1010,1010],heightsMm:[1160,1160],diagonalsMm:[]});
 return {source:'Survey',stage:'rough',commonDatum:false,toleranceMm:null,
   planes:['entry','middle','rear'].map(plane),depths:[{id:'top',datum:null,valuesMm:[210,230]}],
   headsMm:[null,null],sideGapsMm:[null,null],topGapMm:null,baseLiftMm:null,stoneRiseMm:null,sagMm:null,
   liftTravelMm:null,approachMm:null,doorRemovalMm:null,walls:[],scenarios:[]};
}

export function finishedSiteSurvey() {
  const s=siteSurvey();
  for (const plane of s.planes) Object.assign(plane,{widthsMm:[1050,1050],heightsMm:[1400,1400],
    diagonalsMm:[1750,1750],leftMm:[0,0],bottomMm:[0,0]});
  return {...s,stage:'finished',commonDatum:true,toleranceMm:0.5,headsMm:[1,2],sideGapsMm:[2,3],
    depths:['top','bottom'].map(id=>({id,valuesMm:[229,232],datum:'stone-face'})),
    topGapMm:5,baseLiftMm:1,stoneRiseMm:0.5,sagMm:1,liftTravelMm:20,approachMm:600,doorRemovalMm:60,
    delivery:{minCeilingMm:2300,clearanceMm:20,doors:[{widthMm:1100,heightMm:2100}]},
    walls:['left','right'].map(side=>({id:side,side,distanceMm:25,projectionMm:0}))};
}
