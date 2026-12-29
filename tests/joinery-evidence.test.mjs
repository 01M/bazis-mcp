import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {checkSnapshot} from '../scripts/joinery-evidence.mjs';
import {specimen} from '../scripts/joinery-probe.mjs';
import {parametric,sample} from './helpers/joinery-review.mjs';

test('mounted zero datum is specific to dowels', () => {
  const {cards,receipt} = sample('reference',null,JSON.stringify,parametric(20));
  const bench = specimen(false,cards), snap = receipt.mounted;
  const verify = () => checkSnapshot(bench,snap,cards);
  for (const kind of ['connector','dowel']) {
    const row = snap.tree.find(r => r.id.includes('/'+kind+'/'));
    const allowed = kind === 'dowel' ? [3,null,0] : [3,null];
    for (const datum of [0,1,2,3,4,5,6,7,null,undefined,'0','3',false,NaN]) {
      row.datum = datum;
      if (allowed.includes(datum)) assert.equal(verify(),true);
      else assert.throws(verify,/mounted article or datum/,kind+' '+String(datum));
    }
    row.datum = 3;
  }
});

test('property: zero datum never waives dowel identity, definitions, drilling or links', () => {
  const {cards,receipt} = sample(), bench = specimen(false,cards);
  property('mounted dowel evidence',16,({pick,shuffle,int}) => {
    const snap = structuredClone(pick([receipt.mounted,receipt.candidate,receipt.published]));
    snap.tree = shuffle(snap.tree);
    const row = pick(snap.tree.filter(r => r.id.includes('/dowel/')));
    row.datum = 0;
    const verify = () => checkSnapshot(bench,snap,cards);
    assert.equal(verify(),true);
    row.datum = pick([1,2,int(4,100)]);
    assert.throws(verify,/mounted article or datum/);
    row.datum = 0;
    row.name += ' ';
    assert.throws(verify,/mounted article or datum/);
    row.name = cards.dowel.nativeName;
    const definition = pick(row.definitions), bore = pick(snap.bores.filter(h => h.carrier === row.uid));
    definition.t++;
    assert.throws(verify,/local definition/);
    definition.t--;
    bore.t++;
    assert.throws(verify,/calculated bore/);
    bore.t--;
    const {carriers} = snap.links.find(l => l.carriers.includes(row.uid));
    carriers.splice(carriers.indexOf(row.uid),1);
    assert.throws(verify,/carrier links/);
  });
});
