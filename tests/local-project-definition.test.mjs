import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {compileLocalProjectDefinition,localProjectLibrary} from '../scripts/local-project-definition.mjs';
import {resolveProjectPlan} from '../scripts/reference-plan.mjs';
function fixture(){
 const def={schemaVersion:1,assets:[{id:'a',family:'hinged',runDirectory:path.resolve('synthetic-a')},
   {id:'b',family:'movento',runDirectory:path.resolve('synthetic-b')}],
   layouts:[{sections:['a','a','b','a'],gapMm:25},{sections:['b','a'],gapMm:35}]};
 const register=(family,dir)=>({family,path:dir,file:{sha256:(family==='hinged'?'a':'b').repeat(64),bytes:10},
   panels:family==='hinged'?16:13,calculatedHoles:family==='hinged'?184:174,roots:family==='hinged'?1:3});
 let i=0;return {def,register,nextId:()=> 'layout-'+String(++i).repeat(32)};
}
test('local definition compiles multiple sections, repeated components and explicit layout gaps without exposing paths',()=>{
 const {def,register,nextId}=fixture(),{sources,projectPlans}=compileLocalProjectDefinition(def,register,nextId);
 assert.equal(sources.length,2);
 const [a,b]=projectPlans;
 assert.equal(a.panels,61);assert.equal(a.calculatedHoles,726);assert.equal(a.gapMm,25);
 assert.equal(b.panels,29);assert.equal(b.calculatedHoles,358);
 assert.deepEqual(resolveProjectPlan(a,sources).map(x=>x.family),['hinged','hinged','movento','hinged']);
 assert.equal(JSON.stringify(a).includes('synthetic-a'),false);
 for(const patch of [{panels:1},{components:a.components.map((c,i)=>i===1?{...c,componentId:'f'.repeat(64)}:c)},{components:a.components.map((c,i)=>i===1?{...c,id:'section-1'}:c)}])
   assert.throws(()=>resolveProjectPlan({...a,...patch},sources));
});
test('local definitions reject unknown, unused, duplicate or unbounded assets and invalid layouts',()=>{
 for(const change of [
   d=>d.assets.push({...d.assets[0]}),d=>d.assets[0].runDirectory='relative',
   d=>d.layouts[0].sections=['a','unknown'],d=>d.layouts[0].sections=['a','a','a','a','a'],
   d=>d.layouts[0].gapMm=0,d=>d.layouts[1]=structuredClone(d.layouts[0]),
   d=>{d.layouts.forEach(l=>l.sections=['a','a']);},d=>d.layouts[0].extra=true
 ]){
   const {def,register,nextId}=fixture();change(def);assert.throws(()=>compileLocalProjectDefinition(def,register,nextId));
 }
});

function libraryFixture(){
 const lab=fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(),'bazis-library-')));
 const write=(f,v)=>fs.writeFileSync(f,JSON.stringify(v));
 function asset(family,letter,nominal=[800,600,400]){
   const dir=path.join(lab,family+'-'+letter.repeat(32));fs.mkdirSync(path.join(dir,'export'),{recursive:true});
   const data=Buffer.from('synthetic '+family+' '+letter),file={bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')};
   fs.writeFileSync(path.join(dir,'export','result.b3d'),data);
   const plan=family==='hinged'?{carcassSizeMm:nominal,summary:{panels:1,calculatedHoles:1},rows:[{kind:'panel'}],bores:[{}]}:
     {carcassSizeMm:nominal,walls:[{}],drawer:{panels:[{}]},expectedJoineryHoles:[{}],expectedRunnerHoles:[{}]};
   const inspection={fixtureFree:true,positionsVerified:true,...(family==='hinged'?{panels:1,calculatedHoles:1,carcassSizeMm:nominal}:
     {panels:[{},{}],joineryHoles:[{}],runnerHoles:[{}]})};
   write(path.join(dir,'plan.json'),plan);
   write(path.join(dir,'build-result.json'),{status:'saved-draft',file,inspection,buildMethod:family==='hinged'?'native-elastic-hinged':'native-elastic-template'});
   write(path.join(dir,'reopen-result.json'),{status:'reopened-draft',method:'native-reload',file,inspection});
   return {dir,file};
 }
 return {lab,write,asset,close:()=>fs.rmSync(lab,{recursive:true,force:true})};
}
test('local library lists only immutable eligible assets, rejects failed worker records and keeps legacy evidence distinct',()=>{
 const {lab,write,asset,close}=libraryFixture();
 try{
   const a=asset('hinged','a'),b=asset('movento','b'),c=asset('hinged','c'),d=asset('movento','d');
   fs.writeFileSync(path.join(c.dir,'export','result.b3d'),'tampered');
   const records=path.join(lab,'movento-worker-'+'f'.repeat(32),'jobs');fs.mkdirSync(records,{recursive:true});
   write(path.join(records,'one.location.json'),{directory:a.dir});
   write(path.join(records,'one.verified.json'),{jobId:'one',state:'verified',...a.file,
     fixtureFree:true,positionsVerified:true,diagnostic:null,outputRelativePath:path.basename(a.dir)+'/export/result.b3d'});
   write(path.join(records,'two.location.json'),{directory:d.dir});
   write(path.join(records,'two.failed.json'),{jobId:'two',state:'failed'});
   const library=localProjectLibrary(lab),listed=library.list();
   assert.deepEqual(listed.map(x=>[x.family,x.evidence]),[['hinged','worker-verified-record'],['movento','historical-native-reload']]);
   assert.equal(library.select('hinged').path,path.join(a.dir,'export','result.b3d'));
   assert.deepEqual(listed[0].nominalSizeMm,[800,600,400]);
   assert.throws(()=>library.register('hinged',c.dir),/changed/);
   assert.throws(()=>library.register('movento',d.dir),/failed/);
   fs.unlinkSync(path.join(records,'one.verified.json'));
   assert.throws(()=>localProjectLibrary(lab).register('hinged',a.dir));
   assert.equal(localProjectLibrary(lab).register('movento',b.dir).evidence,'historical-native-reload');
 }finally{close();}
});

test('property: local layout inventory and ordered identities remain exact under repeated assets',()=>{
  property('local-layout',96,r=>{
    const {def,register,nextId}=fixture(),sections=r.shuffle(['a','b',...Array.from({length:r.int(0,2)},()=>r.pick(['a','b']))]);
    const gap=r.int(10,99);def.layouts=[{sections,gapMm:gap},{sections:sections.slice().reverse(),gapMm:gap+1}];
    const {sources,projectPlans}=compileLocalProjectDefinition(def,register,nextId),p=projectPlans[0];
    const selected=resolveProjectPlan(p,sources);
    assert.deepEqual(selected.map(x=>x.family),sections.map(s=>s==='a'?'hinged':'movento'));
    assert.equal(p.panels,sections.reduce((n,s)=>n+(s==='a'?16:13),0));
    assert.equal(p.calculatedHoles,sections.reduce((n,s)=>n+(s==='a'?184:174),0));
    const bad=structuredClone(p);bad.components[r.int(0,sections.length-1)].componentId='f'.repeat(64);
    assert.throws(()=>resolveProjectPlan(bad,sources));
    assert.throws(()=>resolveProjectPlan({...p,panels:p.panels+r.int(1,20)},sources));
  });
});

test('property: local registry selection agrees with an independent eligibility and recency model',()=>{
  property('registry-eligibility',24,r=>{
    const {lab,write,asset,close}=libraryFixture();
    try{
      const jobs=path.join(lab,'movento-worker-'+'f'.repeat(32),'jobs');fs.mkdirSync(jobs,{recursive:true});
      const modes=r.shuffle(['legacy','verified','failed','missing','changed','incomplete','legacy','verified']);
      const families=r.shuffle(['hinged','hinged','hinged','hinged','movento','movento','movento','movento']);
      const expected=[],all=[];
      for(let i=0;i<modes.length;i++){
        const family=families[i],mode=modes[i],nominal=[r.int(500,1200),r.int(500,1200),r.int(300,600)],
          a=asset(family,(i+1).toString(16),nominal),jobId='job-'+i;
        if(['verified','failed','missing'].includes(mode)){
          write(path.join(jobs,jobId+'.location.json'),{directory:a.dir});
          if(mode!=='missing')write(path.join(jobs,jobId+'.'+mode+'.json'),{jobId,state:mode,...a.file,fixtureFree:true,positionsVerified:true,diagnostic:null,
            outputRelativePath:path.basename(a.dir)+'/export/result.b3d'});
        }
        if(mode==='changed')fs.writeFileSync(path.join(a.dir,'export','result.b3d'),'modified '+i);
        if(mode==='incomplete')fs.unlinkSync(path.join(a.dir,'reopen-result.json'));
        const time=new Date(1700000000000+i*60000);fs.utimesSync(a.dir,time,time);
        const row={...a,family,mode,nominal,i};all.push(row);
        if(mode==='legacy'||mode==='verified')expected.push(row);
      }
      const library=localProjectLibrary(lab),listed=library.list();
      assert.deepEqual(listed.map(a=>[a.family,a.componentId,a.evidence,a.nominalSizeMm]),
        ['hinged','movento'].flatMap(family=>expected.filter(x=>x.family===family).sort((a,b)=>b.i-a.i)
          .map(x=>[family,x.file.sha256,x.mode==='legacy'?'historical-native-reload':'worker-verified-record',x.nominal])));
      for(const row of all){
        if(expected.includes(row))assert.equal(library.register(row.family,row.dir).file.sha256,row.file.sha256);
        else assert.throws(()=>library.register(row.family,row.dir));
      }
      for(const family of ['hinged','movento']){
        const best=expected.filter(x=>x.family===family).at(-1);
        if(best)assert.equal(library.select(family).file.sha256,best.file.sha256);
        else assert.throws(()=>library.select(family));
      }
    }finally{close();}
  });
});
