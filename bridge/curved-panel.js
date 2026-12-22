// API 9 diagnostic for an authorized, new front-oriented rectangular panel.
// No file access or session setup. TFurnPanel.BentContour and .BentDirection
// writes remain experimental until verified across native reloads.
function curveCheck(ok,what){
  if(!ok)throw Error('Curve probe: '+what);
}
function curveNear(a,b){
  return Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<0.001;
}
function curveDimensions(spec){
  const {widthMm:w,heightMm:h,thicknessMm:t,radiusMm:r}=spec;
  curveCheck([w,h,t,r].every(x=>Number.isFinite(x)&&x>=1&&x<=10000)&&
    (spec.kind==='bend'?r>t&&w/r<Math.PI&&typeof spec.ccw==='boolean'&&spec.direction===0:
      spec.kind==='round'&&r<Math.min(w,h)),'invalid parameters');
  return {w,h,t,r};
}

// Match each edge bijectively even if the native panel reorders its contour.
// The bend is checked using its own chord, sweep and tangency at the origin.
export function verifyCurveEvidence(spec,evidence){
  const {w,h,t,r}=curveDimensions(spec);
  const point=(p,x,y)=>Array.isArray(p)&&p.length===2&&curveNear(p[0],x)&&curveNear(p[1],y);
  const bent=spec.kind==='bend';
  curveCheck(evidence?.bent===bent&&curveNear(evidence.thicknessMm,t)&&
    Number.isSafeInteger(evidence.triangles)&&evidence.triangles>0&&evidence.triangles<=100000,
    'panel state or tessellation inventory');
  curveCheck(Array.isArray(evidence.contour)&&evidence.contour.length===(bent?4:5),'contour count');
  const expected=[[0,0],[w,0],...(bent?[[w,h]]:[[w,h-r],[w-r,h]]),[0,h]];
  const remaining=evidence.contour.slice();
  for(const [i,p] of expected.entries()){
    const q=expected[(i+1)%expected.length];
    const index=remaining.findIndex(e=>{
      const forward=point(e.start,...p)&&point(e.end,...q);
      if(!forward&&!(point(e.end,...p)&&point(e.start,...q)))return false;
      if(!bent&&i===2)return e.type==='arc'&&point(e.center,w-r,h-r)&&e.ccw===forward;
      return e.type==='line';
    });
    curveCheck(index>=0,'developed contour or fillet');
    remaining.splice(index,1);
  }
  if(!bent){
    curveCheck(evidence.bend===null,'unexpected trajectory');
    return true;
  }
  const b=evidence.bend;
  curveCheck(b?.direction===spec.direction&&Array.isArray(b.path)&&b.path.length===1,'bend direction or count');
  const a=b.path[0],sign=spec.ccw?1:-1;
  curveCheck(a.type==='arc'&&a.ccw===spec.ccw&&point(a.start,0,0)&&point(a.center,0,sign*r)&&
    Array.isArray(a.end)&&a.end.length===2&&a.end.every(Number.isFinite)&&a.end[0]>0,'bend datums');
  const [x,y]=a.end;
  curveCheck(curveNear(Math.hypot(x,y-sign*r),r)&&
    curveNear(r*Math.atan2(x,r-sign*y),w),'bend radius or developed length');
  return true;
}

export function inspectCurvedPanel(panel,spec){
  const pt=p=>[p.x,p.y];
  const read=(list,n)=>{
    curveCheck(list.Count===n,'native segment inventory');
    return Array.from({length:n},(_,i)=>{
      const e=list.Objects[i];
      if(e.IsLine()){
        const line=e.AsLine();
        return {type:'line',start:pt(line.Pos1),end:pt(line.Pos2)};
      }
      curveCheck(e.IsArc(),'unsupported curve element');
      const arc=e.AsArc();
      return {type:'arc',start:pt(arc.Pos1),end:pt(arc.Pos2),center:pt(arc.Center),ccw:arc.ArcDir};
    });
  };
  const result={bent:panel.Bent,thicknessMm:panel.Thickness,triangles:panel.TriCount(),
    contour:read(panel.Contour,spec.kind==='bend'?4:5),
    bend:panel.Bent?{direction:panel.BentDirection,path:read(panel.BentContour,1)}:null};
  verifyCurveEvidence(spec,result);
  return result;
}

export function buildCurvedPanel(panel,spec,diagnostic={}){
  diagnostic.phase='fresh-panel';
  const {w,h,t,r}=curveDimensions(spec);
  curveCheck(panel.Bent===false&&curveNear(panel.Thickness,t)&&panel.Contour.Count===4&&
    panel.Butts.Count===0&&panel.Cuts.Count===0&&panel.Plastics.Count===0,'expected fresh uncoated panel');
  const pt=(x,y)=>geometry2d.VectorMake(x,y);
  if(spec.kind==='bend'){
    const sign=spec.ccw?1:-1;
    // Never enable bending against an empty path. A fresh wrapper can expose
    // an empty native list or have no assigned trajectory at all.
    diagnostic.phase='read-bend-path';
    let existing;
    try { existing=panel.BentContour; }
    catch(error){
      if(error.message!=='Bent contour is not assigned')throw error;
      diagnostic.unassignedGetter=true;
    }
    diagnostic.pathSource=existing==null?'new':'panel';
    diagnostic.phase='create-bend-path';
    const path=existing??geometry2d.NewContour();
    curveCheck(path?.Count===0,'expected empty bend path');
    diagnostic.phase='add-bend-arc';
    path.AddArc(pt(0,0),pt(r*Math.sin(w/r),sign*r*(1-Math.cos(w/r))),pt(0,sign*r),spec.ccw);
    curveCheck(path.Count===1,'arc insertion failed');
    if(existing==null){
      diagnostic.phase='assign-bend-path';
      panel.BentContour=path;
    }
    diagnostic.phase='check-bend-path';
    const attached=panel.BentContour;
    curveCheck(attached?.Count===1&&attached.Objects[0].IsArc(),'bend path not attached');
    diagnostic.phase='enable-bend';
    if(!panel.Bent) panel.Bent=true;
    diagnostic.phase='set-bend-direction';
    panel.BentDirection=spec.direction;
  }else{
    diagnostic.phase='round-contour';
    const c=panel.Contour;
    c.Clear();
    c.AddLine(0,0,w,0);
    c.AddLine(w,0,w,h-r);
    c.AddArc(pt(w,h-r),pt(w-r,h),pt(w-r,h-r),true);
    c.AddLine(w-r,h,0,h);
    c.AddLine(0,h,0,0);
  }
  diagnostic.phase='build-panel';
  panel.Build();
  diagnostic.phase='inspect-panel';
  return inspectCurvedPanel(panel,spec);
}
