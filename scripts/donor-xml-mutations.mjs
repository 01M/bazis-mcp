const records='donor XML checks each leaf and both accounting records against the installed article';
const groups='donor XML groups consume all installed sites exactly once under their numbered module';
const mixed='donor XML rejects foreign articles even with anonymous or drilling allowances';
const evidence='donor XML requires native drilling, links, numbering and the matching receipt';

export const donorXmlMutations=[
  ['object-code','item.objectCode !== donor.objectCode || ',''],
  ['material-code','item.materialCode !== donor.materialCode','false'],
  ['object-name','item.name !== donor.name || ',''],
  ['material-name','item.materialName !== donor.name','false'],
  ['material-absent','item.hasMainMaterial !== true || ',''],
  ['leaf-quantity','item.materialQuantity !== item.ownQuantity ||',''],
  ['material-unit',"item.materialUnit !== 'шт' || ",''],
  ['model-unit',"(item.materialModelUnit !== undefined && item.materialModelUnit !== 'шт')",'false'],
  ['object-unit',"(item.unit !== undefined && item.unit !== 'шт')",'false'],
  ['panel-operations','item.hasPanelOperations !== false || ',''],
  ['position','positions.get(id) !== item.position','false'],
  ['anonymous-budget','!f.donor && !f.requiredMemberPatterns?.length) unpinnedRigid++',
    '!f.requiredMemberPatterns?.length) unpinnedRigid++'],
  ['allow-reuse','consumed.has(id) || ','',groups],
  ['partial-quantities','sites.length !== item.quantity ||','false ||',groups],
  ['wrong-owner',"parent.identity !== 'assembly:' + group.owner || ",'',groups],
  ['omit-group','if (consumed.size !== positions.size)','if (false)',groups],
  ['service-identity','bound.donorSites.has(item.identity) || ','',mixed],
  ['service-name','bound.names.has(item.name) || ','',mixed],
  ['service-material','bound.names.has(item.materialName)','false',mixed],
  ['service-code','bound.codes.has(item.materialCode) || ','',mixed],
  ['foreign-allowance','!bound || takeUnpinned(item, bound)','true',mixed],
  ['downgrade','observed.some(f => f?.ownerAssemblyId !== undefined)','false',evidence],
  ['readback','if (!readbackVerified)','if (false)',evidence],
  ['contacts','if (donors.length) requireCarcassContacts(recipe);','',evidence]
].map(([id,from,to,title=records])=>
  ['donor-xml-'+id,'scripts/measured-xml-verify.mjs','tests/donor-xml.test.mjs',title,[[from,to]]]);
