const model='scripts/measured-drawings-model.mjs', verify='scripts/measured-drawings-verify.mjs';
const render='scripts/measured-drawings-render.mjs';
const ink='printed stock preserves narrow reveals after stroke expansion';
const tip='magnetic section and pressure marks use the through projection of the actual drilling';

export const drawingLegibilityMutations=[
  ['path',render,ink,'const inset=width/2;','const inset=0;'],
  ['stroke',render,ink,'physicalWidth??width','width'],
  ['stroke-check',verify,ink,"addIssue('PRINT_STROKE',{sheetNumber:sheet.sheetNumber,identity:r.identity})",'void 0'],
  ['stock',model,ink,'r.innerStrokeMm=round3(Math.min(r.style','r.innerStrokeMm=.62 || round3(Math.min(r.style'],
  ['finish',model,tip,"rows:[['Эмаль',String(enamel)","rows:[['Эмаль',String(0)"],
  ['tag',model,tip,'cut.letter,round2(sx+1.5),y1','cut.letter+cut.letter,round2(sx+1.5),y1'],
  ['hidden',model,tip,"Object.assign(r,{layer:'HIDDEN',style:'dashed'})","Object.assign(r,{layer:'CONTOUR',style:'thin'})"],
  ['hatch',model,tip,"hatchSection(s,r,p.role==='back'||isFacade(p))",'hatchSection(s,r,false)'],
  ['height',model,tip,'[boards[i].worldMaxMm[1],p.worldMinMm[1]]','[boards[i].worldMinMm[1],p.worldMinMm[1]]'],
  ['pressure',model,tip,'cx=round3(originX+b.at[0]*sc)','cx=round3(originX+b.at[0]*sc)+1'],
  ['plate',model,tip,'y:cy-k*6.5,w:k,h:13*k','y:cy-k*6.25,w:k,h:13*k'],
  ['centre',model,tip,"line('axis-'+k,left-1,cy,inner+4,cy","line('axis-'+k,left-1,cy+1,inner+4,cy"],
  ['margin',model,tip,'fmtMm(round3(Y-6.5-lip))','fmtMm(round3(Y-6.5))'],
  ['height-check',verify,tip,"issue('SECTION_OPENING');",'void 0;'],
  ['side-check',verify,tip,"issue('MODULE_DIRECTION');",'void 0;'],
  ['press-check',verify,tip,"issue('PRESS_AXIS');",'void 0;'],
  ['plate-check',verify,tip,'!near(plate.y+plate.h/2,y)','false'],
  ['bore-check',verify,tip,"take(rear-1,y,x+4,y,'dashdot','MACHINING');","ink.splice(ink.findIndex(l=>l.style==='dashdot'),1);"],
  ['note-check',verify,tip,"issue('TIP_LABEL');",'void 0;']
].map(([key,path,test,from,to])=>['drawing-legibility-'+key,path,'tests/drawing-preflight.test.mjs',test,[[from,to]]]);
