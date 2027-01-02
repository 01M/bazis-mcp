const gauge='grouped XML checks optional panel stock separately from material and finish';
const stock='grouped XML stock binds the core, outline and exact representative name';
const pieces='each XML fitting requires the full material article, piece count and model unit';
const grain='XML veneer orientation distinguishes explicit zero from horizontal and vertical';
const wrapper='TANDEM requires the native wrapper tag and type and exactly three direct objects';
const lock='only direct left and right TANDEM locks share the exact piece material';

const calibration=[
    ['texture-zero',"['Не задана', 0], ",'',grain],
    ['texture-unknown','textures.get(act.texture)','(textures.get(act.texture) ?? 0)',grain],
    ['texture-any-zero','textures.get(act.texture) !== exp.textureOrientation',
      'exp.textureOrientation !== 0 && textures.get(act.texture) !== exp.textureOrientation',grain],
    ['texture-any-unset','textures.get(act.texture) !== exp.textureOrientation',
      "act.texture !== 'Не задана' && textures.get(act.texture) !== exp.textureOrientation",grain],
    ['wrapper-reader',"name === 'Объект' ? false : name","name === 'Объект' ? false : 'Сборка'",wrapper,'specification-xml'],
    ['wrapper-type',"row.type!=='Блок' || row.containerTag","row.containerTag",wrapper],
    ['wrapper-tag',"row.containerTag!=='Сборка' ||",'',wrapper],
    ['wrapper-operations','row.quantity!==1 || row.hasPanelOperations','row.quantity!==1',wrapper],
    ['child-parent',"tandemGroups.get(item.path?.slice(0,-1).join('/'))","tandemGroups.values().next().value",wrapper],
    ['child-type',"q!==1 || item.type!=='Сборка' ||","q!==1 ||",wrapper],
    ['child-operations','item.hasChildren || item.hasPanelOperations || !group.delete','item.hasChildren || !group.delete',wrapper],
    ['lock-detached','group || lock || (tandemCount','group || (tandemCount',lock],
    ['lock-code',"item.materialCode === 'T51.1700.04'","!!item.materialCode",lock],
    ['lock-name','item.name === item.materialName','true',lock],
    ['lock-count','item.ownQuantity === 1 && item.materialQuantity === 1','item.materialQuantity === 1',lock],
    ['lock-material-count','item.materialQuantity === 1 && item.parentMultiplier','item.parentMultiplier',lock],
    ['lock-fraction'," || (unit === '_' && material.ЕдИзмСМодели === 'шт')",'',lock,'specification-xml'],
    ['lock-unit',"(item.materialUnit === '_' || item.materialUnit === 'шт')",'true',lock],
    ['lock-model-unit',"item.materialModelUnit === 'шт' &&",'',lock],
    ['lock-fallback','lock ? tandemLockMaterial(item)','lock ? sameArticle(item) || tandemLockMaterial(item)',lock]
].map(([id,from,to,title,file='measured-xml-verify'])=>
  ['xml-material-'+id,'scripts/'+file+'.mjs','tests/calibration-xml.test.mjs',title,[[from,to]]]);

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
  ['xml-material-'+id,'scripts/'+file+'.mjs','tests/measured-material-xml.test.mjs',title,[[from,to]]]).concat(calibration);
