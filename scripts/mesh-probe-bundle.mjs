import fs from 'node:fs';
import vm from 'node:vm';
import {check} from './local-preparation.mjs';
// Shared diagnostic bundling, exercised by CI without native execution.
const source=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8').replace(/\r\n/g,'\n');
function extract(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i);check(i>=0&&j>i,'Missing shared diagnostic function.');return s.slice(i,j);}
export function bundleMeshProbe(config,full=false){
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
return code;
}
