// Offline admission and operator instructions. No dispatch, shell or native calls.
import path from 'node:path';
import {requireLocal} from './local-files.mjs';
export {privateDirectory} from './local-files.mjs';
import {check,verifyAnchorBinding} from './local-preparation.mjs';
import {draftOnly} from './measured-package-evidence.mjs';
import {validateBatchIds} from './resident-batch.mjs';

export function acceptanceArgs(args) {
  if (args[0]==='--modern-kitchen') {
    check(args[1]!==args[0],'Duplicate kitchen selector');
    const chosen=acceptanceArgs(args.slice(1));
    check(chosen.dryRun || chosen.emptySeed,'Kitchen cases require an empty seed');
    return {...chosen,modern:true};
  }
  if (args.length===1 && args[0]==='--dry-run') return {dryRun:true};
  if (args.length!==5 || args[0]!=='--authorize' || !['--empty-seed','--anchor'].includes(args[1]) || args[3]!=='--inputs')
    throw Error('Use --dry-run or --authorize --empty-seed FILE.b3d --inputs PRIVATE_DIRECTORY');
  const source=args[2],inputs=args[4];
  requireLocal(source);
  requireLocal(inputs);
  return args[1]==='--empty-seed' ? {dryRun:false,emptySeed:source,inputs} : {dryRun:false,anchor:source,inputs};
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

export function checkBatchEvidence(revision,host,rows,review,modern=false) {
  check(host.Revision===revision && host.LaunchEmptyAuthorized===false,'Wrong host revision or startup mode');
  check(review.preflightOnly===true && review.allReopened===false && review.retryAllowed===false &&
    draftOnly(review) && review.results.length===rows.length,'Incomplete independent batch review');
  const sides=new Set(),cases=new Set();
  for (const [i,row] of rows.entries()) {
    const {id,manifest:m,calibration}=row, status=review.results[i];
    verifyAnchorBinding(host,m);
    if(host.AnchorMode==='empty-seed')
      check(status.startMode===host.AnchorMode && status.revision===revision,'Wrong reviewed seed mode or revision');
    check(!cases.has(id),'Duplicate scenario');
    cases.add(id);
    check(m.revision===revision && m.resident===true && draftOnly(m) && m.ok===true &&
      m.complianceOverride===false && m.partialAccepted===false && m.materialCatalogVerified===true &&
      status.index===i+1 && status.state==='prepared' && status.residentState==='prepared' &&
      status.artifactState==='prepared' && status.secondsRemaining>0,'Ineligible measured package');
    for (const {side} of calibration) sides.add(side);
  }
  if (modern) check(host.AnchorMode==='empty-seed' && cases.size===2 &&
    cases.has('kitchen-600') && cases.has('kitchen-450'),'Incomplete kitchen controls');
  else check(['built-in','resize-sections','corner-left','corner-right'].every(id=>cases.has(id)) &&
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
