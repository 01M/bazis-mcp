// Read-only independent check of an exact private extension, using the
// current clean checkout to reconstruct the original authorized script.
import fs from 'node:fs';
import path from 'node:path';
import {check,canonical,read,same,hash,fileEvidence} from './local-preparation.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {resolveSectionExtension,extensionConfig} from './section-extension-input.mjs';
import {bundleSectionExtension} from './section-extension-bundle.mjs';
import {verifyFormatting} from './resident-source-evidence.mjs';
import {verifySectionExtensionReport} from './section-extension-evidence.mjs';
import {equivalent} from './reference-plan.mjs';
const [id,...rest]=process.argv.slice(2);
check(process.platform==='win32'&&/^extension-probe-[a-f0-9]{32}$/.test(id??'')&&!rest.length,'Specify exact extension-probe ID.');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),dir=path.join(lab,id),revision=currentCleanRevision();canonical(lab);canonical(dir);
const readJson=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));
const m=readJson(path.join(dir,'probe.json'));
check(m.Mode==='private-shared-carcass-extension'&&m.Revision===revision&&same(m.RunDirectory,dir)&&
 same(m.ModelPath,path.join(dir,'base.b3d'))&&same(m.ScriptPath,path.join(dir,'probe.js'))&&same(m.ReportPath,path.join(dir,'report.json'))&&
 Number.isSafeInteger(m.ExpiresAt)&&m.EngineeringApproved===false,'Wrong extension manifest or checkout.');
const resolved=resolveSectionExtension(lab,m.Source?.workerId,m.Source?.jobId,m.Source?.definition);
const g=extensionConfig(dir,m.ExpiresAt,resolved);
check(m.Rear===Boolean(g.recipe.rear)&&m.Drawer===Boolean(g.recipe.transfer),'Extension route differs.');
const expected=Buffer.from(bundleSectionExtension(g),'utf8'),actual=read(m.ScriptPath,16*1024*1024,{singleLink:true});
check(hash(expected)===m.ScriptSha256,'Trusted extension reconstruction differs.');
if(!expected.equals(actual))verifyFormatting(expected,actual);
for(const x of [g.base,g.dowel,g.movento].filter(Boolean))check(equivalent(fileEvidence(read(x.path,64*1024*1024,{singleLink:true})),x.file),'Pinned extension input differs.');
for(const marker of ['attempted','save-attempted'])check(read(path.join(dir,marker),16,{singleLink:true}).toString()==='1','Missing exclusive extension marker.');
const reportBytes=read(m.ReportPath,128*1024*1024,{singleLink:true}),report=JSON.parse(reportBytes.toString('utf8'));
const file=read(path.join(dir,'candidate.b3d'),64*1024*1024,{singleLink:true});
check(file.subarray(0,4).toString('ascii')==='BZ85'&&equivalent(fileEvidence(file),report.candidateFile),'Private candidate bytes differ.');
const result=verifySectionExtensionReport(g.recipe,report);
check(result.panels===m.PlannedPanels&&result.calculatedHoles===m.PlannedHoles&&
 read(m.ReportPath,128*1024*1024,{singleLink:true}).equals(reportBytes)&&
 read(path.join(dir,'candidate.b3d'),64*1024*1024,{singleLink:true}).equals(file),'Extension evidence changed during verification.');
console.log(JSON.stringify({status:'PrivateSectionExtensionEvidenceVerified',...result,revision}));
