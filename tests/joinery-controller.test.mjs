import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {property} from '../fixtures/property.mjs';
import {articles,hash,json,prepareProbe,probeArguments,readAttempt,specimen,verifyProbeSources} from '../scripts/joinery-probe.mjs';
import {nativeContext} from './helpers/joinery-native.mjs';

const revision='a'.repeat(40),seed=Buffer.from('BZ85-untouched-zero-root');
const args=['--mode','reference','--authorize-lab','--authorize-save','--revision',revision,'--seed-sha256',hash(seed)];
const cards=Object.fromEntries(Object.entries(articles).map(([kind,article])=>[kind,{
  article,unit:'шт',label:article,name:article,code:'TEST-'+kind,source:'synthetic',witnessed:true,nativeName:article
}]));
const generic={
  connector:{...cards.connector,article:'7x50',name:'Sample screw 7x50',
    label:'Sample screw 7x50 (Артикул TEST-connector)',nativeName:'Sample screw 7x50\rTEST-connector'},
  dowel:{...cards.dowel,name:'Sample dowel 8x30',label:'Sample dowel 8x30\rTEST-dowel',
    nativeName:'Sample dowel 8x30 (Артикул TEST-dowel)',endDepthMm:20}
};
function scratch(t,selection=cards) {
  const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'joinery-test-')));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.writeFileSync(path.join(root,'cards.json'),JSON.stringify(selection));
  return root;
}
function fixture(t,ref,selection=ref?.attempt.cards??cards,version=ref?.attempt.grant.revision??revision) {
  const root=ref?.root??scratch(t,selection);
  const input=ref?ref.transferArgs:args.map(arg=>arg===revision?version:arg);
  const [start,script]=prepareProbe(input,root,version,seed,ref?.attempt);
  const dir=path.dirname(start),id=path.basename(dir),get=leaf=>path.join(dir,leaf);
  assert.equal(start,get('Start-JoineryProbe.b3d'));
  assert.equal(script,get('Run-JoineryProbe.js'));
  const ctx=nativeContext(specimen(false,selection),selection),doc=ctx.currentFileData,events=ctx.events;
  doc.filename=start;
  let saved,now=Date.now();
  const modelFile=get('export/'+id+'.b3d');
  const read=name=>json(fs.readFileSync(get(name)));
  const override=(name,data)=>fs.writeFileSync(get(name),JSON.stringify(data));
  const capture=()=>readAttempt(id,root,version);
  const load=file=>{
    events.push('load:'+path.basename(file));
    doc.filename=file;
    doc.model={Objects:file===get('anchor.b3d')?[]:saved.slice(),get Count(){return this.Objects.length;}};
    return true;
  };
  const io={LoadModelFromFile:load,SaveModelToFile(file){
    assert.equal(file,get('candidate.b3d'));
    events.push('save');
    saved=doc.model.Objects.slice();
    fs.writeFileSync(file,'BZ85-candidate-'+id,{flag:'wx'});
  }};
  Object.assign(ctx,{require:createRequire(import.meta.url),Buffer,process:{platform:'win32'},Date:{now:()=>now},
    setTimeout:fn=>fn(),console:{error:message=>events.push('error:'+message)},
    execution:{ContinueExecution(){events.push('continue');},CancelExecution(){events.push('cancel');}},
    historyOperations:{CommitCurrentChanges(){events.push('commit');}},modelIOOperations:io});
  const run=(edited=false)=>{
    now=Math.max(now,Date.now());
    const code=fs.readFileSync(edited?get('edited/Inspect-Edited.js'):script,'utf8');
    new vm.Script(code).runInNewContext(ctx,{timeout:12000});
    assert.equal(events.at(-1),'cancel');
  };
  const stop=()=>{now+=3600000;};
  return {root,dir,id,get,doc,ctx,events,io,read,override,run,stop,modelFile,capture,saved:()=>saved};
}
function completed(t,selection=cards,version=revision) {
  const f=fixture(t,null,selection,version);
  f.run();
  assert.ok(!f.events.some(x=>x.startsWith('error:')),f.events.join('\n'));
  f.attempt=f.capture();
  // Controller consumes the file pins. The CLI first requires independent
  // XML + witness review, exercised separately with real synthetic XML.
  f.override('witness.json',{synthetic:true});
  fs.writeFileSync(f.get('export.xml'),'<test/>');
  for (const kind of Object.keys(articles)) fs.writeFileSync(path.join(f.root,kind+'.f3d'),kind);
  f.transferArgs=['--mode','f3d',...args.slice(2).map(arg=>arg===revision?version:arg),'--reference',f.id,
    '--connector-sha256',hash('connector'),'--dowel-sha256',hash('dowel')];
  return f;
}

test('only closed review can replay the pinned end-first reference across revisions',t=>{
  const prior='904e37f61483d9c5e1e1e0743dc544aa33f60cfb';
  const ref=completed(t,generic,prior);
  const inspect=f=>readAttempt(f.id,f.root,revision,{closedReview:true});
  assert.equal(inspect(ref).receipt.revision,prior);
  assert.throws(()=>readAttempt(ref.id,ref.root,revision),/scope/);
  assert.throws(()=>inspect(completed(t,generic,'b'.repeat(40))),/scope/);
  const transfer=fixture(t,ref);
  transfer.run();
  assert.equal(transfer.capture().receipt.revision,prior);
  assert.throws(()=>inspect(transfer),/scope/);
  const receipt=ref.read('receipt.json');
  ref.override('receipt.json',{...receipt,revision});
  assert.throws(()=>inspect(ref),/receipt/);
  ref.override('receipt.json',receipt);
  fs.appendFileSync(ref.get('joinery-body.js'),' ');
  assert.throws(()=>inspect(ref),/Changed joinery-body/);
});

test('probe scope rejects missing grants, path input, stale revision, seed and replay substitutions',t=>{
  const root=scratch(t);
  for(const list of [args.filter(a=>a!=='--authorize-lab'),args.filter(a=>a!=='--authorize-save'),
    [...args,'--authorize-lab'],[...args,'--output','foreign'],[...args,'--reference','../foreign'],
    ['--mode','donor',...args.slice(2)],['--mode','f3d',...args.slice(2)]])
    assert.throws(()=>probeArguments(list));
  assert.throws(()=>prepareProbe(args,root,'b'.repeat(40),seed),/revision/);
  assert.throws(()=>prepareProbe(args,root,revision,Buffer.from('BZ85-other')),/Seed/);
  assert.throws(()=>prepareProbe(args,root,revision,Buffer.from('bad')),/BZ85/);
  assert.equal(fs.existsSync(path.join(root,'evidence')),false);
  const f=completed(t);
  for(const permission of ['--authorize-lab','--authorize-save'])
    assert.throws(()=>probeArguments(f.transferArgs.filter(a=>a!==permission)),/authorization/);
  const prep=()=>prepareProbe(f.transferArgs,f.root,revision,seed,f.attempt);
  fs.writeFileSync(path.join(f.root,'connector.f3d'),'changed');
  assert.throws(prep,/Source pin/);
  f.transferArgs[f.transferArgs.indexOf('--reference')+1]='joinery-'+'b'.repeat(32);
  assert.throws(prep,/Reference scope/);
});

test('standalone probe checks two fresh loads, exclusive publication, empty anchor and single consumption',t=>{
  const f=fixture(t);
  f.run();
  assert.ok(!f.events.some(x=>x.startsWith('error:')),f.events.join('\n'));
  const r=f.capture().receipt;
  assert.equal(r.dowelBottomClearanceMm,2);
  assert.deepEqual(f.events.filter(x=>x.startsWith('choose:')),['choose:connector','choose:dowel']);
  assert.deepEqual(f.events.filter(x=>/^(load:|commit|save)/.test(x)),['commit','save','load:candidate.b3d','load:'+f.id+'.b3d','load:anchor.b3d']);
  assert.equal(f.doc.model.Count,0);
  assert.equal(r.before.tree.length,8);
  for(const key of ['mounted','candidate','published']) {
    assert.equal(r[key].tree.length,24);
    assert.deepEqual(r[key].pilots.map(h=>h.t),Array(8).fill(35));
  }
  const prior=f.read('probe-attempted');
  f.doc.filename=f.get('Start-JoineryProbe.b3d');
  f.run();
  assert.deepEqual(f.read('probe-attempted'),prior);
  assert.equal(f.events.filter(x=>x==='save').length,1);
  assert.equal(f.read('failure.json').stage,'preflight');
  assert.throws(f.capture,/Failed or revoked/);
});

test('generated reference mounts bottom before left side and rejects the reversed faceButt pair',t=>{
  const f=fixture(t,null,generic),api=f.ctx.fastenerOperations,mount=api.MountFurniture;
  api.MountFurniture=(info,args)=>{
    const {panel1,panel2}=args;
    assert.equal(panel1.Name,'D187L/bottom');
    assert.equal(panel2.Name,'D187L/side-left');
    return mount(info,{...args,panel1:panel2,panel2:panel1});
  };
  f.run();
  const failure=f.read('failure.json');
  assert.match(failure.message,/faceButt panel order D187L\/connector\/1/);
  assert.equal(failure.anchorRestored,true);
  assert.equal(f.events.includes('commit')||f.events.includes('save'),false);
  assert.equal(fs.existsSync(f.get('receipt.json')),false);
});

test('controller checks screw and pin parameters before the first mount',t=>{
  for (const [kind,patch] of [
    ['connector',{DatumMode:0}],['connector',{FastType:3}],
    ['dowel',{FastType:1}],['dowel',{FastType:2}],['dowel',{DatumMode:2}],['dowel',{DatumMode:7}]
  ]) {
    const f=fixture(t),api=f.ctx.fastenerOperations,choose=api.ChooseFurnitureInfo;
    api.ChooseFurnitureInfo=function(info,...rest){
      const accepted=choose.call(this,info,...rest);
      if (info.kind===kind) Object.assign(info.Params,patch);
      return accepted;
    };
    f.run();
    const failure=f.read('failure.json');
    assert.equal(failure.message,'Unsupported article or datum: '+kind);
    for (const key of Object.keys(cards))
      assert.deepEqual(failure.selections[key],f.read('selection-'+key+'.json'));
    assert.equal(failure.anchorRestored,true);
    assert.ok(!f.events.some(x=>x.startsWith('mount:')||x==='save'||x==='commit'));
  }
});

test('property: controller accepts only resolved faceButt and the exact card parameter pairs',()=>{
  const code=fs.readFileSync(new URL('../bridge/joinery-probe-controller.js',import.meta.url),'utf8');
  const confirm=vm.runInNewContext(code+'\nconfirmJoinerySelection');
  const allowed=[['connector',1,3],['dowel',3,0],['dowel',3,3]];
  for (const [kind,FastType,DatumMode] of allowed) {
    const Params={Name:generic[kind].label,FastType,DatumMode};
    const data={accepted:true,datum:3,FindDatumMode:3,errors:[],FileName:'',Params};
    const check=patch=>confirm(kind,{...data,...patch},generic,'reference');
    assert.equal(check({}),true);
    for (const patch of [{accepted:1},{errors:['read']},{errors:''},{errors:null},{datum:0},
      {FindDatumMode:0},{FindDatumMode:'3'},{Params:null},{FileName:null}]) assert.equal(check(patch),false);
    property('controller '+kind+' '+DatumMode,24,({pick,int})=>{
      for (const field of ['FastType','DatumMode']) {
        const value=pick([null,undefined,NaN,false,'scheme','0',String(Params[field]),int(-3,9)]);
        const p={...Params,[field]:value};
        assert.equal(check({Params:p}),allowed.some(([k,t,d])=>kind===k&&p.FastType===t&&p.DatumMode===d));
      }
    });
  }
});

test('unsupported raw choices survive before validation and recovery even on expiry',t=>{
  for (const cause of ['datum','label','expire','cancel']) {
    const f=fixture(t),api=f.ctx.fastenerOperations,choose=api.ChooseFurnitureInfo;
    api.ChooseFurnitureInfo=function(info,...rest){
      choose.call(this,info,...rest);
      if(cause==='datum') info.FindDatumMode=()=>9;
      if(cause==='label') info.Params.Name='8x35';
      if(cause==='expire') f.stop();
      return cause!=='cancel';
    };
    f.run();
    const data=f.read('selection-connector.json'),failed=f.read('failure.json');
    assert.deepEqual(data,failed.selections.connector);
    if(cause==='datum') assert.equal(data.FindDatumMode,9);
    if(cause==='label') assert.equal(data.Params.Name,'8x35');
    if(cause==='cancel') assert.equal(data.accepted,false);
    assert.equal(failed.anchorRestored,true);
    assert.equal(failed.retryAllowed,false);
    assert.ok(!f.events.some(x=>x.startsWith('mount:')||x==='save'));
    assert.equal(fs.existsSync(f.modelFile),false);
  }
});

test('preflight denies a foreign host, document, expired scope, links and stale files before native writes',t=>{
  for(const breakScope of [
    f=>f.ctx[Symbol.for('bazis-mcp.bridge')]=true,
    f=>f.ctx[Symbol.for('bazis-mcp.resident-host')]=true,
    f=>f.ctx.apiVersion.GetRealScriptApiVersion=()=>8,f=>f.doc.filename+='other',
    f=>f.stop(),f=>f.override('revoked.json',{}),f=>f.override('probe-attempted',{}),
    f=>f.override('Start-JoineryProbe.b3d',{}),f=>f.override('anchor.b3d',{}),
    f=>f.override('grant.json',{}),f=>f.override('cards.json',{}),
    f=>fs.linkSync(f.get('cards.json'),f.get('alias')),
    f=>fs.appendFileSync(f.get('joinery-body.js'),' '),
    f=>f.doc.model.Objects.push({})
  ]) {
    const f=fixture(t);
    breakScope(f);
    const initial=fs.existsSync(f.get('probe-attempted'));
    f.run();
    assert.ok(f.events.some(x=>x.startsWith('error:')),String(breakScope));
    assert.equal(f.events.length,3,String(breakScope));
    if(!f.doc.model.Count) assert.equal(fs.existsSync(f.get('probe-attempted')),initial,String(breakScope));
    assert.ok(!fs.existsSync(f.get('receipt.json')));
    assert.equal(f.read('failure.json').retryAllowed,false);
  }
});

test('preflight records the first failure before any marker even after editor formatting',t=>{
  const f=fixture(t),script=f.get('Run-JoineryProbe.js');
  const code=fs.readFileSync(script,'utf8').replace('const fs=', 'const fs = ');
  fs.writeFileSync(script,'\uFEFF'+code.split('\n').map((s,i)=>'\t'+s+(i%3?'\r\n':'\n')).join(''));
  f.stop();
  f.run();
  const failure=f.read('failure.json');
  assert.equal(failure.stage,'preflight');
  assert.match(failure.message,/Expired/);
  assert.equal(failure.probeId,f.id);
  assert.equal(failure.cleanStop,false);
  assert.equal(failure.retryAllowed,false);
  assert.equal(fs.existsSync(f.get('probe-attempted')),false);
  assert.equal(f.events.length,3);
  f.doc.filename='other';
  f.run();
  assert.deepEqual(f.read('failure.json'),failure);
  const copy=fixture(t,completed(t));
  copy.run(true);
  assert.equal(copy.read('edited/failure.json').stage,'preflight');
  assert.equal(fs.existsSync(copy.get('failure.json')),false);
});

test('loader rejects a changed body, repinned manifest, alias or wrong length before compile',t=>{
  const unsafe=fixture(t);
  fs.mkdirSync(path.join(unsafe.root,'.git'));
  unsafe.run();
  assert.ok(unsafe.events.includes('error:Unsafe diagnostic directory'));
  assert.equal(fs.existsSync(unsafe.get('failure.json')),false);
  assert.equal(fs.existsSync(unsafe.get('probe-attempted')),false);
  for (const cause of ['byte','repin','alias','length','realpath']) {
    const f=fixture(t),file=f.get('joinery-body.js'),manifest=f.read('manifest.json');
    const bytes=fs.readFileSync(file);
    assert.deepEqual(manifest.body,{bytes:bytes.length,sha256:hash(bytes)});
    if(cause==='byte'||cause==='repin') {
      bytes[bytes.length-1]=32;
      fs.writeFileSync(file,bytes);
      if(cause==='repin') {
        manifest.body.sha256=hash(bytes);
        f.override('manifest.json',manifest);
      }
    } else if(cause==='alias') fs.linkSync(file,f.get('alias'));
    else if(cause==='length') {
      fs.appendFileSync(file,' ');
      const load=f.ctx.require;
      f.ctx.require=name=>name==='fs'?{...fs,readFileSync(p,...args){
        assert.notEqual(p,file,'Oversize body was read');
        return fs.readFileSync(p,...args);
      }}:load(name);
    }
    else {
      const load=f.ctx.require;
      f.ctx.require=name=>name==='fs'?{...fs,realpathSync:{native:p=>p===file?p+'.other':fs.realpathSync.native(p)}}:load(name);
    }
    f.run();
    const failure=f.read('failure.json');
    assert.equal(failure.stage,'loader');
    assert.match(failure.message,cause==='repin'?/pin mismatch manifest/:cause==='byte'?/pin mismatch joinery-body/:/Invalid probe file/);
    assert.equal(f.events.length,3);
    assert.equal(fs.existsSync(f.get('probe-attempted')),false);
  }
});

test('loader compiles only the checked buffer and reacquires the owning document',t=>{
  const f=fixture(t),file=f.get('joinery-body.js'),load=f.ctx.require;
  let reads=0;
  f.ctx.require=name=>name==='fs'?{...fs,readFileSync(p,...args){
    const data=fs.readFileSync(p,...args);
    if(p===file) {
      reads++;
      fs.writeFileSync(file,'throw Error("reopened")');
    }
    return data;
  }}:load(name);
  const reopen=f.io.LoadModelFromFile;
  f.ctx.currentFileData={...f.doc};
  f.io.LoadModelFromFile=p=>{
    reopen(p);
    f.ctx.currentFileData={...f.doc};
    return true;
  };
  f.run();
  assert.equal(reads,1);
  assert.equal(f.read('receipt.json').anchorRestored,true);
  assert.throws(f.capture,/Changed joinery-body/);
});

test('review compares each generated entry independently and requires exact sibling bodies',t=>{
  const f=fixture(t,completed(t)),grant=f.read('grant.json');
  const read=name=>fs.readFileSync(f.get(name));
  const verify=(name,change,compare)=>verifyProbeSources(grant,cards,key=>key===name?change(read(key)):read(key),compare);
  for (const entry of ['Run-JoineryProbe.js','edited/Inspect-Edited.js']) {
    const original=read(entry),changed=Buffer.from(original.toString().replace(',50);',',51);'));
    assert.ok(!original.equals(changed));
    assert.throws(()=>verify(entry,()=>changed,(expected,actual)=>{
      if(actual.equals(changed)&&expected.equals(original))throw Error('entry comparator');
    }),/entry comparator/);
  }
  for (const name of ['manifest.json','joinery-body.js','edited/joinery-body.js'])
    assert.throws(()=>verify(name,bytes=>Buffer.concat([bytes,Buffer.from(' ')])),/Changed/);
});

test('commit, both reloads and anchor failures retain diagnostics without publishing a false receipt',t=>{
  for(const fault of ['commit','saved','candidate','collision','published','anchor','foreign','revoke','late']) {
    const f=fixture(t),load=f.io.LoadModelFromFile,save=f.io.SaveModelToFile;
    f.io.LoadModelFromFile=file=>{
      if(fault==='anchor'&&file.endsWith('anchor.b3d')) return false;
      load(file);
      if(fault==='candidate'&&file.endsWith('candidate.b3d')||fault==='published'&&file===f.modelFile)
        f.doc.model.Objects[0].Thickness=17;
      if(fault==='collision'&&file.endsWith('candidate.b3d'))fs.writeFileSync(f.modelFile,'preserve');
      return true;
    };
    f.io.SaveModelToFile=file=>{save(file);if(fault==='saved')f.doc.model.Objects[0].Thickness=17;};
    f.ctx.historyOperations.CommitCurrentChanges=()=>{
      if(fault==='commit')f.doc.model.Objects[0].Thickness=17;
      if(fault==='foreign')f.doc.filename='alien.b3d';
      if(fault==='late')f.stop();
      if(fault==='revoke')f.override('revoked.json',{});
    };
    f.run();
    const r=f.read('failure.json');
    assert.equal(fs.existsSync(f.get('receipt.json')),false,fault);
    assert.equal(r.cleanStop,false);
    if(['foreign','anchor'].includes(fault))assert.ok(r.recoveryError);
    else assert.equal(r.anchorRestored,true);
    if(fault==='foreign')assert.equal(f.doc.filename,'alien.b3d');
    if(fault==='collision')assert.equal(fs.readFileSync(f.modelFile,'utf8'),'preserve');
    else assert.equal(fs.existsSync(f.modelFile),['published','anchor'].includes(fault),fault);
    if(['commit','late','foreign','revoke'].includes(fault))assert.equal(f.events.includes('save'),false);
    assert.throws(f.capture);
  }
});

function transferAndEdit(t,ref) {
  const f=fixture(t,ref);
  f.run();
  assert.ok(!f.events.some(x=>x.startsWith('error:')),f.events.join('\n'));
  assert.equal(f.capture().receipt.dialogs,0);
  assert.equal(f.events.some(x=>x.startsWith('choose:')),false);
  f.doc.filename=f.get('edited/result.b3d');
  f.doc.model.Objects=f.saved();
  const carrier=f.doc.model.Objects.find(o=>[...o.props.values()][0]==='D219L/dowel/2');
  for (const v of [carrier.GabMin,carrier.GabMax,carrier.Position]) v.z+=32;
  fs.writeFileSync(f.doc.filename,'BZ85-changed-on-copy');
  f.run(true);
  assert.ok(!f.events.some(x=>x.startsWith('error:')),f.events.join('\n'));
  const edited=f.read('edited/receipt.json');
  assert.equal(edited.published.bores.filter(h=>h.carrier===String(carrier.UID)&&h.at[2]===118).length,2);
  assert.equal(edited.inputSha256,f.capture().receipt.modelSha256);
  assert.equal(f.events.filter(x=>x==='save').length,1);
  return f;
}

test('pinned transfer uses no dialogs and inspects only a separately changed copy after shutdown',t=>{
  const ref=completed(t),f=transferAndEdit(t,ref);
  ref.override('witness.json',{synthetic:false});
  assert.throws(f.capture,/Changed reference/);
});

test('confirmed 7x50 retains zero dowel clearance through reference, transfer and edit',t=>{
  const ref=completed(t,generic),f=transferAndEdit(t,ref);
  for (const r of [ref.attempt.receipt,f.capture().receipt,f.read('edited/receipt.json')]) {
    assert.equal(r.dowelBottomClearanceMm,0);
    for (const snap of r.route==='edited'?[r.published]:[r.mounted,r.candidate,r.published]) {
      assert.equal(snap.bores.length,32);
      assert.deepEqual(snap.countersinks,[]);
      const ends=snap.bores.filter(h=>h.d===8&&!h.panelId.includes('/side-'));
      assert.deepEqual(ends.map(h=>h.t),Array(8).fill(20));
    }
  }
});

test('both selections survive mismatched dialog names, mounted names and dowel depths',t=>{
  for (const cause of ['connector','dowel','mounted','depth']) {
    const f=fixture(t,null,generic),api=f.ctx.fastenerOperations;
    const choose=api.ChooseFurnitureInfo,mount=api.MountFurniture;
    api.ChooseFurnitureInfo=function(info,...rest){
      const result=choose.call(this,info,...rest);
      if (info.kind===cause) info.Params.Name=generic[cause].name;
      return result;
    };
    api.MountFurniture=function(info,...rest){
      const item=mount.call(this,info,...rest);
      if (cause==='mounted'&&info.kind==='connector') item.Name=generic.connector.label;
      if (cause==='depth'&&info.kind==='dowel') item.Holes.Items[1].Depth=22;
      return item;
    };
    f.run();
    const failure=f.read('failure.json');
    assert.match(failure.message,cause==='depth'?/local definition/:
      cause==='mounted'?/mounted article/:/Unsupported article/);
    for (const kind of Object.keys(generic)) {
      const data=f.read('selection-'+kind+'.json');
      assert.equal(data.Params.Name,kind===cause?generic[kind].name:generic[kind].label);
      assert.deepEqual(data,failure.selections[kind]);
    }
    assert.equal(f.events.some(x=>x.startsWith('mount:')),cause==='mounted'||cause==='depth');
    assert.equal(failure.anchorRestored,true);
    assert.equal(f.events.includes('commit')||f.events.includes('save'),false);
    assert.equal(fs.existsSync(f.get('receipt.json')),false);
  }
});

test('transfer rejects a changed source before mounting and drift from the approved reference',t=>{
  const ref=completed(t);
  const a=fixture(t,ref);
  a.override('connector.f3d',{});
  a.run();
  assert.equal(a.events.length,3);
  const b=fixture(t,ref);
  const mount=b.ctx.fastenerOperations.MountFurniture;
  b.ctx.fastenerOperations.MountFurniture=function(...args){
    const item=mount.apply(this,args);
    item.TriLists[0].Triangles[0].Vertex2.x=.75;
    return item;
  };
  b.run();
  assert.match(b.read('failure.json').message,/changed native object/);
  assert.equal(b.events.includes('commit'),false);
});

test('property: each pinned attempt rejects a seeded change to bytes, markers, observations or approvals',t=>{
  const f=completed(t);
  let state=37133;
  const next=()=>state=(Math.imul(1664525,state)+1013904223)>>>0;
  for(const leaf of ['cards.json','manifest.json','grant.json','joinery-body.js','Start-JoineryProbe.b3d','anchor.b3d',
    'candidate.b3d','export/'+f.id+'.b3d','probe-attempted','save-attempted','selection-dowel.json','selection-connector.json']) {
    const file=f.get(leaf),raw=fs.readFileSync(file),bad=Buffer.from(raw);
    bad[next()%bad.length]^=1;
    fs.writeFileSync(file,bad);
    assert.throws(f.capture,leaf);
    fs.writeFileSync(file,raw);
  }
  const original=f.read('receipt.json');
  for (const key of ['anchorRestored','cleanStop','publishedReopened','candidateReopened','independentReadback',
    'manufacturingBlankSizesVerified','engineeringApproved','attachmentVerified','productionApproved']) {
    f.override('receipt.json',{...original,[key]:!original[key]});
    assert.throws(f.capture,key);
  }
  f.override('receipt.json',original);
  f.capture();
  f.override('failure.json',{});
  assert.throws(f.capture,/Failed or revoked/);
});
