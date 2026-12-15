// Independent synthetic material/geometry witness for the strict transfer.
export function moventoOpeningFixture(){
 const material='МДФ тестовый 16 мм\rLAB-MDF16',id='a'.repeat(64),calibrationId='b'.repeat(64);
 const left={id:'L',name:'Left',expectedBounds:{min:[984,0,0],max:[1000,500,500]},position:[1000,0,0],localY:[0,1,0],localZ:[-1,0,0],
  expectedSize:[500,500,16],material,thickness:16,plastics:[]};
 const right={...left,id:'R',name:'Right',position:[1416,0,0],expectedBounds:{min:[1400,0,0],max:[1416,500,500]}};
 const drawer={id:'D',name:'Drawer side',expectedBounds:{min:[1010,110,60],max:[1026,210,410]},position:[1026,110,60],
  localY:[0,1,0],localZ:[-1,0,0],expectedSize:[350,100,16],material,thickness:16,plastics:[]};
 const position=[1000,100,50],runnerHoles=[{panelId:'L',position:[1000,130,80],direction:[-1,0,0],diameterMm:5,depthMm:10,drillMode:2},
  {panelId:'R',position:[1400,130,80],direction:[1,0,0],diameterMm:5,depthMm:10,drillMode:2},
  {panelId:'D',position:[1010,150,100],direction:[1,0,0],diameterMm:5,depthMm:8,drillMode:2}];
 const joineryHole={panelId:'D',fittingId:'F',position:[1010,180,200],direction:[1,0,0],diameterMm:5,depthMm:8,drillMode:2};
 const joinery={id:'F',group:'drawer',name:'Synthetic connector',position:[1010,180,200],localY:[0,1,0],localZ:[0,0,1],size:[8,5,5],
  expectedBounds:{min:[1010,177.5,197.5],max:[1018,182.5,202.5]},holeDefinitions:[{position:[0,0,0],direction:[1,0,0],diameterMm:5,depthMm:8,drillMode:2}]};
 const plan={openingWidthMm:400,walls:[left,right],drawer:{panels:[drawer],position,boxSize:[400,150,350]},runner:{position,boxSize:[400,150,350]},
  joinery:[joinery],expectedRunnerHoles:runnerHoles,expectedJoineryHoles:[joineryHole]};
 const pose=(p)=>[p,[p[0]+1,p[1],p[2]],[p[0],p[1]+1,p[2]],[p[0],p[1],p[2]+1]];
 const inspection={fixtureFree:true,positionsVerified:true,runnerHolesMatched:true,joineryHolesMatched:true,
  panels:[left,right,drawer].map(p=>({id:p.id,name:p.name,bounds:p.expectedBounds,size:p.expectedSize,material,thickness:16,veneers:0,axes:[[0,0,1],[0,1,0],[-1,0,0]]})),
  joinery:[{id:'F',name:joinery.name,bounds:joinery.expectedBounds,size:joinery.size,pose:pose(joinery.position),holes:joinery.holeDefinitions}],
  runnerHoles,joineryHoles:[joineryHole],runnerGeometry:[{name:'Runner frame',kind:'frame',pose:pose(position),bounds:{min:position,max:[1400,250,400]}}]};
 const targetPlan={schemaVersion:4,spec:{panelThicknessMm:16},panels:2,calculatedHoles:1,calibrationId};
 const targetInspection={fixtureFree:true,positionsVerified:true,attachmentVerified:true,calibrationId,
  panelEvidence:[{panelId:'side-left',boundsMin:[0,0,0],boundsMax:[16,500,450],material,thickness:16},
   {panelId:'side-right',boundsMin:[416,0,0],boundsMax:[432,500,450],material,thickness:16}],
  bores:[{panelId:'side-left',fittingId:'joint-1',position:[16,8.25,72],direction:[-1,0,0],diameterMm:8,depthMm:10,drillMode:2}]};
 return JSON.parse(JSON.stringify({request:{family:'movento',componentId:id,mountInterface:{openingId:'left-opening-1',leftPanelId:'side-left',
  rightPanelId:'side-right',originMm:{x:16,y:16,z:20},clearSizeMm:{x:400,y:250,z:430}}},
  asset:{family:'movento',file:{sha256:id},evidence:'worker-verified-record',sourceEvidence:{plan,inspection}},
  target:{plan:targetPlan,inspection:targetInspection}}));
}
