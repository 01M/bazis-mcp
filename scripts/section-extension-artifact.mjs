// Read-only independent check of an exact private extension, using the
// current clean checkout to reconstruct the original authorized script.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {check,canonical,read,same,hash,fileEvidence} from './local-preparation.mjs';
import {resolveSectionExtension,extensionConfig} from './section-extension-input.mjs';
import {bundleSectionExtension} from './section-extension-bundle.mjs';
import {verifyFormatting} from './resident-source-evidence.mjs';
import {verifySectionExtensionReport} from './section-extension-evidence.mjs';
import {equivalent} from './reference-plan.mjs';
export function verifyPreparedExtension(lab,dir,revision,{unconsumed=false,historical=false}={}){
 check(same(path.dirname(dir),lab)&&/^extension-probe-[a-f0-9]{32}$/.test(path.basename(dir)),'Wrong private extension directory.');
 canonical(lab);canonical(dir);
const readJson=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));
const m=readJson(path.join(dir,'probe.json'));
check(m.Mode==='private-shared-carcass-extension'&&m.Revision===revision&&same(m.RunDirectory,dir)&&
 same(m.ModelPath,path.join(dir,'base.b3d'))&&same(m.ScriptPath,path.join(dir,'probe.js'))&&same(m.ReportPath,path.join(dir,'report.json'))&&
 Number.isSafeInteger(m.ExpiresAt)&&m.EngineeringApproved===false,'Wrong extension manifest or checkout.');
const resolved=resolveSectionExtension(lab,m.Source?.workerId,m.Source?.jobId,m.Source?.definition);
const g=extensionConfig(dir,m.ExpiresAt,resolved);
check(m.Rear===Boolean(g.recipe.rear)&&m.Drawer===Boolean(g.recipe.transfer),'Extension route differs.');
const grantData=read(path.join(dir,'extension-grant.json'),128*1024*1024,{singleLink:true});
check(hash(grantData)===m.GrantSha256&&grantData.toString('utf8')===JSON.stringify(g),'Exact private extension grant differs.');
// The only historical native extension was built before the hinged-seed
// planner was hardened. Reconstruct its exact trusted source, not a modified
// copy of its prepared script. No historical execution or admission.
check(!historical||(!unconsumed&&revision==='d8659f653bf6f9fa64e0873526e7b6d0fbaa1c76'),'Wrong historical extension source.');
const historicalPlanner=historical?execFileSync('git',['show',revision+':scripts/reference-plan.mjs'],{
 cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8',maxBuffer:4*1024*1024,windowsHide:true}):null;
const expected=Buffer.from(bundleSectionExtension(g,{historicalPlanner}),'utf8'),actual=read(m.ScriptPath,16*1024*1024,{singleLink:true});
check(hash(expected)===m.ScriptSha256,'Trusted extension reconstruction differs.');
if(!expected.equals(actual))verifyFormatting(expected,actual);
for(const x of [g.base,g.dowel,g.movento].filter(Boolean))check(equivalent(fileEvidence(read(x.path,64*1024*1024,{singleLink:true})),x.file),'Pinned extension input differs.');

 if(unconsumed)check(g.expiresAt>Date.now()&&g.expiresAt<=Date.now()+3600000&&
  !['attempted','save-attempted','host-claimed','host-request.json','host-native-complete.json','host-extension-acceptance.json','host-extension-rejected.json','host-complete.json','resident-result.json','report.json','candidate.b3d'].some(n=>fs.existsSync(path.join(dir,n))),
  'Private extension expired or consumed.');
 return {m,g};
}
export function verifyExtensionArtifact(lab,dir,revision,{packet=false,historical=false}={}){
 const {m,g}=verifyPreparedExtension(lab,dir,revision,{historical});
for(const marker of ['attempted','save-attempted'])check(read(path.join(dir,marker),16,{singleLink:true}).toString()==='1','Missing exclusive extension marker.');
const reportBytes=read(m.ReportPath,128*1024*1024,{singleLink:true}),report=JSON.parse(reportBytes.toString('utf8'));
const file=read(path.join(dir,'candidate.b3d'),64*1024*1024,{singleLink:true});
check(file.subarray(0,4).toString('ascii')==='BZ85'&&equivalent(fileEvidence(file),report.candidateFile),'Private candidate bytes differ.');
const packetSource=packet?{revision,planVersion:g.recipe.plan.schemaVersion,baseModelSha256:g.base.file.sha256,
 candidateModelSha256:hash(file),readbackSha256:hash(reportBytes),grantSha256:m.GrantSha256,
 moventoComponentId:g.recipe.transfer?.sourceComponentId??null,rearCalibrationId:g.recipe.rear?.calibrationId??null}:null;
const result=verifySectionExtensionReport(g.recipe,report,{packetSource});
check(result.panels===m.PlannedPanels&&result.calculatedHoles===m.PlannedHoles&&
 read(m.ReportPath,128*1024*1024,{singleLink:true}).equals(reportBytes)&&
 read(path.join(dir,'candidate.b3d'),64*1024*1024,{singleLink:true}).equals(file),'Extension evidence changed during verification.');
return {...result,reportSha256:hash(reportBytes),candidateSha256:hash(file),grantSha256:m.GrantSha256};
}
