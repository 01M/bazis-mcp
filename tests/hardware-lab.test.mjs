import {property} from '../fixtures/property.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('unprepared catalog probe fails before native access or mutation',()=>{
 const script=readFileSync(new URL('../bridge/probes/10-catalog-hinges.js',import.meta.url),'utf8');
 assert.throws(()=>runInNewContext(script,{require:()=>({})}),/Prepare hardware laboratory first/);
});

test('property: calibrated hinge articles must occur exactly once at word boundaries',()=>{
 const script=readFileSync(new URL('../bridge/probes/10-catalog-hinges.js',import.meta.url),'utf8'),ctx={require:()=>({})};
 assert.throws(()=>runInNewContext(script,ctx),/Prepare hardware laboratory first/);
 property('hinge-article-boundary',96,r=>{
   const wrap=article=>'Blum'+r.pick([' ','-','/','(','.'])+article+r.pick([' ','-','/',')','.'])+'item';
   const a=wrap('71B3550'),b=wrap('173L6100'),other='unrelated-'+r.int(1,100000);
   assert.equal(ctx.calibratedHingeArticlesMatch(r.shuffle([a,b,other])),true);
   assert.equal(ctx.calibratedHingeArticlesMatch([a,a,b]),false);
   assert.equal(ctx.calibratedHingeArticlesMatch([a,b,b]),false);
   const adjacent=r.pick(['A','9','_']);
   assert.equal(ctx.calibratedHingeArticlesMatch([wrap(adjacent+'71B3550'),b]),false);
   assert.equal(ctx.calibratedHingeArticlesMatch([a,wrap('173L6100'+adjacent)]),false);
 });
});
