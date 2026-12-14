// Prepare a diagnostic from an existing failed mixed job; no retry or output publication.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {check,canonical,read,hash,fileEvidence,newRun,write,same} from './local-preparation.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {localProjectLibrary} from './local-project-definition.mjs';
import {equivalent} from './reference-plan.mjs';
const [workerId,jobId,...extra]=process.argv.slice(2);
const full=extra.length===1&&extra[0]==='--full';
check(process.platform==='win32'&&(!extra.length||full)&&/^movento-worker-[a-f0-9]{32}$/.test(workerId??'')&&/^accept-[a-f0-9]{32}$/.test(jobId??''),'Supply exact failed worker and job IDs on Windows.');
currentCleanRevision();
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),worker=path.join(lab,workerId);
const json=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));
canonical(worker);
const jobs=path.join(worker,'jobs'),state=json(path.join(jobs,jobId+'.failed.json')),loc=json(path.join(jobs,jobId+'.location.json'));
check(state.state==='failed'&&state.jobId===jobId&&same(path.dirname(loc.directory),lab)&&/^project-[a-f0-9]{32}$/.test(path.basename(loc.directory)),'Wrong failed job.');
const failure=json(path.join(loc.directory,'composition-failure.json')),m=json(path.join(loc.directory,'composition-mismatch.json'));
check(failure.publication==='not-published'&&failure.recovery?.status==='reopened-base-verified'&&m.stage==='hinged-root-import'&&
  m.diagnostic.component==='movento'&&m.diagnostic.field==='row.mesh.triangles','Expected isolated MOVENTO mesh discrepancy.');
const expected=m.expected.rows.find(r=>r.id===m.diagnostic.row),actual=m.actual.rows.find(r=>r.id===m.diagnostic.actualRow);
check(expected&&actual&&/^\d+(\/\d+)*$/.test(expected.id)&&expected.extrusion?.contour?.length===1&&expected.extrusion.contour[0].type==='circle'&&
  equivalent(expected.extrusion,actual.extrusion)&&equivalent(expected.pose,actual.pose)&&expected.mesh.triangles===44&&actual.mesh.triangles===24,'Expected observed circular extrusion case.');
const sources=json(path.join(worker,'components.json')).components;
check(sources.length===2&&new Set(sources.map(s=>s.family)).size===2,'Expected two source families.');
const library=localProjectLibrary(lab),data={};
for(const s of sources){
  const asset=library.register(s.family,path.dirname(path.dirname(s.path)));
  check(equivalent(asset.file,s.file),'Accepted source hash differs.');
  data[s.family]=read(asset.path,64*1024*1024,{singleLink:true});
  check(equivalent(fileEvidence(data[s.family]),s.file),'Source changed.');
}
const directory=newRun(lab,'mesh-probe-'),copies={};
for(const family of ['movento','hinged']){
  const p=path.join(directory,family+'.b3d');fs.writeFileSync(p,data[family],{flag:'wx'});
  copies[family]={path:p,file:fileEvidence(data[family])};
}
const source=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8').replace(/\r\n/g,'\n');
function extract(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i);check(i>=0&&j>i,'Missing shared diagnostic function.');return s.slice(i,j);}
const config={directory,...copies,row:expected.id,name:expected.name,material:expected.extrusion.material,thickness:expected.extrusion.thickness,expectedMesh:expected.mesh};
const composition=source('../bridge/project-composition.js');
const arrange=extract(source('../bridge/build-reference-movento.js'),'function nativeMoventoArrange','// Shared publication gate');
const planner=source('./reference-plan.mjs');
const code=full?
  'const productPlanner=(()=>{\n'+planner.replace(/^export /gm,'')+'\nreturn {equivalent};})();\n'+
  composition.slice(0,composition.indexOf('function runNativeComposition'))+
  'function makeProbeCapture(){\n'+extract(composition,'  const fs=require(\'fs\'),path=require(\'path\').win32,crypto=require(\'crypto\');','  const dir=path.dirname(g.filename)')+
  '\nreturn {capture,shiftSnapshot};}\n'+arrange+'\n'+
  source('../bridge/mesh-composition-probe.js')+'\nrunMeshCompositionProbe('+JSON.stringify(config)+');\n':
  extract(composition,'function compositionMeshEvidence','function runNativeComposition')+'\n'+arrange+'\n'+
  source('../bridge/mesh-accuracy-probe.js')+'\nrunMeshAccuracyProbe('+JSON.stringify(config)+');\n';
new vm.Script(code);
const ScriptPath=path.join(directory,'probe.js');fs.writeFileSync(ScriptPath,code,{flag:'wx'});
const session={RunDirectory:directory,ModelPath:copies.movento.path,ScriptPath,ReportPath:path.join(directory,'report.json'),ScriptSha256:hash(code)};
write(path.join(directory,'probe.json'),session);console.log(JSON.stringify(session));
