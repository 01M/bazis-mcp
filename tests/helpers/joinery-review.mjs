import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
import {nativeContext} from './joinery-native.mjs';
import {hash,flags,articles,specimen} from '../../scripts/joinery-probe.mjs';
import {specificationObject as item} from '../../fixtures/specification-xml.mjs';

const factory = new vm.Script(readFileSync(new URL('../../bridge/joinery-probe-runtime.js',import.meta.url),'utf8')+'\njoineryProbe');
const legacy = Object.fromEntries(Object.entries(articles).map(([kind,article]) => [kind,{
  article,label:article,name:'Test '+article,code:kind,nativeName:'Test '+article+'\r'+kind,
  unit:'шт',source:'Synthetic test',witnessed:true
}]));
export function parametric(depth) {
  const cards=structuredClone(legacy);
  const name='Sample 7х50';
  Object.assign(cards.connector,{article:'7x50',name,code:'123',label:name+'\r123',nativeName:name+' (Артикул 123)'});
  cards.dowel.endDepthMm=depth;
  return cards;
}
export function withoutSink(attempt) {
  for (const [key,w] of Object.entries(attempt.files)) if (key.endsWith('witness.json'))
    Object.assign(w,{noSeparateCountersink:true,countersinks:[]});
  return attempt;
}
const identity = id => ['ПользовательскиеСвойства',['Свойство',['Имя','bazis-mcp.measured.identity'],['Значение',id]]];
const fields = o => Object.entries(o).map(([key,value]) => [key,value]);

// Independent XML local coordinates for these two hands. No verifier projection.
function xmlRows(bench,cards) {
  const rows = bench.panels.map(p => {
    const [x,y,z] = p.panelOriginMm, side = p.identity.includes('/side-');
    const holes = bench.sites.flatMap(s => s.bores).filter(h => h.panelId === p.identity).map(h => {
      const [X,Y,Z] = h.at, a = h.axis[0];
      return ['Отверстие',...fields({ПозицияX:side?Z:X-x,ПозицияY:side?Y:z-Z,ПозицияZ:side?x-X:Y-y,
        НаправлениеX:side?0:a,НаправлениеY:0,НаправлениеZ:side?-a:0,Диаметр:h.d,Глубина:h.t,
        Тип:h.drillMode===1?'Сквозное':'Глухое'})];
    });
    return item('Панель',1,identity(p.identity),...fields({Обозначение:p.identity,Наименование:p.identity,
      Длина:p.faceSizeMm[0],Ширина:p.faceSizeMm[1],Толщина:16}),
      ['ОсновнойМатериал',['Код',bench.stock.code],['Наименование',bench.stock.material]],['Отверстия',...holes]);
  });
  for (const {kind,id} of bench.sites.slice(0,4).filter(s => s.id.endsWith('/1'))) {
    const c = cards[kind];
    const attributes = fields({Код:c.code,Наименование:c.name,ЕдИзм:c.unit});
    rows.push(item('Фурнитура',8,identity(id),...attributes,['ОсновнойМатериал',...attributes,['Количество',8]]));
  }
  return rows;
}

export function xmlText(rows) {
  const render = ([tag,...content]) => '<'+tag+'>'+content.map(v => Array.isArray(v)?render(v):v).join('')+'</'+tag+'>';
  return render(['Проект',['Изделие',['СписокЭлементов',...rows],['Количество',1]]]);
}

// Model the unnumbered export using the independently generated coordinates
// of the chosen representative. A missing through depth is native XML.
export function pairedRows(rows,codes,indices=[0,1,4,5]) {
  const field=(row,name)=>row.find(v=>Array.isArray(v) && v[0]===name);
  const panels=indices.map(index=>{
    const row=structuredClone(rows[index]);
    field(row,'Обозначение').length=1;
    field(row,'Количество')[1]=2;
    for (const hole of field(row,'Отверстия').slice(1)) {
      if (field(hole,'Тип')[1]==='Сквозное') hole.splice(hole.indexOf(field(hole,'Глубина')),1);
    }
    return row;
  });
  const hardware=structuredClone(rows.slice(8));
  for (const [i,kind] of ['connector','dowel'].entries()) {
    const row=hardware[i], material=field(row,'ОсновнойМатериал');
    row.splice(row.indexOf(field(row,'ЕдИзм')),1);
    material.push(['ЕдИзмСМодели','шт']);
    if (codes) material[material.indexOf(field(material,'Код'))]=['Код',codes[kind]];
  }
  return [...panels,...hardware];
}

export function sample(route='reference',referenceId=null,encode=JSON.stringify,cards=legacy) {
  const suffix = route === 'reference' ? '1' : '2';
  const probeId = 'joinery-'+suffix.repeat(32), revision='a'.repeat(40), dir=join('test',probeId);
  const grant = {probeId,mode:route,referenceId,revision,cardsSha256:hash(JSON.stringify(cards)),seedSha256:hash('seed')};
  const files = {};
  function capture(edit) {
    const bench = specimen(edit,cards), ctx = nativeContext(bench,cards), prefix = edit?'edited/':'';
    const model = 'BZ85-test-'+(edit?'edited':route);
    const record = {probeId,api:9,route:edit?'edited':route,revision,grantSha256:hash(JSON.stringify(grant)),
      modelSha256:hash(model),dowelBottomClearanceMm:cards.dowel.endDepthMm===20?0:2,cleanStop:true,...flags};
    const probe = factory.runInNewContext(ctx)({verify:()=>true,filename:'start.b3d',confirmArticle:()=>true,
      recordSelection(){},confirmBefore:()=>true,checkPinnedFile:k=>join(dir,k+'.f3d')},bench);
    probe.buildPanels();
    const mounted = probe.mount(route);
    const xml = encode(xmlRows(bench,cards));
    files[prefix+'export.xml'] = xml;
    files[prefix+'witness.json'] = {probeId,revision,route:record.route,xmlSha256:hash(xml),exportWitnessed:true,
      modelBeforeExportSha256:record.modelSha256,modelAfterExportSha256:record.modelSha256,
      noInsideCups:true,exportWarnings:0,countersinks:bench.sites.filter(s=>s.kind==='connector').map(s =>
        ({id:s.id,panelId:s.panelIds[0],at:s.bores[0].at,axis:s.bores[0].axis,d:10,t:1.5,flush:true,observation:'test'})),...flags};
    if (edit) {
      record.inputSha256 = receipt.modelSha256;
      files[prefix+'result.b3d'] = model;
      Object.assign(files[prefix+'witness.json'],{inputSha256:record.inputSha256,propertiesEditable:true,
        savedAndReopened:true,editedOnSeparateCopy:true});
    } else Object.assign(record,mounted,{dialogs:route==='reference'?2:0,candidate:probe.snapshot()});
    return JSON.parse(JSON.stringify({...record,published:probe.snapshot()}));
  }
  const receipt = capture(false);
  if (route === 'f3d') files['edited/receipt.json'] = capture(true);
  return {dir,grant,receipt,files,cards:structuredClone(cards),
    read:name=>Buffer.from(typeof files[name]==='string'?files[name]:JSON.stringify(files[name]))};
}
