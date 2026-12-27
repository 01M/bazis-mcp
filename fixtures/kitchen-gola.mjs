import {runnerProject} from './measured-runner-binding.mjs';

export function golaCabinet() {
  const base=runnerProject(350).runs[0].levels[0].cabinet.drawers[0];
  return {panelThicknessMm:16,depthMm:380,widthMm:600,heightMm:900,shelfCount:0,
    top:{mode:'rails',front:{insetMm:26,depthMm:65,thicknessMm:16},
      rear:{orientation:'horizontal',depthMm:65,thicknessMm:16}},
    gola:{minWebMm:40,
      top:{heightMm:55,depthMm:24,wallMm:2,notchHeightMm:56,notchDepthMm:25,frontDropMm:30},
      middle:[{heightMm:70,depthMm:24,wallMm:2,notchHeightMm:72,notchDepthMm:25,
        centerYmm:450,frontGapMm:36}]},
    drawers:[{...base,front:{...base.front,heightMm:430}},
      {...base,id:'u',boxBottomYmm:520,front:{...base.front,bottomYmm:468,heightMm:402}}]};
}

// Hand-dimensioned -Z survey for the source-only runtime and admission
// controls. The compiled planner is exercised separately.
export function golaSurvey() {
  const spec=golaCabinet(), placements=[];
  function panel(panelId,x,y,z,w,h,d,normal='vertical') {
    const side=normal==='side', flat=normal==='flat';
    const p={panelId,faceSizeMm:side?[d,h,w]:flat?[w,d,h]:[w,h,d],
      ownerOriginMm:[x+(side?w:0),y,z+(flat?d:0)],
      localX:side?[0,0,1]:[1,0,0],localY:flat?[0,0,-1]:[0,1,0],
      localZ:side?[-1,0,0]:flat?[0,1,0]:[0,0,1],
      worldMinMm:[x,y,z+20],worldMaxMm:[x+w,y+h,z+20+d],frontPlaneZ:z+20};
    placements.push(p);
    return p;
  }
  for (const [hand,x] of [['left',0],['right',584]]) {
    const carrier=panel('side-'+hand,x,0,0,16,900,380,'side');
    carrier.grooves=[['L',844,56],['C',414,72]].map(([kind,y,h])=>({
      name:'Gola '+kind,sign:['GOLA',kind,y,h,25,16].join('-'),through:true,
      widthMm:h,depthMm:16,stopped:true,worldMinMm:[x,y,20],worldMaxMm:[x+16,y+h,45]}));
  }
  panel('bottom',16,0,0,568,16,380,'flat');
  panel('rail-front',16,884,26,568,16,65,'flat');
  panel('rail-rear',16,884,315,568,16,65,'flat');
  for (const [id,y,fy,height] of [['d',30,2,430],['u',520,468,402]]) {
    panel(id+'-side-left',21,y,0,16,140,340,'side');
    panel(id+'-side-right',563,y,0,16,140,340,'side');
    panel(id+'-bottom',37,y+12,0,526,16,340,'flat');
    panel(id+'-front',37,y+28,0,526,112,16);
    panel(id+'-back',37,y+28,324,526,112,16);
    panel(id+'-facade',2,fy,-20,596,height,18);
  }
  return {source:'synthetic profile survey',width:600,height:900,depth:400,
    transfer:[{id:'r/a',spec,layout:{blockOriginMm:[0,0,20],placements}}]};
}
