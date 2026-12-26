// Offline admission and operator instructions. No dispatch, shell or native calls.
import fs from 'node:fs';
import path from 'node:path';
import {canonicalEvidence,requireLocal} from './local-files.mjs';
import {check} from './local-preparation.mjs';
import {draftOnly} from './measured-package-evidence.mjs';
import {validateBatchIds} from './resident-batch.mjs';

export function acceptanceArgs(args) {
  if (args.length===1 && args[0]==='--dry-run') return {dryRun:true};
  if (args.length!==5 || args[0]!=='--authorize' || args[1]!=='--anchor' || args[3]!=='--inputs')
    throw Error('Use --dry-run or --authorize --anchor RUN_DIRECTORY --inputs PRIVATE_DIRECTORY');
  const anchor=args[2],inputs=args[4];
  requireLocal(anchor);
  requireLocal(inputs);
  return {dryRun:false,anchor,inputs};
}

export function privateDirectory(dir) {
  requireLocal(dir);
  canonicalEvidence(dir,'directory');
  for (let p=dir;;p=path.dirname(p)) {
    check(!fs.lstatSync(path.join(p,'.git'),{throwIfNoEntry:false}) && path.basename(p).toLowerCase()!=='.git',
      'Private inputs and output must be outside Git');
    if (path.dirname(p)===p) break;
  }
  return dir;
}

// A single visible front band identifies one of the four *local* sides.
// Do not infer an XML slot or a BAZIS contour ordinal from that side.
export function calibrationRows(recipe) {
  const rows=[];
  for (const a of recipe.assemblies) {
    const facing=a.frontFacing??recipe.frontFacing;
    const index=facing.endsWith('X')?0:2;
    for (const p of a.panels) {
      if (!['side-left','bottom'].includes(p.panelId)) continue;
      check(p.bands?.length===1 && p.bands[0].edge==='front','Expected one calibration edge');
      const x=p.localX[index],y=p.localY[index],sign=facing.startsWith('+')?1:-1;
      check(Math.abs(x)+Math.abs(y)===1 && x*y===0,'Ambiguous calibration axis');
      const side=x ? (x===sign?'right':'left') : (y===sign?'top':'bottom');
      rows.push({identity:p.identity,facing,side,slot:null});
    }
  }
  return rows;
}

export function checkBatchEvidence(revision,host,rows,review) {
  check(host.Revision===revision && host.LaunchEmptyAuthorized===false,'Wrong host revision or startup mode');
  check(review.preflightOnly===true && review.allReopened===false && review.retryAllowed===false &&
    draftOnly(review) && review.results.length===rows.length,'Incomplete independent batch review');
  const sides=new Set(),cases=new Set();
  for (const [i,row] of rows.entries()) {
    const {id,manifest:m,calibration}=row, status=review.results[i];
    check(!cases.has(id),'Duplicate scenario');
    cases.add(id);
    check(m.revision===revision && m.resident===true && draftOnly(m) && m.ok===true &&
      m.complianceOverride===false && m.partialAccepted===false && m.materialCatalogVerified===true &&
      status.index===i+1 && status.state==='prepared' && status.residentState==='prepared' &&
      status.artifactState==='prepared' && status.secondsRemaining>0,'Ineligible measured package');
    for (const {side} of calibration) sides.add(side);
  }
  check(['built-in','resize-sections','corner-left','corner-right'].every(id=>cases.has(id)) &&
    (cases.has('resize-350') || cases.has('resize-400')),'Missing acceptance scenario');
  check(['left','right','bottom','top'].every(side=>sides.has(side)),'Incomplete numbered edge controls');
  const ids=validateBatchIds(rows.map(r=>r.manifest.projectId));
  check(ids.every(id=>id.startsWith('measured-')),'Measured drafts only');
  return ids;
}

export function operatorCommands(host,ids) {
  validateBatchIds(ids);
  const quote=s=>"'"+s.replaceAll("'","''")+"'";
  const dirs=ids.map(id=>quote(path.join(path.dirname(host),id)));
  return {
    run:'node scripts/Run-ResidentBatch.mjs '+[quote(host),...ids].join(' '),
    review:'node scripts/Review-MeasuredBatch.mjs '+dirs.join(' ')+' --require-xml --strict-zero-width'
  };
}
