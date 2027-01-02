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
  ['lower',edge,'minMm=narrowSeam(length) && narrowSeam(depth)?25:30','minMm=narrowSeam(length) && narrowSeam(depth)?25:29'],
  ['narrow',edge,'length>=100 && length<=150','length>=100 && length<150'],
  ['narrow-dowel',edge,'narrow?dowelOffsetsMm===undefined','narrow?true','hardware-layout'],
  ['axes',edge,"reasons.push('JOINT_AXIS_CONFLICT')",'void 0'],
  ['remainder',edge,"issue(edge,'JOINT_EDGE_DISTANCE');",'void 0;','hardware-layout']
].map(([id,name,from,to,file='carcass-contacts'])=>['contacts-'+id,'scripts/'+file+'.mjs',
  'tests/carcass-contacts.test.mjs',name,[[from,to]]]);

const joint='a declared joint cannot move its drill grid or disappear from the plan';
const manual='manual support coordinates and every bore stay bound to the selected plan';
const bore='a complete donor recipe cannot move a shelf bore or a whole module';
const placement='the transfer binds each local frame and finished dimension by identity';
const finished='one panel cannot slide inside an otherwise unchanged assembly';
contactMutations.push(...[
  ['joint-grid',joint,'JSON.stringify(sites.get(site.id))===JSON.stringify(site)','true'],
  ['unplanned',joint,'f.donor || plan.hardwareBindings?.some','true || plan.hardwareBindings?.some'],
  ['manual-missing',manual,'check(!required.size,problem+','check(true,problem+'],
  ['manual-position',manual,'check(point(at,position),','check(true,'],
  ['manual-bore',manual,'point(tip,entry) && ',''],
  ['manual-axis',manual,'direction.every((n,k)=>axis[k]===(plus && k===2?-n:n))','true'],
  ['manual-drill',manual,'JSON.stringify(drill)===JSON.stringify(actual)','true'],
  ['manual-pin',manual,'JSON.stringify(spec)===JSON.stringify(mounted)','true'],
  ['box-origin',placement,"vector(key,'box origin',","if(false) vector(key,'box origin',"],
  ['box-size',placement,"vector(key,'box size',","if(false) vector(key,'box size',"],
  ['pair',bore,'    requirePlannedGeometry(plan,recipe);',''],
  ['module',placement,"vector(id,'blockOriginMm',","if(false) vector(id,'blockOriginMm',"],
  ['project',placement,"['width','height','depth']","['width','height']"],
  ['owner',placement,'same(row.sharedAssemblyIds,p.sharedAssemblyIds)','true'],
  ['axes',placement,"['localX','localY','localZ']","['localX','localY']"],
  ['min',placement,"vector(key,'worldMinMm',","if(false) vector(key,'worldMinMm',"],
  ['max',placement,"vector(key,'worldMaxMm',","if(false) vector(key,'worldMaxMm',"],
  ['size',placement,"vector(key,'faceSizeMm',","if(false) vector(key,'faceSizeMm',"],
  ['datum',placement,"vector(key,'ownerOriginMm',","if(false) vector(key,'ownerOriginMm',"],
  ['core-origin',placement,"vector(key,'panelOriginMm',","if(false) vector(key,'panelOriginMm',"],
  ['preview',placement,'if (preview) {','if (false) {'],
  ['front',placement,'grid(row.frontPlaneZ) && equal(p.frontPlaneZ,plus?depth-row.frontPlaneZ:row.frontPlaneZ)','true'],
  ['mirror',finished,'depth-block[2]-entry.spec.depthMm','block[2]'],
  ['shelf-edges',finished,'same(plan.shelfDetails,recipe.shelfDetails)','true'],
  ['deduction',finished,'size[0]-2*gap','size[0]-gap'],
  ['veneer',finished,'n+p.coreOffsetZMm*p.localZ[k]','n']
].map(([id,name,from,to])=>['contacts-geometry-'+id,'scripts/carcass-contacts.mjs',
  'tests/measured-transfer-geometry.test.mjs',name,[[from,to]]]));
