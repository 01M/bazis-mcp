import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {localProjectLibrary} from './local-project-definition.mjs';
import {check,canonical,read,newRun,prepareResidentHost,fileEvidence} from './local-preparation.mjs';
import {isDeepStrictEqual} from 'node:util';
import {ensureLocalLab,localLabPath} from './local-files.mjs';
import {readEmptySeed} from './empty-seed.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
export function readResidentAnchor(lab,runDirectory){
  canonical(lab);
  const library=localProjectLibrary(lab);
  const asset=runDirectory===undefined?library.list()[0]:
    {family:path.basename(runDirectory).split('-')[0].toLowerCase(),runDirectory};
  check(asset,'No eligible private anchor source.');
  const source=library.register(asset.family,asset.runDirectory);
  const data=read(source.path,64*1024*1024,{singleLink:true});
  check(isDeepStrictEqual(fileEvidence(data),source.file),'Anchor source changed.');
  return data;
}

export function prepareAuthorizedHost(args,revision){
  check(args[0]==='--authorize','Explicit dedicated host authorization required.');
  let launchEmpty=false,seed;
  for(let i=1;i<args.length;i++){
    if(args[i]==='--launch-empty'&&!launchEmpty)launchEmpty=true;
    else if(args[i]==='--empty-seed'&&seed===undefined&&args[i+1])seed=args[++i];
    else throw Error('Use --authorize [--empty-seed FILE.b3d] [--launch-empty].');
  }
  // A missing or invalid explicit input must never select another run.
  const data=seed===undefined?readResidentAnchor(localLabPath()):readEmptySeed(seed);
  revision??=currentCleanRevision({includeUntracked:seed!==undefined});
  const dir=newRun(ensureLocalLab(),'host-');
  return prepareResidentHost(dir,data,revision,launchEmpty,seed===undefined?undefined:'empty-seed');
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  check(process.platform==='win32','Windows required.');
  console.log(JSON.stringify(prepareAuthorizedHost(process.argv.slice(2))));
}
