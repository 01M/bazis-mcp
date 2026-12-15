// Pin an explicitly chosen prior calibration report and its catalog fragment.
// Do not scan unrelated catalogs or choose the latest report automatically.
import path from 'node:path';
import {check,canonical,read,fileEvidence,same} from './local-preparation.mjs';
export function verifyHingeCalibrationReport(report){
 check(report?.status==='committed-in-memory'&&report.sourceUnchanged===true&&report.newCalculatedHoles===20&&
  report.oldCalculatedHoles===16&&report.selected?.datumMode===2&&Array.isArray(report.mounts)&&report.mounts.length===4&&
  report.mounts.every(m=>m.transferGeometryPreserved===true&&m.transferHolesPreserved===true&&
   Array.isArray(m.newObjects)&&m.newObjects.some(o=>/\b71B3550\b/.test(o.name))&&m.newObjects.some(o=>/\b173L6100\b/.test(o.name))),
  'Missing successful calibrated Blum catalog evidence.');
 check(typeof report.selected.filename==='string'&&report.selected.filename.trim().length>0,'Missing calibrated catalog filename.');
 return report.selected.filename;
}
export function readHingeCatalog(lab,reportPath){
 const f=path.resolve(reportPath),dir=path.dirname(f);
 check(same(path.dirname(dir),lab)&&/^(hardware|cabinet)-[a-f0-9]{32}$/.test(path.basename(dir))&&
  path.basename(f)==='hardware-result.json','Wrong private hinge calibration report.');
 canonical(dir);
 const data=read(f,4*1024*1024,{singleLink:true}),report=JSON.parse(data.toString('utf8')),filename=verifyHingeCalibrationReport(report);
 check(typeof filename==='string'&&path.isAbsolute(filename)&&path.extname(filename).toLowerCase()==='.fr3d','Wrong calibrated catalog filename.');
 const bytes=read(filename,64*1024*1024,{singleLink:true});
 check(bytes.length>4,'Empty calibrated catalog.');
 return {filename,file:fileEvidence(bytes),report,reportFile:fileEvidence(Buffer.from(JSON.stringify(report,null,2))),datumMode:2};
}
