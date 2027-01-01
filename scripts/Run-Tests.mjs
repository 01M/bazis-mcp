import {execFileSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));

export function testFiles(dir=root) {
  function walk(path) {
    return readdirSync(dir+'/'+path,{withFileTypes:true}).flatMap(entry=>{
      const file=path+'/'+entry.name;
      if(entry.isDirectory())return entry.name==='node_modules'?[]:walk(file);
      if(!file.endsWith('.test.mjs'))return [];
      if(!entry.isFile())throw Error('Expected regular test file');
      return [file];
    });
  }
  return walk('tests').sort();
}

export function shardArgs(args) {
  const match=/^([1-8])\/([2-8])$/.exec(args[1]);
  if(args.length!==2||args[0]!=='--shard'||!match||+match[1]>+match[2])
    throw Error('Expected --shard k/n with 1 <= k <= n and 2 <= n <= 8');
  return {k:+match[1],n:+match[2]};
}

// Node 22 TAP durations in 0.5 s units (CI 53207654759), plus one process per file.
export const suiteCosts=Object.freeze({
  'audit-cards':3,'audit-inventory':4,'catalog-inspect-runtime':13,
  'clean-section-runtime':2,'compact-audit':3,'compact-levels':2,
  'compact-rd':2,'compact-rd-pdf':4,'corner-projections':3,
  'd5-xml':2,'delivery-erection-plan':3,'donor-xml':3,
  'drawing-preflight':10,'empty-seed':5,'groove-topology':3,
  'hardware-layout':2,'hinge-motion':4,'hinged-section-native':9,
  'hinged-section-plan':12,'installation-drawings':4,'installation-integrity':2,
  'integration':11,'joined-native':8,'joined-section-plan':6,
  'joinery-controller':25,'joinery-review':3,'joinery-source':2,
  'kitchen-drawings':6,'kitchen-scale':3,'legacy-worker-admission':8,
  'lift-projections-measured':2,'lift-tiers':3,'local-project-definition':9,
  'mcp-profile':10,'measured-batch':34,'measured-built-in':2,
  'measured-bundle-cache':3,'measured-bundle-source':5,'measured-corner':2,
  'measured-draft-cli':7,'measured-draft-plan':2,'measured-draft-runtime':71,
  'measured-drawings':6,'measured-drawings-cli':6,'measured-drawings-output':11,
  'measured-hardware-edit':2,'measured-magnetic-edit':2,'measured-mcp-tools':4,
  'measured-resident-artifact':13,'measured-runner-edit':2,'measured-variants':3,
  'measured-verdict':2,'measured-workshop-album':5,'measured-workshop-cards':7,
  'measured-workshop-pdf':13,'measured-workshop-views':2,'modern-kitchen':9,
  'mutation-evidence':3,'mutation-queues':2,'native-specification':13,
  'operator-common':6,'order-album':3,'order-reconcile':3,
  'p1-xml-projection':11,'product-worker-bundle':2,'production-rules-mcp':2,
  'project-composition':4,'resident-acceptance-bundle':9,'resident-batch-cli':10,
  'resident-source-evidence':10,'section-extension-native':4,'section-production-packet':2,
  'tall-magnetic-draft':10,'variant-metrics':2,'wardrobe-album':2,
  'wardrobe-drawings':2,'worker-artifact-evidence':4,'workshop-fronts':2,
  'workshop-kitchen-api':2,'workshop-mesh':2,'workshop-schedule':3
});
export function testShards(files,n) {
  if(!Number.isInteger(n)||n<2||n>8||files.length<n||new Set(files).size!==files.length)
    throw Error('Invalid test partition');
  const bins=Array.from({length:n},()=>({files:[],load:0}));
  const weight=file=>1+(suiteCosts[file.slice(6,-9)]??0);
  for(const file of [...files].sort().sort((a,b)=>weight(b)-weight(a))){
    const bin=bins.reduce((a,b)=>a.load<=b.load?a:b);
    bin.files.push(file);
    bin.load+=weight(file);
  }
  const parts=bins.map(bin=>bin.files),union=parts.flat().sort();
  if(parts.some(part=>!part.length)||union.length!==files.length||
     [...files].sort().some((file,i)=>union[i]!==file))throw Error('Incomplete test partition');
  return parts;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {k,n}=shardArgs(process.argv.slice(2)),files=testFiles(),part=testShards(files,n)[k-1];
  const options={stdio:'inherit',cwd:root,windowsHide:true};
  if(process.platform==='win32')execFileSync('cmd.exe',['/d','/c','npm run build'],options);
  else execFileSync('npm',['run','build'],options);
  execFileSync(process.execPath,['--test',...part],options);
  console.log('Test shard '+k+'/'+n+': '+part.length+' files (catalog '+files.length+')');
}
