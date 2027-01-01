import { specificationReader } from '../scripts/specification-xml.mjs';

// Supply SAX events directly in the mutation sandbox. The companion integration
// suite exercises the same callbacks through the real XML parser.
export function readSpecificationRows(...rows) {
  const reader = specificationReader({ measured: true });
  function emit([name, ...content]) {
    reader.opentag({ name });
    for (const child of content) {
      if (Array.isArray(child)) emit(child);
      else reader.text(String(child));
    }
    reader.closetag({ name });
  }
  emit(['Проект', ['Изделие', ['СписокЭлементов', ...rows], ['Количество', 1]]]);
  return reader.finish();
}

export const specificationObject = (type, quantity, ...fields) =>
  ['Объект', ['ТипОбъекта', type], ...fields, ['Количество', quantity]];

export const specificationPiece = (type, code, quantity = 1, name = code, ...fields) =>
  specificationObject(type, quantity, ['Код',code], ['Наименование',name], ...fields,
    ['ОсновнойМатериал',['Код',code],['Наименование',name],['Количество',quantity],['ЕдИзм','шт']]);

export function emitXml(node) {
  if (!Array.isArray(node)) return String(node).replaceAll('&','&amp;').replaceAll('<','&lt;');
  const [tag,...children] = node;
  return '<'+tag+'>'+children.map(emitXml).join('')+'</'+tag+'>';
}

export function fittingXml(code, quantity) {
  return emitXml(specificationPiece('Фурнитура',code,quantity));
}

// Standalone verifier cases supply parsed values independently of the reader.
export const parsedPiece = (type, code, quantity = 1, name = code) => ({
  type, code, quantity, name, objectCode:code, ownQuantity:quantity, parentMultiplier:1,
  hasMainMaterial:true, materialCode:code, materialName:name, materialQuantity:quantity, materialUnit:'шт'
});
