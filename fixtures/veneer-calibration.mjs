import {createHash} from 'node:crypto';
import {makeAssemblyTransfer} from './measured-transfer.mjs';

export function sample(second,frontFacing='+Z',gauge=33,side=17) {
  const width=600,height=800,depthMm=second?580:380;
  const studyCatalog=new Map();
  function bind(id,article,panel,extra={}) {
    const bytes=Buffer.from('fixture-'+id);
    studyCatalog.set(id,bytes);
    return {id,catalogId:id,panelId:'a/b/'+panel,article,sha256:createHash('sha256').update(bytes).digest('hex'),...extra};
  }
  const cabinet={depthMm,panelThicknessMm:second?17:16.5,shelfThicknessMm:second?33:17};
  const hardwareBindings=[bind('smooth','FLIPPER',second?'section-l-shelf-1':'shelf-1',
    {housingArticle:'2574 23',diagnosticStud:'2574 50'})];
  const panels=['side-left','side-right','bottom','top'];
  if (second) {
    const doors=hand=>({mode:'overlay-single-'+hand,thicknessMm:gauge,gapMm:2});
    const drawer={id:'d',runner:'blum-tandem-560f',nominalLengthMm:550,boxBottomYmm:175,boxHeightMm:140,
      bottomRecessMm:13,sideThicknessMm:side,frontBackThicknessMm:17,bottomThicknessMm:17};
    cabinet.sections=[{id:'l',openingWidthMm:150,shelfCount:1,doors:doors('left')},
      {id:'m',openingWidthMm:232,shelfCount:0,drawers:[drawer]},
      {id:'r',openingWidthMm:150,shelfCount:0,doors:doors('right')}];
    hardwareBindings.push(bind('cross','71B9550','door-left-l',{plateArticle:'173L6100'}),
      bind('straight','71B9550','door-right-r',{plateArticle:'175H3100'}),bind('tandem','560F5500B','d-bottom'));
    panels.push('partition-1','partition-2','d-bottom','d-front','d-back',...(side===17?['d-side-left','d-side-right']:[]));
  } else {
    cabinet.shelfCount=1;
    panels.push('shelf-1');
    hardwareBindings.push(bind('pad','2 16230 10 BL','bottom',{frontInsetMm:50,rearInsetMm:50}));
  }
  const input={source:'Synthetic calibration',width,height,depth:second?depthMm+gauge+2:depthMm,orderScope:'calibration',
    runs:[{id:'a',width,levels:[{id:'b',height,cabinet}]}],hardwareBindings};
  const veneerByPanel=Object.fromEntries(panels.map((id,i)=>['a/b/'+id,{material:'Oak',edgeMaterial:'Tape',
    faceVisibility:{front:second||![0,3].includes(i),back:second||![1,2].includes(i)}}]));
  const options={frontFacing,veneerByPanel,frontEdgeBand:second?null:{thicknessMm:.5,material:'Tape'},removableShelfSideGapMm:1};
  return {input,options,studyCatalog};
}

// Fixed, independent panel survey for source-only runner and resident tests.
export function survey(second,frontFacing,gauge=33,side=17) {
  const {input,options,studyCatalog}=sample(second,frontFacing,gauge,side);
  const {width,height,depth,source,orderScope,hardwareBindings}=input;
  const spec=input.runs[0].levels[0].cabinet;
  const z=second?gauge+2:0;
  const asm=makeAssemblyTransfer({id:'a/b',originMm:[0,0,z],depthMm:spec.depthMm,panelThicknessMm:spec.panelThicknessMm});
  asm.spec={...spec,widthMm:width,heightMm:height};
  function part(panelId,axis,x,y,d,w,h,t) {
    const basis=axis===0?[[0,0,1],[0,1,0],[-1,0,0]]:axis===1?[[1,0,0],[0,0,-1],[0,1,0]]:
      [[1,0,0],[0,1,0],[0,0,1]];
    const [localX,localY,localZ]=basis;
    asm.layout.placements.push({panelId,localX,localY,localZ,vertical:axis===2,
      ownerOriginMm:[axis===0?x+w:x,y,d-z+(axis===1?t:0)],worldMinMm:[x,y,d],worldMaxMm:[x+w,y+h,d+t],
      faceSizeMm:axis===0?[t,h,w]:axis===1?[w,t,h]:[w,h,t],frontPlaneZ:d});
  }
  if (second) {
    part('partition-1',0,167,17,z,17,766,580);
    part('partition-2',0,416,17,z,17,766,580);
    part('section-l-shelf-1',1,17,384,z,150,33,580);
    part('door-left-l',2,2,2,0,171.5,796,gauge);
    part('door-right-r',2,426.5,2,0,171.5,796,gauge);
    part('d-side-left',0,208.5-side,175,z,side,140,540);
    part('d-side-right',0,391.5,175,z,side,140,540);
    part('d-front',2,208.5,205,z,183,110,17);
    part('d-back',2,208.5,205,z+523,183,110,17);
    part('d-bottom',1,208.5,188,z,183,17,540);
  } else part('shelf-1',1,16.5,391.5,0,567,17,380);
  return {plan:{width,height,depth,source,orderScope,hardwareBindings,transfer:[asm]},options,studyCatalog};
}
