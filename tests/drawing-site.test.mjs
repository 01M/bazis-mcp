import test from 'node:test';
import assert from 'node:assert/strict';
import {sitePair,siteSurvey} from '../fixtures/site-fit.mjs';
import {buildMeasuredDrawingPack as build} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack as verify} from '../scripts/measured-drawings-verify.mjs';
import {drawingSources} from '../scripts/order-album.mjs';

test('both albums bind the printed survey and preserve unknowns across measured widths',()=>{
  let seed=0x11b320;
  for(let i=0;i<8;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const layout=i%2?'compact-rd':'detailed',width=976+seed%48;
    const r=sitePair({width,facing:i&2?'-Z':'+Z'}), survey=siteSurvey();
    const options={layout,siteSurvey:survey};
    const pack=build(r,options);
    const issued=drawingSources(r,null,null,survey);
    assert.notEqual(issued.sourceSha256,drawingSources(r,null,null).sourceSha256);
    assert.deepEqual(issued.siteFit,pack.siteFit);
    assert.equal(pack.siteFit.status,'blocked');
    assert.equal(pack.siteFit.siteFitVerified,false);
    const sheet=pack.sheets.find(s=>s.kind===(i%2?'spec':'sections'));
    const lines=sheet.labels.filter(l=>l.kind==='site-fit');
    assert.equal(lines.length,18);
    assert.equal(lines[4].text,'На сторону по центру    '+String((1010-width)/2).replace('.',','));
    assert.equal(lines[14].text,'Просвет над камнем    —');
    assert.match(lines.at(-1).text,/Монтаж заблокирован/);
    assert.deepEqual(verify(r,pack,options).issues,[],'seed '+seed);
    const rejects=(code,opts=options)=>assert.ok(verify(r,pack,opts).issues.some(v=>v.code===code),code);
    rejects('UNSOURCED_SITE_SURVEY',{layout});
    lines[14].text='Просвет над камнем    0';
    rejects('PRINTED_SITE_SURVEY_MISMATCH');
    lines[14].text='Просвет над камнем    —';
    lines[17].layer='TEXT';
    rejects('PRINTED_SITE_SURVEY_MISMATCH');
    lines[17].layer='CALLOUT';
    pack.siteFit.siteFitVerified=true;
    rejects('SITE_SURVEY_MISMATCH');
    pack.siteFit.siteFitVerified=false;
    survey.planes[0].widthsMm[0]-=5;
    rejects('SITE_SURVEY_MISMATCH');
    rejects('PRINTED_SITE_SURVEY_MISMATCH');
    assert.notEqual(drawingSources(r,null,null,survey).sourceSha256,issued.sourceSha256);
  }
});
