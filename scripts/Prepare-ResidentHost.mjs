import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {localProjectLibrary} from './local-project-definition.mjs';
import {check,canonical,read,newRun,prepareResidentHost,fileEvidence} from './local-preparation.mjs';
import {equivalent} from './reference-plan.mjs';
export function readResidentAnchor(lab,runDirectory){
  canonical(lab);
  const library=localProjectLibrary(lab);
  const asset=runDirectory===undefined?library.list()[0]:
    {family:path.basename(runDirectory).split('-')[0].toLowerCase(),runDirectory};
  check(asset,'No eligible private anchor source.');
  const source=library.register(asset.family,asset.runDirectory);
  const data=read(source.path,64*1024*1024,{singleLink:true});
  check(equivalent(fileEvidence(data),source.file),'Anchor source changed.');
  return data;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  check(process.platform==='win32'&&process.argv[2]==='--authorize','Explicit dedicated host authorization required.');
  const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),data=readResidentAnchor(lab);
  const dir=newRun(lab,'host-');
  console.log(JSON.stringify(prepareResidentHost(dir,data,undefined,process.argv[3]==='--launch-empty')));
}
