// Local CLI evidence only. Never open a filename supplied by the report.
import fs from 'node:fs';
import path from 'node:path';
import {canonicalEvidence, readSingleLinkFile, requireLocal} from './local-files.mjs';
import {check, hash} from './local-preparation.mjs';
import {draftOnly} from './measured-package-evidence.mjs';
import {analyzeSiteFit} from './site-fit.mjs';
import {isDeepStrictEqual} from 'node:util';

export function drawingSources(recipe, receipt, shopProfile, siteSurvey=null) {
  const inputs=[recipe,receipt,shopProfile];
  if(siteSurvey!=null) inputs.push(siteSurvey);
  return {projectId:recipe.projectId, sourceSha256:hash(JSON.stringify(inputs)),
    ...(siteSurvey==null?{}:{siteFit:analyzeSiteFit(recipe,siteSurvey)})};
}

function checkIssue(report, {projectId,sourceSha256,siteFit}, names, hasDxf) {
  check(isDeepStrictEqual(report.siteFit,siteFit),'Site survey evidence mismatch.');
  const {verification, sheetFiles, includeDxf} = report;
  check(report.schemaVersion === 1 && report.projectId === projectId &&
    typeof projectId === 'string' && projectId.trim() && report.ok === true &&
    (report.verdict === null || report.verdict?.ok === true) &&
    verification?.ok === true && Array.isArray(verification.issues) && !verification.issues.length &&
    draftOnly(report) && draftOnly(verification), 'Wrong project or unverified drawing report.');
  check(Array.isArray(sheetFiles) && sheetFiles.length > 0 && verification.sheetCount === sheetFiles.length &&
    report.albumHtml === 'album.html' && includeDxf === hasDxf, 'Invalid drawing inventory.');
  const expected = ['album.html', 'drawings-report.json'];
  if (Object.hasOwn(report,'workshopFile')) {
    check(report.workshopFile==='workshop.json','Invalid workshop file.');
    expected.push('workshop.json');
  } else check(!Object.hasOwn(report.rendered??{},'workshop.json'),'Unexpected workshop digest.');
  // Old HTML-only issues remain readable. A declared PDF is mandatory, and
  // neither a reported path nor a stale digest can stand in for its bytes.
  if (Object.hasOwn(report, 'albumPdf')) {
    check(report.albumPdf === 'album.pdf', 'Invalid drawing PDF.');
    expected.push('album.pdf');
  } else {
    check(!Object.hasOwn(report.rendered ?? {}, 'album.pdf'), 'Unexpected drawing PDF digest.');
  }
  for (const [index, sheet] of sheetFiles.entries()) {
    const prefix = 'sheets/' + String(index + 1).padStart(2, '0') + '-';
    check(sheet.sheetNumber === index + 1 && typeof sheet.svg === 'string' &&
      sheet.svg.startsWith(prefix) && /^[A-Za-z0-9_-]+\.svg$/.test(sheet.svg.slice(prefix.length)),
    'Invalid drawing sheet.');
    expected.push(sheet.svg);
    if (includeDxf) {
      check(sheet.dxf === 'dxf/' + sheet.svg.slice(7, -4) + '.dxf', 'Invalid drawing DXF.');
      expected.push(sheet.dxf);
    } else check(!Object.hasOwn(sheet, 'dxf'), 'Unexpected drawing DXF.');
  }
  expected.sort();
  check(names.length === expected.length && expected.every((name, i) => name === names[i]),
    'Missing or unexpected drawing files.');
  check(typeof sourceSha256==='string'&&report.sourceSha256===sourceSha256,
    'Drawing inputs differ from the issued recipe, receipt or workshop profile.');
}

// A current observation hashes even a replaced report or a partially deleted
// album. Only the immutable issue baseline requires a valid complete inventory.
export function readOrderAlbum(directory, sources) {
  requireLocal(directory);
  const names = [];
  let hasDxf = false;
  function collect(folder, prefix) {
    canonicalEvidence(folder, 'directory');
    for (const entry of fs.readdirSync(folder, {withFileTypes:true})) {
      if (entry.isDirectory() && !prefix && ['sheets','dxf'].includes(entry.name)) {
        if (entry.name === 'dxf') hasDxf = true;
        collect(path.join(folder, entry.name), entry.name + '/');
      } else {
        check(entry.isFile() && names.length < 4096, 'Invalid or oversized drawing inventory.');
        names.push(prefix + entry.name);
      }
    }
  }
  collect(directory, '');
  check(names.length, 'Empty drawing album.');
  let bytes = 0, report;
  const inventory = names.sort().map(name => {
    const limit = (name === 'drawings-report.json' ? 16 : 64) * 1024 * 1024;
    const data = readSingleLinkFile(path.join(directory, name), Math.min(limit, 256 * 1024 * 1024 - bytes));
    bytes += data.length;
    if (sources !== undefined && name === 'drawings-report.json') {
      report = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(data));
    }
    return [name, data.length, hash(data)];
  });
  if (sources !== undefined) {
    check(report, 'Missing drawing report.');
    checkIssue(report, sources, names, hasDxf);
    for (const [name,,digest] of inventory) if (name!=='drawings-report.json') {
      check(report.rendered?.[name]===digest,'Rendered drawing bytes changed before issue.');
    }
  }
  return {bytes, sha256:hash(JSON.stringify(inventory))};
}
