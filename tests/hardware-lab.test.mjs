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

test('property: catalog fallback accepts only the pinned fragment and rechecks it before construction',()=>{
  const script=readFileSync(new URL('../bridge/probes/10-catalog-hinges.js',import.meta.url),'utf8'),ctx={require:()=>({})};
  assert.throws(()=>runInNewContext(script,ctx),/Prepare hardware laboratory first/);
  property('catalog-choice',72,r=>{
    const pin={filename:'C:\\Library\\Blum '+r.int(1,10000)+'.fr3d',datumMode:2},calls=[];
    const route=r.pick(['filename','throw','wrong-file','wrong-mode','null']),chosen=r.pick(['pinned','wrong-file','wrong-mode','cancel']);
    const info=(filename,mode)=>({FileName:filename,FindDatumMode:()=>mode});
    const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.toLowerCase()===b.toLowerCase();
    let verified=0;
    const api={PARAM_FASTENER_FILTER_ALL:1,DATUM_MODE_FILTER_ALL:2,
      CreateFurnitureInfo(filename){
        calls.push(filename?'filename':'blank');
        if(!filename)return {};
        assert.equal(filename,pin.filename);
        if(route==='throw')throw Error('native filename loading unavailable');
        if(route==='null')return null;
        return info(route==='wrong-file'?pin.filename+'x':pin.filename.toUpperCase(),route==='wrong-mode'?3:2);
      },
      ChooseFurnitureInfo(target,a,b){
        calls.push('chooser');assert.equal(a,1);assert.equal(b,2);
        if(chosen==='cancel')return false;
        Object.assign(target,info(chosen==='wrong-file'?pin.filename+'x':pin.filename,chosen==='wrong-mode'?3:2));return true;
      }};
    const select=()=>ctx.chooseCalibratedFurniture(api,()=>{verified++;return pin;},same,()=>calls.push('log'));
    if(route==='filename'){
      assert.equal(select().selectionMethod,'filename');assert.deepEqual(calls,['filename']);assert.equal(verified,2);
    }else if(chosen==='cancel'){
      assert.equal(select(),null);assert.equal(verified,1);assert.equal(calls.at(-1),'chooser');
    }else if(chosen==='pinned'){
      assert.equal(select().selectionMethod,'chooser');assert.equal(verified,2);assert.equal(calls.at(-1),'chooser');
    }else{
      assert.throws(select,/previously calibrated/);assert.equal(verified,2);assert.equal(calls.at(-1),'chooser');
    }
    assert.equal(calls.filter(x=>x==='filename').length,1);
    assert.equal(calls.filter(x=>x==='chooser').length,Number(route!=='filename'));
  });
});
