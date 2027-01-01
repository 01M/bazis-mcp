import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { prepareMeasuredDraft } from '../dist/measured-tools.js';
import { verifyPreparedMeasuredDraft } from '../scripts/measured-resident-artifact.mjs';

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function sampleMeasuredInput() {
  return {
    orderScope:'diagnostic',source: 'synthetic mcp measured pipeline',
    width: 1000,
    height: 900,
    depth: 420,
    runs: [{
      id: 'm1',
      width: 1000,
      levels: [{
        id: 'cab',
        height: 900,
        cabinet: {
          panelThicknessMm: 16,
          depthMm: 420,
          plinth: { heightMm: 100, frontInsetMm: 50 },
          back: { mode: 'grooved', thicknessMm: 4, rearOffsetMm: 12, grooveDepthMm: 8 },
          sections: [
            { id: 'left', openingWidthMm: 476, shelfCount: 1, clearHeights: [376, 376] },
            { id: 'right', openingWidthMm: 476, shelfCount: 2, clearHeights: [245, 245, 246] }
          ]
        }
      }]
    }]
  };
}

function samplePanelMaterials() {
  const mdf = { material: 'МДФ 16 мм\rSYN-MDF16', coreMm: 16 };
  return {
    'm1/cab/side-left': mdf,
    'm1/cab/side-right': mdf,
    'm1/cab/bottom': mdf,
    'm1/cab/top': mdf,
    'm1/cab/plinth': mdf,
    'm1/cab/back': { material: 'ХДФ 4 мм\rSYN-HDF4', coreMm: 4 },
    'm1/cab/partition-1': mdf,
    'm1/cab/section-left-shelf-1': mdf,
    'm1/cab/section-right-shelf-1': mdf,
    'm1/cab/section-right-shelf-2': mdf
  };
}

function sampleJoinery() {
  return [{
    idPrefix: 'carc',
    catalogId: 'syn_pad16',
    sha256: 'a'.repeat(64),
    kind: 'connector',
    assembly: 'rigid',
    requiredMemberPatterns: ['SYN_PAD_16'],
    meshPolicy: 'drilling-only',
    datumMode: 'faceFace',
    panelOrder: 'edge-first',
    edgeFace: 'mid',
    seams: [
      { receiverPanelId: 'm1/cab/side-left', edgePanelId: 'm1/cab/bottom' },
      { receiverPanelId: 'm1/cab/side-right', edgePanelId: 'm1/cab/bottom' }
    ],
    zOffsetsFromFrontMm: [70, 320],
    localBores: [
      { target: 'receiver', fromFace: 'mating', d: 5, t: 11, drillMode: 2 },
      { target: 'edge', fromFace: 'mating', d: 8, t: 24, drillMode: 2 }
    ]
  }];
}

function sampleCatalog() {
  return {
    schemaVersion: 1,
    sourceMode: 'manual',
    sheetLimitsConfirmed: false,
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    materials: [
      { name: 'МДФ 16 мм', article: 'SYN-MDF16', kind: 'sheet', thicknessMm: 16 },
      { name: 'ХДФ 4 мм', article: 'SYN-HDF4', kind: 'sheet', thicknessMm: 4 },
      { name: 'Кромка ПВХ 1 мм', article: 'SYN-EDGE1', kind: 'edge', thicknessMm: 1 }
    ]
  };
}

function buildMatchingXml(recipe) {
  const panelXml = [];
  let pos = 1;
  for (const asm of recipe.assemblies) {
    for (const p of asm.panels) {
      const lengthMm = p.faceSizeMm[0];
      const widthMm = p.faceSizeMm[1];
      const band = (p.bands ?? [])[0] ?? null;
      const bandOnY = band && Math.abs(band.lengthMm - widthMm) < 0.01 && Math.abs(band.lengthMm - lengthMm) > 0.01;
      const cutLengthMm = band && bandOnY ? lengthMm - band.thicknessMm : lengthMm;
      const cutWidthMm = band && !bandOnY ? widthMm - band.thicknessMm : widthMm;
      // The +Z sample has a right edge on each upright and a bottom edge on each horizontal.
      const slot = /^(side|partition)-/.test(p.panelId) ? 2 : 4;
      const bandsXml = band
        ? `<СписокКромок${slot}><Кромка><Наименование>${band.material}</Наименование><ДлинаБезСвеса>${band.lengthMm}</ДлинаБезСвеса><Ширина>${band.widthMm}</Ширина><Толщина>${band.thicknessMm}</Толщина><Подрезать>Y</Подрезать></Кромка></СписокКромок${slot}>`
        : '';
      const groovesXml = (p.grooves ?? []).length
        ? `<СписокПазов>${p.grooves.map(g => {
            const gLen = Math.round((g.endMm - g.startMm) * 1000) / 1000;
            return `<Паз><Тип>Паз</Тип><Название>${g.name}</Название><Обозначение>${g.sign}</Обозначение><Количество>1</Количество><Длина>${gLen}</Длина><Ширина>${g.widthMm}</Ширина><Глубина>${g.depthMm}</Глубина></Паз>`;
          }).join('')}</СписокПазов>`
        : '';
      panelXml.push(
        `<Объект>` +
          `<ТипОбъекта>Панель</ТипОбъекта>` +
          `<Наименование>${p.name}</Наименование>` +
          `<Позиция>${pos++}</Позиция>` +
          `<Обозначение>${p.designation}</Обозначение>` +
          `<Количество>1</Количество>` +
          `<Длина_готовой_детали>${lengthMm}</Длина_готовой_детали>` +
          `<Ширина_готовой_детали>${widthMm}</Ширина_готовой_детали>` +
          `<Длина_детали_без_облицовки>${cutLengthMm}</Длина_детали_без_облицовки>` +
          `<Ширина_детали_без_облицовки>${cutWidthMm}</Ширина_детали_без_облицовки>` +
          `<ОбщаяТолщина>${p.finishedThicknessMm}</ОбщаяТолщина>` +
          `<Прямоугольная>Y</Прямоугольная>` +
          `<ОсновнойМатериал><Наименование>${p.material}</Наименование><Толщина>${p.coreThicknessMm}</Толщина></ОсновнойМатериал>` +
          bandsXml +
          groovesXml +
        `</Объект>`
      );
    }
  }
  return `<?xml version="1.0" encoding="utf-8"?><Проект><Изделие><СписокЭлементов>${panelXml.join('')}</СписокЭлементов></Изделие></Проект>`;
}

test('MCP stdio exposes measured planning, XML verification and scoped lab preparation tools', async () => {
  const tempRoot = fs.realpathSync(await mkdtemp(path.join(tmpdir(), 'bazis-mcp-measured-')));
  const launcher = `import { serveStdio } from '@modelcontextprotocol/server/stdio';\nimport { createServer } from './dist/mcp-server.js';\nawait serveStdio(() => createServer());`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', launcher], {
    env: { ...process.env, HOME: tempRoot, USERPROFILE: tempRoot, LOCALAPPDATA: tempRoot },
    stdio: ['pipe', 'pipe', 'pipe']
  });
  child.stderr.resume();
  const exited = once(child, 'close');
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let id = 0;
  async function call(method, params = {}) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n');
    const line = await lines.next();
    assert.equal(line.done, false);
    const reply = JSON.parse(line.value);
    assert.equal(reply.id, id);
    return reply;
  }
  const watchdog = setTimeout(() => child.kill(), 12000);
  try {
    const init = await call('initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'measured-mcp-test', version: '1' }
    });
    assert.equal(init.result.protocolVersion, '2025-11-25');
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');

    // 1. Plan measured project with plinth + grooved back + sections + in-memory material catalog
    const plannedReply = await call('tools/call', {
      name: 'bazis_plan_measured_project',
      arguments: {
        measured: sampleMeasuredInput(),
        materialByPanel: samplePanelMaterials(),
        frontEdgeBand: { thicknessMm: 1, material: 'Кромка ПВХ 1 мм\rSYN-EDGE1' },
        materialCatalog: sampleCatalog(),
        frontFacing: '+Z'
      }
    });
    assert.equal(plannedReply.result.isError ?? false, false);
    const planned = JSON.parse(plannedReply.result.content[0].text);
    assert.equal(planned.ok, true);
    assert.equal(planned.recipe.totals.panels, 10);
    assert.equal(planned.recipe.totals.grooves, 4);
    assert.equal(planned.materialCatalogReport.ok, true);
    assert.equal(planned.engineeringApproved, false);
    assert.equal(planned.productionApproved, false);
    assert.equal(planned.manufacturingBlankSizesVerified, false);
    assert.equal(planned.attachmentVerified, false);

    // Compact changes only the response on the three read-only project tools.
    const names = ['bazis_plan_measured_project','bazis_edit_measured_project','bazis_generate_measured_drawings'];
    const listed = (await call('tools/list')).result.tools;
    const revisionTool = 'bazis_check_order_revision';
    assert.deepEqual(listed.filter(t=>t.inputSchema.properties?.compact).map(t=>t.name).sort(),[...names,'bazis_review_order',revisionTool].sort());
    assert.equal(listed.find(t=>t.name===revisionTool).annotations.readOnlyHint,true);
    const {revisionFixture} = await import('../fixtures/order-revision.mjs');
    const revision = revisionFixture();
    revision.current.b3d.bytes++;
    for (const compact of [false,true]) {
      const reply = await call('tools/call',{name:revisionTool,arguments:{...revision,compact}});
      const result = JSON.parse(reply.result.content[0].text);
      assert.equal(result.ok,false);
      assert.deepEqual(result.artifacts.album.reasons,['b3d.changed']);
      assert.equal(result.attachmentVerified,false);
      assert.equal('orderId' in result,!compact);
    }
    const badPassport = await call('tools/call',{name:revisionTool,arguments:{...revision,passport:{},compact:true}});
    assert.equal(badPassport.result.isError,true);
    assert.equal(JSON.parse(badPassport.result.content[0].text).code,'INVALID_ORDER_REVISION');
    const {sampleOrder} = await import('../fixtures/order-review.mjs');
    const {recipe,receipt,snapshot} = sampleOrder();
    const review = async args => (await call('tools/call',{name:'bazis_review_order',arguments:args})).result;
    assert.equal(listed.find(t=>t.name==='bazis_review_order').annotations.readOnlyHint,true);
    for (const compact of [false,true]) {
      const audit = JSON.parse((await review({snapshot,compact})).content[0].text);
      assert.equal(audit.summary.panels,6);
      assert.equal(audit.productionApproved,false);
      const diff = JSON.parse((await review({snapshot,base:{recipe,receipt},nextRecipe:recipe,compact})).content[0].text);
      assert.equal(diff.summary.unchanged,6);
      assert.equal(diff.rows.length,compact?0:6);
      assert.equal(diff.attachmentVerified,false);
    }
    const invalidReview = await review({snapshot:{},compact:true});
    assert.equal(invalidReview.isError,true);
    assert.equal(JSON.parse(invalidReview.content[0].text).code,'INVALID_ORDER_REVIEW');
    for (const name of names) {
      const args = {measured:sampleMeasuredInput(),compact:true};
      if (name===names[1]) args.operations=[{op:'setMaterial',material:'New board'}];
      const reply = await call('tools/call',{name,arguments:args});
      assert.equal(reply.result.isError ?? false,false,reply.result.content[0].text);
      const result = JSON.parse(reply.result.content[0].text);
      assert.equal(result.compact,true);
      assert.equal(result.summary.totals.panels,10);
      assert.equal(result.productionApproved,false);
      assert.ok(!result.recipe && !result.sheets && !result.measured);
    }
    const denied = await call('tools/call',{name:names[2],arguments:{
      measured:sampleMeasuredInput(),compact:true,includeHtml:true}});
    assert.equal(denied.result.isError,true);
    const invalid = await call('tools/call',{name:names[1],arguments:{
      measured:sampleMeasuredInput(),compact:true,operations:Array.from({length:32},()=>({op:'bad'}))}});
    assert.equal(invalid.result.isError,true);
    const message = JSON.parse(invalid.result.content[0].text);
    assert.equal(message.code,'INVALID_MEASURED_EDIT');
    assert.equal(message.truncated,true);
    assert.equal(message.message.length,512);
    assert.equal(message.productionApproved,false);

    // 1b. Plan measured project WITH joinery compilation over MCP stdio
    const joinedReply = await call('tools/call', {
      name: 'bazis_plan_measured_project',
      arguments: {
        measured: sampleMeasuredInput(),
        materialByPanel: samplePanelMaterials(),
        joinery: sampleJoinery(),
        frontEdgeBand: { thicknessMm: 1, material: 'Кромка ПВХ 1 мм\rSYN-EDGE1' },
        materialCatalog: sampleCatalog(),
        frontFacing: '+Z'
      }
    });
    assert.equal(joinedReply.result.isError ?? false, false, joinedReply.result.content[0].text);
    const joined = JSON.parse(joinedReply.result.content[0].text);
    assert.equal(joined.ok, true);
    assert.equal(joined.recipe.totals.fittings, 4);
    assert.equal(joined.recipe.totals.calculatedHoles, 8);
    assert.equal(joined.attachmentVerified, false);

    // Unresolved material fails materialCatalog check cleanly without claiming approval
    const badCatReply = await call('tools/call', {
      name: 'bazis_plan_measured_project',
      arguments: {
        measured: sampleMeasuredInput(),
        materialName: 'Неизвестный МДФ 16 мм',
        frontEdgeBand: null,
        materialCatalog: sampleCatalog()
      }
    });
    assert.equal(badCatReply.result.isError ?? false, false);
    const badCat = JSON.parse(badCatReply.result.content[0].text);
    assert.equal(badCat.ok, false);
    assert.equal(badCat.materialCatalogReport.ok, false);

    // Invalid measured spec returns structured MCP tool error
    const invalidReply = await call('tools/call', {
      name: 'bazis_plan_measured_project',
      arguments: {
        measured: { source: 'bad', width: -10, height: 800, depth: 400, runs: [] }
      }
    });
    assert.equal(invalidReply.result.isError, true);
    assert.equal(JSON.parse(invalidReply.result.content[0].text).code, 'INVALID_MEASURED_PROJECT');
    for (const [name, args, expected] of [
      ['bazis_edit_measured_project', { measured: sampleMeasuredInput(), operations: [{ op: 'unknown' }] }, 'INVALID_MEASURED_EDIT'],
      ['bazis_verify_measured_xml', { recipe: {}, xmlText: '<invalid/>' }, 'INVALID_MEASURED_XML'],
      ['bazis_generate_measured_drawings', { recipe: {} }, 'INVALID_MEASURED_DRAWINGS']
    ]) {
      const { result } = await call('tools/call', { name, arguments: args });
      assert.equal(result.isError, true);
      assert.equal(JSON.parse(result.content[0].text).code, expected);
    }

    // 2. Verify production XML including <СписокПазов><Паз>
    const xmlText = buildMatchingXml(planned.recipe);
    const xmlReply = await call('tools/call', {
      name: 'bazis_verify_measured_xml',
      arguments: {
        recipe: planned.recipe,
        xmlText,
        failOnZeroWidthProfiles: true
      }
    });
    assert.equal(xmlReply.result.isError ?? false, false, xmlReply.result.content[0].text);
    const verdict = JSON.parse(xmlReply.result.content[0].text);
    assert.equal(verdict.ok, true, JSON.stringify(verdict.issues));
    assert.equal(verdict.edgeSideStatus, 'verified');
    assert.equal(verdict.totals.expectedGrooves, 4);
    assert.equal(verdict.totals.xmlGrooves, 4);
    assert.equal(verdict.engineeringApproved, false);
    assert.equal(verdict.productionApproved, false);
    assert.equal(verdict.manufacturingBlankSizesVerified, false);
    assert.equal(verdict.attachmentVerified, false);

    const byHandle = await call('tools/call', {name:'bazis_verify_measured_xml', arguments:{
      draftHandle:planned.draftHandle, revision:planned.revision, measuredSha256:planned.measuredSha256,
      xmlText, failOnZeroWidthProfiles:true
    }});
    assert.deepEqual(JSON.parse(byHandle.result.content[0].text),verdict);
    const unauthorized = await call('tools/call',{name:'bazis_prepare_measured_draft',
      arguments:{draftHandle:planned.draftHandle}});
    assert.equal(unauthorized.result.isError,true);
    const pinned = await call('tools/call',{name:'bazis_prepare_measured_draft',arguments:{
      draftHandle:planned.draftHandle,authorizeLocalLabWrite:true,
      fixtureBase64:Buffer.from('foreign').toString('base64')
    }});
    assert.equal(JSON.parse(pinned.result.content[0].text).code,'INVALID_SYNTHETIC_FIXTURE');

    const badXmlReply = await call('tools/call', {
      name: 'bazis_verify_measured_xml',
      arguments: {
        recipe: planned.recipe,
        xmlText: xmlText.replace('<Глубина>8</Глубина>', '<Глубина>5</Глубина>')
      }
    });
    assert.equal(badXmlReply.result.isError ?? false, false);
    assert.equal(JSON.parse(badXmlReply.result.content[0].text).ok, false);

    // 3. Prepare tool enforces explicit authorization and pinned synthetic fixture
    const wrongFixReply = await call('tools/call', {
      name: 'bazis_prepare_measured_draft',
      arguments: {
        authorizeLocalLabWrite: true,
        measured: sampleMeasuredInput(),
        frontEdgeBand: null,
        fixtureBase64: Buffer.from('BZ85 wrong fixture').toString('base64')
      }
    });
    assert.equal(wrongFixReply.result.isError, true);
    assert.equal(JSON.parse(wrongFixReply.result.content[0].text).code, 'INVALID_SYNTHETIC_FIXTURE');

    const missingFixReply = await call('tools/call', {
      name: 'bazis_prepare_measured_draft',
      arguments: {
        authorizeLocalLabWrite: true,
        measured: sampleMeasuredInput(),
        frontEdgeBand: null
      }
    });
    assert.equal(missingFixReply.result.isError, true);
    assert.equal(JSON.parse(missingFixReply.result.content[0].text).code, 'MISSING_SYNTHETIC_FIXTURE');
  } finally {
    clearTimeout(watchdog);
    child.stdin.end();
    await exited;
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('MCP empty preparation takes only a locally configured seed and copies it to fresh standalone and resident runs',async t=>{
  const home=fs.realpathSync.native(await mkdtemp(path.join(tmpdir(),'measured-mcp-seed-')));
  const saved={LOCALAPPDATA:process.env.LOCALAPPDATA,BAZIS_EMPTY_SEED:process.env.BAZIS_EMPTY_SEED};
  t.after(async()=>{
    for(const [key,value] of Object.entries(saved)){
      if(value===undefined) delete process.env[key];
      else process.env[key]=value;
    }
    await rm(home,{recursive:true,force:true});
  });
  process.env.LOCALAPPDATA=home;
  delete process.env.BAZIS_EMPTY_SEED;
  const revision='7'.repeat(40),pin={revisionOverride:revision};
  const args={authorizeLocalLabWrite:true,emptySeed:true,measured:sampleMeasuredInput(),
    materialByPanel:samplePanelMaterials(),frontEdgeBand:null};
  await assert.rejects(prepareMeasuredDraft(args,pin),{code:'INVALID_EMPTY_SEED'});
  const data=Buffer.from('BZ85 synthetic MCP seed');
  const seed=path.join(home,'empty.b3d');
  fs.writeFileSync(seed,data);
  process.env.BAZIS_EMPTY_SEED=seed;
  for(const override of [{authorizeLocalLabWrite:false},{emptySeed:seed},{seedPath:seed},
    {fixtureBase64:data.toString('base64')},{frontEdgeBand:undefined},{materialByPanel:undefined}])
    await assert.rejects(prepareMeasuredDraft({...args,...override},pin));
  const lab=path.join(home,'BazisMcpLab');
  assert.equal(fs.existsSync(lab),false);
  for(const resident of [false,true]){
    const m=await prepareMeasuredDraft({...args,resident},pin);
    assert.equal(m.revision,revision);
    assert.equal(m.runDirectory,path.join(lab,m.projectId));
    assert.deepEqual(m.emptySeed,{bytes:data.length,sha256:sha256(data)});
    assert.equal(Object.hasOwn(m,'fixture'),false);
    assert.deepEqual(fs.readFileSync(m.startModelPath),data);
    if(resident)assert.equal(verifyPreparedMeasuredDraft(lab,m.runDirectory,revision,{unconsumed:true}).grantSha256,m.grantSha256);
  }
  assert.deepEqual(fs.readFileSync(seed),data);
});

test('prepareMeasuredDraft writes verified standalone and resident packages strictly inside LOCALAPPDATA\\BazisMcpLab', async () => {
  const tempRoot = fs.realpathSync(await mkdtemp(path.join(tmpdir(), 'bazis-mcp-prep-')));
  const prevLocal = process.env.LOCALAPPDATA;
  process.env.LOCALAPPDATA = tempRoot;
  try {
    const fixtureBuf = Buffer.from('BZ85 synthetic mcp fixture payload');
    const fixturePin = { bytes: fixtureBuf.length, sha256: sha256(fixtureBuf) };
    const revision = 'b'.repeat(40);

    const standalone = await prepareMeasuredDraft({
      authorizeLocalLabWrite: true,
      measured: sampleMeasuredInput(),
      materialByPanel: samplePanelMaterials(),
      frontEdgeBand: { thicknessMm: 1, material: 'Кромка ПВХ 1 мм\rSYN-EDGE1' },
      materialCatalog: sampleCatalog(),
      fixtureBase64: fixtureBuf.toString('base64'),
      frontFacing: '+Z'
    }, { expectedFixture: fixturePin });

    assert.equal(standalone.engineeringApproved, false);
    assert.equal(standalone.productionApproved, false);
    assert.equal(standalone.manufacturingBlankSizesVerified, false);
    assert.equal(standalone.attachmentVerified, false);
    assert.equal(path.dirname(standalone.runDirectory).toLowerCase(), path.join(tempRoot, 'BazisMcpLab').toLowerCase());
    assert.equal(fs.existsSync(path.join(standalone.runDirectory, 'measured-grant.json')), false);

    // Resident mode discovers the already-pinned synthetic fixture from BazisMcpLab automatically
    const resident = await prepareMeasuredDraft({
      authorizeLocalLabWrite: true,
      resident: true,
      measured: sampleMeasuredInput(),
      materialByPanel: samplePanelMaterials(),
      frontEdgeBand: { thicknessMm: 1, material: 'Кромка ПВХ 1 мм\rSYN-EDGE1' },
      materialCatalog: sampleCatalog(),
      expiresMinutes: 45,
      frontFacing: '+Z'
    }, { expectedFixture: fixturePin, revisionOverride: revision });

    assert.equal(resident.resident, true);
    assert.equal(resident.revision, revision);
    assert.match(resident.grantSha256, /^[a-f0-9]{64}$/);
    const lab = path.join(tempRoot, 'BazisMcpLab');
    const verified = verifyPreparedMeasuredDraft(lab, resident.runDirectory, revision, {
      unconsumed: true,
      expectedFixture: fixturePin
    });
    assert.equal(verified.grantSha256, resident.grantSha256);
    assert.equal(verified.manifest.totals.grooves, 4);

    // Resident mode refuses > 60-minute TTL
    await assert.rejects(
      prepareMeasuredDraft({
        authorizeLocalLabWrite: true,
        resident: true,
        measured: sampleMeasuredInput(),
        frontEdgeBand: null,
        expiresMinutes: 61
      }, { expectedFixture: fixturePin, revisionOverride: revision }),
      /between 1 and 60/
    );
  } finally {
    if (prevLocal === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = prevLocal;
    await rm(tempRoot, { recursive: true, force: true });
  }
});
