import fs from 'node:fs';
import vm from 'node:vm';
const source=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8').replace(/\r\n/g,'\n');
export function bundleSectionExtension(config,{historicalPlanner=null}={}){
 const planner=historicalPlanner===null?source('./reference-plan.mjs'):historicalPlanner.replace(/\r\n/g,'\n'),core=source('../bridge/build-reference-movento.js'),composition=source('../bridge/project-composition.js');
 const entry=core.indexOf('(() => {\n  const grant=null; // BAZIS_MOVENTO_GRANT');
 if(entry<0)throw Error('Missing extension bundle boundary.');
 const code='const productPlanner=(()=>{\n'+planner.replace(/^export /gm,'')+'\nreturn {equivalent,verifyCompositionSource};})();\n'+
  core.slice(0,entry)+'\n'+composition+'\n'+source('../bridge/cabinet-runtime.js')+'\n'+source('../bridge/dowel-calibration-probe.js')+'\n'+
  source('../bridge/section-hinges.js')+'\n'+source('../bridge/section-extension.js')+'\nrunNativeSectionExtension('+JSON.stringify(config)+');\n';
 new vm.Script(code);return code;
}
