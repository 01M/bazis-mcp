import {z} from 'zod';
import {planCabinet} from '../dist/cabinet-plan.js';

// Exact integer micrometres keep decimal measurement chains deterministic.
const mm=z.number().min(0).max(100000).refine(n=>Math.round(n*1000)/1000===n)
  .transform(n=>Math.round(n*1000));
const length=mm.refine(n=>n>0);
const id=z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/);
const unique=s=>z.array(s).min(1).max(64).refine(a=>new Set(a.map(v=>v.id)).size===a.length);
const bay=z.strictObject({id,x:mm,y:mm,width:length,height:length});
const level=z.strictObject({id,height:length,bays:unique(bay).optional(),reserve:z.literal(true).optional(),
  cabinet:z.strictObject({panelThicknessMm:z.number().int().positive(),shelfCount:z.number().int().nonnegative(),
    depthMm:z.number().int().positive()}).optional()})
  .refine(l=>[l.bays,l.reserve,l.cabinet].filter(Boolean).length<=1);
const schema=z.strictObject({width:length,height:length,depth:length,source:z.string().trim().min(1).max(2048),
  runs:unique(z.strictObject({id,width:length,levels:unique(level)}))});
const vec=(x,y,z)=>({x:x/1000,y:y/1000,z:z/1000});
const check=(ok,message)=>{if(!ok)throw Error(message)};

export function planMeasured(input){
  const {width,height,depth,source,runs}=schema.parse(input);
  const boxes=[],openings=[],unresolved=[];
  let x=0;
  for(const run of runs){
    let y=0;
    for(const l of run.levels){
      const key=run.id+'/'+l.id,w=run.width,h=l.height;
      function add(suffix,role,u,v,a,b){
        if(!a||!b)return;
        const item={id:key+suffix,role,originMm:vec(x+u,y+v,0),sizeMm:vec(a,b,depth)};
        (role==='opening'?openings:boxes).push(item);
      }
      if(l.cabinet){
        check(l.cabinet.depthMm*1000<=depth,key+' exceeds available depth');
        const plan=planCabinet({...l.cabinet,widthMm:w/1000,heightMm:h/1000});
        for(const p of plan.panels){
          const o=p.originMm;
          boxes.push({id:key+'/'+p.id,role:'panel',originMm:{x:x/1000+o.x,y:y/1000+o.y,
            z:depth/1000-o.z-p.sizeMm.z},sizeMm:p.sizeMm});
        }
      }else if(l.bays){
        // Horizontal members span the run. Uprights terminate at the adjacent rails.
        let bottom=0;
        for(const [v,row] of [...Map.groupBy(l.bays,b=>b.y)].sort(([a],[b])=>a-b)){
          const size=row[0].height;
          check(v>=bottom && v+size<=h,key+' invalid row extent');
          row.sort((a,b)=>a.x-b.x);
          const prefix='/row/'+row[0].id;
          add(prefix+'/below','horizontal',0,bottom,w,v-bottom);
          let edge=0;
          for(const b of row){
            check(b.height===size && b.x>=edge && b.x+b.width<=w,key+' invalid bay '+b.id);
            add('/before/'+b.id,'upright',edge,v,b.x-edge,size);
            add('/bay/'+b.id,'opening',b.x,v,b.width,size);
            edge=b.x+b.width;
          }
          add(prefix+'/end','upright',edge,v,w-edge,size);
          bottom=v+size;
        }
        add('/cap','horizontal',0,bottom,w,h-bottom);
      }else{
        if(!l.reserve)unresolved.push(key);
        add('',l.reserve?'reserve':'unresolved',0,0,w,h);
      }
      y+=h;
    }
    check(y===height,run.id+' height residual mm '+(height-y)/1000);
    x+=run.width;
  }
  check(x===width,'width residual mm '+(width-x)/1000);
  return {source,width:width/1000,height:height/1000,depth:depth/1000,
    frame:'mm, lower left rear, +Z toward viewer',boxes,openings,unresolved,
    nativeVerified:false,productionApproved:false,engineeringApproved:false};
}
