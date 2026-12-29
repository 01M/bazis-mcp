const scope='required contacts survive removal of all hardware and respect explicit shelf roles';
const exposure='both world faces and four ends govern head coverage and tool access before and inside a niche';
const view='cup proposals use finished floor, viewing direction and actual section closure';
const edge='edge distances reject a 22 mm remainder on pitch and narrow joints forbid dowels';
export const contactMutations=[
  ['empty',scope,'if (contact.blockers.length)','if (false)'],
  ['native',scope,"orderScope==='full-order' && carcass.unresolved.length",'false'],
  ['plan-scope',scope,"(plan.orderScope??'full-order')===orderScope",'true'],
  ['plan-panels',scope,'check(samePanelInventory(plan,recipe),','check(true,'],
  ['plan-bindings',scope,'JSON.stringify(plan.hardwareBindings??[])===JSON.stringify(recipe.hardwareBindings??[])','true'],
  ['prepare',scope,'requireCarcassContacts(recipe,plan);','','measured-draft-bundle'],
  ['replay',scope,'sameRecordValue(actual,recipe.carcass)','true','measured-draft-plan'],
  ['fixed',scope,"if (expected==='fixed') fixed.push(p);","if (expected==='fixed') continue;"],
  ['beam',scope,"p.shelfRole==='fixed'",'false','shelf-deflection'],
  ['support',scope,"else if (!recipe.hardwareBindings?.some","else if (false && !recipe.hardwareBindings?.some"],
  ['stable-side',scope,'faceAt(map,receiver,n,s).face','faceAt(map,receiver,n,-s).face'],
  ['all-ends',exposure,"'+X','-Y','+Y'","'+X','-Y'"],
  ['rotation',exposure,"],asm.quarterTurn);",'],0);'],
  ['tool',exposure,'row?.toolAccess===true','!!row'],
  ['in-situ',exposure,"!(a.stage==='in-situ' && covered)",'true'],
  ['head',exposure,'grid.offsetsMm.some','grid.offsetsMm.every'],
  ['radius',exposure,'radius+s.toleranceMm','s.toleranceMm'],
  ['tolerance',exposure,'v+r','v+radius'],
  ['unknown',exposure,'row?.toleranceMm??null','row?.toleranceMm??0'],
  ['inside-cup',exposure,'insideCups:0','insideCups:1'],
  ['grid',exposure,'[69,last-32]','[69,last]'],
  ['floor',view,'a?.finishedFloorYMm??',''],
  ['eye',view,'a?.eyeHeightMm??1600','1600'],
  ['section',view,'p.worldMaxMm[n]>=frame.seamPlaneCoord','true'],
  ['view',view,'sign*(y-eyeY)>0','sign*(y-eyeY)<0'],
  ['cup-cover',view,'hidden(surface,edge.worldMaxMm,0)','true'],
  ['upper',edge,'v<=60','v<=61'],
  ['lower',edge,'minMm=narrowSeam(length)?25:30','minMm=narrowSeam(length)?25:29'],
  ['narrow',edge,'length>=100 && length<=150','length>=100 && length<150'],
  ['narrow-dowel',edge,'narrow?dowelOffsetsMm===undefined','narrow?true','hardware-layout'],
  ['axes',edge,"reasons.push('JOINT_AXIS_CONFLICT')",'void 0'],
  ['remainder',edge,"issue(edge,'JOINT_EDGE_DISTANCE');",'void 0;','hardware-layout']
].map(([id,name,from,to,file='carcass-contacts'])=>['contacts-'+id,'scripts/'+file+'.mjs',
  'tests/carcass-contacts.test.mjs',name,[[from,to]]]);
