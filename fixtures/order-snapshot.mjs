// Synthetic private reference format. This stages input for offline comparison
// tests only. Native script tests supply independent wrapper observations.
export function referenceFromReceipt({inspection}) {
  const rows=[], calculatedDrilling=[], fasteners=new Map();
  const add=row=>{
    rows.push({uid:String(rows.length+1),parentUid:null,...row});
    return rows.at(-1);
  };
  const unitFrame=origin=>[origin,...origin.map((_,i)=>origin.map((x,j)=>x+Number(i===j)))];
  const line=([start,end])=>({type:'line',start,end});
  for(const asm of inspection.assemblies){
    const parent=add({kind:'block',list:true,semanticId:'assembly:'+asm.id,
      name:asm.blockName,worldPose:unitFrame(asm.originMm)});
    for(const p of asm.panels){
      const [origin,...frame]=p.frameMm;
      const axes=frame.map(end=>end.map((x,j)=>(x-origin[j])/100));
      const local=(v,point)=>axes.map(axis=>axis.reduce((s,x,j)=>s+x*(v[j]-(point?origin[j]:0)),0));
      const contour=p.curveEvidence?.contour??p.outlineMm.map(line);
      const vertices=p.bevelVertices??p.curveVertices;
      const panel=add({kind:'panel',list:false,parentUid:parent.uid,semanticId:p.identity,
        name:p.name,designation:p.designation,articlePosition:p.articlePosition,material:p.material,
        thickness:p.coreThicknessMm,localSize:p.finishedSizeMm,position:p.positionMm,frameMm:p.frameMm,
        worldPose:[origin,...axes.map(axis=>axis.map((x,j)=>x+origin[j]))],
        bounds:{min:p.boundsMinMm,max:p.boundsMaxMm},textureOrientation:p.textureOrientation,
        frontFace:p.frontFace,bent:p.bent,contour,...(p.bent?{bend:p.curveEvidence.bend}:{}),
        ...(vertices?{mesh:{triangles:vertices.length/3,vertices}}:{}),
        bandCount:p.bands.length,bands:p.bands.map(b=>({
          Material:b.material,Thickness:b.thicknessMm,Width:b.widthMm,ElemIndex:b.elemIndex,
          CutIndex:b.cutIndex,ClipPanel:b.clipPanel,Sign:b.sign,Allowance:0,Overhung:0})),
        plasticCount:p.veneers.length,plastics:p.veneers.map(v=>({
          Material:v.material,Side:v.side,MaterialWidth:v.materialWidthMm,
          Thickness:v.thicknessMm,TextureOrientation:v.textureOrientation})),
        cutCount:p.cuts,cuts:(p.cutDetails??[]).map(c=>({
          attributes:{CutType:c.cutType,Name:c.name,Sign:c.sign,Thickness:0,FrontSide:false},
          trajectory:contour.slice(0,c.trajectorySegments),contour:contour.slice(0,c.contourSegments),params:null}))
      });
      const holes=(inspection.bores??[]).filter(h=>h.panelId===p.identity).map(h=>{
        if(!fasteners.has(h.fittingId))fasteners.set(h.fittingId,add({
          kind:'fastener',list:false,semanticId:h.fittingId,name:h.fittingId,
          worldPose:unitFrame([0,0,0]),holeDefinitions:[]}));
        const f=fasteners.get(h.fittingId);
        const definition={position:h.at,direction:h.axis,diameterMm:h.d,depthMm:h.t,drillMode:h.drillMode};
        f.holeDefinitions.push(definition);
        return {...definition,localEntry:local(h.at,true),localDirection:local(h.axis,false),fastenerUid:f.uid};
      });
      calculatedDrilling.push({panelUid:panel.uid,holes});
    }
  }
  const total=k=>rows.reduce((s,p)=>s+(p[k]??0),0);
  return structuredClone({schemaVersion:1,purpose:'read-only-order-reference',apiVersion:9,units:'mm',
    source:{bytes:15,sha256:'a'.repeat(64)},sourceUnchanged:true,readIssues:[],rows,calculatedDrilling,
    summary:{objects:rows.length,panels:calculatedDrilling.length,fasteners:fasteners.size,purchasedAssemblies:0,
      bands:total('bandCount'),cuts:total('cutCount'),calculatedHoles:inspection.calculatedHoles,readIssues:0}});
}
