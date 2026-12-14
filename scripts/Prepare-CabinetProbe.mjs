// Run after npm run build, only on the local Windows operator's PC.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { cabinetProbeLayout, edgeCalibrationLayout, bandedCabinetLayout, drillingCalibrationLayout, drilledCabinetLayout, cabinetAcceptanceLayout } from './cabinet-probe-layout.mjs';

import { parseCabinetProbeOptions } from './cabinet-acceptance-options.mjs';

const fixture = 'fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b';
function check(ok, message) { if (!ok) throw new Error(message); }
function same(a, b) { return a.toLowerCase() === b.toLowerCase(); }
function canonical(filename) {
  check(path.isAbsolute(filename) && same(path.resolve(filename), filename), 'Expected an absolute normalized path.');
  for (let cursor = filename; ; cursor = path.dirname(cursor)) {
    check(!fs.lstatSync(cursor).isSymbolicLink(), 'Links are not allowed.');
    if (path.dirname(cursor) === cursor) break;
  }
  check(same(fs.realpathSync(filename), filename), 'Unexpected canonical path.');
}
function checkFixture(filename) {
  canonical(filename);
  const stat = fs.statSync(filename);
  check(stat.isFile() && stat.nlink === 1 && stat.size === 31158, 'Wrong synthetic fixture.');
  check(crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex') === fixture,
    'Wrong synthetic fixture hash.');
}

check(process.platform === 'win32', 'Run on the local Windows operator PC.');
const {source,stage,authorizeSave,specPath} = parseCabinetProbeOptions(process.argv.slice(2));
let spec;
if (specPath) {
  const file = path.resolve(specPath);
  canonical(file);
  const stat = fs.statSync(file);
  check(stat.isFile() && stat.size <= 16384, 'Invalid spec file.');
  spec = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}
const layout = ['acceptance','mcp'].includes(stage) ? cabinetAcceptanceLayout(spec) :
  stage === '--drilled-cabinet' ? drilledCabinetLayout() :
  stage === '--drilling-calibration' ? drillingCalibrationLayout() :
  stage === '--banded-cabinet' ? bandedCabinetLayout() :
  stage === '--edge-calibration' ? edgeCalibrationLayout() : cabinetProbeLayout();
checkFixture(path.resolve(source));
const local = process.env.LOCALAPPDATA;
check(local && path.isAbsolute(local), 'LOCALAPPDATA is unavailable.');
canonical(local);
const lab = path.join(local, 'BazisMcpLab');
if (!fs.existsSync(lab)) fs.mkdirSync(lab);
canonical(lab);
const run = path.join(lab, 'cabinet-' + crypto.randomUUID().replaceAll('-', ''));
fs.mkdirSync(run);
canonical(run);
const filename = path.join(run, 'model.b3d');
fs.copyFileSync(path.resolve(source), filename, fs.constants.COPYFILE_EXCL);
checkFixture(filename);

const runtime = fs.readFileSync(new URL('../bridge/cabinet-runtime.js', import.meta.url), 'utf8');
const template = runtime + '\n' + fs.readFileSync(new URL('../bridge/probes/09-cabinet-layout.js', import.meta.url), 'utf8');
const marker = 'const localGrant = null; // BAZIS_CABINET_PROBE_GRANT';
check(template.split(marker).length === 2, 'Unexpected probe template.');
const grant = { filename, expiresAt: Date.now() + 15 * 60 * 1000, layout,
  mode: 'build', authorizeSave };
const scriptPath = path.join(run, stage === 'mcp' ? 'bridge.js' : 'probe.js');
if (stage === 'mcp') {
  const bridge = fs.readFileSync(new URL('../bridge/bazis-bridge.js', import.meta.url),'utf8');
  const slot = 'const cabinetRuntime = null; // BAZIS_PREPARED_CABINET';
  check(bridge.split(slot).length === 2,'Unexpected bridge slot.');
  fs.writeFileSync(scriptPath,runtime+'\n'+bridge.replace(slot,()=>
    'const cabinetRuntime = createCabinetRuntime('+JSON.stringify({...grant,mode:'mcp'})+'); // BAZIS_PREPARED_CABINET'),
    {flag:'wx'});
} else {
  fs.writeFileSync(scriptPath, template.replace(marker, () => 'const localGrant = ' + JSON.stringify(grant) +
    '; // BAZIS_CABINET_PROBE_GRANT'), { flag: 'wx' });
}
let verifierPath = null;
if (authorizeSave) {
  verifierPath = path.join(run, 'verify-reopened.js');
  const readGrant = { filename, layout, mode: 'verify', authorizeSave: false };
  fs.writeFileSync(verifierPath, template.replace(marker, () => 'const localGrant = ' +
    JSON.stringify(readGrant) + '; // BAZIS_CABINET_PROBE_GRANT'), { flag: 'wx' });
}
const planPath = path.join(run, 'expected-plan.json');
fs.writeFileSync(planPath, JSON.stringify(layout, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ ModelPath: filename, ScriptPath: scriptPath, PlanPath: planPath,
  ReportPath: path.join(run, 'probe-result.json'), FailurePath: path.join(run, 'probe-failure.json'),
  VerifierPath: verifierPath, OutputPath: authorizeSave ? path.join(run,'export','result.b3d') : null,
  SaveReportPath: authorizeSave ? path.join(run,'save-result.json') : null,
  ReopenReportPath: authorizeSave ? path.join(run,'reopen-result.json') : null,
  ExpiresInMinutes: 15, Stage: stage === 'mcp' ? 'mcp-cabinet' : layout.stage, ExpectedObjects: 4 + layout.placements.length + (layout.joints?.length ?? Number(layout.stage === 'drilling-calibration')),
  ExpectedPanels: 1 + layout.placements.length, ExpectedBands: layout.placements.reduce((n,p)=>n+(p.bands?.length??Number(Boolean(p.band))),0),
  ExpectedDrilledHoles: layout.joints ? layout.joints.length * 2 : layout.stage === 'drilling-calibration' ? 2 : 0, SavesAuthorized: Number(authorizeSave) }));
