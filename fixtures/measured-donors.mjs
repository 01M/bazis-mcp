import {createHash} from 'node:crypto';
import {exactSnapshotFromRecipe} from './measured-snapshot.mjs';

// Synthetic articles and byte pins. No native model is needed for these plans.
export function donorAccess(id='a/b') {
  return {stage:'pre-assembled',surfaces:['left','right'].map((hand,i)=>({
    panelId:id+'/side-'+hand,face:i?'-Z':'+Z',source:'niche',toleranceMm:1,toolAccess:true
  }))};
}

export function donorJoinery(id='a/b',sha256='d'.repeat(64)) {
  return ['connector','dowel'].map((kind,i)=>{
    const name=i?'Test pin 8x30':'Test screw 7x50',objectCode=i?'PIN-S':'SCREW-S';
    return {idPrefix:i?'pin':'screw',catalogId:'joint_sample',sha256,kind,
      assembly:'rigid',meshPolicy:'drilling-only',datumMode:'faceButt',
      donor:{identity:'D187L/'+kind+'/1',name,nativeName:name+'\r'+objectCode,
        objectCode,materialCode:i?'M-PIN':'M-SCREW',unit:'шт'},
      seams:['bottom','top'].flatMap(end=>['left','right'].map(hand=>({
        receiverPanelId:id+'/side-'+hand,edgePanelId:id+'/'+end
      }))),
      zOffsetsFromFrontMm:i?[69,101]:[37,133],
      localBores:[
        {target:'receiver',fromFace:i?'mating':'receiverOpposite',d:8,t:i?10:16,drillMode:i?2:1},
        {target:'edge',fromFace:'mating',d:i?8:5,t:i?20:35,drillMode:2}
      ]};
  });
}

function readback(f) {
  const item={id:f.id,vertices:[],frame:'none',datumMode:f.datumMode,definitions:f.bores};
  if (!f.donor) return {...item,name:'auxiliary\rAUX'};
  const screw=f.kind==='connector', [x,y,z]=f.position, s=x===16?1:-1, o=s===1?0:600;
  const axis=[1,0,0],at=[16,0,0];
  return {...item,ownerAssemblyId:'a/b',connectedPanelIds:f.panelIds,nativeDatumMode:3,
    resolvedDatumMode:'faceButt',articlePosition:screw?'5':'6',name:f.donor.nativeName,
    pose:[[o,y,z],[o+s,y,z],[o,y-1,z],[o,y,z-s]],
    definitions:screw?f.bores:f.bores.toReversed(),
    rawDefinitions:screw?[{at:[0,0,0],axis,d:8,t:16,drillMode:1},{at,axis,d:5,t:35,drillMode:2}]:
      [{at,axis,d:8,t:20,drillMode:2},{at,axis:[-1,0,0],d:8,t:10,drillMode:2}]};
}

// The 600 x 800 frame with four donor sites per seam and an optional auxiliary fitting.
export function donorFrameInspection(recipe,extra=false) {
  const inspection=exactSnapshotFromRecipe(recipe);
  inspection.rootCount=extra?2:1;
  inspection.calculatedHoles=extra?34:32;
  inspection.placement=recipe.fittings.map(f=>({id:f.id,physicalMeshVerified:false}));
  inspection.fittings=recipe.fittings.map(readback);
  inspection.bores=recipe.fittings.flatMap(f=>f.bores.map(b=>({...b,fittingId:f.id})));
  return structuredClone(inspection);
}

export function donorNumberingReceipt(receipt,rows) {
  const before=structuredClone(receipt.inspection);
  for (const assembly of before.assemblies)
    for (const panel of assembly.panels) delete panel.articlePosition;
  for (const f of before.fittings) delete f.articlePosition;
  for (const {id,index,beforeT,beforeBoreT} of rows) {
    const f=before.fittings.find(item=>item.id===id);
    f.rawDefinitions[index].t=f.definitions[index].t=beforeT;
    before.bores.find(b=>b.fittingId===id && b.drillMode===1).t=beforeBoreT;
  }
  const donorNumberingBeforeSha256=createHash('sha256').update(JSON.stringify(before)).digest('hex');
  return {...receipt,donorNumberingTransition:rows,donorNumberingBeforeSha256};
}

// Independent forward witness for one connector. Depths include unchanged steps.
export function donorReloadReceipt(receipt,id,depths) {
  const record=structuredClone(receipt), item=record.inspection.fittings.find(f=>f.id===id);
  record.donorReloadTransitions=[];
  for(const [i,afterT] of depths.entries()){
    const beforeT=item.definitions[0].t;
    if(beforeT===afterT) continue;
    const beforeSha256=createHash('sha256').update(JSON.stringify(record.inspection)).digest('hex');
    record.donorReloadTransitions.push({stage:i<2?'reload-candidate':'reload-published',step:i%2?'check':'load',
      beforeSha256,changes:[{id,index:0,beforeT,afterT,deltaMm:afterT-beforeT}]});
    item.rawDefinitions[0].t=item.definitions[0].t=afterT;
  }
  return record;
}
