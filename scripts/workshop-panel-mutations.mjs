const edges='four shelf edges preserve the front datum and total reduction independently';
const bindings='diagnostic smooth stud and collared D5 preserve independent bases';
const seats='loose supports separate collar contact, pad depth and the glass front';
const joints='suffixed KON maps, dowel cylinder reserve and drift use the actual core';
const veneer='veneer packs retain fractional values and unresolved balance';
export const workshopPanelMutations=[
  ['deduction',edges,'===2*side,','===side,','measured-draft-plan'],
  ['reverse',edges,'(edge===\'top\')===frontTop',"(edge==='top')!==frontTop",'measured-draft-plan'],
  ['edge-profile',edges,'b.thicknessMm===detail.edgesMm[side]','true','measured-draft-plan'],
  ['d5-seat',bindings,'gap(p)===1.25','gap(p)>=0','measured-hardware-bindings'],
  ['d5-height',bindings,'mm(y-2.5)','mm(y-3)','measured-hardware-bindings'],
  ['smooth-axis',bindings,'mm(y+(smooth?6:7))','mm(y+7)','measured-hardware-bindings'],
  ['smooth-conflict',bindings,"!code.includes('257436')",'true','measured-fittings'],
  ['collar',seats,'if (gap(side)<collarMm)','if (false)'],
  ['play',seats,'projectionMm-total','projectionMm-total/2'],
  ['glass-setback',seats,'face(side)-face(shelf)','face(shelf)-face(side)'],
  ['glass-span',seats,'spanMm:span(shelf,0)','spanMm:span(shelf,0)-f-r'],
  ['kon-pilot',joints,'end(5,long?46:35)','end(5,long?45:37)'],
  ['kon-carrier',joints,'[long?25:16]','[long?22:16]'],
  ['dowelling',joints,'30-seat+2','30-seat'],
  ['thin-core',joints,'edge.coreThicknessMm<=16','edge.coreThicknessMm<16'],
  ['balance',veneer,'p.frontVeneerMm!==p.backVeneerMm','false','measured-draft-plan']
].map(([id,title,from,to,file='hardware-layout'])=>['workshop-panel-'+id,'scripts/'+file+'.mjs',
  'tests/workshop-panels.test.mjs',title,[[from,to]]]);
