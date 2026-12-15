import fs from 'node:fs';
import vm from 'node:vm';
const source=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8').replace(/\r\n/g,'\n');
export function bundleDowelProbe(config){
 const planner=source('./reference-plan.mjs'),core=source('../bridge/build-reference-movento.js'),
  composition=source('../bridge/project-composition.js');
 const entry=core.indexOf('(() => {\n  const grant=null; // BAZIS_MOVENTO_GRANT');
 const meshStart=composition.indexOf('function compositionMeshEvidence'),meshEnd=composition.indexOf('function runNativeComposition');
 if(entry<0||meshStart<0||meshEnd<=meshStart)throw Error('Missing probe source boundaries.');
 const code='const productPlanner=(()=>{\n'+planner.replace(/^export /gm,'')+'\nreturn {equivalent};})();\n'+
  core.slice(0,entry)+'\n'+composition.slice(meshStart,meshEnd)+'\n'+source('../bridge/cabinet-runtime.js')+
  '\n'+source('../bridge/dowel-calibration-probe.js')+'\nrunDowelCalibrationProbe('+JSON.stringify(config)+');\n';
 new vm.Script(code);return code;
}
