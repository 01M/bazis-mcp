// Run locally from the private bench. No GUI launch, bridge or resident route.
import path from 'node:path';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {readEmptySeed} from './empty-seed.mjs';
import {prepareProbe,probeArguments,readAttempt} from './joinery-probe.mjs';
import {review} from './Review-JoineryProbe.mjs';

const args=process.argv.slice(2);
const options=probeArguments(args);
if (process.platform!=='win32') throw Error('Windows only');
const root=process.cwd(),revision=currentCleanRevision({includeUntracked:true});
if (revision!==options.revision) throw Error('Wrong revision');
const seed=readEmptySeed(path.join(root,'empty-seed.b3d'));
let reference;
if (options.mode==='f3d') {
  review(options.referenceId);
  reference=readAttempt(options.referenceId);
}
const paths=prepareProbe(args,root,revision,seed,reference);
console.log(paths.join('\n'));
