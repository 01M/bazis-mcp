// Local subprocess of the native XML reader. No native writes or network.
import fs from 'node:fs';
import {reconcileSectionXmlRows} from './section-xml-match.mjs';
const raw=fs.readFileSync(0,'utf8');
if(Buffer.byteLength(raw)>32*1024*1024)throw Error('XML matching payload too large.');
const {panels,holes,rows}=JSON.parse(raw);
console.log(JSON.stringify(reconcileSectionXmlRows(panels,holes,rows)));
