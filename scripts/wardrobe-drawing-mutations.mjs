const model='scripts/measured-drawings-model.mjs',verify='scripts/measured-drawings-verify.mjs';
const stock='scripts/drawing-workshop.mjs',inventory='scripts/drawing-inventory.mjs';
const cut='every cutter and every local web has independent ink and a machining record';
const cable='wiring vertices, cable entry, driver and plug remain linked to the same assembly';
const moving='the lowered hanging envelope stays vertical and the arc continues beyond a quarter turn';
const dense='a rotated card continues every slot and perpendicular web without clipping the drill table';
export const wardrobeDrawingMutations=[
  ['overflow',model,dense,'rows:rows.slice(i,i+count),','rows:rows.slice(i,i+count-1),'],
  ['continued-rows',verify,dense,'same(more.flatMap(t=>t.rows),rows)','true'],
  ['rotated-through',verify,dense,'[cross,g.startMm,g.widthMm,run]','[g.startMm,cross,run,g.widthMm]'],
  ['skip-web',stock,cut,'p.coreThicknessMm-g.depthMm-other.depthMm','p.coreThicknessMm-g.depthMm'],
  ['web-oracle',inventory,cut,'sum3([core,-g.depthMm,-h.depthMm])','sum3([core,-h.depthMm])'],
  ['one-profile',model,cut,'slots.forEach((g,i)=>{','slots.slice(0,1).forEach((g,i)=>{'],
  ['single-side',model,cut,'strip(t-low,low,true);',''],
  ['pair',model,cut,"if(op.face==='high') for(const cross","if(false) for(const cross"],
  ['geometry',verify,cut,'r.w-width*sc,r.h-height*sc','r.w-width*sc,0'],
  ['web-datum',verify,cut,'r.y+(z-core/2)*sc-cy','0'],
  ['entry',verify,cut,"r.style===(g.highFace?'solid':'dashed')","true"],
  ['op-id',verify,cut,'a.opId===e.opId &&',''],
  ['route',model,cable,'...p.map(fmtMm),c.driverId','...p.slice().reverse().map(fmtMm),c.driverId'],
  ['wire-ink',verify,cable,'!near(l.x1,X(a))||',''],
  ['driver-ink',verify,cable,'!near(q.y,Y(a)-size[k]*sc)||',''],
  ['power',model,cable,'pair(d.loadW,d.ratedW)','pair(d.ratedW,d.ratedW)'],
  ['socket',model,cable,'point(d.electricalProfileRef.socketMm)','point(d.positionMm)'],
  ['entry-code',model,cable,"cut(c,'-entry')","cut(c)"],
  ['alias',stock,cable,'...structuredClone(led.cable)','...led.cable'],
  ['strip-length',stock,cable,'...link,stripRef,lengthMm','...link,stripRef,lengthMm:lengthMm-1'],
  ['hardware',stock,moving,"rails.filter(r=>r.kind==='fixed')","rails"],
  ['lost-sweep',model,moving,'if(m.sweepDeg>90) arc','if(false) arc'],
  ['sweep-oracle',verify,moving,'!near(a.endDeg,i?m.sweepDeg-90:Math.min(270+m.sweepDeg,360))','false'],
  ['axis',model,moving,"['Опущенная ось X / Y / Z',list(end)]","['Опущенная ось X / Y / Z',list(axis)]"],
  ['handle-ink',verify,moving,'!near(handle.y2,Y(q)+m.handleLengthMm*sc)','false'],
  ['clothing-ink',verify,moving,'!near(v.h,height)||!bounds(x,y)','!bounds(x,y)'],
  ['real-depth',model,moving,'list([rail.openingWidthMm,rail.depthMm])','list([rail.openingWidthMm,rail.frontInsetMm])'],
  ['cut-length',model,moving,'fmtMm(rail.cutLengthMm)','fmtMm(rail.openingWidthMm)'],
  ['load',model,moving,'list([rail.designLoadKg,p.minLoadKg,p.maxLoadKg])','list([p.maxLoadKg,p.minLoadKg,p.maxLoadKg])']
].map(([id,file,name,before,after])=>['wardrobe-drawing-'+id,file,'tests/wardrobe-drawings.test.mjs',
  name,[[before,after]]]);
