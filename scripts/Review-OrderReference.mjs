// Local files only. No native session, builds, exports or writes to model files.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {inspectReference,compareDrilling} from './reference-audit.mjs';
import {reviewHardware} from './reference-hardware.mjs';

const args=process.argv.slice(2);
const bindings=args[0]==='--bindings' ? json(args.splice(0,2)[1]) : [];
if(![3,6].includes(args.length)) throw Error(
  'Usage: node scripts/Review-OrderReference.mjs [--bindings JSON] ORIGINAL.b3d REPORT.json NEW.json [OTHER.b3d OTHER.json PAIRS.json]');
function json(file){
  return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
}
function load(model,report,mechanisms){
  const r=json(report);
  const bytes=fs.readFileSync(model);
  if(!/\.b3d$/i.test(model) || r.source?.bytes!==bytes.length ||
      createHash('sha256').update(bytes).digest('hex')!==r.source.sha256)
    throw Error('B3D does not match the captured reference');
  const audit=inspectReference(r,mechanisms);
  const {issues,...hardware}=reviewHardware(r.rows,audit.panels);
  audit.hardware=hardware;
  audit.issues.push(...issues);
  return {audit,digest:r.source.sha256};
}
const {audit:result,digest}=load(args[0],args[1],bindings);
if(args.length===6){
  const {audit:other,digest:second}=load(args[3],args[4]);
  if(digest===second) throw Error('Refusing self-comparison');
  result.candidateIssues=other.issues;
  result.candidateHardware=other.hardware;
  result.comparison=compareDrilling(result,other,json(args[5]));
}
if(!/\.json$/i.test(args[2])) throw Error('Expected new JSON output');
fs.writeFileSync(args[2],JSON.stringify(result,null,2),{flag:'wx'});
console.log(JSON.stringify({panels:result.panels.length,issues:result.issues.length,
  candidateIssues:result.candidateIssues?.length,differences:result.comparison?.differences.length,productionApproved:false}));
if(result.issues.length || result.candidateIssues?.length || result.comparison?.differences.length) process.exitCode=1;
