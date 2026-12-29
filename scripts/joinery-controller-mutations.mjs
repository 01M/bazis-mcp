const scope='probe scope rejects missing grants, path input, stale revision, seed and replay substitutions';
const attempt='standalone probe checks two fresh loads, exclusive publication, empty anchor and single consumption';
const raw='unsupported raw choices survive before validation and recovery even on expiry';
const generic='confirmed 7x50 retains zero dowel clearance through reference, transfer and edit';
const mismatch='both selections survive mismatched dialog names, mounted names and dowel depths';
const preflight='preflight denies a foreign host, document, expired scope, links and stale files before native writes';
const faults='commit, both reloads and anchor failures retain diagnostics without publishing a false receipt';
const drift='transfer rejects a changed source before mounting and drift from the approved reference';
const property='property: each pinned attempt rejects a seeded change to bytes, markers, observations or approvals';
const prep='scripts/joinery-probe.mjs';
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
  ['script',preflight,'(edited?manifest.edit:manifest.script).includes(hash(file(script)))','true'],
  ['raw',raw,"write('selection-'+kind+'.json',data);",''],
  ['wrong-label',raw,"data.Params?.Name===cards[kind].label","true"],
  ['label-fallback',mismatch,'data.Params?.Name===cards[kind].label',
    '(data.Params?.Name===cards[kind].label||data.Params?.Name===cards[kind].name)'],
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
