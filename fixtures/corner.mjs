export function cornerProject(turn='left') {
  const run=id=>({id,width:600,levels:[{id:'base',height:720,cabinet:{
    depthMm:560,panelThicknessMm:16,shelfCount:1,doors:'overlay-double16'
  }}]});
  return {width:1220,depth:578,height:720,source:'synthetic right angle',runs:[run('a')],
    corner:{turn,width:1220,depth:578,fillerMm:{A:60,B:60},handleMm:{A:0,B:0},clearanceMm:2,
      runs:[run('b')]}};
}
