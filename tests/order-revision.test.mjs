import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {pin,revisionFixture} from '../fixtures/order-revision.mjs';
import {checkOrderRevision as inspect} from '../scripts/order-revision.mjs';

const all=['recipe','receipt','b3d','xml','album'];
test('freshness covers every upstream change and reports all reasons in stable order',()=>{
  const pair=revisionFixture();
  const {current}=pair;
  assert.equal(inspect(pair).ok,true);
  assert.equal(inspect(pair).reviewRequired,false);
  current.intent.options.materialName='another';
  current.catalog.version='new';
  current.shopProfile.sha256='2'.repeat(64);
  current.b3d=pin('d');
  const report=inspect(pair);
  assert.deepEqual(report.summary.outOfDate,all);
  assert.deepEqual(report.artifacts.album.reasons,['intent.changed','catalog.changed','shopProfile.changed','b3d.changed']);
  assert.deepEqual(report.artifacts.xml,report.artifacts.album);
  assert.equal(report.artifacts.receipt.status,'stale');
  assert.equal(report.artifacts.b3d.status,'modified');
  assert.equal(report.artifacts.recipe.status,'stale');
  assert.equal(report.ok,false);
  property('one upstream edit at a time',36,r=>{
    const o=revisionFixture(),k=r.pick(['catalog','shopProfile','intent','measurements','revisionId','parentRevisionId']);
    if (k==='catalog'||k==='shopProfile') o.current[k][r.pick(['sha256','version'])]='e'.repeat(64);
    if (k==='measurements') o.current.measurements.widths[1]+=r.int(1,8);
    if (k==='intent') o.current.intent.measured.depth+=r.int(1,5);
    if (k.endsWith('Id')) o.current[k]='R'+r.int(4,99);
    for(const a of Object.values(inspect(o).artifacts)) assert.deepEqual(a,{status:'stale',reasons:[k+'.changed']});
  });
});

test('issued bytes bind only the actual dependants of each document',()=>{
  const affected={recipe:all,receipt:['receipt','xml','album'],b3d:['receipt','b3d','xml','album'],
    xml:['xml'],album:['album']};
  for (const key of all) for (const value of [null,pin('9'),{...pin(String(all.indexOf(key)+2)),bytes:33}]) {
    const pair=revisionFixture();
    pair.current[key]=value;
    const result=inspect(pair);
    assert.deepEqual(result.summary.outOfDate,affected[key]);
    for (const k of all) {
      const actual=result.artifacts[k];
      if (!affected[key].includes(k)) assert.deepEqual(actual,{status:'current',reasons:[]});
      else {
        assert.equal(actual.status,k===key?value?'modified':'missing':'stale');
        assert.deepEqual(actual.reasons,[key+(value?'.changed':'.missing')]);
      }
    }
  }
  property('deduplicated stale causes',32,r=>{
    const pair=revisionFixture();
    const edits=r.shuffle(all).slice(0,r.int(1,5));
    for(const k of edits) pair.current[k]=r.pick([null,pin('f')]);
    const result=inspect(pair);
    for (const k of all) {
      const expected=edits.filter(id=>affected[id].includes(k)).sort();
      assert.deepEqual(result.artifacts[k].reasons.map(c=>c.split('.')[0]).sort(),expected);
    }
  });
});

test('partial issue, missing input and absent questions never imply current evidence',()=>{
  const pair=revisionFixture({xml:null,album:null});
  assert.equal(inspect(pair).ok,false);
  assert.deepEqual(inspect(pair).artifacts.album,{status:'unissued',reasons:['album.unissued']});
  pair.current.xml=pin('e');
  assert.deepEqual(inspect(pair).artifacts.xml,{status:'unissued',reasons:['xml.unrecorded']});
  pair.current.catalog=null;
  assert.deepEqual(inspect(pair).artifacts.b3d.reasons,['catalog.missing']);
  for (const k of ['openQuestions','measurements','intent','recipe','b3d','receipt','catalog','shopProfile'])
    assert.throws(()=>revisionFixture({[k]:null}));
  property('explicit observation inventory',16,r=>{
    const x=revisionFixture();
    delete x.current[r.pick(Object.keys(x.current))];
    assert.throws(()=>inspect(x));
  });
});

test('code provenance and engineering questions do not rewrite a physical revision',()=>{
  const pair=revisionFixture();
  pair.current.codeRevision='b'.repeat(40);
  let result=inspect(pair);
  assert.equal(result.reviewRequired,true);
  assert.equal(result.ok,true);
  assert.equal(result.issuedRevisionId,result.revisionId);
  assert.notEqual(result.codeRevision,result.issuedCodeRevision);
  pair.current.openQuestions.push('Confirm clearance');
  result=inspect(pair);
  assert.deepEqual(result.changes,['codeRevision','openQuestions']);
  const brief=inspect({...pair,compact:true});
  assert.deepEqual(brief.artifacts,result.artifacts);
  assert.equal(brief.summary.openQuestions,1);
  assert.doesNotMatch(JSON.stringify(brief),/clearance|order-44|[0-9a-f]{40}|example/);
  for (const report of [brief,result]) for(const k of ['engineeringApproved','productionApproved',
    'attachmentVerified','manufacturingBlankSizesVerified']) assert.equal(report[k],false);
  property('carried questions',10,r=>{
    const o=revisionFixture({openQuestions:['q'.repeat(r.int(1,250))]});
    assert.equal(inspect(o).reviewRequired,true);
    assert.equal(inspect(o).ok,true);
  });
});

test('passport validates lineage, pins, immutable evidence and canonical structure',()=>{
  const pair=revisionFixture();
  for (const flag of ['productionApproved','attachmentVerified','manufacturingBlankSizesVerified','engineeringApproved']) {
    const bad=revisionFixture();
    bad.passport[flag]=true;
    assert.throws(()=>inspect(bad),/version or approvals/);
  }
  const permute=o=>Object.fromEntries(Object.entries(o).reverse());
  pair.passport.issued=permute(pair.passport.issued);
  pair.current.intent=permute(pair.current.intent);
  assert.equal(inspect(pair).ok,true);
  const signed=revisionFixture({measurements:{x:-0}});
  signed.passport=JSON.parse(JSON.stringify(signed.passport));
  assert.equal(inspect(signed).ok,true);
  pair.current.measurements.widths.reverse();
  assert.equal(inspect(pair).ok,false);
  for (const change of [o=>o.current.orderId='other',o=>o.current.parentRevisionId='R3',
    o=>o.current.catalog.version='',o=>o.current.codeRevision='R4',o=>o.current.album.bytes=0,
    o=>o.current.intent.options.distance=Infinity,o=>o.passport.fingerprint='f'.repeat(64),
    o=>o.passport.issued.catalog.version='tamper',o=>o.passport.productionApproved=true,
    o=>o.current.dependencies=[],o=>o.current.xml.sha256='wrong']) {
    const copy=revisionFixture();change(copy);assert.throws(()=>inspect(copy));
  }
  property('every issued byte matters',28,r=>{
    const o=revisionFixture();
    const k=r.pick([...all,'shopProfile','catalog']);
    o.passport.issued[k].bytes+=r.int(1,9999);
    assert.throws(()=>inspect(o),/fingerprint/);
  });
});
