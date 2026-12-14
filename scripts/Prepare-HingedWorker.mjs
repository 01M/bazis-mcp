// Prepare the existing typed worker for one local reference-derived hinged family.
import path from 'node:path';
import {compileHingedUnit,resizeHingedWidth} from './reference-plan.mjs';
import {check,same,canonical,read,fileEvidence,newRun,prepareSession} from './local-preparation.mjs';
const [report,source,a,s,csv,index='0']=process.argv.slice(2);
check(process.platform==='win32'&&report&&source&&a==='--authorize'&&s==='--authorize-save'&&
  typeof csv==='string'&&/^\d+$/.test(index),'Usage: reference.json source.b3d --authorize --authorize-save widthsCSV [unitIndex]');
const ref=JSON.parse(read(path.resolve(report),128*1024*1024).toString('utf8')),base=compileHingedUnit(ref,Number(index));
const templatePath=path.resolve(source),data=read(templatePath,64*1024*1024);
const file=fileEvidence(data);
check(file.bytes===ref.source.bytes&&file.sha256===ref.source.sha256,'Reference source hash mismatch.');
const widths=csv.split(',').map(x=>{check(/^\d+(?:\.\d)?$/.test(x),'Invalid width.');return Number(x);});
check(widths.length===2&&new Set(widths).size===2&&Math.max(...widths)<base.carcassSizeMm[0],'Choose two distinct narrower widths.');
widths.forEach(w=>resizeHingedWidth(base,w));resizeHingedWidth(base,base.carcassSizeMm[0]);
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab');canonical(lab);
const dir=newRun(lab,'movento-worker-');
const grant={family:'hinged',templatePath,file,seed:{carcassSizeMm:base.carcassSizeMm},base,
  minWidthMm:Math.min(...widths),maxWidthMm:Math.max(...widths),maxJobs:8,expiresAt:Date.now()+3600000};
const session=prepareSession(dir,data,grant,{Family:'hinged',TemplateWidthMm:base.carcassSizeMm[0],
  WidthsMm:widths,Expected:base.summary,ExpiresInMinutes:60,MaxJobs:8});
console.log(JSON.stringify(session));
