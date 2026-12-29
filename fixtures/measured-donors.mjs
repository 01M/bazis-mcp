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
