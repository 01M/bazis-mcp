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
