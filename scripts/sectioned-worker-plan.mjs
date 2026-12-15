import {sectionedDraftLayout} from './cabinet-probe-layout.mjs';
import {isDeepStrictEqual as exact} from 'node:util';
export function compileSectionDraft(spec,projectId){
  if(typeof projectId!=='string'||!/^layout-[a-f0-9]{32}$/.test(projectId))throw Error('Invalid draft ID.');
  const layout=sectionedDraftLayout(spec);
  const plan={schemaVersion:3,projectId,construction:'shared-carcass-open-sections',spec:layout.spec,
    panels:layout.placements.length,calculatedHoles:0,attachmentVerified:false,engineeringApproved:false,manufacturingBlankSizesVerified:false};
  return {plan,layout};
}
export function verifySectionDraftEvidence(plan,inspection){
  const {plan:expected,layout}=compileSectionDraft(plan.spec,plan.projectId);
  const check=(v,m)=>{if(!v)throw Error(m);};
  check(exact(plan,expected)&&inspection?.fixtureFree===true&&inspection.positionsVerified===true&&
    inspection.attachmentVerified===false&&inspection.construction===plan.construction&&
    inspection.panels===plan.panels&&inspection.calculatedHoles===0&&
    exact(inspection.sizeMm,[plan.spec.widthMm,plan.spec.heightMm,plan.spec.depthMm])&&
    Array.isArray(inspection.panelEvidence)&&inspection.panelEvidence.length===plan.panels,'Draft plan or inventory differs.');
  const near=(a,b)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<0.001;
  const vec=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((x,i)=>near(x,b[i]));
  const seen=new Set();
  for(const p of layout.placements){
    const matches=inspection.panelEvidence.filter(x=>x.panelId===p.panelId);
    check(matches.length===1&&!seen.has(p.panelId),'Draft panel identity differs.');seen.add(p.panelId);
    const a=matches[0],shift=v=>[v[0]-1000,...v.slice(1)],e=a.edge;
    check(vec(a.position,p.ownerOriginMm)&&vec(a.size,p.faceSizeMm)&&vec(a.boundsMin,shift(p.worldMinMm))&&vec(a.boundsMax,shift(p.worldMaxMm))&&
      a.material==='МДФ тестовый 16 мм\rLAB-MDF16'&&a.thickness===16&&typeof a.articlePosition==='string'&&a.articlePosition.trim().length>0,
      'Draft panel geometry or position evidence differs: '+p.panelId);
    const [w,h]=p.faceSizeMm,corners=[[0,0],[w,0],[w,h],[0,h]],pairs=new Set(['0:1','1:2','2:3','0:3']);
    check(Array.isArray(a.segments)&&a.segments.length===4,'Missing draft contour.');
    const global=point=>p.ownerOriginMm.map((x,i)=>x+point[0]*p.localX[i]+point[1]*p.localY[i]);
    for(const [i,s] of a.segments.entries()){
      const x=corners.findIndex(c=>vec(s.a,c)),y=corners.findIndex(c=>vec(s.b,c));
      check(s.index===i&&pairs.delete([x,y].sort((a,b)=>a-b).join(':'))&&vec(s.globalA,global(s.a))&&vec(s.globalB,global(s.b)),
        'Draft contour or orientation evidence differs.');
    }
    const front=a.segments.filter(s=>near(s.globalA[2],p.frontPlaneZ)&&near(s.globalB[2],p.frontPlaneZ));
    check(pairs.size===0&&front.length===1&&e&&e.elemIndex===front[0].index&&a.frontElemIndex===e.elemIndex&&
      e.material==='LAB PVC 1'&&e.thickness===1&&e.width===16&&e.clipPanel===true&&e.allowance===0&&e.overhung===0&&
      e.sign==='E1'&&e.cutIndex===-1&&near(e.lengthMm,p.band.lengthMm),'Draft finish evidence differs.');
  }
  return true;
}
