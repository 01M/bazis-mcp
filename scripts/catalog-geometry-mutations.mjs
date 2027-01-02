const geometry='scripts/catalog-geometry.mjs', model='scripts/measured-drawings-model.mjs';
const verify='scripts/measured-drawings-verify.mjs', drawings='tests/drawing-preflight.test.mjs';
const hardware='tests/catalog-geometry.test.mjs';
const housing=[geometry,hardware,'catalog housing distinguishes flange depth from pin and open pocket datums'];
const evidence=[geometry,hardware,'catalog geometry needs the measured assembly and its real calculated bores'];
const strike=[geometry,'tests/workshop-mesh.test.mjs','catalog strike clips only the rear contact surface to the radius strip'];
const entry='entry faces separate through holes from blind bores and mirror the hinge cups';
const section='open pocket section measures the carrier and shelf from different faces';

export const catalogGeometryMutations=[
  ['brown',geometry,hardware,'brown housing review follows the pinned carrier through mirrored and turned assemblies',
    "f.requiredMemberPatterns[0]==='2574 23'","false"],
  ['acceptance',...housing,"status:'partial',physicalFitVerified:false","status:'partial',physicalFitVerified:true"],
  ['pin',...housing,'3*(firstTriangle+triangleCount)','item.vertices.length'],
  ['coverage',...housing,'reach<1e-7?0:reach','reach<1e-7?cup.t:reach'],
  ['datum',...housing,'fromCarrierMm=sign*(cup.at[k]-pin.at[k])','fromCarrierMm=sign*(cup.at[k]-edge)'],
  ['web',...housing,'-cup.at[1]-cup.t','-cup.at[1]-pin.t'],
  ['duplicate',...evidence,'actual.size===(actualFittings??[]).length','true'],
  ['radius',...evidence,'Number.isFinite(r) && r>=0','Number.isFinite(r)'],
  ['empty',...evidence,'rearEdgeRadiusMm.length>0 &&',''],
  ['missing',...evidence,'calculatedBores.filter(h=>ids.has(h.fittingId))',
    'selected.flatMap(f=>f.bores.map(b=>({...b,drillMode:2,fittingId:f.id})))'],
  ['cap',...strike,'tri.every(p=>Math.abs(p[k]-rear)<1e-8)','true'],
  ['lower',...strike,'p[1]-door.worldMinMm[1]','p[1]'],
  ['strip',...strike,'below(tri,radiusMm)','below(tri,radiusMm+marginMm)'],
  ['intersection',...strike,'(height-a[1])/(b[1]-a[1])','0.5'],
  ['area',...strike,'100*affectedAreaMm2/projectedAreaMm2','100*affectedAreaMm2/200'],
  ['mirror',model,drawings,entry,'const back=holes[0].dz>0;','const back=false;'],
  ['arrow',model,drawings,entry,'line(origin,y+h+3,origin+sign*12','line(origin,y+h+3,origin-sign*12'],
  ['ring',model,drawings,entry,'if(b.isThrough) s.primitives.circles.push','if(!b.isThrough) s.primitives.circles.push'],
  ['legend',model,drawings,entry,'Потай отдельно не задан.','С потаем.'],
  ['word-check',verify,drawings,entry,'!l.checked || l.text!==text || l.fontMm<3','!l.checked || l.fontMm<3'],
  ['centre-check',verify,drawings,entry,'!c.fill && near(c.cx,cx) && near(c.cy,cy)','!c.fill && near(c.cy,cy)'],
  ['clearance',model,drawings,section,'start=inner+k*gap','start=inner'],
  ['pocket',model,drawings,section,'far=centre+cup.d*k/2','far=centre+cup.d*k'],
  ['residual',model,drawings,section,'p.finishedThicknessMm-cup.t','p.finishedThicknessMm-pin.t'],
  ['section-check',verify,drawings,section,'!same(notes,labels.map(l=>l.text)) || labels.some','labels.some'],
  ['axis-check',verify,drawings,section,'&&l.y1===31&&l.y2===95','&&l.y1===31']
].map(([id,path,file,test,from,to])=>['catalog-geometry-'+id,path,file,test,[[from,to]]]);
