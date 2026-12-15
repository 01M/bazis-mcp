// Synthetic donor; does not encode customer source geometry. Uses the
// observed two-bore 8x30 pattern and one veneered face as a test case.
export function dowelDonor(thickness=16.5,veneerCount=1,offset=0.25){
 const t=thickness,W=500,H=400,D=400,rootId='root',a='side',b='edge';
 const bounds=(min,max)=>({min,max});
 const edges=points=>points.map((p,i)=>[p,points[(i+1)%4]]);
 const panel=(id,box,axes,size,points)=>({id,parentId:rootId,kind:'panel',name:id,bounds:box,axes,size,
  thickness:16,material:'Synthetic reference panel',plastics:Array.from({length:veneerCount},()=>({})),bands:[],
  edges:edges(points)});
 const rows=[{id:rootId,parentId:null,kind:'block',bounds:bounds([0,0,0],[W,H,D])},
  panel(a,bounds([0,0,0],[t,H,D]),[[0,0,1],[0,1,0],[-1,0,0]],[D,H,t],
   [[t,0,0],[t,0,D],[t,H,D],[t,H,0]]),
  panel(b,bounds([t,0,0],[W,t,D]),[[1,0,0],[0,0,-1],[0,1,0]],[W-t,D,t],
   [[t,0,D],[W,0,D],[W,0,0],[t,0,0]])];
 const bores=[];
 for(const [i,z] of [72,296].entries()){
  const id='dowel-'+i,p=[t,t/2+offset,z],pose=[p,[p[0]+1,p[1],p[2]],[p[0],p[1]+1,p[2]],[p[0],p[1],p[2]+1]];
  const holeDefinitions=[{position:[0,0,0],direction:[-1,0,0],diameterMm:8,depthMm:10,drillMode:2},
   {position:[0,0,0],direction:[1,0,0],diameterMm:8,depthMm:22,drillMode:2}];
  rows.push({id,parentId:rootId,kind:'fastener',name:'Шкант 8х30',size:[30,8,8],
   bounds:bounds([t-9,p[1]-4,z-4],[t+21,p[1]+4,z+4]),pose,holeDefinitions,datumMode:0});
  bores.push(...holeDefinitions.map((h,j)=>({...h,position:p,panelId:j?b:a,fittingId:id})));
 }
 return JSON.parse(JSON.stringify({family:'hinged',file:{sha256:'a'.repeat(64),bytes:10},
  sourceEvidence:{plan:{family:'hinged',rootId,carcassSizeMm:[W,H,D],openingWidthMm:W-2*t,rows,bores,
   summary:{panels:2,joinery:2,calculatedHoles:4}},inspection:{fixtureFree:true,positionsVerified:true}}}));
}
