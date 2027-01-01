const plan='scripts/measured-draft-plan.mjs',kin='scripts/opening-kinematics.mjs';
const runtime='bridge/measured-draft-runtime.js',harness='tests/measured-draft-runtime.test.mjs';
const fronts='tests/workshop-fronts.test.mjs';
const face='explicit face pivots keep the leaf thickness on the correct side of the jamb';
const installed='installed swing and printed arc use the verified animation edge after the signed gap shift';
const corner='corner admission distrusts declarations, wall closure and moving datums';
const cleanup='donor staging preserves the primary clone failure separately from cleanup';
const links='failed native links retain the queried pair and exact UID to identity evidence';
const diff='large reload differences keep the first field, bounded context and both local UID maps';

export const package2cMotionMutations=[
  ['front-edge',kin,fronts,face,"trajectory==='pivot' && door.pivotEdge==='front'",'false'],
  ['exclude-pull',kin,fronts,face,'face ? (sign>0 ? door.maxMm : door.minMm)','face ? (sign>0 ? maxMm : minMm)'],
  ['offset',kin,fronts,face,"['left','right'].includes(door.hingeSide) && door.pivotOffsetMm===undefined",
    "['left','right'].includes(door.hingeSide)"],
  ['edge-name',kin,fronts,face,"['front','rear'].includes(door.pivotEdge)",'true'],
  ['pivot-receipt',kin,fronts,installed,'...(sidePivots.length ? {sidePivots} : {}),',''],
  ['axis',plan,fronts,installed,'pivotEdge:sideAxes.get(p.identity).animationEdge',"pivotEdge:'rear'"],
  ['model-seat',plan,fronts,installed,'block.animation.axisStartMm[i]+asm.blockOriginMm[i]','block.animation.axisStartMm[i]'],
  ['working-shift',plan,fronts,installed,'animationWorldXZMm[j]+installed.minMm[i]-p.worldMinMm[i]','animationWorldXZMm[j]'],
  ['world-z',plan,fronts,installed,'Math.round((plan.depth-z)*1000)/1000:z','z:z'],
  ['endpoint',plan,fronts,installed,'equalVec(a.axisEndMm,point(first.worldMaxMm[1]),0)','true'],
  ['limit',plan,fronts,installed,'axis.angleDeg===pivot.angleDeg &&',''],
  ['replay',plan,harness,corner,"wide.has(d.id)?{...d,pivotEdge:'rear'}:d",'d'],
  ['arc-front','scripts/measured-drawings-model.mjs',fronts,installed,
    'Math.abs(b.animation.doorAngleDeg)>90','Math.abs(b.animation.doorAngleDeg)>=90'],
  ['arc-oracle','scripts/measured-drawings-verify.mjs',fronts,installed,
    '!matches(anim.axisEndMm,hi[1])','false'],
  ['arc-depth','scripts/measured-drawings-verify.mjs',fronts,installed,
    '!close(arc.cy, planTopY + pivotDepth * scale)','false'],
  ['keep-cause',runtime,harness,cleanup,'if (!primaryFailed) throw cleanup;','throw cleanup;'],
  ['keep-cleanup',runtime,harness,cleanup,'...(cleanupError!==null ? {cleanupError} : {}),',''],
  ['stop-cleanup',runtime,harness,cleanup,'if (!primaryFailed) throw cleanup;',''],
  ['link-map',runtime,harness,links,'expected:uidIdentities.filter(o=>expected.has(o.identity))','expected:[]'],
  ['link-index',runtime,harness,links,"kind:'foreign-or-duplicate',index:i","kind:'foreign-or-duplicate',index:0"],
  ['link-count',runtime,harness,links,'actual:linkMismatch.actualCount','actual:expected.size'],
  ['link-stage',runtime,harness,links,'linkMismatch={stage,panelIds:ids',"linkMismatch={stage:'commit',panelIds:ids"],
  ['diff-field',runtime,harness,diff,"field(expected,actual)??''","''"],
  ['diff-offset',runtime,harness,diff,'while (before[offset]===after[offset]) offset++;',''],
  ['diff-context',runtime,harness,diff,'after:context(after)','after:context(before)'],
  ['diff-uid',runtime,harness,diff,'before:phaseMismatch ? peer.identities : expectedIdentities,after:uidIdentities','before:uidIdentities,after:uidIdentities'],
  ['diff-map',runtime,harness,diff,'uidIdentities.push({uid:String(o.UID),identity:id});','']
].map(([id,file,suite,name,from,to])=>['measured-motion-'+id,file,suite,name,[[from,to]]]);
