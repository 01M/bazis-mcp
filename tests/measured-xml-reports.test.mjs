import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {xmlReportWriter} from '../scripts/measured-xml-reports.mjs';
import {property} from '../fixtures/property.mjs';

const report={ok:false,issues:[{code:'PANEL_MISMATCH',name:'sensitive material'}]};
function workspace(t){
  const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'xml-evidence-')));
  t.after(()=>{
    // Node 22 can run teardown before restoring mocks. Its recursive cleanup
    // calls unlinkSync with Buffer paths, outside the publication under test.
    t.mock.restoreAll();
    fs.rmSync(root,{recursive:true,force:true});
  });
  const dirs=['order-A','order-B'].map(name=>path.join(root,name));
  for(const dir of dirs)fs.mkdirSync(dir);
  return {root,dirs,out:path.join(root,'customer-folder')};
}

test('XML reports stay outside packages and checkouts and refuse linked or existing destinations',t=>{
  const {root,dirs,out}=workspace(t);
  const repo=path.join(root,'repo'),alias=path.join(root,'alias');
  fs.mkdirSync(repo);
  fs.writeFileSync(path.join(repo,'.git'),'worktree');
  fs.symlinkSync(root,alias,process.platform==='win32'?'junction':'dir');
  fs.mkdirSync(out);
  const reject=dir=>assert.throws(()=>xmlReportWriter(dirs,dir)(1,report));
  for(const dir of [out,path.join(repo,'out'),path.join(dirs[1],'out'),path.join(alias,'out'),
    path.join(root,'new:stream'),path.join(root,'NUL'),path.join(root,'trailing.'),
    path.join(root,'missing','new')])reject(dir);
  assert.deepEqual(fs.readdirSync(out),[]);
  assert.equal(fs.existsSync(path.join(root,'out')),false);
  assert.deepEqual(fs.readdirSync(dirs[1]),[]);
  property('private-xml-report-package-boundary',12,({pick,int})=>{
    const inside=path.join(pick(dirs),'level-'+int(1,1000));
    fs.mkdirSync(inside,{recursive:true});
    reject(path.join(inside,'another-'+int(1,1000)));
    assert.deepEqual(fs.readdirSync(inside),[]);
  });
});

test('XML reports reserve fixed ordinal files and reject replaced directories and partial writes',t=>{
  const {root,dirs,out}=workspace(t);
  const writer=xmlReportWriter(dirs,out);
  assert.throws(()=>writer(0,report));
  assert.throws(()=>writer(3,report));
  assert.equal(fs.existsSync(out),false);
  const result=writer(1,report);
  assert.deepEqual(result,{explicit:true,file:'xml-01.json'});
  const first=path.join(out,result.file),second=path.join(out,'xml-02.json');
  assert.deepEqual(JSON.parse(fs.readFileSync(first,'utf8')),report);
  fs.writeFileSync(second+'.pending','foreign');
  assert.throws(()=>writer(2,report));
  assert.equal(fs.readFileSync(second+'.pending','utf8'),'foreign');
  assert.throws(()=>writer(1,{ok:true}));
  assert.deepEqual(JSON.parse(fs.readFileSync(first,'utf8')),report);
  fs.renameSync(out,path.join(root,'original'));
  fs.mkdirSync(out);
  assert.throws(()=>writer(2,report));
  assert.deepEqual(fs.readdirSync(out),[]);
});

test('XML reports compare staged bytes before exclusive publication',t=>{
  const {dirs,out}=workspace(t);
  const write=fs.writeFileSync;
  t.mock.method(fs,'writeFileSync',(file,bytes,options)=>{
    const changed=Buffer.from(bytes);
    changed[0]^=1;
    write(file,changed,options);
  });
  assert.throws(()=>xmlReportWriter(dirs,out)(1,report),/XML report changed/);
  assert.equal(fs.existsSync(path.join(out,'xml-01.json')),false);
});

test('automatic XML reports stay with each package parent regardless of order',t=>{
  const {root,dirs,out}=workspace(t);
  const other=path.join(root,'other'),third=path.join(other,'order-C');
  fs.mkdirSync(third,{recursive:true});
  const all=[...dirs,third];
  function check(order){
    const writer=xmlReportWriter(all,true);
    const expected=new Map();
    for(const index of order){
      const base=path.dirname(all[index-1]);
      const item=writer(index,{...report,privateIndex:index});
      if(!expected.has(base))expected.set(base,{first:index,name:item.directory,files:[]});
      const group=expected.get(base);
      assert.equal(item.besidePackage,group.first);
      assert.equal(item.directory,group.name);
      group.files.push(item.file);
      const text=fs.readFileSync(path.join(base,item.directory,item.file),'utf8');
      assert.equal(JSON.parse(text).privateIndex,index);
    }
    for(const [base,{name,files}] of expected){
      assert.deepEqual(fs.readdirSync(path.join(base,name)).sort(),files.sort());
    }
  }
  check([1,3,2]);
  property('private-xml-report-parents',6,({shuffle})=>check(shuffle([1,2,3])));
  const explicit=xmlReportWriter(all,out);
  for(const index of [1,3])assert.equal(explicit(index,report).explicit,true);
  assert.deepEqual(fs.readdirSync(out).sort(),['xml-01.json','xml-03.json']);
});

function interceptPublication(t,change){
  const unlink=fs.unlinkSync;
  t.mock.method(fs,'unlinkSync',pending=>{
    unlink(pending);
    if(typeof pending==='string' && pending.endsWith('.pending'))change(pending.slice(0,-8),unlink);
  });
}

test('XML publication hook leaves unrelated buffer paths alone',t=>{
  const {root}=workspace(t);
  interceptPublication(t,()=>assert.fail('unrelated cleanup triggered publication'));
  const check=name=>{
    const file=path.join(root,name);
    fs.writeFileSync(file,'cleanup');
    fs.unlinkSync(Buffer.from(file));
    assert.equal(fs.existsSync(file),false);
  };
  check('xml-01.json');
  property('XML cleanup path',6,({int})=>check('other-'+int(0,1000)+'.json'));
});

test('XML publication verifies final bytes and rejects a missing final file',t=>{
  const {dirs,out}=workspace(t);
  let remove=false;
  interceptPublication(t,(final,unlink)=>{
    if(remove)return unlink(final);
    const changed=fs.readFileSync(final);
    changed[0]^=1;
    fs.writeFileSync(final,changed);
  });
  const writer=xmlReportWriter(dirs,out);
  assert.throws(()=>writer(1,report),/Published XML report changed/);
  remove=true;
  assert.throws(()=>writer(2,report),{code:'ENOENT'});
});

test('XML publication rejects a replaced report directory even with identical bytes',t=>{
  const {root,dirs,out}=workspace(t);
  interceptPublication(t,()=>{
    const saved=path.join(root,'original');
    fs.renameSync(out,saved);
    fs.mkdirSync(out);
    fs.copyFileSync(path.join(saved,'xml-01.json'),path.join(out,'xml-01.json'));
  });
  assert.throws(()=>xmlReportWriter(dirs,out)(1,report),/XML report directory changed/);
});

test('property: XML reports preserve full diagnostic data without exposing input names',t=>{
  const {root,dirs}=workspace(t);
  const folders=new Set();
  property('private-xml-report-payload',8,({shuffle,int,pick})=>{
    const writer=xmlReportWriter(dirs,true);
    const order=shuffle([1,2]);
    let folder;
    for(const index of order){
      const value={ok:pick([true,false]),issues:[{code:'sensitive',value:int(0,10000)}],
        hardwareInventory:{expected:[{code:'../customer',quantity:int(1,16)}]}};
      const info=writer(index,value);
      assert.equal(info.besidePackage,order[0]);
      assert.match(info.directory,/^xml-review-[a-f0-9-]{36}$/);
      assert.equal(info.file,'xml-0'+index+'.json');
      assert.doesNotMatch(JSON.stringify(info),/sensitive|order-[AB]|customer/);
      if(!folder){
        folder=info.directory;
        assert.equal(folders.has(folder),false);
        folders.add(folder);
      }
      assert.equal(info.directory,folder);
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,folder,info.file),'utf8')),value);
    }
  });
});
