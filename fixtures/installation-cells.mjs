import assert from 'node:assert/strict';

// Locate the actual ink by its paper coordinates. Entity order is immaterial.
// DXF may split a long value across TEXT entities and PDF uses single glyphs.
export function assertInstallationCells(sheet,fragments,format) {
  const body=fragments.filter(p=>p.y>15 && p.y<sheet.titleBlockMm.y);
  const normalize=s=>format==='PDF'?s.replace(/ +/g,' '):s;
  let used=0;
  for(const t of sheet.tables) {
    let top=t.y;
    function line(name,values,widths,height) {
      let left=t.x;
      for(const [j,value] of values.entries()) {
        const right=left+widths[j];
        const ink=body.filter(p=>p.y>top && p.y<top+height && p.x>=left && p.x<right).sort((a,b)=>a.x-b.x);
        const id=[format,sheet.sheetNumber,t.id,name,j].join(' / ');
        assert.equal(normalize(ink.map(p=>p.text).join('')),normalize(value),id);
        for(const p of ink) if(p.end!==undefined) assert.ok(p.end>p.x && p.end<=right,id);
        used+=ink.length;
        left=right;
      }
      top+=height;
    }
    line('title',[t.title],[t.w],4.6);
    line('header',t.headers,t.colWidths,t.headerH);
    for(const [i,row] of t.rows.entries()) line(i,row,t.colWidths,t.rowH);
  }
  assert.equal(used,body.length,format+' unassigned installation text');
}
