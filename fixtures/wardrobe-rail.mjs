// Synthetic dimensions for exercising the calculation. No catalog assertion.
export function rail(id,kind='fixed',use='long-clothing') {
  const moving=kind==='pantograph';
  const sourceRef='synthetic mechanical profile',article=moving?'P-1':'R-1';
  return {id,kind,use,lowerPanelId:'bottom',upperPanelId:'top',
    axisYmm:moving?2100:1650,frontInsetMm:300,
    productRef:{article,kind,sourceRef,profileHeightMm:24,profileDepthMm:18,
      minWidthMm:500,maxWidthMm:950,minLoadKg:1,maxLoadKg:15},
    supportRefs:['L','R'].map(side=>({article:'S-'+side,sourceRef,widthMm:35,heightMm:150,depthMm:130})),
    hangingEnvelope:{widthMm:380,heightMm:use==='short-clothing'?850:1370,depthMm:450},
    designLoadKg:6,
    ...(moving?{motionProfileRef:{productArticle:article,sourceRef,armLengthMm:680,
      armWidthMm:20,armDepthMm:25,sweepDeg:100,handleLengthMm:750,handleDiameterMm:20}}:{})};
}
