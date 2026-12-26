// All offsets here are synthetic test inputs. They do not pin a workshop file.
import {moventoPin} from './measured-fittings.mjs';

export function runnerBinding(nl=400) {
  const short = nl === 350;
  return {id:'rail',article:short?'760H3500S':'760H4000S',catalogId:'movento'+nl,
    sha256:short?moventoPin:'b'.repeat(64),panelId:'r/a/d-bottom',
    calibration:{bodyDepthMm:short?380:480,drawerHeightMm:140,bottomRecessMm:12,
      boxHeightMm:140,boxDepthMm:nl+3,offsetYmm:-2,offsetInwardMm:3,
      boreYmm:short?36:39,frontBoreMm:short?35:37,rearBoreMm:short?255:293}};
}

export function runnerDrawer(nl=400) {
  return {id:'d',runner:'blum-movento-760h',nominalLengthMm:nl,boxBottomYmm:30,boxHeightMm:140,
    sideThicknessMm:16,frontBackThicknessMm:16,bottomThicknessMm:16,bottomRecessMm:12,
    boxFrontZmm:nl===350?0:18};
}

export function runnerProject(nl=400,width=nl===350?600:1000) {
  const short = nl === 350, drawer = runnerDrawer(nl);
  const cabinet = {panelThicknessMm:16,depthMm:short?380:480};
  if (short) {
    drawer.front = {mode:'overlay',bottomYmm:2,heightMm:220,thicknessMm:18,gapMm:2,perimeterGapMm:2};
    Object.assign(cabinet,{shelfCount:0,drawers:[drawer],back:{mode:'inset',thicknessMm:10}});
  } else {
    drawer.front = {mode:'inset',bottomYmm:20,heightMm:180,thicknessMm:16,gapMm:2,perimeterGapMm:1.5};
    cabinet.sections = [{id:'a',openingWidthMm:476,shelfCount:0},
      {id:'b',openingWidthMm:width-524,shelfCount:0,drawers:[drawer]}];
  }
  return {source:'synthetic local runner calibration',width,depth:short?400:480,height:900,
    runs:[{id:'r',width,levels:[{id:'a',height:900,cabinet}]}]};
}

// Four side holes from the independently dimensioned test survey.
// X=508 is the right face of the 1000-wide cabinet's fixed partition.
export function surveyedRunnerBores(nl,width,frontFacing,boxY=30) {
  const short = nl===350, y=boxY+(short?34:37);
  const z = v=>frontFacing==='+Z'?(short?400:480)-v:v;
  const carriers = [[short?'side-left':'partition-1',short?16:508,-1],['side-right',width-16,1]];
  return carriers.flatMap(([id,x,s])=>(short?[58,278]:[58,314]).map(v=>({
    panelId:'r/a/'+id,at:[x,y,z(v)],axis:[s,0,0],d:2,t:10,drillMode:2
  })));
}
