import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {measuredVerdict,DEFAULT_FRONT_FACING} from '../scripts/measured-draft-plan.mjs';

const evaluate=(zones,constraints=[],conflicts=[])=>measuredVerdict({zones,constraints},{ok:true},{ok:!conflicts.length,conflicts});

test('coverage and survey blockers never silently pass a measured verdict',()=>{
  assert.equal(DEFAULT_FRONT_FACING,'+Z');
  property('measured-zone-blockers',40,({pick,int})=>{
    const id='run'+int(1,99)+'/low',other='b/low';
    const zones=[{id,status:'planned'},{id:other,status:'reserved'}];
    assert.equal(evaluate(zones).ok,true);
    for(const status of ['previewOnly','unresolved']){
      const r=evaluate([zones[0],{id:other,status}]);
      assert.equal(r.ok,false);
      assert.equal(r.partial,true);
      assert.equal(r.status,'partial');
    }
    const status=pick(['overrun','unallocated','assumed']);
    const r=evaluate(zones,[{id:id+'/check/width',status},{id:'site',status:'outsideRange'}]);
    assert.equal(r.ok,false);
    assert.deepEqual(r.zones.map(z=>z.issues.map(i=>i.code)),[[status,'outsideRange'],['outsideRange']]);
    assert.equal(evaluate(zones,[{id:'site',status:'datumUnknown'}]).status,'blocked');
  });
});

test('motion blockers are attributed to both and only the affected assemblies',()=>{
  for(const [kind,fields] of [['door-vs-door',{firstDoorId:'a/low/door-right',secondDoorId:'b/low/door-left'}],
    ['door-vs-drawer',{doorId:'a/low/door-right',drawerId:'b/low/d-facade'}]]) {
    const verdict=evaluate(['a/low','b/low','b/lower'].map(id=>({id,status:'planned'})),[],[{kind,...fields}]);
    assert.equal(verdict.status,'blocked');
    assert.deepEqual(verdict.zones.map(z=>z.issues.map(i=>i.code)),[[kind],[kind],[]]);
  }
});
