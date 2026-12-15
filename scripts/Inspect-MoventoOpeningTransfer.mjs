// Explicit local read-only transfer admission for an already verified product.
import path from 'node:path';
import {planFurnitureIntent} from '../dist/furniture-plan.js';
import {check} from './local-preparation.mjs';
import {readVerifiedSectionTarget} from './verified-section-target.mjs';
import {localProjectLibrary} from './local-project-definition.mjs';
import {compileMoventoOpeningTransfer} from './movento-opening-transfer.mjs';
import {screenMoventoTransfers,sectionFrontIntent} from './section-transfer-screen.mjs';
const [workerId,jobId,openingId,componentId,...extra]=process.argv.slice(2),all=openingId==='--all'&&componentId===undefined;
check(process.platform==='win32'&&/^movento-worker-[a-f0-9]{32}$/.test(workerId??'')&&
 /^[a-z0-9][a-z0-9_-]{0,47}$/.test(jobId??'')&&!extra.length&&
 (all||(/^[a-z][a-z0-9-]{0,15}-opening-[1-9][0-9]?$/.test(openingId??'')&&/^[a-f0-9]{64}$/.test(componentId??''))),
 'Usage: Inspect-MoventoOpeningTransfer.mjs <workerId> <jobId> <openingId> <componentId> | --all');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),{plan,inspection}=readVerifiedSectionTarget(lab,workerId,jobId),target={plan,inspection};
const library=localProjectLibrary(lab),assets=library.list().filter(a=>a.family==='movento');
if(all){
 check(assets.length<=128,'Too many local donors for one bounded screening.');
 console.log(JSON.stringify(screenMoventoTransfers(target,assets.map(a=>library.register('movento',a.runDirectory)),planFurnitureIntent)));
}else{
 const candidate=assets.find(a=>a.componentId===componentId);check(candidate,'Exact registered MOVENTO source is unavailable.');
 const intent=planFurnitureIntent({cabinet:plan.spec,fronts:sectionFrontIntent(plan),drawers:[{openingId,family:'movento',componentId}],back:'open'});
 const result=compileMoventoOpeningTransfer(intent.drawers[0],library.register('movento',candidate.runDirectory),target);
 console.log(JSON.stringify(result));
}
