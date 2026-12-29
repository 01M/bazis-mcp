const records='bound D5 checks both native accounting records before article matching';
const groups='D5 representatives discharge one complete group and cannot consume an anonymous allowance';
const receipt='D5 XML needs a versioned binding and independent readback at all four seats';
const counts='D5 groups multiply parent counts once and retain the owning module';

export const d5XmlMutations=[
  ['drop-identity',"prop.Имя === 'bazis-mcp.measured.identity'",'false',records,'specification-xml'],
  ['round-pieces',"material.ЕдИзм === 'шт' && !wholeCount.test(raw)",'false',records,'specification-xml'],
  ['object-code',"item.objectCode !== '16' || ",''],
  ['material-code',"item.materialCode !== '16' ||",''],
  ['object-name','item.name !== nickel || ',''],
  ['material-name','item.materialName !== nickel || ',''],
  ['database-record',"item.materialId !== '52' ||",''],
  ['material-unit',"item.materialUnit !== 'шт' || ",''],
  ['material-count','item.materialQuantity !== item.ownQuantity ||',''],
  ['wrong-type',"item.type !== 'Фурнитура' || ",''],
  ['not-leaf','item.hasChildren !== false || ',''],
  ['repeat-group','group.used || ','',groups],
  ['foreign-allowance','!collars || takeUnpinned(item, collars)','true',groups],
  ['skip-readback','if (!readbackVerified)','if (false)',receipt],
  ['skip-receipt','verifyReceiptRecord(receipt, recipe);','',receipt],
  ['rename-profile',"b.article !== 'D5-collar'",'false',receipt],
  ['foreign-native-name',"observed?.name !== nickel + '\\r16' || ",'',receipt],
  ['foreign-module',"parent.identity !== 'assembly:' + group.owner || ",'',counts],
  ['own-count-only','item.ownQuantity * item.parentMultiplier','item.ownQuantity',counts]
].map(([id,from,to,title=records,file='measured-xml-verify'])=>
  ['d5-xml-'+id,'scripts/'+file+'.mjs','tests/d5-xml.test.mjs',title,[[from,to]]]);
