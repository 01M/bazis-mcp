import assert from 'node:assert/strict';
import {renderDrawingSheetSvg,renderDrawingSheetDxf} from '../scripts/measured-drawings-render.mjs';

// Read the actual R12 entities, excluding the layer and linetype declarations.
// Retain the DXF group numbers and native Y-up coordinates for geometry tests.
export function dxfEntities(sheet) {
  const file=renderDrawingSheetDxf(sheet,{ascii:true});
  assert.doesNotMatch(file,/[^\x00-\x7f]/);
  const pairs=file.split('\n2\nENTITIES\n')[1].split('\n0\nENDSEC\n')[0].split('\n');
  assert.equal(pairs.length%2,0);
  const entities=[];
  for(let i=0;i<pairs.length;i+=2) {
    if(pairs[i]==='0') entities.push({});
    const row=entities.at(-1);
    assert.ok(!Object.hasOwn(row,pairs[i]),'duplicate DXF group '+pairs[i]);
    row[pairs[i]]=pairs[i+1];
  }
  return entities;
}

export function svgText(sheet) {
  const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  const labels=[...renderDrawingSheetSvg(sheet).matchAll(/<text x="([^"]+)" y="([^"]+)"[^>]*>([^<]*)<\/text>/g)];
  return labels.map(([,x,y,text])=>({x:Number(x),y:Number(y),
    text:text.replace(/&(\w+);/g,(_,key)=>entities[key])}));
}

export function dxfText(sheet,layer) {
  return dxfEntities(sheet).filter(e=>e[0]==='TEXT'&&e[8]===layer).map(e=>{
    assert.equal(e[72],'5');
    assert.equal(e[20],e[21]);
    return {x:Number(e[10]),end:Number(e[11]),y:sheet.paperMm[1]-Number(e[20]),
      text:e[1].replace(/\\U\+([\dA-F]{4})/g,(_,code)=>String.fromCharCode(parseInt(code,16)))};
  });
}
