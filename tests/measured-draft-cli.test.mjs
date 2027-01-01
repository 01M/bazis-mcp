import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { planMeasured } from '../scripts/measured-design.mjs';
import { compileMeasuredDraftRecipe } from '../scripts/measured-draft-plan.mjs';
import { prepareMeasuredDraftDirectory } from '../scripts/measured-draft-bundle.mjs';
import { prepareMeasuredArgs } from '../scripts/Prepare-MeasuredDraft.mjs';
import { parseMeasuredBazisXml } from '../scripts/Verify-MeasuredXml.mjs';
import { verifyMeasuredXmlAgainstRecipe } from '../scripts/measured-xml-verify.mjs';
import { prepareMeasuredDraft } from '../dist/measured-tools.js';

const cliPath = fileURLToPath(new URL('../scripts/Prepare-MeasuredDraft.mjs', import.meta.url));

function makeTempDir() {
  // The empty-seed reader requires the expanded spelling of Windows TEMP.
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'bazis-mdraft-')));
  return { dir, close: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('MCP and Prepare-MeasuredDraft CLI write identical shelf geometry for profile and explicit zero', async t => {
  const tmp = makeTempDir();
  const saved = { LOCALAPPDATA: process.env.LOCALAPPDATA, BAZIS_EMPTY_SEED: process.env.BAZIS_EMPTY_SEED };
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    tmp.close();
  });
  const seed = path.join(tmp.dir, 'empty.b3d');
  const input = path.join(tmp.dir, 'input.json');
  const profile = path.join(tmp.dir, 'shop.json');
  const measured = { orderScope:'diagnostic',source: 'synthetic shelf', width: 834, height: 800, depth: 380,
    runs: [{ id: 'bay', width: 834, levels: [{ id: 'unit', height: 800,
      cabinet: { panelThicknessMm: 16, depthMm: 380, shelfCount: 1 } }] }] };
  const shopProfile = { preset: 'standard-rf', shelfPolicy: { sideGapMm: 1 } };
  fs.writeFileSync(seed, 'BZ85 synthetic shelf seed');
  fs.writeFileSync(input, JSON.stringify(measured));
  fs.writeFileSync(profile, JSON.stringify(shopProfile));
  process.env.LOCALAPPDATA = tmp.dir;
  process.env.BAZIS_EMPTY_SEED = seed;
  const revision = '7'.repeat(40);
  const shelf = ({ runDirectory }) => JSON.parse(fs.readFileSync(path.join(runDirectory, 'recipe.json'), 'utf8'))
    .assemblies[0].panels.find(p => p.role === 'shelf');
  for (const [flags, overrides, width] of [
    [[], {}, 800],
    [['--removable-shelf-side-gap', '0'], { removableShelfSideGapMm: 0 }, 802],
    [['--shelf-gap', '1.25'], { removableShelfSideGapMm: 1.25 }, 799.5]
  ]) {
    const cli = prepareMeasuredArgs(['--resident', '--empty-seed', seed, '--input', input,
      '--shop-profile', profile, '--material', 'Sheet', '--no-band', ...flags], () => revision);
    const mcp = await prepareMeasuredDraft({ authorizeLocalLabWrite: true, resident: true, emptySeed: true,
      measured, shopProfile, materialName: 'Sheet', frontEdgeBand: null, ...overrides }, { revisionOverride: revision });
    const panel = shelf(mcp);
    assert.equal(panel.faceSizeMm[0], width);
    assert.deepEqual(shelf(cli), panel);
  }
});

test('MCP and CLI carry display labels into the recipe and match measured XML user properties', async t => {
  const tmp=makeTempDir();
  const saved={LOCALAPPDATA:process.env.LOCALAPPDATA,BAZIS_EMPTY_SEED:process.env.BAZIS_EMPTY_SEED};
  t.after(()=>{
    for (const [key,value] of Object.entries(saved)) {
      if (value===undefined) delete process.env[key];
      else process.env[key]=value;
    }
    tmp.close();
  });
  const write=(filename,value)=>{
    const target=path.join(tmp.dir,filename);
    fs.writeFileSync(target,typeof value==='string'?value:JSON.stringify(value));
    return target;
  };
  process.env.LOCALAPPDATA=tmp.dir;
  const seed=process.env.BAZIS_EMPTY_SEED=write('empty.b3d','BZ85 synthetic labels');
  const measured={orderScope:'diagnostic',source:'Synthetic labels',width:600,height:800,depth:360,
    runs:[{id:'a',width:600,levels:[{id:'b',height:800,cabinet:{depthMm:360,panelThicknessMm:16,shelfCount:1}}]}]};
  const displayNameByPanel={'a/b/side-left':'Боковина','a/b/side-right':'Боковина'};
  const displayNameByAssembly={'a/b':'Шкаф'};
  const revision='7'.repeat(40);
  const cli=prepareMeasuredArgs(['--resident','--empty-seed',seed,'--material','МДФ','--no-band',
    '--input',write('input.json',measured),'--display-names','ru','--group-by-geometry',
    '--display-name-by-panel',write('panels.json',displayNameByPanel),
    '--display-name-by-assembly',write('modules.json',displayNameByAssembly)],()=>revision);
  const mcp=await prepareMeasuredDraft({authorizeLocalLabWrite:true,resident:true,emptySeed:true,
    measured,materialName:'МДФ',frontEdgeBand:null,displayNames:'ru',displayNameByPanel,displayNameByAssembly,
    comparePanelNames:false},{revisionOverride:revision});
  const read=({runDirectory})=>JSON.parse(fs.readFileSync(path.join(runDirectory,'recipe.json'),'utf8'));
  const recipe=read(cli);
  assert.deepEqual(recipe.assemblies,read(mcp).assemblies);
  const [a]=recipe.assemblies;
  assert.equal(a.displayName,'Шкаф');
  assert.equal(a.panels.find(p=>p.panelId==='top').displayName,'Крыша');
  assert.equal(a.panels.find(p=>p.panelId==='side-right').displayName,'Боковина');
  const rows=a.panels.map(p=>`<Объект><ТипОбъекта>Панель</ТипОбъекта><Наименование>${p.displayName}</Наименование>
    <ПользовательскиеСвойства><Свойство><Имя>bazis-mcp.measured.identity</Имя>
    <Значение>${p.identity}</Значение></Свойство></ПользовательскиеСвойства>
    <Обозначение>${p.designation}</Обозначение><Количество>1</Количество>
    <Прямоугольная>Y</Прямоугольная><ОсновнойМатериал><Толщина>${p.coreThicknessMm}</Толщина><Наименование>МДФ</Наименование></ОсновнойМатериал>
    <Длина>${p.faceSizeMm[0]}</Длина><Ширина>${p.faceSizeMm[1]}</Ширина><Толщина>16</Толщина></Объект>`);
  const xml='<Проект><Изделие><СписокЭлементов>'+rows.join('')+'</СписокЭлементов></Изделие></Проект>';
  assert.ok(verifyMeasuredXmlAgainstRecipe(recipe,parseMeasuredBazisXml(xml)).ok);
  const forged=xml.replace('<Значение>a/b/side-right','<Значение>a/b/side-left');
  assert.equal(verifyMeasuredXmlAgainstRecipe(recipe,parseMeasuredBazisXml(forged)).ok,false);
});

test('planMeasured integrates with compileMeasuredDraftRecipe and prepareMeasuredDraftDirectory on disk', () => {
  const tmp = makeTempDir();
  try {
    const input = {
      orderScope:'diagnostic',source: 'synthetic integrated elevation',
      width: 1200,
      height: 800,
      depth: 400,
      runs: [
        {
          id: 'left',
          width: 600,
          levels: [
            {
              id: 'low',
              height: 800,
              cabinet: {
                panelThicknessMm: 16,
                depthMm: 374,
                shelfCount: 2,
                clearHeights: [240.5, 240.5, 255],
                front: { thickness: 24, gap: 2, source: 'synthetic front allowance' }
              }
            }
          ]
        },
        {
          id: 'right',
          width: 600,
          levels: [
            {
              id: 'low',
              height: 800,
              cabinet: {
                panelThicknessMm: 16,
                depthMm: 374,
                shelfCount: 1,
                clearHeights: [376, 376],
                front: { thickness: 24, gap: 2, source: 'synthetic front allowance' }
              }
            }
          ]
        }
      ]
    };

    const plan = planMeasured(input);
    const shopProfile = {
      name: 'Synthetic shop',
      allowedCoreThicknessesMm: [16, 18, 22, 24],
      minRemovableShelfSideGapMm: 1.0,
      maxSheetLengthMm: 2750,
      maxSheetWidthMm: 2050
    };

    const { recipe, compliance } = compileMeasuredDraftRecipe(plan, {
      projectId: 'measured-' + 'd'.repeat(32),
      removableShelfSideGapMm: 1.25,
      shopProfile
    });
    assert.equal(compliance.ok, true);
    assert.equal(recipe.totals.assemblies, 2);
    assert.equal(recipe.totals.panels, 11);

    const fixtureBytes = Buffer.from('BZ85 synthetic test fixture bytes');
    const expectedFixture = {
      bytes: fixtureBytes.length,
      sha256: crypto.createHash('sha256').update(fixtureBytes).digest('hex')
    };

    const outDir = path.join(tmp.dir, 'run-ok');
    const manifest = prepareMeasuredDraftDirectory({
      outDir,
      plan,
      recipe,
      compliance,
      fixtureBytes,
      expectedFixture
    });

    assert.equal(manifest.projectId, recipe.projectId);
    assert.equal(manifest.complianceOk, true);
    assert.equal(manifest.engineeringApproved, false);
    assert.equal(manifest.productionApproved, false);
    for (const file of ['Start-MeasuredDraft.b3d', 'Build-MeasuredDraft.js', 'plan.json', 'compliance-report.json', 'recipe.json', 'manifest.json']) {
      assert.equal(fs.existsSync(path.join(outDir, file)), true, `Missing prepared file ${file}`);
    }
    const scriptText = fs.readFileSync(manifest.scriptPath, 'utf8');
    assert.equal(crypto.createHash('sha256').update(scriptText).digest('hex'), manifest.scriptSha256);

    // Compliance failure blocks preparation unless explicitly overridden.
    const badProfile = { ...shopProfile, minRemovableShelfSideGapMm: 2.0 };
    const failed = compileMeasuredDraftRecipe(plan, {
      projectId: 'measured-' + 'e'.repeat(32),
      removableShelfSideGapMm: 1.25,
      shopProfile: badProfile
    });
    assert.equal(failed.compliance.ok, false);
    assert.throws(() => prepareMeasuredDraftDirectory({
      outDir: path.join(tmp.dir, 'run-blocked'),
      plan,
      recipe: failed.recipe,
      compliance: failed.compliance,
      fixtureBytes,
      expectedFixture
    }), /Compliance failed/);

    const overridden = prepareMeasuredDraftDirectory({
      outDir: path.join(tmp.dir, 'run-override'),
      plan,
      recipe: failed.recipe,
      compliance: failed.compliance,
      fixtureBytes,
      expectedFixture,
      complianceOverride: true
    });
    assert.equal(overridden.complianceOk, false);
    assert.equal(overridden.complianceOverride, true);
    assert.ok(overridden.shopIssueCount > 0);
  } finally {
    tmp.close();
  }
});

test('Prepare-MeasuredDraft.mjs CLI strictly rejects non-pinned or customer B3D fixtures', () => {
  const tmp = makeTempDir();
  try {
    const inputPath = path.join(tmp.dir, 'measured.json');
    const fakeFixturePath = path.join(tmp.dir, 'customer.b3d');
    const outDir = path.join(tmp.dir, 'out');
    fs.writeFileSync(inputPath, JSON.stringify({
      source: 'synthetic cli test',
      width: 600,
      height: 800,
      depth: 400,
      runs: [
        {
          id: 'r1',
          width: 600,
          levels: [
            { id: 'low', height: 800, cabinet: { panelThicknessMm: 16, depthMm: 380, shelfCount: 1 } }
          ]
        }
      ]
    }));
    fs.writeFileSync(fakeFixturePath, Buffer.from('BZ85 customer model must be refused'));

    assert.throws(() => {
      execFileSync(process.execPath, [
        cliPath,
        '--input', inputPath,
        '--out', outDir,
        '--fixture', fakeFixturePath
      ], { encoding: 'utf8', stdio: 'pipe' });
    });
    assert.equal(fs.existsSync(outDir), false);
  } finally {
    tmp.close();
  }
});

import {catalogBytes,fittingSite} from '../fixtures/measured-fittings.mjs';

test('measured input binds catalog grant privately with mixed shelves and inset rear',()=>{
  const tmp=makeTempDir();
  try {
    const site=fittingSite();
    site.panelIds=site.panelIds.map(id=>'r/'+id);
    site.bores[0].panelId=site.panelIds[0];
    const plan=planMeasured({orderScope:'diagnostic',source:'synthetic catalog',width:600,height:800,depth:380,fittings:[site],
      runs:[{id:'r',width:600,levels:[{id:'a',height:800,cabinet:{depthMm:380,panelThicknessMm:16,
        shelfThicknessMm:25,shelfCount:1,clearHeights:[376,367],back:{mode:'inset',thicknessMm:10}}}]}]});
    const {recipe,compliance}=compileMeasuredDraftRecipe(plan,{removableShelfSideGapMm:1.25,shopProfile:{
      allowedCoreThicknessesMm:[16,25,10],maxUnsupportedShelfSpanMm:{25:1000}}});
    const filename=path.join(tmp.dir,'test.f3d');
    fs.writeFileSync(filename,catalogBytes);
    const fixtureBytes=Buffer.from('synthetic pinned fixture');
    const config={outDir:path.join(tmp.dir,'build'),plan,recipe,compliance,fixtureBytes,
      expectedFixture:{bytes:fixtureBytes.length,sha256:crypto.createHash('sha256').update(fixtureBytes).digest('hex')}};
    assert.throws(()=>prepareMeasuredDraftDirectory(config),/manifest inventory/);
    assert.equal(fs.existsSync(config.outDir),false);
    const m=prepareMeasuredDraftDirectory({...config,catalogManifest:[{catalogId:'demo',filename}]});
    assert.equal(m.totals.fittings,1);
    assert.equal(m.totals.calculatedHoles,1);
    assert.ok(fs.readFileSync(m.scriptPath,'utf8').includes(JSON.stringify(filename)));
    assert.ok(!JSON.stringify(recipe).includes('test.f3d'));
  } finally {tmp.close();}
});

test('multi-module door + MOVENTO drawer plan writes kinematics-report.json and enforces 86-degree limiter', () => {
  const tmp = makeTempDir();
  try {
    const baseSpec = (doorLimiters) => ({
      orderScope:'diagnostic',source: 'Stage 5 multi-module combo test',
      width: 1226, height: 800, depth: 400,
      kinematics: { enforce: true, doorMaxAngleDeg: 110, ...(doorLimiters ? { doorLimiters } : {}) },
      runs: [
        { id: 'left', width: 600, levels: [{ id: 'cab', height: 800, cabinet: {
          panelThicknessMm: 16, shelfThicknessMm: 25, depthMm: 380, shelfCount: 1, clearHeights: [376, 367],
          back: { mode: 'inset', thicknessMm: 10 },
          doors: { mode: 'overlay-double', thicknessMm: 18, gapMm: 2, perimeterGapMm: 2, centerGapMm: 2 }
        } }] },
        { id: 'div', width: 26, levels: [{ id: 'cab', height: 800, reserve: true }] },
        { id: 'right', width: 600, levels: [{ id: 'cab', height: 800, cabinet: {
          panelThicknessMm: 16, shelfThicknessMm: 25, depthMm: 380, shelfCount: 1, clearHeights: [500, 243],
          back: { mode: 'inset', thicknessMm: 10 },
          drawers: [
            { id: 'd1', runner: 'blum-movento-760h', nominalLengthMm: 350, boxBottomYmm: 40, boxHeightMm: 150,
              sideThicknessMm: 16, frontBackThicknessMm: 16, bottomThicknessMm: 16, bottomRecessMm: 12,
              front: { mode: 'overlay', bottomYmm: 2, heightMm: 220, thicknessMm: 18, gapMm: 2, perimeterGapMm: 2 } },
            { id: 'd2', runner: 'blum-movento-760h', nominalLengthMm: 350, boxBottomYmm: 262, boxHeightMm: 150,
              sideThicknessMm: 16, frontBackThicknessMm: 16, bottomThicknessMm: 16, bottomRecessMm: 12,
              front: { mode: 'overlay', bottomYmm: 224, heightMm: 220, thicknessMm: 18, gapMm: 2, perimeterGapMm: 2 } }
          ]
        } }] }
      ]
    });
    const shopProfile = {
      allowedCoreThicknessesMm: [10, 16, 18, 25],
      maxSheetLengthMm: 2800, maxSheetWidthMm: 2070,
      minEdgeBandablePartMm: 100, minRemovableShelfSideGapMm: 1,
      maxUnsupportedShelfSpanMm: { 16: 600, 18: 700, 25: 1150 }
    };

    assert.throws(
      () => compileMeasuredDraftRecipe(planMeasured(baseSpec(null)), { removableShelfSideGapMm: 1.25, shopProfile }),
      /Opening kinematics conflict/
    );

    const plan = planMeasured(baseSpec({ 'left/cab/door-right': 86 }));
    const { recipe, compliance, kinematics } = compileMeasuredDraftRecipe(plan, {
      removableShelfSideGapMm: 1.25, shopProfile, animateOpenings: true, comparePanelNames: false
    });
    assert.equal(compliance.ok, true);
    assert.equal(kinematics.ok, true);
    assert.equal(recipe.totals.assemblies, 2);
    assert.equal(recipe.totals.panels, 26);
    assert.equal(recipe.totals.animatedBlocks, 4);
    assert.equal(recipe.numbering.comparePanelNames, false);

    const fixtureBytes = Buffer.from('synthetic stage5 pinned fixture');
    const expectedFixture = { bytes: fixtureBytes.length, sha256: crypto.createHash('sha256').update(fixtureBytes).digest('hex') };
    // 8-hour TTL (480 min) allowed; 481 min rejected.
    assert.throws(() => prepareMeasuredDraftDirectory({
      outDir: path.join(tmp.dir, 'combo-bad-ttl'),
      plan, recipe, compliance, kinematics, fixtureBytes, expectedFixture, expiresMinutes: 481
    }), /between 1 and 480/);

    const manifest = prepareMeasuredDraftDirectory({
      outDir: path.join(tmp.dir, 'combo'),
      plan, recipe, compliance, kinematics, fixtureBytes, expectedFixture, expiresMinutes: 480
    });
    assert.equal(manifest.kinematicsOk, true);
    assert.equal(manifest.kinematicsConflictCount, 0);
    assert.equal(manifest.totals.animatedBlocks, 4);
    assert.equal(fs.existsSync(path.join(manifest.runDirectory, 'kinematics-report.json')), true);
  } finally {
    tmp.close();
  }
});
