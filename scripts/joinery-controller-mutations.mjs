const scope='probe scope rejects missing grants, path input, stale revision, seed and replay substitutions';
const attempt='standalone probe checks two fresh loads, exclusive publication, empty anchor and single consumption';
const raw='unsupported raw choices survive before validation and recovery even on expiry';
const params='controller checks screw and pin parameters before the first mount';
const resolved='property: controller accepts only resolved faceButt and the exact card parameter pairs';
const generic='confirmed 7x50 retains zero dowel clearance through reference, transfer and edit';
const mismatch='both selections survive mismatched dialog names, mounted names and dowel depths';
const preflight='preflight denies a foreign host, document, expired scope, links and stale files before native writes';
const faults='commit, both reloads and anchor failures retain diagnostics without publishing a false receipt';
const drift='transfer rejects a changed source before mounting and drift from the approved reference';
const property='property: each pinned attempt rejects a seeded change to bytes, markers, observations or approvals';
const prep='scripts/joinery-probe.mjs';
const entry='bridge/joinery-probe-entry.js';
const loader='loader rejects a changed body, repinned manifest, alias or wrong length before compile';
const buffer='loader compiles only the checked buffer and reacquires the owning document';
const failure='preflight records the first failure before any marker even after editor formatting';
const sources='review compares each generated entry independently and requires exact sibling bodies';
export const joineryControllerMutations=[
  ['lab',scope,"opts['--authorize-lab']===true","true",prep],
  ['save',scope,"opts['--authorize-save']===true","true",prep],
  ['revision',scope,'options.revision===revision','true',prep],
  ['seed',scope,'seedPin.sha256===options.seedSha256','true',prep],
  ['source',scope,'hash(data)===expected','true',prep],
  ['reference',scope,'reference.grant.probeId===options.referenceId','true',prep],
  ['receipt-approval',property,'receipt[key]===false','true',prep],
  ['receipt-reload',property,'receipt.candidateReopened===true','true',prep],
  ['receipt-anchor',property,'receipt.anchorRestored===true','true',prep],
  ['contradiction',property,'!present(path.join(dir,leaf))','true',prep],
  ['host',preflight,"!globalThis[Symbol.for('bazis-mcp.resident-host')]","true"],
  ['ttl',preflight,'now<expiresAt','true'],
  ['script',loader,"require('crypto').createHash('sha256').update(bytes).digest('hex')!==pin.sha256","false",entry],
  ['loader-path',loader,'!canonical(file)','false',entry],
  ['loader-size',loader,'stat.size!==pin.bytes','false',entry],
  ['loader-links',loader,'stat.nlink!==1','false',entry],
  ['loader-manifest',loader,"read(path.join(dir,'manifest.json'),manifestPin)","fs.readFileSync(path.join(dir,'manifest.json'))",entry],
  ['loader-reopen',buffer,"bytes.toString('utf8')","fs.readFileSync(path.join(base,filename),'utf8')",entry],
  ['loader-document',buffer,'currentFileData:{get filename(){return currentFileData.filename;},get model(){return currentFileData.model;}}','currentFileData',entry],
  ['loader-failure',loader,'canonical(base)&&!fs.existsSync(failure)','false',entry],
  ['early-failure',failure,'if (!present(failure)) write(failure',"if (stage!=='preflight') write(failure"],
  ['edited-failure',failure,"failure=prefix+'failure.json'","failure='failure.json'"],
  ['review-source',property,'verifyProbeSources(grant,cards,read);','',prep],
  ['review-bytes',sources,'check(expected.equals(actual),','check(true,',prep],
  ['review-entry',sources,'compare(expected,actual);','compare(expected,expected);',prep],
  ['review-edited',sources,'name===run||name===inspect','name===run',prep],
  ['raw',raw,"write('selection-'+kind+'.json',data);",''],
  ['wrong-label',raw,"p?.Name===cards[kind].label","true"],
  ['label-fallback',mismatch,'p?.Name===cards[kind].label',
    '(p?.Name===cards[kind].label||p?.Name===cards[kind].name)'],
  ['screw-type',params,'p.FastType===1','Number.isInteger(p.FastType)'],
  ['pin-type',params,'p.FastType===3','Number.isInteger(p.FastType)'],
  ['screw-zero',params,'p.FastType===1 && p.DatumMode===3','p.FastType===1'],
  ['pin-any',params,'p.DatumMode===0 || p.DatumMode===3','true'],
  ['pin-zero',resolved,'p.DatumMode===0 || ',''],
  ['pin-three',resolved,' || p.DatumMode===3',''],
  ['resolved-datum',resolved,'data.datum!==3','false'],
  ['found-datum',resolved,'data.FindDatumMode!==3','false'],
  ['unaccepted',resolved,'data.accepted!==true','false'],
  ['read-errors',resolved,'data.errors.length!==0','false'],
  ['default-bench',generic,'bench:specimen(edited,cards)','bench:specimen(edited)',prep],
  ['false-clearance',generic,'record.dowelBottomClearanceMm=evidence.dowelClearance(cards);',
    'record.dowelBottomClearanceMm=2;'],
  ['recovery',raw,'if (started && !restoring)','if (false)'],
  ['anchor',faults,"modelIOOperations.LoadModelFromFile(pathOf(anchor))===true","true"],
  ['exclusive',faults,'fs.linkSync(pathOf(pending),pathOf(output));','fs.copyFileSync(pathOf(pending),pathOf(output));'],
  ['candidate',faults,'stable(record[label]);',"if (label!=='candidate') stable(record[label]);"],
  ['published',faults,'stable(record[label]);',"if (label!=='published') stable(record[label]);"],
  ['replay',drift,"evidence.compareSnapshots(JSON.parse(bytes.toString('utf8')).published,record.mounted);",''],
  ['history',attempt,"historyOperations.CommitCurrentChanges('Joinery probe '+probeId);",''],
  ['consume',attempt,'write(marker,attempt);','']
].map(([id,title,from,to,file])=>['joinery-controller-'+id,file??'bridge/joinery-probe-controller.js',
  'tests/joinery-controller.test.mjs',title,[[from,to]]]);
