import test from 'node:test';
import assert from 'node:assert/strict';
import { property } from '../fixtures/property.mjs';
import { buildMeasuredDrawingPack } from '../scripts/measured-drawings-model.mjs';
import { verifyMeasuredDrawingPack } from '../scripts/measured-drawings-verify.mjs';
import { renderDrawingSheetSvg, renderDrawingSheetDxf } from '../scripts/measured-drawings-render.mjs';

// Same visible board and edge names. Actual stock articles and edge widths differ.
function example(code='B', width=18, copies=2) {
  const panels = [0,1].map(i => ({
    identity:'a/side-'+(i?'right':'left'), panelId:'side-'+(i?'right':'left'),
    material:'MDF\r'+(i?code:'A'), coreThicknessMm:16, finishedThicknessMm:i?width:16, faceSizeMm:[400,700,i?width:16],
    plastics:i && width>16 ? [{side:0,material:'Overlay',thicknessMm:width-16,textureOrientation:0}] : [],
    panelOriginMm:[16+568*i,0,0], localX:[0,0,1], localY:[0,1,0], localZ:[-1,0,0],
    worldMinMm:[i?584-width:0,0,0], worldMaxMm:[16+568*i,700,400], frontPlaneZ:400,
    bands:[{edge:'front', thicknessMm:1, widthMm:i?width:16, lengthMm:700,
      material:'PVC\rE', clipPanel:true, sign:'E1'}]
  }));
  const fitting = {catalogId:'pin', name:'Pin', kind:'support', requiredMemberPatterns:[{pattern:'P',count:copies}]};
  return {projectId:'demo', frontFacing:'+Z', projectBoundsMm:{width:584,height:700,depth:400},
    assemblies:[{id:'a',blockOriginMm:[0,0,0],panels,spec:{widthMm:584,heightMm:700,depthMm:400,panelThicknessMm:16}}],
    fittings:[{...fitting,id:'a1',bores:[{panelId:'a/side-left',at:[16,100,100],axis:[-1,0,0],d:5,t:8,drillMode:2}]},
      {...fitting,id:'a2',bores:[]}]};
}

const table = (pack, id) => pack.sheets.find(s => s.kind==='spec').tables.find(t => t.id===id);
const validate = (recipe, pack) => verifyMeasuredDrawingPack(recipe,pack).issues;

test('overview distinguishes roll widths of the same edge and rejects missing or duplicate rows', () => {
  function check(width, thickness) {
    const recipe = example('B',width), panels = recipe.assemblies[0].panels;
    Object.assign(panels[1], {coreThicknessMm:width, plastics:[]});
    for (const p of panels) Object.assign(p.bands[0], {material:'LAB PVC 1', thicknessMm:thickness});
    const pack = buildMeasuredDrawingPack(recipe);
    const sheet = pack.sheets.find(s => s.kind==='overview');
    const legend = sheet.tables.find(t => t.id==='ov-legend');
    const labels = [16,width].map(w => ('Кромка '+thickness+'×'+w+' мм').replaceAll('.',','));
    const rows = legend.rows.filter(r => r[1]==='LAB PVC 1');
    assert.deepEqual(rows,labels.map(label => [label,'LAB PVC 1']));
    assert.deepEqual(validate(recipe,pack),[]);
    const svg = renderDrawingSheetSvg(sheet), dxf = renderDrawingSheetDxf(sheet);
    for (const label of labels) {
      assert.equal(svg.split('>'+label+'</text>').length,2);
      assert.equal(dxf.split(label).length,2);
    }
    const reject = () => assert.ok(validate(recipe,pack).some(i => i.code==='OVERVIEW_BAND_LEGEND'));
    const i = legend.rows.indexOf(rows[1]);
    legend.rows.splice(i,1);
    reject();
    legend.rows.splice(i,0,rows[0]);
    reject();
    legend.rows.splice(i,0,rows[1]);
    reject();
    sheet.tables = [];
    reject();
  }
  check(38,1);
  property('overview-edge-rolls',8,r => check(r.int(170,429)/10,r.pick([0.5,1,1.5,2])));
});

test('half millimetre edge totals round once in the original unit', () => {
  function exercise(total) {
    const recipe = example('B',16);
    // A single stock row isolates precision loss at the metre conversion.
    for (const p of recipe.assemblies[0].panels) p.bands[0].lengthMm = total/2;
    const pack = buildMeasuredDrawingPack(recipe);
    const metres = Math.ceil(total)/1000;
    assert.equal(pack.bom.edgeBands[0].lengthM,metres);
    assert.equal(pack.bom.totals.totalBandLengthM,metres);
    assert.deepEqual(validate(recipe,pack),[]);
  }
  exercise(4005.5);
  property('half mm stock rounding',16,r=>exercise(r.int(1000,5000)+0.5));
});

test('drawing stock groups separate articles and edge widths at equal totals', () => {
  function check(code,width) {
    const recipe = example(code,width);
    const pack = buildMeasuredDrawingPack(recipe);
    assert.deepEqual(pack.bom.materials.map(m => [m.code,m.panelCount,m.cutAreaM2]), [['A',1,0.279],[code,1,0.279]]);
    assert.deepEqual(pack.bom.edgeBands.map(b => [b.code,b.widthMm,b.lengthMm]), [['E',16,700],['E',width,700]]);
    assert.deepEqual(table(pack,'spec-materials').rows[1], [code+' · MDF','16 мм','1','0.279 м²']);
    assert.deepEqual(table(pack,'spec-bands').rows[1], ['E · PVC','1×'+width+' мм','1','0.70 м']);
    assert.deepEqual(validate(recipe,pack), []);
    const changed = structuredClone(pack);
    changed.bom.materials[0].code = code;
    changed.bom.edgeBands[0].widthMm = width;
    const issues = validate(recipe,changed);
    assert.ok(issues.some(i => i.code==='BOM_MATERIAL_GROUPS'));
    assert.ok(issues.some(i => i.code==='BOM_BAND_GROUPS'));
    const other = example(code,16);
    other.assemblies[0].panels[1].bands[0].material = 'PVC\rF';
    const differentArticle = buildMeasuredDrawingPack(other);
    assert.deepEqual(differentArticle.bom.edgeBands.map(b => b.code), ['E','F']);
    assert.deepEqual(validate(other,differentArticle), []);
  }
  check('B',18);
  property('drawing-stock-groups', 12, r => check('M'+r.int(1,500),r.int(17,19)));
});

test('drawing hardware inventory rejects substituted article and ownership at fixed quantity', () => {
  function check(copies) {
    const recipe = example('B',18,copies);
    const pack = buildMeasuredDrawingPack(recipe);
    assert.deepEqual(validate(recipe,pack), []);
    assert.equal(pack.bom.hardware[0].article, 'P ×'+copies);
    for (const patch of [{article:'Q ×'+copies}, {kind:'hinge'}, {catalogId:'other'},
      {fittingIds:['a1','a1']}, {boreCount:0}, {qty:'2'}]) {
      const bad = structuredClone(pack);
      Object.assign(bad.bom.hardware[0],patch);
      assert.ok(validate(recipe,bad).some(i => i.code==='BOM_HARDWARE_GROUPS'),JSON.stringify(patch));
    }
  }
  check(2);
  property('drawing-hardware-articles', 10, r => check(r.int(2,12)));
});

test('drawing inventory checks printed stock and hardware rows independently of BOM', () => {
  function check(code,width) {
    const recipe = example(code,width);
    const pack = buildMeasuredDrawingPack(recipe);
    assert.deepEqual(validate(recipe,pack), []);
    for (const id of ['spec-materials','spec-bands','spec-hardware']) {
      const changed = structuredClone(pack);
      table(changed,id).rows[0][1] = 'wrong';
      assert.ok(validate(recipe,changed).some(i => i.code==='SPEC_INVENTORY' && i.id===id));
      const missing = structuredClone(pack);
      table(missing,id).rows.pop();
      assert.ok(validate(recipe,missing).some(i => i.code==='SPEC_INVENTORY' && i.id===id));
    }
  }
  check('B',18);
  property('drawing-inventory-tables', 10, r => check('M'+r.int(1,500),r.int(17,19)));
});
