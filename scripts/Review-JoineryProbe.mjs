import {pathToFileURL} from 'node:url';
import {parseSpecificationXml} from './xml-audit.mjs';
import {readAttempt} from './joinery-probe.mjs';
import {reviewProbe} from './joinery-review.mjs';

export function review(id,edited=false,load=readAttempt) {
  return reviewProbe(id,edited,load,parseSpecificationXml);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [option,id,edit,...rest] = process.argv.slice(2);
  if (option !== '--id' || !id || (edit !== undefined && edit !== '--edited') || rest.length)
    throw Error('Usage: Review-JoineryProbe.mjs --id <probeId> [--edited]');
  const {modelSha256,...summary} = review(id,edit === '--edited',
    key => readAttempt(key,process.cwd(),undefined,{closedReview:!edit && key === id}));
  console.log(JSON.stringify(summary,null,2));
}
