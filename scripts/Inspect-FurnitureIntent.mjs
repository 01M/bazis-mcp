// Local operator-only resolver. No remote paths, writes or native calls.
import path from 'node:path';
import {planFurnitureIntent} from '../dist/furniture-plan.js';
import {check,read,canonical} from './local-preparation.mjs';
import {localProjectLibrary} from './local-project-definition.mjs';
import {bindMoventoSource} from './furniture-source-binding.mjs';
const [filename,...extra]=process.argv.slice(2);
check(process.platform==='win32'&&filename&&!extra.length,'Usage: Inspect-FurnitureIntent.mjs <local intent JSON>');
const plan=planFurnitureIntent(JSON.parse(read(path.resolve(filename),65536,{singleLink:true}).toString('utf8').replace(/^\uFEFF/,'')));
const bindings=[];
if(plan.drawers.some(d=>d.family==='movento')){
 const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
 const library=localProjectLibrary(lab),assets=library.list();
 for(const request of plan.drawers.filter(d=>d.family==='movento')){
  const exact=assets.find(a=>a.family==='movento'&&a.componentId===request.componentId);
  check(exact,'Requested MOVENTO source is not registered: '+request.componentId);
  bindings.push(bindMoventoSource(request,library.register('movento',exact.runDirectory)));
 }
}
console.log(JSON.stringify({schemaVersion:1,plan,bindings,nativeBuildReady:false,engineeringApproved:false}));
