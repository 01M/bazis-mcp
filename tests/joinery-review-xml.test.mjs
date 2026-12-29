import test from 'node:test';
import assert from 'node:assert/strict';
import {review} from '../scripts/Review-JoineryProbe.mjs';
import {hash} from '../scripts/joinery-probe.mjs';
import {parametric,sample,withoutSink,xmlText} from './helpers/joinery-review.mjs';

test('real SAX review accepts 32 bores only at the declared dowel end depth', () => {
  for (const depth of [20,22]) {
    const a=withoutSink(sample('reference',null,xmlText,parametric(depth)));
    const check=()=>review(a.grant.probeId,false,()=>a);
    const result=check();
    assert.deepEqual([result.bores,result.explicitCountersinks,result.dowelBottomClearanceMm],[32,0,depth-20]);
    a.files['export.xml']=a.files['export.xml'].replace('<Глубина>'+depth+'<','<Глубина>'+(42-depth)+'<');
    a.files['witness.json'].xmlSha256=hash(a.files['export.xml']);
    assert.throws(check,/XML local drilling/);
  }
});

test('real SAX joinery review checks all three witnessed documents and rejects stale edited drilling', () => {
  const ref=sample('reference',null,xmlText), a=sample('f3d',ref.grant.probeId,xmlText);
  const load=id=>id===ref.grant.probeId?ref:a;
  assert.equal(review(ref.grant.probeId,false,load).referenceCompared,false);
  assert.equal(review(a.grant.probeId,false,load).referenceCompared,true);
  assert.equal(review(a.grant.probeId,true,load).editCompared,true);
  const xml=a.files['edited/export.xml'];
  for (const wrong of [a.files['export.xml'],xml.replace('<Количество>8','<Количество>16'),
    xml.replace('D187L/dowel/1','D187L/connector/1'),xml.replace('<Глубина>35','<Глубина>36'),
    xml.replace('<Код>dowel','<Код>other'),xml.replace('8x30','8x35'),xml+'<x/>']) {
    assert.notEqual(wrong,xml);
    a.files['edited/export.xml']=wrong;
    a.files['edited/witness.json'].xmlSha256=hash(wrong);
    assert.throws(()=>review(a.grant.probeId,true,load));
  }
});
