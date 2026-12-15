// Independent fixture coordinates, not the offline furniture compiler.
import {draftFixtureLayout} from './sectioned-native.mjs';
import {joinedFixtureRecipe} from './joined-native.mjs';
export const catalog={filename:'C:\\Lab\\Calibrated.fr3d',file:{bytes:22,sha256:'b'.repeat(64)},datumMode:2};
export function hingedSectionFixture(base=draftFixtureLayout(),sides=['left','right']){
 const r=joinedFixtureRecipe(base),{widthMm:W,heightMm:H,sections}=base.plan.spec;
 const placements=[],sites=[];
 for(const side of sides){
  const left=side==='left',sec=sections[left?0:sections.length-1],sign=left?1:-1;
  const min=[left?2:W-sec.openingWidthMm-23,2,-18],max=[left?sec.openingWidthMm+23:W-2,H-2,-2],
   size=max.map((n,i)=>n-min[i]),id='front-'+sec.id;
  placements.push({panelId:id,faceSizeMm:size,ownerOriginMm:min,localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],
   vertical:true,worldMinMm:min,worldMaxMm:max,frontPlaneZ:-18,bands:['left','right','bottom','top'].map(edge=>({
    edge,lengthMm:['left','right'].includes(edge)?size[1]:size[0],thicknessMm:1,widthMm:16,clipPanel:true}))});
  for(const [k,y] of [100,H-100].entries()){
   const x=left?16:W-16,fittingId=id+'-hinge-'+(k+1),supportPanelId='side-'+side;
   const bore=(panelId,position,direction,diameterMm,depthMm)=>({panelId,fittingId,position,direction,diameterMm,depthMm,drillMode:2});
   sites.push({id:fittingId,side,panelId:id,supportPanelId,position:[x,y,-2],bores:[
    bore(id,[x+sign*6.5,y,-2],[0,0,-1],35,13),
    bore(id,[x+sign*16,y-22.5,-2],[0,0,-1],2,10),bore(id,[x+sign*16,y+22.5,-2],[0,0,-1],2,10),
    bore(supportPanelId,[x,y-16,35],[-sign,0,0],2,10),bore(supportPanelId,[x,y+16,35],[-sign,0,0],2,10)]});
  }
 }
 const plan={...r.plan,schemaVersion:5,frontSides:sides,hingeCatalogId:catalog.file.sha256,fronts:placements.length,hinges:sites.length,
  carcassPanels:r.plan.panels,carcassHoles:r.plan.calculatedHoles,panels:r.plan.panels+placements.length,calculatedHoles:r.plan.calculatedHoles+sites.length*5};
 return JSON.parse(JSON.stringify({...r,plan,frontRecipe:{placements,sites},hingeCatalog:catalog}));
}
