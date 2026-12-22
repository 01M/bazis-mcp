// Geometry-only probe, no authority to open, edit or save a model.
export function syntheticCurvedPanels(){
  return [
    {id:'bend',kind:'bend',widthMm:300,heightMm:200,thicknessMm:16,radiusMm:600,ccw:true,direction:0},
    {id:'round',kind:'round',widthMm:300,heightMm:200,thicknessMm:16,radiusMm:60}
  ];
}

// API 9 T2DArc.ArcDir is true for anticlockwise arcs. Include major arcs.
// The measured path length is not a blank size or a forming allowance.
export function measureBend(bend){
  const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  if(!Number.isInteger(bend?.direction)||!Array.isArray(bend.path)||!bend.path.length)
    throw Error('Missing bend data');
  let last,lengthMm=0;
  const segments=bend.path.map(s=>{
    if(!['line','arc'].includes(s?.type)||!point(s.start)||!point(s.end)||
      (last&&distance(last,s.start)>=0.001))throw Error('Invalid or disconnected bend trajectory');
    const chordMm=distance(s.start,s.end);
    if(!Number.isFinite(chordMm)||chordMm<=0)throw Error('Invalid bend chord');
    last=s.end;
    if(s.type==='line'){
      lengthMm+=chordMm;
      return {type:'line',lengthMm:chordMm};
    }
    if(!point(s.center)||typeof s.ccw!=='boolean')throw Error('Invalid bend arc');
    const radiusMm=distance(s.start,s.center),endRadius=distance(s.end,s.center);
    if(!(radiusMm>0&&endRadius>0&&Math.abs(radiusMm-endRadius)<0.001))throw Error('Invalid bend radius');
    const polar=p=>Math.atan2(p[1]-s.center[1],p[0]-s.center[0]);
    let sweep=(polar(s.end)-polar(s.start))*(s.ccw?1:-1);
    if(sweep<0)sweep+=2*Math.PI;
    if(!(sweep>0&&sweep<2*Math.PI))throw Error('Invalid bend sweep');
    lengthMm+=radiusMm*sweep;
    return {type:'arc',radiusMm,chordMm,ccw:s.ccw,sweepDeg:sweep*180/Math.PI,lengthMm:radiusMm*sweep};
  });
  if(!Number.isFinite(lengthMm))throw Error('Nonfinite bend length');
  return {segments,lengthMm};
}
