import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {property} from '../fixtures/property.mjs';
import {rotateAssembly,rotateVector} from '../scripts/measured-corner.mjs';
import {carcassContacts,edgeLimits} from '../scripts/carcass-contacts.mjs';
import {compileMeasuredDraftRecipe as compile,validateMeasuredDraftRecipe as validate} from '../scripts/measured-draft-plan.mjs';
import {prepareMeasuredDraftDirectory,loadMeasuredDraftSources,bundleMeasuredDraftLibrary} from '../scripts/measured-draft-bundle.mjs';

const outer=(hand='left',source='niche')=>({panelId:'u/side-'+hand,face:hand==='left'?'+Z':'-Z',
  source,toleranceMm:1,toolAccess:true});
const base=(depth=187,height=800)=>({source:'synthetic contacts',width:600,height,depth,
  assemblyAccess:{stage:'pre-assembled',surfaces:[outer(),outer('right')]},
  transfer:[makeAssemblyTransfer({id:'u',depthMm:depth,heightMm:height})]});
const row=(extra={})=>({receiverId:'u/side-left',identity:'u/bottom',article:'KON 7x50 IB',
  offsetsMm:[37,133],dowelOffsetsMm:[69,101],...extra});
const native=recipe=>validate(recipe,{native:true});
const joint=(plan,j)=>compile({...plan,workshopHardware:{joints:[j]}}).recipe;
const has=(r,code)=>r.verdict.issues.some(i=>i.code===code);

test('required contacts survive removal of all hardware and respect explicit shelf roles',()=>{
  const plan=base();
  const r=compile(plan).recipe;
  assert.equal(r.orderScope,'full-order');
  const {contacts,unresolved}=r.carcass;
  assert.equal(contacts.length,4);
  assert.deepEqual(unresolved,contacts.map(c=>c.key));
  assert.equal(new Set(unresolved).size,4);
  assert.deepEqual(contacts.map(c=>[c.face,c.end,c.purpose]),[
    ['-Z','-X','bottom'],['+Z','+X','bottom'],['-Z','-X','top'],['+Z','+X','top']]);
  const namesAll=e=>/Unresolved required/.test(e.message) && unresolved.every(k=>e.message.includes(k));
  assert.throws(()=>native(r),namesAll);
  assert.throws(()=>prepareMeasuredDraftDirectory({recipe:r,plan,allowPartial:true,complianceOverride:true}),namesAll);
  const prepare=plan=>prepareMeasuredDraftDirectory({recipe:r,plan});
  const altered=structuredClone(plan);
  altered.hardwareBindings=[{article:'D5-collar'}];
  assert.throws(()=>prepare(altered),/different planned hardware bindings/);
  property('carcass-plan-inventory',16,rng=>{
    const changed=structuredClone(plan),entry=changed.transfer[0];
    const id=rng.pick(['shelf-1','partition-1','rail-front']);
    const rows=entry.layout.placements;
    entry.panels=rows.map(p=>({id:p.panelId}));
    const index=rng.int(0,rows.length-1);
    if (rng.pick([true,false])) rows[index].panelId=id;
    else entry.panels[index].id=id;
    assert.throws(()=>prepare(changed),/different planned panel inventory/);
  });
  for (const orderScope of ['calibration','diagnostic']) {
    const diagnostic=compile({...plan,orderScope}).recipe;
    assert.equal(native(diagnostic),true);
    assert.throws(()=>prepareMeasuredDraftDirectory({recipe:diagnostic,plan}),/different plan scope/);
    delete diagnostic.orderScope;
    delete diagnostic.carcass;
    assert.throws(()=>native(diagnostic),/scope/);
  }
  for (const edit of [x=>x.carcass.contacts.pop(),x=>x.carcass.unresolved.length=0,
    x=>x.orderScope='diagnostic',x=>x.assemblyAccess.stage='in-situ',x=>x.carcass.contacts[0].choice.insideCups=1,
    x=>x.carcass.surfaces[0].faces[0].normal.reverse(),x=>delete x.carcass]) {
    const copy=structuredClone(r);
    edit(copy);
    assert.throws(()=>validate(copy),/evidence/);
  }
  assert.throws(()=>compile({...plan,orderScope:'preview'}),/scope/);
  plan.transfer=[makeAssemblyTransfer({id:'u',depthMm:187,clearHeights:[210,210,316]})];
  plan.shelfRoles=[{panelId:'u/shelf-1',role:'fixed'},{panelId:'u/shelf-2',role:'removable'}];
  const mixed=compile(plan,{removableShelfSideGapMm:1});
  const panels=mixed.recipe.assemblies[0].panels;
  assert.deepEqual(panels.slice(-2).map(p=>[p.shelfRole,p.faceSizeMm[0]]),[['fixed',568],['removable',566]]);
  assert.equal(mixed.recipe.carcass.contacts.length,6);
  assert.equal(mixed.recipe.carcass.contacts.filter(c=>c.purpose==='fixed-shelf').length,2);
  assert.ok(mixed.recipe.carcass.unresolved.includes('u/shelf-2/unbound-supports'));
  for (const panelId of ['u/shelf-2','u/side-left','u/shelf-3'])
    assert.throws(()=>compile({...plan,shelfRoles:[...plan.shelfRoles,{panelId,role:'fixed'}]}),/shelf/);
  const beam={stockPolicy:{bodyMaterial:'mdf'},shelfPolicy:{beam:{loadKgM2:20}}};
  const assessed=compile({...plan,craft:{profile:beam,policies:{u:{body:'mdf',door:'mdf'}}},appliedDefaults:[]});
  assert.deepEqual(assessed.compliance.craftEngineering.shelves.map(s=>s.support),['fixed','simple']);
  beam.shelfPolicy.beam.fixedShelfIds=['u/shelf-2'];
  assert.throws(()=>compile({...plan,craft:{profile:beam},appliedDefaults:[]}),/contradictory/);
});

test('both world faces and four ends govern head coverage and tool access before and inside a niche',()=>{
  const plan=base();
  const check=(depth,frontFacing,turn)=>{
    const r=compile(base(depth),{frontFacing}).recipe;
    const asm=rotateAssembly(r.assemblies[0],turn);
    const {contacts,surfaces}=carcassContacts({...r,assemblies:[asm]});
    assert.equal(surfaces.length,4);
    for (const [i,p] of surfaces.entries()) {
      assert.equal(p.faces.length,6);
      for (const s of p.faces) assert.deepEqual(s.normal.map(n=>n+0),
        asm.panels[i]['local'+s.face[1]].map(n=>(s.face[0]==='+'?n:-n)+0));
    }
    assert.equal(contacts.length,4);
    for (const {receiverId,purpose,choice:c} of contacts) {
      assert.equal(c.option,'KON 7x50 IB');
      assert.equal(c.dowelArticle,'8x30');
      assert.equal(c.insideCups,0);
      assert.deepEqual(c.offsetsMm,[37,133+(depth-187)]);
      assert.deepEqual(c.dowelOffsetsMm,[69,101+(depth-187)]);
      assert.deepEqual(c.headPointsMm,c.offsetsMm.map(z=>rotateVector([receiverId.endsWith('left')?0:600,
        purpose==='top'?792:8,frontFacing==='+Z'?depth-z:z],turn)));
    }
  };
  for (const turn of [-1,0,1]) for (const f of ['+Z','-Z']) check(187,f,turn);
  property('carcass face rotation and pitch',16,r=>check(187+32*r.int(0,5),r.pick(['+Z','-Z']),r.int(-1,1)));
  const choice=()=>compile(plan).recipe.carcass.contacts[0].choice;
  assert.equal(choice().option,'KON 7x50 IB');
  plan.assemblyAccess.stage='in-situ';
  assert.equal(choice().option,'ask');
  assert.ok(has(joint(plan,row()),'TOOL_INACCESSIBLE'));
  plan.assemblyAccess.stage='pre-assembled';
  const side=plan.assemblyAccess.surfaces[0];
  side.toolAccess=false;
  assert.equal(choice().headAccessible,false);
  side.toolAccess=true;
  for (side.source of ['visible','open','unknown','plinth','ceiling']) {
    assert.equal(choice().option,'ask');
    assert.ok(has(joint(plan,row()),'VISIBLE_CONFIRMAT'));
  }
  side.source='wall';
  side.coverageMm=[[0,800],[0,156]];
  assert.equal(choice().option,'KON 7x50 IB');
  side.toleranceMm=1.001;
  assert.equal(choice().option,'ask');
  assert.equal(joint(plan,row()).verdict.issues.filter(i=>i.code==='VISIBLE_CONFIRMAT').length,1);
  delete side.toleranceMm;
  assert.equal(choice().option,'ask');
  for (const bad of [NaN,-1,Infinity,null]) {
    side.toleranceMm=bad;
    assert.throws(choice,/surface/);
  }
});

test('cup proposals use finished floor, viewing direction and actual section closure',()=>{
  const plan=base(187,2100);
  plan.assemblyAccess.stage='in-situ';
  const access=plan.assemblyAccess;
  const add=(face,source='open')=>access.surfaces.push({panelId:'u/top',face,source,toolAccess:true});
  add('-Z');
  const top=()=>compile(plan).recipe.carcass.contacts.find(c=>c.purpose==='top').choice;
  assert.equal(top().option,'ask');
  add('+Z');
  assert.equal(top().cupFace,'+Z');
  access.finishedFloorYMm=600;
  assert.equal(top().cupFace,'-Z');
  access.eyeHeightMm=1400;
  assert.equal(top().cupFace,'+Z');
  access.surfaces.at(-1).source='visible';
  assert.equal(top().option,'ask');
  const upper=access.surfaces.at(-1);
  Object.assign(upper,{source:'ceiling',coverageMm:[[0,30],[0,1]],toleranceMm:0});
  access.surfaces[0].source=access.surfaces[1].source='visible';
  access.stage='pre-assembled';
  assert.equal(top().option,'ask');
  delete upper.coverageMm;
  assert.equal(top().cupFace,'+Z');
  const r=compile(plan).recipe;
  r.assemblies[0].panels.push({...r.assemblies[0].panels[0],identity:'u/front',role:'door',
    worldMinMm:[2,2,187],worldMaxMm:[298,2098,203]});
  upper.source='visible';
  r.assemblyAccess=access;
  const choices=()=>carcassContacts(r).contacts.filter(c=>c.purpose==='top').map(c=>c.choice);
  assert.deepEqual(choices().map(c=>[c.section,c.cupFace]),[['door','-Z'],['open',null]]);
  r.assemblies[0].panels.at(-1).role='drawer-facade';
  assert.equal(choices()[0].section,'drawer');
});

test('edge distances reject a 22 mm remainder on pitch and narrow joints forbid dowels',()=>{
  const bad=joint(base(),row({offsetsMm:[37,165]}));
  assert.equal(bad.carcass.contacts[0].range.rearMm,22);
  assert.ok(has(bad,'JOINT_EDGE_DISTANCE'));
  assert.ok(has(joint(base(),row({dowelOffsetsMm:[69,165]})),'JOINT_EDGE_DISTANCE'));
  const conflict=joint(base(),row({dowelOffsetsMm:[69,133]}));
  assert.ok(has(conflict,'MACHINING_INTERSECTION'));
  assert.ok(conflict.carcass.contacts[0].blockers.includes('JOINT_AXIS_CONFLICT'));
  for (const d of [100,115,150]) {
    const plan=base(d);
    const j=row({offsetsMm:[25,d-25]});
    assert.throws(()=>joint(plan,j),/matching carrier/);
    delete j.dowelOffsetsMm;
    const r=joint(plan,j);
    assert.ok(!has(r,'JOINT_EDGE_DISTANCE'));
    assert.equal(r.craft.layout.sites.length,2);
    assert.equal(r.carcass.contacts[0].choice.dowelArticle,null);
    assert.equal(r.carcass.contacts[0].range.minMm,25);
    j.offsetsMm[0]=24.999;
    assert.ok(has(joint(plan,j),'JOINT_EDGE_DISTANCE'));
  }
  for (const d of [99,151,187,219]) for (const v of [29.999,30,60,60.001])
    assert.equal(edgeLimits([v,d-30],d).ok,v>=30 && v<=60);
  property('independent edge distances',64,r=>{
    const depth=r.int(160,440),front=r.int(20,70),rear=r.int(20,70);
    assert.equal(edgeLimits([depth-rear,front],depth).ok,front>=30 && front<=60 && rear>=30 && rear<=60);
  });
});

test('measured-plan.js checks contact evidence and hashes normalized module sources',()=>{
  const sources=loadMeasuredDraftSources();
  const library=bundleMeasuredDraftLibrary(sources);
  const crlf=Object.fromEntries(Object.entries(sources).map(([k,v])=>[k,v.replace(/\r?\n/g,'\r\n')]));
  assert.equal(bundleMeasuredDraftLibrary(crlf).code,library.code);
  assert.notEqual(bundleMeasuredDraftLibrary({...sources,contactSource:sources.contactSource+'\n// drift'}).implementationSha256,
    library.implementationSha256);
  const recipe=compile(base()).recipe;
  const api=new vm.Script(library.code+'\nmeasuredDraftPlan',{filename:'measured-plan.js'}).runInNewContext();
  assert.equal(JSON.stringify(api.compileMeasuredDraftRecipe(base()).recipe.carcass),JSON.stringify(recipe.carcass));
  const review=api.validateMeasuredDraftRecipe;
  assert.equal(review(recipe),true);
  assert.throws(()=>review(recipe,{native:true}),/Unresolved required/);
  recipe.carcass.contacts.length=0;
  assert.throws(()=>review(recipe),/evidence/);
});
