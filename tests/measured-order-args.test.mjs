import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {parseMeasuredDraftArgs, validateOrderInput} from '../scripts/measured-draft-args.mjs';
import {requireMeasuredMaterials} from '../scripts/measured-draft-bundle.mjs';

const cli = ['--order','order.json','--shop-profile','profile.json','--empty-seed','seed.b3d'];
const revision = '6'.repeat(40);
const profile = {preset:'standard-rf', shelfPolicy:{sideGapMm:1}};
const catalog = {materials:[{name:'Synthetic', thicknessMm:16}]};
function order() {
  return {orderId:'one',revisionId:'R2',parentRevisionId:'R1',codeRevision:revision,
    catalogVersion:'1',shopProfileVersion:'shop.1',measurements:{heightMm:800},openQuestions:[],
    intent:{measured:{source:'test'},options:{frontFacing:'-Z',shopProfile:structuredClone(profile),
      materialCatalog:structuredClone(catalog)}}};
}

test('one order rejects CLI overrides and requires local profile and seed', () => {
  const parsed = parseMeasuredDraftArgs([...cli,'--material-catalog','materials.json',
    '--catalog-manifest','fittings.json','--resident','--expires-minutes','30']);
  assert.equal(parsed.order, 'order.json');
  assert.equal(parsed.materialCatalog, 'materials.json');
  assert.equal(parsed.catalogManifest, 'fittings.json');
  assert.equal(parsed.expiresMinutes, 30);
  assert.equal(parsed.resident, true);
  assert.throws(() => parseMeasuredDraftArgs(cli.slice(0,4)), /--order/);
  assert.throws(() => parseMeasuredDraftArgs([...cli.slice(0,2), ...cli.slice(4)]), /--order/);
  for (const extra of [['--input','input.json'],['--panel-lab'],['--material','other'],
    ['--joinery','other.json'],['--no-band'],['--front-minus-z'],['--shelf-gap','0'],
    ['--display-names','ru'],['--animate'],['--allow-partial'],['--allow-compliance-warnings']])
    assert.throws(() => parseMeasuredDraftArgs([...cli, ...extra]), /--order/);
});

test('order metadata and full scope cannot supply evidence or grants', () => {
  assert.deepEqual(validateOrderInput(order(), profile), order().intent.options);
  for (const change of [o=>o.revisionId='R1', o=>o.codeRevision='deadbeef', o=>o.measurements={},
    o=>o.openQuestions=[false], o=>o.catalogVersion='', o=>o.shopProfileVersion=' ',
    o=>o.recipe=null, o=>o.productionApproved=true, o=>o.intent.allowPartial=true,
    o=>o.intent.options=[], o=>o.intent.options.catalogManifest='elsewhere',
    o=>o.intent.options.comparePanelNames='false', o=>o.intent.options.animateOpenings=1,
    o=>o.intent.options.resident=true, o=>o.intent.options.outDir='elsewhere',
    o=>o.intent.measured.orderScope='diagnostic', o=>o.intent.measured.orderScope='calibration']) {
    const input=order();
    change(input);
    assert.throws(() => validateOrderInput(input, profile));
  }
  for (const bad of [null, [], 'file']) assert.throws(() => validateOrderInput(order(), bad));
});

test('order binds revision profile and catalog independently', () => {
  const bindings={revision,materialCatalog:catalog};
  const verify = input => validateOrderInput(input,profile,bindings);
  assert.deepEqual(verify(order()),order().intent.options);
  property('order-input-pins',12,({int}) => {
    const input=order(), index=int(0,39);
    input.codeRevision=revision.slice(0,index)+'7'+revision.slice(index+1);
    assert.throws(() => verify(input), /code revision differs/);
    input.codeRevision=revision;
    const {shopProfile, materialCatalog}=input.intent.options;
    shopProfile.shelfPolicy.sideGapMm+=int(1,5);
    assert.throws(() => verify(input), /shop profile differs/);
    shopProfile.shelfPolicy.sideGapMm=1;
    materialCatalog.materials[0].thicknessMm+=int(1,10);
    assert.throws(() => verify(input), /catalog differs/);
  });
});

test('real orders require explicit material for each veneer option', () => {
  const sheet={materialName:'Sheet',frontEdgeBand:null};
  for (const key of ['veneer','doorVeneer','drawerVeneer']) {
    assert.throws(() => requireMeasuredMaterials({...sheet,[key]:{frontMm:0.5}}), /veneer material/);
    requireMeasuredMaterials({...sheet,[key]:{backMm:0.5,material:'Synthetic veneer'}});
  }
});
