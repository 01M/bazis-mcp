// Synthetic dimensions in millimetres. Offsets are test calibration, not a catalog default.
export const autoConnector=(pad=true)=>({
  id:pad?'pad':'j10',article:pad?'2 16230 10 BL':'TARGETJ10/P16/M6',
  catalogId:pad?'pad16':'target16',sha256:(pad?'a':'b').repeat(64),
  panelId:'one/cab/'+(pad?'bottom':'top'),frontInsetMm:50,rearInsetMm:60
});
export const magnet=(hand='left',bottom=true)=>({
  id:'tip'+hand,article:'956A1002',catalogId:'magnet',sha256:'c'.repeat(64),
  panelId:'one/cab/door-'+hand,bodyPanelId:'one/cab/'+(bottom?'bottom':'side-'+(hand==='left'?'right':'left')),
  calibration:{doorInsetMm:50,boreFromInnerMm:9,mountFromInnerMm:0,mountFromDoorRearMm:0}
});
export function magneticProject() {
  return {source:'synthetic local door and connectors',width:900,height:900,depth:450,runs:[{
    id:'one',width:900,levels:[{id:'cab',height:900,cabinet:{depthMm:426,panelThicknessMm:16,shelfCount:0,
      doors:{mode:'overlay-double',thicknessMm:22,perimeterGapMm:2,centerGapMm:2,gapMm:2}}}]
  }]};
}
