import { SaxesParser } from 'saxes';
import { specificationReader } from './specification-xml.mjs';

// Saxes owns XML syntax. Both consumers share one hierarchy and quantity pass.
export function parseSpecificationXml(xml, options) {
  if (typeof xml !== 'string' || !xml.trim()) throw new TypeError('Expected non-empty BAZIS XML text');
  const parser = new SaxesParser();
  const reader = specificationReader(options);
  for (const event of ['doctype', 'opentag', 'text', 'cdata', 'closetag']) parser.on(event, reader[event]);
  parser.write(xml.replace(/^\uFEFF/, '')).close();
  return reader.finish();
}

export function auditSpecificationXml(xml, identity) {
  return parseSpecificationXml(xml, { identity }).audit;
}
