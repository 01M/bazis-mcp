import test from 'node:test';
import assert from 'node:assert/strict';
import {propertyAsync} from '../fixtures/property.mjs';
import {planMeasuredProject as plan, editMeasuredProject as edit, generateMeasuredDrawings as draw,
  measuredDraftPrepareInputSchema, measuredXmlVerifyInputSchema} from '../dist/measured-tools.js';

const projectId = 'measured-' + 'b'.repeat(32);
const measured = () => ({source:'synthetic compact',width:900,height:800,depth:450,
  runs:[{id:'one',width:900,levels:[{id:'body',height:800,cabinet:{depthMm:450,panelThicknessMm:16,shelfCount:0}}]}]});
const operations = [{op:'resize', moduleId:'one/body',width:920}];

test('compact is opt-in on three tools and cannot request rendered files', async () => {
  const args = {projectId,measured:measured()};
  for (const fn of [plan, edit, draw]) {
    const input = fn===edit ? {...args,operations} : args;
    const full = await fn(input);
    assert.deepEqual(await fn({...input,compact:false}),full);
    const short = await fn({...input,compact:true});
    assert.equal(short.compact,true);
    assert.equal(short.ok,full.ok);
    assert.equal(short.verdict.status,full.verdict.status);
    assert.equal(short.projectId,projectId);
    assert.ok(short.openQuestions.some(q=>q.code==='SHOP_PROFILE_NOT_CONFIGURED'));
    for (const key of ['recipe','plan','sheets','albumHtml','bom','measured','options','diff']) assert.ok(!(key in short));
    for (const key of ['engineeringApproved','productionApproved','manufacturingBlankSizesVerified','attachmentVerified']) {
      assert.equal(short[key],false);
    }
    if (fn===edit) assert.equal(short.summary.diff.panels.changed,full.diff.panels.changed.length);
    if (fn===draw) assert.equal(short.summary.verification.sheetCount,full.sheets.length);
  }
  for (const key of ['includeSvg','includeDxf','includeHtml']) {
    await assert.rejects(draw({...args,compact:true,[key]:true}),/Compact drawings cannot include/);
  }
  assert.equal(measuredDraftPrepareInputSchema.safeParse({...args,authorizeLocalLabWrite:true,compact:true}).success,false);
  assert.equal(measuredXmlVerifyInputSchema.safeParse({recipe:{},xmlText:'<xml/>',compact:true}).success,false);
  await assert.rejects(plan({...args,compact:'true'}));
});

test('compact keeps no-transfer and historical recipe verdicts distinct from verified drawings', async () => {
  const draft = measured();
  delete draft.runs[0].levels[0].cabinet;
  const pending = await plan({measured:draft,compact:true});
  assert.equal(pending.ok,false);
  assert.equal(pending.summary.totals,null);
  assert.equal(pending.openQuestions[0].id,'one/body');
  assert.equal(pending.discrepancies[0].code,'NO_TRANSFER');
  const {recipe} = await plan({measured:measured(),projectId});
  delete recipe.verdict;
  const old = await draw({recipe,compact:true});
  assert.equal(old.verdict,null);
  assert.equal(old.summary.verification.ok,true);
  assert.equal(old.openQuestions[0].code,'MISSING_DESIGN_VERDICT');
  const bad = await draw({recipe,compact:true,receipt:{projectId,inspection:{assemblies:[]}}});
  assert.equal(bad.ok,false);
  assert.equal(bad.summary.verification.ok,false);
  assert.ok(bad.discrepancies.some(q=>q.code==='MISSING_RECEIPT_PANEL' && q.identity==='one/body/side-left'));
});

test('compact plan edit and drawings retain site values, policy and catalog failures', async () => {
  const catalog = {schemaVersion:1,sourceMode:'manual',sheetLimitsConfirmed:false,engineeringApproved:false,
    productionApproved:false,manufacturingBlankSizesVerified:false,
    materials:[{name:'another board',article:'SYN',kind:'sheet',thicknessMm:16}]};
  await propertyAsync('compact-signed-site-gap',6,async ({int,pick}) => {
    const gap = int(-40,-1);
    const data = measured();
    data.site = {source:'survey',height:800+gap,commonDatum:true,minGap:2,maxGap:50};
    const args = {measured:data,projectId,compact:true,frontFacing:pick(['+Z','-Z']),
      frontEdgeBand:null,materialCatalog:catalog,shopProfile:{allowedCoreThicknessesMm:[18]}};
    for (const fn of [plan,edit,draw]) {
      const r = await fn(fn===edit ? {...args,operations} : args);
      assert.equal(r.ok,false);
      assert.equal(r.verdict.catalogOk,false);
      assert.equal(r.verdict.complianceOk,false);
      assert.equal(r.summary.frontFacing,args.frontFacing);
      assert.equal(r.discrepancies.find(d=>d.id==='site').gapMm,gap);
      assert.ok(r.discrepancies.some(d=>d.code==='NON_STANDARD_CORE_THICKNESS' && d.coreMm===16));
      assert.ok(r.discrepancies.some(d=>d.code==='UNRESOLVED_MATERIAL' && d.targetId==='one/body/side-left'));
      const hit=r.discrepancies.find(d=>d.code==='cabinet-vs-ceiling');
      assert.deepEqual(hit.ids,['one/body/side-left','one/body/side-right','one/body/top']);
      assert.equal(r.omitted.discrepancies,2);
    }
  });
});
