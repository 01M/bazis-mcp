// Prepare an explicitly authorized private extension. Never publish to worker registry.
import fs from 'node:fs';
import path from 'node:path';
import {check,read,newRun,write,hash} from './local-preparation.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {resolveSectionExtension,extensionConfig} from './section-extension-input.mjs';
import {bundleSectionExtension} from './section-extension-bundle.mjs';
const [workerId,jobId,auth,filename,...rest]=process.argv.slice(2);
check(process.platform==='win32'&&auth==='--authorize-private-save'&&filename&&!rest.length,
 'Usage: Prepare-SectionExtension.mjs <verified-worker> <verified-job> --authorize-private-save <definition JSON>');
const revision=currentCleanRevision(),lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');
const definition=JSON.parse(read(path.resolve(filename),16384,{singleLink:true}).toString('utf8').replace(/^\uFEFF/,''));
const resolved=resolveSectionExtension(lab,workerId,jobId,definition);
const directory=newRun(lab,'extension-probe-'),config=extensionConfig(directory,Date.now()+3600000,resolved);
const {plan,rear,transfer}=config.recipe,code=bundleSectionExtension(config),ScriptPath=path.join(directory,'probe.js');
fs.writeFileSync(config.base.path,resolved.baseData,{flag:'wx'});
if(config.dowel)fs.writeFileSync(config.dowel.path,resolved.dowelBytes,{flag:'wx'});
if(config.movento)fs.writeFileSync(config.movento.path,resolved.moventoData,{flag:'wx'});
const grantText=JSON.stringify(config);
fs.writeFileSync(path.join(directory,'extension-grant.json'),grantText,{flag:'wx'});
fs.writeFileSync(ScriptPath,code,{flag:'wx'});
const manifest={Mode:'private-shared-carcass-extension',Revision:revision,RunDirectory:directory,ModelPath:config.base.path,ScriptPath,
 ScriptSha256:hash(code),GrantSha256:hash(grantText),ReportPath:path.join(directory,'report.json'),Rear:Boolean(rear),Drawer:Boolean(transfer),
 Source:{workerId,jobId,definition},ExpiresAt:config.expiresAt,
 PlannedPanels:plan.panels+(rear?1:0)+(transfer?.drawerPanels.length??0),
 PlannedHoles:plan.calculatedHoles+(rear?.bores.length??0)+(transfer?.bores.length??0),EngineeringApproved:false};
write(path.join(directory,'probe.json'),manifest);console.log(JSON.stringify(manifest));
