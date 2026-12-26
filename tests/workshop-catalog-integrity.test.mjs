import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {
  parseFdbMaterialStrings,parseMaterialXmlExport,validateRecipeMaterialsAgainstCatalog as verify
} from '../scripts/workshop-catalog.mjs';

const catalog=materials=>({schemaVersion:1,sourceMode:'manual',engineeringApproved:false,materials});
const recipe=panel=>({assemblies:[{panels:[{identity:'a/side',...panel}]}]});
const sheet=t=>({name:'Board',kind:'sheet',article:'S',thicknessMm:t});
const panel=t=>({material:'Board\rS',coreThicknessMm:t});

test('only exact core, finish and edge bindings verify the catalog',()=>{
  property('all stock references',32,({int,pick})=>{
    const t=int(10,36),layer=pick([0.3,0.5,1]),edge=pick([0.4,1,2]);
    const materials=[sheet(t),{name:'Oak',kind:'veneer',article:'V',thicknessMm:layer},
      {name:'PVC',kind:'edge',article:'E',thicknessMm:edge}];
    const p={...panel(t),plastics:[{material:'Oak\rV',thicknessMm:layer}],
      bands:[{material:'PVC\rE',thicknessMm:edge,widthMm:42,edge:'front'}]};
    const resolve=()=>verify(recipe(p),catalog(materials));
    const exact=resolve();
    assert.equal(exact.matchLevel,'exact');
    assert.equal(exact.materialCatalogVerified,true);
    assert.equal(exact.productionApproved,false);
    for (const [i,target] of [p,p.plastics[0],p.bands[0]].entries()) {
      const m=materials[i],original=target.material;
      const {article,thicknessMm}=m;
      for (const key of ['article','thicknessMm']) {
        delete m[key];
        const partial=resolve();
        assert.equal(partial.ok,true);
        assert.equal(partial.materialCatalogVerified,false);
        assert.equal(partial.matchLevel,'partial');
        assert.equal(partial.provisionalMatches.length,1);
        assert.equal(partial.provisionalMatches[0].material,m.name);
        Object.assign(m,{article,thicknessMm});
      }
      target.material=m.name;
      assert.equal(resolve().materialCatalogVerified,false);
      target.material=original;
      m.thicknessMm+=0.0005;
      assert.equal(resolve().ok,false);
      m.thicknessMm=thicknessMm;
    }
    const weak=verify(recipe({material:'Board',coreThicknessMm:t}),catalog([sheet(t)]));
    assert.equal(weak.ok,true);
    assert.equal(weak.matchLevel,'name-only');
    assert.equal(weak.materialCatalogVerified,false);
    assert.deepEqual(weak.provisionalMatches[0].reasons,['RECIPE_ARTICLE_MISSING']);
    for (const alias of ['board\rS','Board\rs']) {
      const normalized=verify(recipe({...panel(t),material:alias}),catalog([sheet(t)]));
      assert.equal(normalized.materialCatalogVerified,false);
      assert.equal(normalized.matchLevel,'partial');
    }
  });
});

test('catalog matching rejects ambiguous articles and incomplete recipe dimensions',()=>{
  property('article ambiguity is order-independent',28,({int,shuffle})=>{
    const t=int(12,40);
    const alternatives=catalog(shuffle([sheet(t),{...sheet(t),article:'T'}]));
    const unnamed=verify(recipe({...panel(t),material:'Board'}),alternatives);
    assert.equal(unnamed.ok,false);
    assert.equal(unnamed.issues[0].code,'AMBIGUOUS_MATERIAL');
    assert.equal(unnamed.matchLevel,'failed');
    assert.equal(verify(recipe(panel(t)),alternatives).materialCatalogVerified,true);
    const mixed=catalog(shuffle([sheet(t),{...sheet(t),article:null}]));
    const bad=verify(recipe({...panel(t),material:'Board\rWRONG'}),mixed);
    assert.equal(bad.ok,false);
    assert.equal(bad.issues[0].code,'MATERIAL_ARTICLE_MISMATCH');
    for (const missing of [undefined,null,NaN,Infinity,String(t),0]) {
      const invalid=verify(recipe(panel(missing)),catalog([sheet(t)]));
      assert.equal(invalid.ok,false);
      assert.equal(invalid.materialCatalogVerified,false);
      const band={edge:'front',material:'Tape\rT',thicknessMm:1,widthMm:missing};
      const tape={name:'Tape',kind:'edge',article:'T',thicknessMm:1};
      assert.equal(verify(recipe({...panel(t),bands:[band]}),catalog([sheet(t),tape])).ok,false);
    }
  });
  assert.equal(verify({assemblies:[]},catalog([sheet(16)])).materialCatalogVerified,false);
});

test('material exports keep inferred gauges provisional and reject conflicting entries',()=>{
  property('declared versus inferred thickness',20,({int})=>{
    const t=int(12,35),name='МДФ '+t+' мм';
    const product=recipe({material:name+'\rS',coreThicknessMm:t});
    const row=(thickness='')=>'<Material Name="'+name+'" Article="S" '+thickness+'/>';
    const xml=(...rows)=>parseMaterialXmlExport('<Materials>'+rows.join('')+'</Materials>');
    const explicit=row('Thickness="'+t+'"');
    assert.equal(verify(product,xml(explicit)).materialCatalogVerified,true);
    const inferred=verify(product,xml(row()));
    assert.equal(inferred.ok,true);
    assert.equal(inferred.matchLevel,'partial');
    assert.equal(inferred.materialCatalogVerified,false);
    assert.ok(inferred.provisionalMatches[0].reasons.includes('CATALOG_TEXT_INFERENCE'));
    const scanned=verify(product,parseFdbMaterialStrings(name));
    assert.equal(scanned.matchLevel,'name-only');
    assert.equal(scanned.materialCatalogVerified,false);
    assert.throws(()=>xml(explicit,row('Thickness="2"')),/duplicate/);
    assert.throws(()=>xml(row('Thickness="not-a-number"')),/invalid material thickness/);
    assert.throws(()=>xml(row('Thickness="0x10"')),/invalid material thickness/);
    assert.throws(()=>xml('<Material Name="'+name+'" Article="S"><Article>T</Article></Material>'),
      /conflicting XML material fields/);
    assert.throws(()=>xml('<Material Name="'+name+'\rT" Article="S"/>'),/conflicting material articles/);
  });
  const tape=parseMaterialXmlExport('<Material Name="Кромка ПВХ 1 мм" Article="PVC"/>').materials[0];
  assert.equal(tape.thicknessMm,1);
  assert.equal(tape.thicknessInferred,true);
  assert.equal(tape.enamelMarker,undefined);
});
