import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {supportSample} from '../fixtures/shelf-support-calibration.mjs';
import {reviewCatalogGeometry} from '../scripts/catalog-geometry.mjs';

test('catalog housing distinguishes flange depth from pin and open pocket datums',()=>{
  const check=(gap,wall,front,turn)=>{
    const {r,snapshot:{fittings,bores}}=supportSample(gap,wall,front,turn);
    const before=structuredClone([r,fittings,bores]);
    const review=reviewCatalogGeometry(r,fittings,{calculatedBores:bores});
    assert.deepEqual([r,fittings,bores],before);
    assert.equal(review.status,'partial');
    assert.equal(review.physicalFitVerified,false);
    assert.deepEqual(review.strikes,[]);
    const ids=r.fittings.filter(f=>f.diagnosticStud).map(f=>f.id);
    assert.equal(ids.length,4);
    assert.deepEqual(review.supports,ids.map(id=>({id,housingTriangles:12,coveredDepthMm:0,
      pocketDepthMm:12,fromEdgeMm:6.5-gap,fromCarrierMm:6.5,sideGapMm:gap,remainingMm:wall-12})));
  };
  check(1,16,'+Z',0);
  property('catalog housing frame',10,({pick})=>check(pick([.5,.75,1]),pick([16,18]),pick(['+Z','-Z']),pick([-1,0,1])));
});

test('catalog geometry needs the measured assembly and its real calculated bores',()=>{
  const {r,snapshot:{fittings,bores}}=supportSample();
  const review=(f,h)=>reviewCatalogGeometry(r,f,{calculatedBores:h});
  assert.throws(()=>review(fittings.slice(1),bores));
  assert.throws(()=>review([...fittings,fittings[0]],bores));
  assert.throws(()=>review(fittings));
  assert.throws(()=>review(fittings,bores.slice(1)));
  assert.throws(()=>reviewCatalogGeometry(r,fittings,{calculatedBores:bores,rearEdgeRadiusMm:[NaN]}));
  assert.throws(()=>reviewCatalogGeometry(r,fittings,{calculatedBores:bores,rearEdgeRadiusMm:[-1]}));
  assert.throws(()=>reviewCatalogGeometry(r,fittings,{calculatedBores:bores,rearEdgeRadiusMm:[]}));
  assert.deepEqual(reviewCatalogGeometry({fittings:[]},[]),
    {status:'not-applicable',physicalFitVerified:false,supports:[],strikes:[]});
});
