import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {property} from '../fixtures/property.mjs';
import {checkSnapshot,compareSnapshots} from '../scripts/joinery-evidence.mjs';
import {specimen,articles} from '../scripts/joinery-probe.mjs';
import {nativeContext} from './helpers/joinery-native.mjs';

const source=readFileSync(new URL('../bridge/joinery-probe-runtime.js',import.meta.url),'utf8');
const cards=Object.fromEntries(Object.entries(articles).map(([kind,article])=>[kind,
  {article,label:'Synthetic '+article,nativeName:article+'\r'+kind}]));
function lab(crlf=false) {
  const bench=specimen(),ctx=nativeContext(bench,cards),log={},pins=[];
  const guard={
    filename:'start.b3d',verify:()=>true,
    recordSelection(kind,data){ctx.events.push('record:'+kind);log[kind]=structuredClone(data);},
    recordSnapshot(stage,snap){log[stage]=structuredClone(snap);},
    confirmArticle(kind,data){
      ctx.events.push('check:'+kind);
      return data.Params===null||data.Params.Name===cards[kind].label;
    },
    confirmBefore:before=>checkSnapshot(bench,before,cards,true),
    checkPinnedFile(kind){pins.push(kind);return kind+'.f3d';}
  };
  const code=source.replace(/\r?\n/g,crlf?'\r\n':'\n');
  const probe=vm.runInNewContext(code+'\njoineryProbe',ctx)(guard,bench);
  return {probe,ctx,api:ctx.fastenerOperations,model:ctx.currentFileData.model,log,bench,guard,pins};
}

test('standalone specimen requires authorization, stock readback and active material restoration',()=>{
  for(const deny of [
    ({guard})=>guard.verify=()=>false,({ctx})=>ctx.apiVersion.GetRealScriptApiVersion=()=>8,
    ({ctx})=>ctx.currentFileData.filename='other.b3d',({model})=>model.Objects.push({}),
    ({ctx,guard})=>ctx.currentFileData.filename=guard.filename='',
    ({ctx})=>ctx[Symbol.for('bazis-mcp.resident-host')]={},
    ({ctx})=>ctx[Symbol.for('bazis-mcp.bridge')]={}
  ]) {
    const s=lab();deny(s);
    assert.throws(s.probe.buildPanels);
    assert.deepEqual(s.ctx.events,[]);
  }
  for(const [key,value] of [['Thickness',18],['MaterialName','Foreign']]) {
    const {ctx,probe}=lab(),make=ctx.objects3d.NewPanel,prior=ctx.materialData.GetActiveMaterial();
    ctx.objects3d.NewPanel=(...args)=>Object.assign(make(...args),{[key]:value});
    assert.throws(probe.buildPanels,/stock/);
    assert.deepEqual(ctx.materialData.GetActiveMaterial(),prior);
  }
  const {ctx,probe}=lab(),set=ctx.materialData.SetupActiveMaterial;
  ctx.materialData.SetupActiveMaterial=(name,...args)=>{if(name!=='Original')set(name,...args);};
  assert.throws(probe.buildPanels,/restoration/);
});

test('reference records both choices before article and datum checks and never mounts a cancelled choice',()=>{
  for(const fault of ['joint','article','cancel','getter','exception','switched','revoked']) {
    const {api,ctx,probe,guard,model,log}=lab();
    probe.buildPanels();
    const choose=api.ChooseFurnitureInfo.bind(api);
    api.ChooseFurnitureInfo=(info,...args)=>{
      choose(info,...args);
      if(info.kind==='connector') {
        info.FileName='observed';
        if(fault==='joint')info.FindDatumMode=()=>7;
        if(fault==='article')info.Params.Name='8x35';
        if(fault==='cancel')return false;
        if(fault==='exception')throw Error('dialog error');
        if(fault==='getter')Object.defineProperty(info.Params,'Name',{get(){throw Error('name error');}});
        if(fault==='switched')ctx.currentFileData.filename='other.b3d';
        if(fault==='revoked')guard.verify=()=>false;
      }
      return true;
    };
    assert.throws(()=>probe.mount('reference'));
    assert.equal(model.Count,8);
    const first=log.connector;
    assert.equal(first.accepted,fault==='cancel'?false:fault==='exception'?null:true);
    assert.equal(first.FileName,'observed');
    assert.deepEqual(first.Params,{Name:fault==='getter'?null:fault==='article'?'8x35':cards.connector.label,
      FastType:1,DatumMode:3});
    assert.equal(first.datum,fault==='joint'?7:3);
    assert.equal(first.FindDatumMode,first.datum);
    assert.equal(first.errors.length,['getter','exception'].includes(fault)?1:0);
    const events=ctx.events.slice(2);
    assert.deepEqual(events.slice(0,2),['choose:connector','record:connector']);
    if(['joint','article'].includes(fault)) {
      assert.deepEqual(events.slice(2,4),['choose:dowel','record:dowel']);
      assert.equal(log.dowel.Params.Name,cards.dowel.label);
    } else assert.equal(events.length,2);
  }
});

test('reference checks exposed screw and pin constants after recording both selections',()=>{
  for(const types of [{screw:3,pin:3},{screw:1,pin:1},{screw:1},{screw:1,pin:'3'},null,undefined]) {
    const {api,probe,model,log}=lab();
    api.paramFastType=types;
    probe.buildPanels();
    if(types===undefined) assert.equal(probe.mount('reference').mounts.length,16);
    else {
      assert.throws(()=>probe.mount('reference'),/paramFastType/);
      assert.equal(model.Count,8);
    }
    assert.deepEqual(log.connector.Params,{Name:cards.connector.label,FastType:1,DatumMode:3});
    assert.deepEqual(log.dowel.Params,{Name:cards.dowel.label,FastType:3,DatumMode:0});
    assert.equal(log.dowel.FindDatumMode,3);
  }
});

test('pinned replay never opens a chooser and rechecks the same files through the last mount',()=>{
  const {probe,api,bench,log,pins}=lab(true);
  api.ChooseFurnitureInfo=()=>assert.fail('interactive replay');
  probe.buildPanels();
  const r=probe.mount('f3d');
  assert.equal(r.dialogs,0);
  checkSnapshot(bench,r.mounted,cards);
  for(const kind of Object.keys(cards)) {
    assert.equal(pins.filter(k=>k===kind).length,18);
    assert.deepEqual(log[kind],{FileName:kind+'.f3d',Params:null,accepted:true,datum:3,FindDatumMode:3,errors:[]});
  }
  const late=lab();
  late.probe.buildPanels();
  late.guard.checkPinnedFile=kind=>late.model.Count===24?'changed.f3d':kind+'.f3d';
  assert.throws(()=>late.probe.mount('f3d'),/Source changed/);
  const early=lab();
  early.probe.buildPanels();
  early.api.CreateFurnitureInfo=()=>api.CreateFurnitureInfo('other.f3d');
  assert.throws(()=>early.probe.mount('f3d'),/File selection/);
  assert.equal(early.log.connector.FileName,'other.f3d');
  assert.equal(early.model.Count,8);
  assert.throws(()=>early.probe.mount('unknown'),/Unsupported/);
});

test('both hands retain full native trees, meshes, links and associated bores across a fresh read',()=>{
  const {ctx,probe,bench,model,log,pins}=lab();
  ctx.currentFileData.filename='START.B3D';
  const prior=ctx.materialData.GetActiveMaterial();
  const built=probe.buildPanels();
  checkSnapshot(bench,built,cards,true);
  assert.deepEqual(ctx.materialData.GetActiveMaterial(),prior);
  const {dialogs,selections,before,mounts,mounted}=probe.mount('reference');
  assert.equal(dialogs,2);
  assert.deepEqual(before,built);
  assert.deepEqual(structuredClone(selections),log);
  assert.equal(pins.length,0);
  checkSnapshot(bench,mounted,cards);
  assert.deepEqual(structuredClone(mounts),bench.sites.map(s=>({
    id:s.id,position:s.seam,panelIds:s.panelIds,uid:mounted.tree.find(t=>t.id===s.id).uid
  })));
  assert.deepEqual(mounted.tree.map(r=>r.vertices.length).join(','),[...Array(8).fill(6),...Array(16).fill(3)].join(','));
  assert.deepEqual(structuredClone(mounted.tree[8].vertices),[[0,0,0],[1,0,0],[0,1,0]]);
  assert.equal(mounted.tree[8].datum,3);
  assert.equal(mounted.pilots.length,8);
  assert.deepEqual(structuredClone(mounted.countersinks),[]);
  ctx.currentFileData.model={Objects:model.Objects.slice().reverse(),Count:24};
  model.Objects.length=0;
  const read=probe.snapshot();
  checkSnapshot(bench,read,cards);
  compareSnapshots(mounted,read);
  assert.equal(read.tree[0].uid,mounted.tree.at(-1).uid);
});

test('property: faceButt mounts the end first and records the side first on both hands and depths',()=>{
  property('faceButt panel order',8,({shuffle})=>{
    for (const route of ['reference','f3d']) {
      const {probe,api,bench,model}=lab(),mount=api.MountFurniture;
      bench.sites=shuffle(bench.sites);
      probe.buildPanels();
      model.Objects=shuffle(model.Objects);
      const pairs=[];
      api.MountFurniture=(info,args)=>{
        pairs.push([args.panel1.Name,args.panel2.Name]);
        return mount(info,args);
      };
      const {mounts,mounted}=probe.mount(route);
      assert.equal(pairs.length,16);
      for (const [i,site] of bench.sites.entries()) {
        const [id]=site.id.split('/'),left=id.endsWith('L');
        const side=id+(left?'/side-left':'/side-right'),butt=id+(left?'/bottom':'/top');
        assert.deepEqual(pairs[i],[butt,side]);
        assert.deepEqual(site.panelIds,[side,butt]);
        assert.deepEqual([...mounts[i].panelIds],[side,butt]);
      }
      checkSnapshot(bench,mounted,cards);
    }
  });
});

test('property: every measured pilot depth and secondary sink survive incorrect clipping',()=>{
  const {probe,bench,api}=lab();
  probe.buildPanels();probe.mount('reference');
  const make=api.NewHoleDrilling;
  let state=0x59ac;
  for(let i=0;i<12;i++) {
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const index=state%8,depth=i%2?36:37;
    api.NewHoleDrilling=()=>{
      const calc=make(),get=calc.Bodies.FindBodyInfo;
      let count=0;
      calc.Bodies.FindBodyInfo=p=>{
        const body=get(p);
        for(const h of body.Holes.Items.slice()) {
          if(h.Diameter===5&&count++===index)h.Depth=depth;
          if(h.DrillMode===1)body.Holes.Items.push({...h,Diameter:10,Depth:1.5,DrillMode:2});
        }
        return body;
      };
      return calc;
    };
    const snap=probe.snapshot();
    assert.equal(snap.pilots[index].t,depth);
    assert.equal(snap.countersinks.length,8);
    assert.ok(snap.countersinks.every(b=>b.d===10&&b.t===1.5&&b.drillMode===2));
    assert.throws(()=>checkSnapshot(bench,snap,cards));
  }
});

test('joinery stops on an unverified pair, extra mount, foreign drilling or corrupt tree and retains diagnostics',()=>{
  const blocked=lab();
  blocked.probe.buildPanels();
  blocked.guard.confirmBefore=()=>false;
  assert.throws(()=>blocked.probe.mount('reference'),/Unverified/);
  assert.equal(blocked.model.Count,8);
  const extra=lab(),mount=extra.api.MountFurniture;
  extra.probe.buildPanels();
  extra.api.MountFurniture=(...args)=>{mount(...args);return mount(...args);};
  assert.throws(()=>extra.probe.mount('reference'),/rigid/);
  assert.equal(extra.log['unexpected-mount'].tree.length,10);
  for(const switched of [true,false]) {
    const {probe,api,ctx,log}=lab(),mount=api.MountFurniture;
    probe.buildPanels();
    api.MountFurniture=(...args)=>{
      mount(...args);
      if(switched)ctx.currentFileData.filename='different.b3d';
      throw Error('Native mount error');
    };
    assert.throws(()=>probe.mount('reference'),/Native mount error/);
    assert.equal(log['unexpected-mount']?.tree.length,switched?undefined:9);
  }
  for(const field of ['Body','Fastener']) {
    const {probe,api,log}=lab();
    probe.buildPanels();probe.mount('reference');
    const make=api.NewHoleDrilling;
    api.NewHoleDrilling=()=>{
      const calc=make(),get=calc.Bodies.FindBodyInfo;
      calc.Bodies.FindBodyInfo=p=>{
        const b=get(p);b.Holes.Items[0][field]={UID:9000};return b;
      };
      return calc;
    };
    assert.throws(probe.snapshot,/association/);
    assert.equal(log.partial.bores[0][field==='Body'?'body':'carrier'],'9000');
  }
  for(const corrupt of [
    o=>o.UID=1,o=>o.UID=undefined,o=>o.TriCount=()=>2,o=>o.TriCount=()=>100001,
    o=>o.TriLists[0].Triangles[0].Vertex3.x=NaN,o=>o.Holes.Count=-1
  ]) {
    const {probe,model,log}=lab();
    probe.buildPanels();probe.mount('reference');
    const o=model.Objects[8];
    Object.defineProperty(o.Holes,'Count',{value:o.Holes.Count,writable:true});
    corrupt(o);
    assert.throws(probe.snapshot);
    assert.ok(log.partial.tree.length>=8);
  }
});
