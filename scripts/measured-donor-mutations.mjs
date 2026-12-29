const input='donor cards bind both codes, the source identity and the independent seam recipe';
const geometry='property: donor bores follow the actual outer face and keep zero dowel clearance';
const contacts='a pinned pair needs full hidden head coverage, tool access and both exact rows';
const evidence='donor evidence rechecks local definitions, pose, owner, links and both calculated holes';
const files='catalog accepts a donor only as a stable single-link BZ85 file with its own digest';
const sheets='compact A3 counts pinned drilling-only pairs exactly once under Russian names';
const fit='measured-fittings',join='measured-joinery',seam='carcass-contacts',plan='measured-draft-plan';
const pin='measured-draft-bundle',bom='measured-drawings-model';
export const measuredDonorMutations=[
  ['kind',input,fit,"c.identity.split('/')[1]===f.kind","true"],
  ['unit',input,fit,"c.unit==='шт'","true"],
  ['code',input,fit,'text(c.materialCode)','true'],
  ['name',input,fit,"c.nativeName===c.name+'\\r'+c.objectCode","true"],
  ['catalog',input,join,'other.catalogId===catalogId','true'],
  ['same-bytes',input,join,'other.sha256===sha256','true'],
  ['split-object',input,join,'other.donor.objectCode!==donor.objectCode','true'],
  ['split-material',input,join,'other.donor.materialCode!==donor.materialCode','true'],
  ['contradiction',input,join,'Object.keys(donor).every(k=>donor[k]===previous.donor[k])','true'],
  ['order',input,join,"(group.panelOrder??'receiver-first')==='receiver-first'","true"],
  ['raw',input,plan,'!rawFittings.some(f=>f.donor!==undefined)','true'],
  ['rebind',input,plan,'sameRecordValue(expected,donors)','true'],
  ['intent',input,seam,'JSON.stringify(recipe.donorJoinery??[])','JSON.stringify((plan.joinery??[]).filter(g=>g.donor))'],
  ['edge',input,fit,'b.edgeOpen===undefined && b.calculatedDrillMode===undefined','b.calculatedDrillMode===undefined'],
  ['face-diameter',input,fit,'side.d===8 && side.t','side.t'],
  ['pilot',input,fit,'end.d===(screw?5:8)','true'],
  ['depth',geometry,fit,'end.t===(screw?35:20)','true'],
  ['tenon',geometry,fit,'side.t===(screw?16:10)','true'],
  ['mid',geometry,fit,'near(f.position[1],(b.worldMinMm[1]+b.worldMaxMm[1])/2)','true'],
  ['seat',geometry,fit,'same(f.position,end.at)','true'],
  ['bottom',geometry,seam,'pins[0].bores[1].t-20','2'],
  ['brand',geometry,seam,'choice.option=screws[0].donor.name;',''],
  ['visibility',contacts,seam,"reasons.push('VISIBLE_CONFIRMAT')","void 0"],
  ['screw-grid',contacts,seam,'!exact(offsetsMm,choice.offsetsMm)','false'],
  ['pin-grid',contacts,seam,'!exact(dowelOffsetsMm,choice.dowelOffsetsMm)','false'],
  ['scope',contacts,seam,'!c.blockers.length && c.siteIds.includes(f.id)','c.siteIds.includes(f.id)'],
  ['holder',evidence,fit,'item.ownerAssemblyId===owner.id','true'],
  ['basis',evidence,fit,'basis.every((axis,i)=>same(item.pose[i+1],axis.map((v,j)=>v+origin[j])))','true'],
  ['datum',evidence,fit,'item.nativeDatumMode===3','true'],
  ['links',evidence,fit,'JSON.stringify(item.connectedPanelIds)===JSON.stringify(f.panelIds)','true'],
  ['origin',evidence,fit,'same(item.pose[0],origin)','true'],
  ['local',evidence,fit,'boreMatches(item.rawDefinitions[i],h)','true'],
  ['global',evidence,fit,'boreMatches(item.definitions[i],f.bores[screw?i:1-i])','true'],
  ['signature',files,pin,"data.toString('latin1',0,4)!=='BZ85'","false"],
  ['extension',files,pin,"pin.donor?/^\\.b3d$/i","pin.donor?/./"],
  ['mixed',files,pin,'pin.donor!==!!f.donor','false'],
  ['purchases',sheets,bom,"if(f.meshPolicy==='drilling-only' && !f.donor)","if(f.meshPolicy==='drilling-only')"],
  ['purchase-name',sheets,bom,'if (f.donor) return f.donor.name;',''],
  ['purchase-code',sheets,bom,"f.donor.objectCode+' / '+f.donor.materialCode","f.donor.objectCode"],
  ['recount',sheets,'drawing-inventory',"f.meshPolicy!=='drilling-only' || f.donor","f.meshPolicy!=='drilling-only'"]
].map(([id,title,file,from,to])=>['measured-pair-'+id,'scripts/'+file+'.mjs','tests/measured-donors.test.mjs',title,[[from,to]]]);
