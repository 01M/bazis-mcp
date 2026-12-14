// Small deterministic property runner: no native access or dependency installation.
// Override the base seed with BAZIS_PROPERTY_SEED=<uint32>; each name and case
// derives an independent seed. Failures report the exact replay command inputs.
// No automatic shrinking: retain minimal fixed regression examples separately.
export function property(name,runs,check){
  const raw=process.env.BAZIS_PROPERTY_SEED??'12648430';
  if(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))||Number(raw)>0xffffffff)throw Error('Invalid BAZIS_PROPERTY_SEED');
  let base=Number(raw)>>>0;
  for(const c of name)base=Math.imul(base^c.charCodeAt(0),16777619)>>>0;
  for(let i=0;i<runs;i++){
    let state=(base+Math.imul(i+1,0x9e3779b9))>>>0;
    const next=()=>{state=(state+0x6d2b79f5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return (t^(t>>>14))>>>0;};
    const int=(lo,hi)=>lo+Math.floor(next()/4294967296*(hi-lo+1));
    const pick=a=>a[int(0,a.length-1)];
    const shuffle=a=>{const b=a.slice();for(let j=b.length-1;j>0;j--){const k=int(0,j);[b[j],b[k]]=[b[k],b[j]];}return b;};
    try{check({int,pick,shuffle});}catch(error){throw new Error('Property '+name+' failed: BAZIS_PROPERTY_SEED='+raw+', case='+i,{cause:error});}
  }
}


// Preserve seed/case evidence across asynchronous integration checks, running
// sequentially so fixture cleanup and output ordering stay deterministic.
export async function propertyAsync(name,runs,check){
  const cases=[],raw=process.env.BAZIS_PROPERTY_SEED??'12648430';
  property(name,runs,r=>cases.push(r));
  for(let i=0;i<cases.length;i++){
    try{await check(cases[i]);}
    catch(error){throw new Error('Property '+name+' failed: BAZIS_PROPERTY_SEED='+raw+', case='+i,{cause:error});}
  }
}
