import path from 'node:path';
import {readSingleLinkFile,requireLocal} from './local-files.mjs';
import {fileEvidence} from './local-preparation.mjs';
import {auditOrderReference} from './order-audit.mjs';
import {reconcileOrder} from './order-reconcile.mjs';

const args=process.argv.slice(2);
const compact=args.at(-1)==='--compact';
if (compact) args.pop();
if (![2,4,5].includes(args.length)||!/\.b3d$/i.test(args[0])) {
  throw Error('Usage: node scripts/Review-Order.mjs COPY.b3d reference.json [recipe.json receipt.json [next.json]] [--compact]');
}
function bytes(name) {
  const file=path.resolve(name);
  requireLocal(file);
  return readSingleLinkFile(file,512*1024*1024);
}
function json(name) {
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes(name)));
}
const [model,report,recipe,receipt,next]=args;
const snapshot=json(report);
function verifyCopy() {
  const pin=fileEvidence(bytes(model));
  if (snapshot.source?.sha256!==pin.sha256||snapshot.source.bytes!==pin.bytes) {
    throw Error('The copy does not match the captured B3D.');
  }
}
verifyCopy();
const result=recipe?reconcileOrder({snapshot,recipe:json(recipe),receipt:json(receipt),
  nextRecipe:next?json(next):undefined,compact}):auditOrderReference(snapshot,{compact});
verifyCopy();
console.log(JSON.stringify(result,null,2));
if (!result.ok) process.exitCode=2;
