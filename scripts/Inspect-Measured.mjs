import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {planMeasured} from './measured-design.mjs';
import {renderMeasured} from './render-measured.mjs';

const [input,out]=process.argv.slice(2);
if(!input||!out)throw Error('Provide input JSON and a new private output directory');
const plan=planMeasured(JSON.parse(readFileSync(input,'utf8').replace(/^\uFEFF/,'')));
const html=renderMeasured(plan);
mkdirSync(out);
writeFileSync(join(out,'plan.json'),JSON.stringify(plan,null,2),{flag:'wx'});
writeFileSync(join(out,'transfer-review.json'),JSON.stringify({source:plan.source,
  unresolved:plan.unresolved,constraints:plan.constraints,assemblies:plan.transfer,
  nativeBuildReady:false,productionApproved:false},null,2),{flag:'wx'});
writeFileSync(join(out,'review.html'),html,{flag:'wx'});
console.log({boxes:plan.boxes.length,openings:plan.openings.length,unresolved:plan.unresolved.length,productionApproved:false});
