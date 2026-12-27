import {rail} from './wardrobe-rail.mjs';

// Synthetic reference dimensions only. The three runs have separate functions.
// Cable coordinates use cabinet X, Y and distance forward from the rear datum.
export function lighting() {
  const driver={id:'d1',article:'PS-24',sourceRef:'synthetic driver',positionMm:[450,2120,350],
    sizeMm:[170,60,240],serviceClearanceMm:[12,12,12],
    ventilationRef:{sourceRef:'free air',clearanceMm:[10,10,10]},
    electricalProfileRef:{sourceRef:'synthetic 24 V',voltageV:24,ratedW:15,maxUtilization:0.8,
      socketMm:[270,2120,520],plugSizeMm:[50,60,60]}};
  const channel=(opId,face,centerMm,routeMm,entryRef='surface')=>({
    opId,panelId:'top',face,axis:0,centerMm,startMm:82,endMm:282,
    widthMm:14,depthMm:7,endMode:'stopped',profileRef:'AL-14',
    stripRef:{article:'S-24',sourceRef:'synthetic strip',voltageV:24,wattsPerM:12},driverId:'d1',
    cable:{exit:'end',routeMm,cableDiameterMm:3,connectorSizeMm:[8,8,8],minBendRadiusMm:10,entryRef}
  });
  return {ledDrivers:[driver],ledChannels:[
    channel('under1','low',120,[[300,2328,530],[300,2290,530],[500,2290,530],[500,2184,530]]),
    channel('under2','low',240,[[300,2328,410],[300,2290,410],[500,2290,410],[500,2184,410]]),
    channel('above','high',120,[[300,2354,530],[300,2380,530],[390,2380,530],[390,2380,470],
      [390,2250,470],[550,2250,470],[550,2184,470]],
      {article:'PASS-16',panelId:'top',axis:0,centerMm:180,startMm:361,endMm:383,widthMm:16})
  ]};
}

export function wardrobeExample() {
  const run=(id,bar,extra={})=>({id,width:800,levels:[{id:'body',height:2350,cabinet:{
    depthMm:650,panelThicknessMm:18,shelfCount:0,
    back:{mode:'grooved',thicknessMm:6,rearOffsetMm:15,grooveDepthMm:6},
    doors:{mode:'overlay-double',thicknessMm:16,gapMm:2},
    wardrobeRails:[bar],...extra
  }},{id:'gap',height:100,reserve:true}]});
  const spacer=id=>({id,width:40,levels:[{id:'gap',height:2450,reserve:true}]});
  const design={source:'Synthetic wardrobe',width:2480,height:2450,depth:668,
    runs:[run('long',rail('bar1'),lighting()),spacer('gap1'),
      run('short',{...rail('bar2','fixed','short-clothing'),axisYmm:1200}),
      spacer('gap2'),run('lift',rail('p','pantograph','short-clothing'))],
    kinematics:{doorMaxAngleDeg:90,ceilingYMm:2450}};
  return {design,options:{materialName:'Synthetic',frontEdgeBand:{material:'ABS',thicknessMm:1,clipPanel:true},
    shopProfile:{minWebMm:4}}};
}
