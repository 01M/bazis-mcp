import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {donorAccess,donorJoinery} from '../fixtures/measured-donors.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {property} from '../fixtures/property.mjs';
import {validateJoinerySpec} from '../scripts/measured-joinery.mjs';
import {validateFittingLayout,requireNativeCalibration,verifyFittingEvidence} from '../scripts/measured-fittings.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {carcassContacts,requireCarcassContacts} from '../scripts/carcass-contacts.mjs';
import {pinMeasuredCatalog} from '../scripts/measured-draft-bundle.mjs';
import {buildMeasuredDrawingPack} from '../scripts/measured-drawings-model.mjs';
import {verifyMeasuredDrawingPack} from '../scripts/measured-drawings-verify.mjs';

function frame(depth=187,width=600) {
  const joinery=donorJoinery();
  if (depth===219) {
    joinery[0].zOffsetsFromFrontMm=[37,165];
    joinery[1].zOffsetsFromFrontMm=[69,133];
  }
  return {source:'Synthetic',width,height:800,depth,orderScope:'full-order',assemblyAccess:donorAccess(),
    transfer:[makeAssemblyTransfer({id:'a/b',widthMm:width,depthMm:depth})],joinery};
}
const build=(plan=frame(),frontFacing='+Z')=>compileMeasuredDraftRecipe(plan,{
  frontFacing,displayNames:'ru',displayNameByAssembly:{'a/b':'Контрольный модуль'},
  materialName:'МДФ 16',frontEdgeBand:null
}).recipe;
const admit=recipe=>validateMeasuredDraftRecipe(recipe,{native:true});

test('donor cards bind both codes, the source identity and the independent seam recipe',()=>{
  const plan=frame(),recipe=build(plan);
  assert.ok(admit(recipe));
  for (const change of [
    g=>g.donor.identity='outside/connector/1',g=>g.donor.identity='D187L/dowel/1',
    g=>g.donor.nativeName+=' ',g=>g.donor.unit='m',g=>g.donor.materialCode='',
    g=>g.donor.name=' ',g=>g.donor.path='other',g=>g.panelOrder='edge-first',
    g=>g.requiredMemberPatterns=['other'],g=>g.seams[0].edgeFace='inner',
    g=>g.localBores[1].t++,g=>g.localBores[0].edgeOpen=false,
    g=>g.localBores[1].d++,g=>g.localBores[0].d++,g=>g.localBores[1].drillMode=0
  ]) {
    const p=frame();
    change(p.joinery[0]);
    assert.throws(()=>build(p));
  }
  for(const change of [
    s=>s.panelOrder='edge-first',
    (s,p)=>p.donor.materialCode=s.donor.materialCode,
    (s,p)=>p.sha256='b'.repeat(64),(s,p)=>p.catalogId='other',
    (s,p)=>{p.donor.objectCode=s.donor.objectCode;p.donor.nativeName=p.donor.name+'\r'+s.donor.objectCode;},
    (s,p,groups)=>groups.push({...s,idPrefix:'another',donor:{...s.donor,materialCode:'another'}})
  ]) {
    const groups=donorJoinery();
    change(...groups,groups);
    assert.throws(()=>validateJoinerySpec(groups));
  }
  assert.throws(()=>build({...plan,fittings:[recipe.fittings[0]]}),/require joinery/);
  const old=structuredClone(recipe.fittings[0]);
  delete old.donor;
  assert.throws(()=>requireNativeCalibration([old]),/catalogCalibrationRequired/);
  plan.joinery[0].donor.materialCode='unrelated';
  assert.throws(()=>requireCarcassContacts(recipe,plan),/planned donor/);
  assert.ok(admit(recipe));
  recipe.donorJoinery[1].donor.materialCode='foreign';
  assert.throws(()=>admit(recipe),/differs/);
});

test('property: donor bores follow the actual outer face and keep zero dowel clearance',()=>{
  const trial=(depth,width,front)=>{
    const plan=frame(depth,width), r=build(plan,front);
    requireCarcassContacts(r,plan);
    assert.ok(admit(r));
    assert.deepEqual(r.carcass.unresolved,[]);
    assert.equal(r.carcass.contacts.length,4);
    for(const c of r.carcass.contacts) {
      assert.equal(c.choice.dowelBottomClearanceMm,0);
      assert.equal(c.choice.option,'Test screw 7x50');
      assert.equal(c.choice.insideCups,0);
      assert.equal(c.range.rearMm,54);
      assert.equal(c.siteIds.length,4);
    }
    for(const f of r.fittings) {
      const [side,end]=f.bores,screw=f.kind==='connector';
      const left=f.panelIds[0].endsWith('left'),s=left?1:-1;
      const offset=(screw?plan.joinery[0]:plan.joinery[1]).zOffsetsFromFrontMm[f.id.endsWith('1')?0:1];
      assert.deepEqual(end.at,[left?16:width-16,f.panelIds[1].endsWith('top')?792:8,front==='+Z'?depth-offset:offset]);
      assert.deepEqual(side.at,[screw?(left?0:width):end.at[0],...end.at.slice(1)]);
      assert.equal(end.axis[0],s);
      assert.equal(side.axis[0],screw?s:-s);
      assert.deepEqual([side.d,side.t,side.drillMode,end.d,end.t,end.drillMode],screw?[8,16,1,5,35,2]:[8,10,2,8,20,2]);
    }
    const pin=r.fittings.find(f=>f.kind==='dowel');
    for (const change of [
      f=>f.bores[1].t=22, f=>f.bores[0].t=9, f=>f.position[1]++, f=>f.position[2]++,
      f=>f.bores[0].axis[0]*=-1, f=>f.bores[0].at[2]++,
      f=>{f.position[1]++;for(const b of f.bores)b.at[1]++;}
    ]) {
      const copy=structuredClone(pin);
      change(copy);
      assert.throws(()=>validateFittingLayout([copy],r.assemblies),/donor/);
    }
  };
  for (const depth of [187,219]) for(const front of ['+Z','-Z']) trial(depth,600,front);
  property('donor-seams',8,g=>trial(g.pick([187,219]),g.int(500,900),g.pick(['+Z','-Z'])));
});

test('a pinned pair needs full hidden head coverage, tool access and both exact rows',()=>{
  for (const change of [
    p=>p.assemblyAccess.surfaces[0].source='open',p=>p.assemblyAccess.surfaces[1].toolAccess=false,
    p=>p.assemblyAccess.stage='in-situ',p=>p.assemblyAccess.surfaces[0].coverageMm=[[10,800],[0,187]],
    p=>p.joinery[1].seams.pop(),p=>p.joinery[1].zOffsetsFromFrontMm[0]++,
    p=>p.joinery[0].zOffsetsFromFrontMm[0]++
  ]) {
    const plan=frame();
    change(plan);
    plan.orderScope='calibration';
    const r=build(plan);
    assert.ok(r.carcass.contacts.some(c=>c.blockers.includes('DONOR_CONTACT_MISMATCH')));
    assert.throws(()=>requireCarcassContacts(r,plan),/unresolved donor/);
    assert.throws(()=>admit(r),/unresolved donor|Blocked machining/);
  }
  const r=build();
  delete r.fittings.at(-1).donor;
  assert.ok(carcassContacts(r).unresolved.length);
});

test('donor evidence rechecks local definitions, pose, owner, links and both calculated holes',()=>{
  const {assemblies,fittings}=build();
  for (const f of [fittings[0],fittings.at(-1)]) {
    const screw=f.kind==='connector', [x,y,z]=f.position, s=x===16?1:-1, u=s===1?0:600;
    const raw=(x,sign,d,t,drillMode=2)=>({at:[x,0,0],axis:[sign,0,0],d,t,drillMode});
    const item={id:f.id,vertices:[],frame:'none',datumMode:'faceButt',name:f.donor.nativeName,nativeDatumMode:3,
      ownerAssemblyId:'a/b',connectedPanelIds:f.panelIds,pose:[[u,y,z],[u+s,y,z],[u,y-1,z],[u,y,z-s]],
      rawDefinitions:screw?[raw(0,1,8,16,1),raw(16,1,5,35)]:[raw(16,1,8,20),raw(16,-1,8,10)],
      definitions:screw?f.bores:f.bores.toReversed()};
    const holes=f.bores.map(b=>({...b,fittingId:f.id}));
    const verify=(a,b)=>verifyFittingEvidence([f],assemblies,[a],b);
    assert.equal(verify(item,holes)[0].physicalMeshVerified,false);
    for(const corrupt of [
      a=>a.ownerAssemblyId='other',a=>a.nativeDatumMode=0,a=>a.name+='x',a=>a.connectedPanelIds.pop(),
      a=>a.pose[0][0]++,a=>a.pose[3][2]++,a=>a.rawDefinitions.pop(),a=>a.rawDefinitions[0].at[0]++,
      a=>a.definitions.reverse(),(a,b)=>b.pop(),(a,b)=>b.push(b[0]),(a,b)=>b[0].t++
    ]) {
      const [a,b]=structuredClone([item,holes]);
      corrupt(a,b);
      assert.throws(()=>verify(a,b));
    }
  }
});

test('catalog accepts a donor only as a stable single-link BZ85 file with its own digest',t=>{
  const dir=fs.realpathSync.native(fs.mkdtempSync(join(tmpdir(),'donor-')));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const filename=join(dir,'sample.b3d'),other=join(dir,'fragment.f3d');
  const bytes='BZ85 synthetic model',pin=s=>createHash('sha256').update(s).digest('hex');
  fs.writeFileSync(filename,bytes);
  fs.writeFileSync(other,bytes);
  const fittings=donorJoinery('a/b',pin(bytes));
  const check=(f=fittings,file=filename)=>pinMeasuredCatalog(f,[{catalogId:'joint_sample',filename:file}]);
  assert.equal(check()[0].sha256,pin(bytes));
  assert.throws(()=>check(fittings,other));
  assert.throws(()=>check([{...fittings[0],donor:undefined}]));
  assert.throws(()=>check([fittings[0],{...fittings[1],donor:undefined}]),/Conflicting catalog pin/);
  assert.throws(()=>check([{...fittings[1],donor:undefined},fittings[0]]),/Conflicting catalog pin/);
  assert.throws(()=>check(donorJoinery()),/SHA-256/);
  fs.writeFileSync(filename,'BZ84 bad header');
  assert.throws(()=>check(donorJoinery('a/b',pin('BZ84 bad header'))),/header/);
  fs.writeFileSync(filename,bytes);
  fs.linkSync(filename,join(dir,'other.b3d'));
  assert.throws(()=>check());
});

test('compact A3 counts pinned drilling-only pairs exactly once under Russian names',()=>{
  const recipe=build(),options={layout:'compact-rd',paperFormat:'A3'};
  const pack=buildMeasuredDrawingPack(recipe,options);
  const verify=()=>verifyMeasuredDrawingPack(recipe,pack,options);
  const result=verify();
  assert.deepEqual(result.issues,[]);
  assert.deepEqual([result.sheetCount,result.expectedBoresTotal,result.labelOverlaps,result.outOfBounds],[4,32,0,0]);
  assert.deepEqual(pack.bom.hardware.map(f=>[f.name,f.article,f.qty,f.boreCount]),[
    ['Test screw 7x50','SCREW-S / M-SCREW',8,16],['Test pin 8x30','PIN-S / M-PIN',8,16]
  ]);
  assert.match(JSON.stringify(pack.sheets),/Боковина левая/);
  pack.bom.hardware[0].article='wrong';
  assert.equal(verify().ok,false);
});
