// Observed drill layouts only, not universal catalog or manufacturing limits.
// Consume the audited world-frame panel bores, independently of holeDefinitions.
const near=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<0.001;
const vec=x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite);
const same=(a,b)=>vec(a)&&vec(b)&&a.every((x,i)=>near(x,b[i]));
const delta=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const moved=(a,d,t)=>a.map((x,i)=>x+d[i]*t);
const opposite=(a,b)=>same(a,b.map(n=>-n));
const perpendicular=(a,b)=>near(dot(a,b),0);
const size=(h,d,z,m=2)=>h&&near(h.diameterMm,d)&&near(h.depthMm,z)&&h.drillMode===m;
const article=f=>(f.name??'').split('\r').at(-1).trim().replace(/\s+/g,' ');
function family(f){
  const code=article(f);
  if(/^шкант\s*8\s*[xх×]\s*30$/iu.test(code))return 'dowel8x30';
  if(code==='9059487')return 'rastex';
  if(code==='2574 20')return 'flipper';
  if(code==='KON 7,0 x 50 IB')return 'euro7x50';
  if(/^71B3550(?: |$)/.test(code))return 'hinge110';
  if(/^956A1002(?: |$)/.test(code))return 'magneticTipOn';
  if(/^955\.1008(?: |$)/.test(code))return 'catchPlate';
  if(/d10[xх×]76\b/i.test(f.name)&&code==='-Отв.')return 'tipBore';
}

function hinge(holes){
  if(holes.length!==5)return false;
  const cup=holes.find(h=>size(h,35,13));
  if(!cup)return false;
  const pilots=holes.filter(h=>h!==cup);
  const door=pilots.filter(h=>h.panel===cup.panel);
  const wall=pilots.filter(h=>h.panel!==cup.panel);
  if(door.length!==2||wall.length!==2||wall[0].panel!==wall[1].panel||
     !pilots.every(h=>size(h,3,2))||!door.every(h=>same(h.direction,cup.direction)))return false;
  const axis=wall[0].direction;
  if(!same(axis,wall[1].direction)||!perpendicular(axis,cup.direction))return false;
  const arm=delta(door[0].position,door[1].position);
  const mid=moved(door[1].position,arm,0.5);
  if(!near(Math.hypot(...arm),45)||!perpendicular(arm,axis)||!perpendicular(arm,cup.direction)||
     !same(mid,moved(cup.position,axis,-9.5)))return false;
  // Two observed offsets. Both pilots must use the same one.
  return [8,8.5].some(offset=>{
    const origin=moved(cup.position,axis,offset);
    return [20,52].every(z=>wall.some(h=>same(h.position,moved(origin,cup.direction,-z))));
  });
}

function layout(type,holes){
  if(type==='hinge110')return hinge(holes);
  const by=(d,z,m)=>holes.find(h=>size(h,d,z,m));
  if(type==='rastex'){
    const edge=by(8,34),cam=by(15,13),stud=by(5,12);
    return holes.length===3&&edge&&cam&&stud&&edge.panel===cam.panel&&edge.panel!==stud.panel&&
      same(edge.position,stud.position)&&opposite(edge.direction,stud.direction)&&
      perpendicular(edge.direction,cam.direction)&&same(moved(edge.position,edge.direction,34),
        moved(cam.position,cam.direction,8));
  }
  if(holes.length!==2||holes[0].panel===holes[1].panel)return false;
  if(type==='flipper'){
    const pin=by(5,13),socket=by(15,11);
    return pin&&socket&&perpendicular(pin.direction,socket.direction)&&
      same(moved(pin.position,pin.direction,-6.5),moved(socket.position,socket.direction,7));
  }
  if(type==='euro7x50'){
    return [16,16.5].some(t=>{
      const through=by(8,t,1),pilot=by(5,53-t);
      return through&&pilot&&same(through.direction,pilot.direction)&&
        same(moved(through.position,through.direction,t),pilot.position);
    });
  }
  const short=by(8,10),long=by(8,22);
  return type==='dowel8x30'&&short&&long&&opposite(short.direction,long.direction)&&
    same(short.position,long.position);
}

function tipGroup(members){
  if(members.length!==3||!members[0].parentUid)return false;
  const find=t=>members.find(m=>m.type===t);
  const tip=find('magneticTipOn'),plate=find('catchPlate'),drill=find('tipBore');
  if(!tip||!plate||!drill||tip.holes.length||plate.holes.length||drill.holes.length!==1)return false;
  const [bore]=drill.holes;
  const pose=tip.worldPose;
  if(![pose,plate.worldPose].every(p=>Array.isArray(p)&&p.length===4&&p.every(vec)))return false;
  const axis=delta(pose[1],pose[0]),up=delta(pose[3],pose[0]);
  return size(bore,10,76)&&same(axis,bore.direction)&&near(Math.hypot(...up),1)&&
    perpendicular(axis,up)&&same(moved(pose[0],up,-9),bore.position)&&
    same(moved(bore.position,axis,-1),plate.worldPose[0])&&
    same(delta(plate.worldPose[3],plate.worldPose[0]),axis);
}

export function reviewHardware(rows,panels){
  const members=new Map();
  for(const f of rows.filter(x=>x.kind==='fastener')){
    members.set(f.uid,{uid:f.uid,type:family(f),parentUid:f.parentUid,worldPose:f.worldPose,holes:[]});
  }
  for(const p of panels)for(const h of p.bores){
    if(!members.has(h.fastenerUid)||!vec(h.position)||!vec(h.direction)||!near(Math.hypot(...h.direction),1))
      throw Error('Expected audited carrier and world bore');
    members.get(h.fastenerUid).holes.push({...h,panel:p.uid});
  }
  const groups=new Map(),checks=[],unclassified=[];
  function record(type,items,matched){
    checks.push({type,carriers:items.map(x=>x.uid),panels:[...new Set(items.flatMap(x=>x.holes.map(h=>h.panel)))],
      matchedObservedLayout:matched===true});
  }
  for(const f of members.values()){
    if(!f.type){unclassified.push(f.uid);continue;}
    if(['magneticTipOn','catchPlate','tipBore'].includes(f.type)){
      if(!groups.has(f.parentUid))groups.set(f.parentUid,[]);
      groups.get(f.parentUid).push(f);
    }else record(f.type,[f],layout(f.type,f.holes));
  }
  for(const items of groups.values())record('magneticTipOn',items,tipGroup(items));
  const issues=checks.filter(c=>!c.matchedObservedLayout).map(c=>({code:'REFERENCE_JOINT_LAYOUT',...c}));
  return {checks,unclassified,issues};
}
