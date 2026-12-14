// Local operator: generate one build + save script and one independent verifier.
// No customer input; only the pinned synthetic fixture may be used.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {cabinetAcceptanceLayout} from './cabinet-probe-layout.mjs';

const check=(ok,message)=>{if(!ok)throw new Error(message);};
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
function canonical(p){
  check(path.isAbsolute(p)&&same(path.resolve(p),p),'Expected canonical absolute path.');
  for(let q=p;;q=path.dirname(q)){
    check(!fs.lstatSync(q).isSymbolicLink(),'Link in laboratory path.');
    if(path.dirname(q)===q)break;
  }
  check(same(fs.realpathSync(p),p),'Noncanonical path.');
}
const [source,authorize,save,...extra]=process.argv.slice(2);
check(process.platform==='win32'&&source&&authorize==='--authorize'&&save==='--authorize-save'&&
  (extra.length===0||(extra.length===2&&extra[0]==='--spec'&&extra[1])),
  'Usage: node scripts/Prepare-FurnitureAcceptance.mjs <fixture> --authorize --authorize-save [--spec JSON]');
const local=process.env.LOCALAPPDATA;
check(local&&path.isAbsolute(local),'LOCALAPPDATA missing.');
const lab=path.join(local,'BazisMcpLab'), fixture=path.resolve(source);
canonical(fixture);canonical(lab);
const stat=fs.statSync(fixture);
check(stat.isFile()&&stat.nlink===1&&stat.size===31158,'Wrong synthetic fixture size.');
const bytes=fs.readFileSync(fixture);
check(bytes.length===31158&&
  crypto.createHash('sha256').update(bytes).digest('hex')==='fb3415e8a6229c0b6113247b89138e9602bf7866b590c762bbb491bbc93f8e5b',
  'Wrong synthetic fixture.');
let spec={widthMm:800,heightMm:720,depthMm:560,panelThicknessMm:16,shelfCount:2,
  shelfFrontInsetMm:20,frontEdgeBandThicknessMm:1,carcassJoinery:'dowel8x30',
  back:'overlay6',doors:'overlay-double16'};
if(extra.length){
  const f=path.resolve(extra[1]);canonical(f);
  const st=fs.statSync(f);
  check(st.isFile()&&st.size<=16384,'Invalid spec.');
  spec=JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
}
const layout=cabinetAcceptanceLayout(spec);
check(layout.spec.doors==='overlay-double16'&&layout.spec.heightMm>=400&&
  layout.spec.widthMm>=160&&layout.spec.depthMm>=100,'Unsupported hinge calibration layout.');
// Reuse the already approved local fragment from the successful calibration.
const successful=fs.readdirSync(lab,{withFileTypes:true}).filter(e=>e.isDirectory()&&/^hardware-[a-f0-9]{32}$/i.test(e.name))
  .map(e=>path.join(lab,e.name,'hardware-result.json')).filter(p=>fs.existsSync(p))
  .sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs);
let catalog=null;
for(const reportPath of successful){
  canonical(reportPath);
  const st=fs.statSync(reportPath);
  if(!st.isFile()||st.size>4*1024*1024)continue;
  const report=JSON.parse(fs.readFileSync(reportPath,'utf8'));
  if(report.status!=='committed-in-memory'||report.sourceUnchanged!==true||
    report.newCalculatedHoles!==20||report.oldCalculatedHoles!==16||report.mounts?.length!==4||
    !report.mounts.every(m=>m.transferGeometryPreserved===true&&m.transferHolesPreserved===true&&
      m.newObjects?.some(o=>/\b71B3550\b/.test(o.name))&&m.newObjects.some(o=>/\b173L6100\b/.test(o.name))))continue;
  const filename=report.selected?.filename;
  if(typeof filename!=='string'||path.extname(filename).toLowerCase()!=='.fr3d'||!fs.existsSync(filename))continue;
  canonical(filename);
  const f=fs.statSync(filename);
  check(f.isFile()&&f.size>0&&f.size<=64*1024*1024,'Invalid calibrated fragment.');
  catalog={filename,bytes:f.size,sha256:crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex'),
    datumMode:report.selected.datumMode};
  break;
}
check(catalog&&catalog.datumMode===2,'No available successfully calibrated Blum fragment.');
const dir=path.join(lab,'cabinet-'+crypto.randomUUID().replaceAll('-',''));
fs.mkdirSync(dir);canonical(dir);
const filename=path.join(dir,'model.b3d');
fs.writeFileSync(filename,bytes,{flag:'wx'});
const runtime=fs.readFileSync(new URL('../bridge/cabinet-runtime.js',import.meta.url),'utf8');
const template=fs.readFileSync(new URL('../bridge/probes/10-catalog-hinges.js',import.meta.url),'utf8');
const slot='const grant = null; // BAZIS_HARDWARE_GRANT';
check(template.split(slot).length===2,'Unexpected template.');
function script(name,mode,authorizeSave){
  const p=path.join(dir,name);
  const grant={filename,layout,mode,authorizeSave,...(authorizeSave?{catalog,expiresAt:Date.now()+900000}:{})};
  fs.writeFileSync(p,runtime+'\n'+template.replace(slot,()=> 'const grant = '+JSON.stringify(grant)+'; // BAZIS_HARDWARE_GRANT'),{flag:'wx'});
  return p;
}
const session={RunDirectory:dir,ModelPath:filename,ScriptPath:script('build-furniture.js','furniture-build',true),
  OutputPath:path.join(dir,'furniture-export','result.b3d'),
  VerifierPath:script('verify-furniture.js','furniture-verify',false),
  ExpectedHinges:4,ExpectedHoles:36,CalibratedCatalog:true,ExpiresInMinutes:15,SavesAuthorized:1};
fs.writeFileSync(path.join(dir,'expected-plan.json'),JSON.stringify(layout,null,2),{flag:'wx'});
fs.writeFileSync(path.join(dir,'furniture-session.json'),JSON.stringify(session,null,2),{flag:'wx'});
console.log(JSON.stringify(session));
