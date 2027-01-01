// Read-only report. A blocked survey is a valid diagnostic, not an approval.
import {readFileSync} from 'node:fs';
import {analyzeSiteFit} from './site-fit.mjs';

const args=process.argv.slice(2);
if (args.length!==4 || !['--survey','--recipe'].every(k=>args[0]===k || args[2]===k))
  throw Error('Usage: node scripts/Check-SiteFit.mjs --recipe <recipe.json> --survey <survey.json>');
const read=k=>JSON.parse(readFileSync(args[args.indexOf(k)+1],'utf8').replace(/^\uFEFF/,''));
const report=analyzeSiteFit(read('--recipe'),read('--survey'));
console.log(JSON.stringify(report,null,2));
if (report.status==='blocked') process.exitCode=1;
