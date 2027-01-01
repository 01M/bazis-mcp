const gauge='grouped XML checks optional panel stock separately from material and finish';
const stock='grouped XML stock binds the core, outline and exact representative name';
const pieces='each XML fitting requires the full material article, piece count and model unit';

export const measuredMaterialXmlMutations=[
  ['core-omitted','!(material > 0 && near(expected.coreThicknessMm, material))','false',stock],
  ['panel-omitted','xmlPanel.rawThicknessMm !== undefined','false',gauge],
  ['panel-required','xmlPanel.rawThicknessMm !== undefined','true',gauge],
  ['panel-as-total','near(expected.coreThicknessMm, raw)','near(expected.finishedThicknessMm, raw)',gauge],
  ['zero-panel','raw > 0 && near(expected.coreThicknessMm, raw)','near(expected.coreThicknessMm, raw)',gauge],
  ['zero-material','material > 0 && near(expected.coreThicknessMm, material)','near(expected.coreThicknessMm, material)',gauge],
  ['zero-total','total > 0 && near(expected.finishedThicknessMm, total)','near(expected.finishedThicknessMm, total)',gauge],
  ['finished-as-core','coreThicknessMm: p.coreThicknessMm','coreThicknessMm: p.finishedThicknessMm',stock],
  ['rectangle',"xmlPanel.rectangular !== 'Y'",'false',stock],
  ['representative','group.row.name === exp.name &&','',stock],
  ['legacy-name','parsedXml.panels.some(row => row.identity !== undefined) ||','',stock],
  ['module','row.name !== names.get(row.identity)','false',stock],
  ['both-codes','item.materialCode === item.objectCode &&',''],
  ['both-names','item.materialName === item.name','true'],
  ['model-fallback',"item.materialUnit === '' ? item.materialModelUnit : item.materialUnit",'item.materialUnit'],
  ['model-rounding','material.ЕдИзм || material.ЕдИзмСМодели','material.ЕдИзм',pieces,'specification-xml'],
  ['unit-conflict',"unit !== 'шт' || ",""],
  ['model-unit',"(item.materialModelUnit !== undefined && item.materialModelUnit !== 'шт')",'false'],
  ['no-quantity','item.materialQuantity !== item.ownQuantity ||',''],
  ['expanded-count','item.materialQuantity !== item.ownQuantity','item.materialQuantity !== item.quantity'],
  ['article-prefix',' || match.re.exec(label).index !== 0',''],
  ['hinge-variant',"match.pattern === '70T3550' &&","false &&"],
  ['receipt-variant','available < q','false','matching XML codes cannot replace a different native article variant or hand'],
  ['receipt-hand','match.articles.set(key,available-q)','match.articles.set(key,available)',
    'matching XML codes cannot replace a different native article variant or hand']
].map(([id,from,to,title=pieces,file='measured-xml-verify'])=>
  ['xml-material-'+id,'scripts/'+file+'.mjs','tests/measured-material-xml.test.mjs',title,[[from,to]]]);
