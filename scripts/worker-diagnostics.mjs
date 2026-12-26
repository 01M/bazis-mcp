import fs from 'node:fs';
import path from 'node:path';
import {check,read,same,canonical} from './local-preparation.mjs';
const json=f=>JSON.parse(read(f,128*1024*1024,{singleLink:true}).toString('utf8'));

// Compact local diagnostics for the operator; never follow an arbitrary path
// or treat the absence of a terminal record as permission to resubmit.
export function describeWorkerFailure(lab,dir){
  try{
    check(same(path.dirname(dir),lab)&&/^movento-worker-[a-f0-9]{32}$/.test(path.basename(dir)),'Wrong diagnostic directory.');
    const rd=path.join(dir,'jobs'),result={jobs:[]};
    canonical(rd);
    const safeText=v=>typeof v==='string'?v.slice(0,500):null;
    const host=path.join(dir,'host-failure.json');
    if(fs.existsSync(host)){const h=json(host);result.host={status:safeText(h.status),message:safeText(h.message)};}
    const files=fs.readdirSync(rd).filter(f=>/^[a-z0-9][a-z0-9_-]{0,47}\.(queued|running|failed|verified)\.json$/.test(f));
    for(const jobId of [...new Set(files.map(f=>f.split('.')[0]))].slice(0,8)){
      const state=['failed','verified','running','queued'].find(s=>files.includes(jobId+'.'+s+'.json'));
      const j=json(path.join(rd,jobId+'.'+state+'.json'));
      const item={jobId,state,diagnostic:safeText(j.diagnostic)};
      const loc=path.join(rd,jobId+'.location.json');
      if(fs.existsSync(loc)){
        const d=json(loc).directory;
        if(typeof d==='string'&&same(path.dirname(d),lab)&&/^(project|hinged|movento)-[a-f0-9]{32}$/.test(path.basename(d))){
          for(const name of ['composition-failure.json','hinged-failure.json','build-failure.json','reopen-failure.json']){
            const f=path.join(d,name);if(!fs.existsSync(f))continue;
            const report=json(f);
            item.failure={report:name,stage:safeText(report.stage),message:safeText(report.message),publication:safeText(report.publication),
              recovery:safeText(report.recovery?.status),field:safeText(report.diagnostic?.field),component:safeText(report.diagnostic?.component),
              sectionId:safeText(report.diagnostic?.sectionId)};
            break;
          }
        }
      }
      result.jobs.push(item);
    }
    return result;
  }catch(error){return {status:'diagnostic-unavailable',message:String(error.message).slice(0,500)};}
}
