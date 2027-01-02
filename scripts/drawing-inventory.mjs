// Reconstruct procurement groups from the recipe. Do not use BOM fields as
// the reference for the printed tables: a single bad group can corrupt both.
import { isDeepStrictEqual as same } from 'node:util';
import {kitchenKeepouts} from './kitchen-carcass.mjs';

const mm = n => String(Math.round(n * 1000) / 1000).replace('.', ',');
const title = m => m.code ? m.code + ' · ' + m.material : m.material;
const sum3 = values => values.reduce((sum, n) => sum + Math.round(n * 1000), 0) / 1000;

// Independent replay from dimensions on the measured grid. Missing or
// non-finite dimensions are diagnosed by the blank and sheet checks.
export function expectedAreaUm2(x,y) {
  if (![x,y].every(v=>Number.isFinite(v) && Number.isSafeInteger(Math.round(v*1000)))) return 0n;
  return BigInt(Math.round(x*1000))*BigInt(Math.round(y*1000));
}
export const expectedBoardM2=area=>Number((area+500000000n)/1000000000n)/1000;
export const expectedPercent=(part,whole)=>whole>0n?Number((20000n*part+whole)/(2n*whole))/100:NaN;
const used=items=>items.reduce((s,r)=>s+expectedAreaUm2(r?.cutLengthMm,r?.cutWidthMm),0n);

function stock(raw) {
  const [material, code = ''] = String(raw ?? '').split(/\r\n?|\n/);
  return { material:material.trim() || 'Не задан', code:code.trim() };
}

export function expectedBoardArticle(name,code) {
  if(/^MDF[0-9]+([.,][0-9]+)?-LAB$/i.test(code)) return '';
  if(code?.toLowerCase()==='эмаль' && name.toLowerCase().endsWith('эмаль')) return '';
  return code;
}

function article(f) {
  if (f.donor) return [f.donor.objectCode,f.donor.materialCode].join(' / ');
  if (!f.requiredMemberPatterns?.length)
    return f.catalogId && /^[^a-z]+$/.test(f.catalogId) ? f.catalogId : 'Уточнить артикул';
  return f.requiredMemberPatterns.map(member => {
    if (typeof member === 'string') return member;
    return member.count > 1 ? member.pattern + ' ×' + member.count : member.pattern;
  }).join(' + ');
}

export function expectedHardware(recipe) {
  const physical=(recipe.fittings??[]).filter(f=>f.meshPolicy!=='drilling-only' || f.donor);
  const rows=[];
  for(const f of physical) {
    const kinds={pin:'Штифт',hinge:'Петля',connector:'Соединитель',ejector:'Толкатель',
      shelfSupport:'Полкодержатель',runner:'Направляющие',dowel:'Шкант'};
    const custom=f.name && ![f.kind,f.catalogId].includes(f.name);
    rows.push({catalogId:f.catalogId||'',kind:f.kind||'',article:article(f),
      name:f.donor?.name ?? (custom?f.name:kinds[f.kind]||'Фурнитура'),qty:1,source:f});
  }
  for(const {identity,hingeCount,ejector,hingeArticle} of recipe.doorHardware??[]) {
    if (hingeArticle) continue;
    const kinds=physical.filter(f=>f.panelIds?.includes(identity)).map(f=>f.kind);
    if(hingeCount && !kinds.includes('hinge')) rows.push({kind:'hinge',catalogId:'',name:'Петля',
      scope:'door',article:'Расчёт · уточнить артикул',qty:hingeCount});
    if(ejector && !kinds.includes('ejector')) {
      const version=ejector.type==='magnet-adhesive'?'магнит, клеевая пластина':
        ejector.type==='magnet-screw'?'магнит, винтовая пластина':ejector.type;
      rows.push({kind:'ejector',catalogId:'',name:'Толкатель',scope:'door',article:'Расчёт · '+version,qty:1});
    }
  }
  // Independent of the machining site list: one kit per ordered hinge,
  // four sockets and four studs per shelf, one joint per declared offset.
  const planned=(kind,name,article,qty,scope='body')=>rows.push({kind,name,article,qty,scope,catalogId:''});
  for (const d of recipe.doorHardware??[]) if (d.hingeArticle) {
    planned('hinge','Петля',d.hingeArticle,d.hingeCount,'door');
    planned('plate','Монтажная планка',d.plateArticle,d.hingeCount,'door');
    const e=d.ejector;
    if (e) {
      const buffer=e.type==='buffer';
      planned('ejector','Толкатель',e.article+' '+e.depthMm+(buffer?' · буфер':' · магнит'),1,'door');
      if (!buffer) planned('strike','Ответная пластина',e.article+
        (e.type==='magnet-adhesive'?' · клеевая':' · винтовая'),1,'door');
    }
  }
  for (const s of recipe.workshopHardware?.shelves??[]) {
    if (['D5-collar','D5-smooth','glass'].includes(s.article)) {
      planned('shelfSupport','Полкодержатель',s.article,4);
      continue;
    }
    planned('shelfSupport','Полкодержатель',s.housingArticle??'2574 20',4);
    planned('stud',s.article==='2574 36'?'Стяжной шток':'Гладкий штифт',s.article,4);
  }
  for (const j of recipe.workshopHardware?.joints??[]) {
    planned('connector','Стяжка',j.article,j.offsetsMm.length);
    if (j.dowelOffsetsMm) planned('dowel','Шкант',j.dowelArticle??'8x30',j.dowelOffsetsMm.length);
  }
  for(const f of recipe.fittings??[]) {
    if(f.kind!=='connector'||f.meshPolicy!=='drilling-only') continue;
    for(const b of recipe.hardwareBindings??[]) {
      if(b.article!=='TARGETJ10/P16/M6' && b.article!=='2 16230 10 BL') continue;
      if(!f.panelIds?.includes(b.panelId)||!f.requiredMemberPatterns?.includes(b.article)||
        f.catalogId!==b.catalogId||f.sha256!==b.sha256) continue;
      rows.push({catalogId:'',name:'Соединитель',kind:'connector',scope:'body',article:b.article,qty:1});
      break;
    }
  }
  for(const a of recipe.accessories??[]) rows.push({name:a.name,article:a.article,qty:a.qty,assemblyId:a.assemblyId,
    catalogId:'',scope:a.scope??'body',kind:'accessory'});
  const groups=Map.groupBy(rows,r=>JSON.stringify([r.kind,r.catalogId,r.article,r.scope,r.assemblyId,r.source?null:r.name]));
  return Array.from(groups.values(),group=>{
    const {source,...part}=group[0];
    return {...part,qty:group.reduce((q,r)=>q+r.qty,0),
      fittingIds:source?group.map(({source:f},i)=>f.fittingId||f.id||'fit-'+(i+1)):[],
      boreCount:group.reduce((n,r)=>n+(r.source?.bores?.length??0),0)};
  });
}

export function verifyDrawingInventory(recipe, pack, addIssue, expectedByIdentity) {
  const panels = recipe.assemblies.flatMap(a => a.panels ?? []);
  const boards = Map.groupBy(panels, p => JSON.stringify([p.material, p.coreThicknessMm]));
  const materials = Array.from(boards.values(), group => {
    const first = group[0];
    const records = group.map(p => expectedByIdentity.get(p.identity));
    return {
      ...stock(first.material), coreThicknessMm:first.coreThicknessMm, panelCount:group.length,
      cutAreaM2:expectedBoardM2(used(records)),
      finishedAreaM2:expectedBoardM2(records.reduce((a,p)=>a+expectedAreaUm2(p.finishedLengthMm,p.finishedWidthMm),0n)),
      panels:group.map(p => p.identity)
    };
  });
  const edges = Map.groupBy(panels.flatMap(p => p.bands ?? []),
    b => JSON.stringify([b.material, b.thicknessMm, b.widthMm]));
  const bands = Array.from(edges.values(), group => {
    const first = group[0];
    const lengthMm = sum3(group.map(b => b.lengthMm));
    return {
      ...stock(first.material), thicknessMm:first.thicknessMm, widthMm:first.widthMm,
      count:group.length, lengthMm, lengthM:Math.round(lengthMm) / 1000
    };
  });
  const hardware=expectedHardware(recipe);

  const bom = pack.bom ?? {};
  const observedMaterials = Array.isArray(bom.materials) && bom.materials.map(m => ({
    ...m, panels:Array.isArray(m?.panels) && m.panels.map(p => p?.identity)
  }));
  if (!same(materials, observedMaterials)) addIssue('BOM_MATERIAL_GROUPS');
  if (!same(bands, bom.edgeBands)) addIssue('BOM_BAND_GROUPS');
  if (!same(hardware, bom.hardware)) addIssue('BOM_HARDWARE_GROUPS');
  const legend=pack.sheets.find(s=>s.kind==='overview')?.tables.find(t=>t.id==='ov-legend');
  if (legend) {
    const n=recipe.assemblies.filter(a=>a.spec?.niche).length*2+Math.min(materials.length,6)+Math.min(bands.length,4);
    if(!same(legend.rows.slice(n),hardware.slice(0,6).map(h=>[h.name,h.article+'   ·   '+h.qty+' шт.'])))
      addIssue('OVERVIEW_HARDWARE');
  }

  const tables = pack.sheets.filter(s => s.kind === 'spec').flatMap(s => s.tables ?? []);
  if(pack.layout==='compact-rd') {
    verifyWorkshop(pack,addIssue,expectedByIdentity,tables,materials,bands,hardware,recipe);
    return bands;
  }
  function checkTable(id, expected) {
    const matches = tables.filter(t => t.id === id || t.id.startsWith(id+'-'));
    if (!matches.length || matches.some((t,i)=>t.id!==(i?id+'-'+(i+1):id) || !t.rows.length) ||
        !same(matches.flatMap(t=>t.rows), expected)) addIssue('SPEC_INVENTORY', {id});
  }
  checkTable('spec-materials', materials.map(m => [
    title({...m,code:expectedBoardArticle(m.material,m.code)}), mm(m.coreThicknessMm)+' мм', String(m.panelCount), m.cutAreaM2.toFixed(3)+' м²'
  ]));
  const painted=recipe.paintedEdges?.flatMap(({identity,edges})=>edges.map(side=>
    expectedByIdentity.get(identity).panel.faceSizeMm[['L','R'].includes(side)?1:0]))??[];
  if(painted.length && !bands.length){
    const table=tables.find(t=>t.id==='spec-bands');
    if(table?.title!=='Окрашиваемые торцы   /   ПВХ нет' || !same(table.headers,['Отделка','Торцов','Длина']))
      addIssue('SPEC_ENAMEL');
    checkTable('spec-bands',[['Эмаль',String(painted.length),mm(sum3(painted)/1000)+' м']]);
  } else checkTable('spec-bands', bands.length ? bands.map(b => [
    title(b), mm(b.thicknessMm)+'×'+mm(b.widthMm)+' мм', String(b.count), b.lengthM.toFixed(2)+' м'
  ]) : [['Без кромления', '—', '0', '0.00 м']]);
  checkTable('spec-hardware', hardware.length ? hardware.map((h,i) => [
    'Ф'+(i+1), h.article, h.name, String(h.qty), String(h.boreCount)
  ]) : [['—', '—', 'Каталожная фурнитура не задана', '0', '0']]);
  verifyWorkshop(pack,addIssue,expectedByIdentity,tables,materials,bands,hardware,recipe);
  return bands;
}

// Independent of the export builder. Recover physical layers from the recipe,
// and areas from blank dimensions, even if the plotted part was rotated.
function verifyWorkshop(pack,issue,expected,tables,boards,edges,hardware,recipe) {
  const records=Array.from(expected.values());
  const panels=records.map(r=>({
    identity:r.panel.identity,designation:r.panel.designation||r.panel.identity,mark:r.mark,position:r.artPos,
    module:r.assemblyName,name:r.caption,material:r.material,coreMm:r.core,
    finishedMm:[r.finishedLengthMm,r.finishedWidthMm,r.finishedThicknessMm],
    blankMm:[r.cutLengthMm,r.cutWidthMm],textureOrientation:r.texture,
    edges:r.enamel||r.edges.map(([k,b])=>k+'('+mm(b.thicknessMm)+')').join(', ')||'—',operations:r.operations
  }));
  const layers=records.flatMap(r=>(r.panel.plastics??[]).map((pl,i,all)=>{
    const order=all.slice(0,i+1).filter(v=>v.side===pl.side).length;
    const {material,textureOrientation,thicknessMm}=pl;
    if (![0,1].includes(pl.side) || ![0,1,2].includes(textureOrientation) ||
        !(Number.isFinite(thicknessMm)&&thicknessMm>=0) || !material?.trim()) issue('FINISH_LAYER');
    return {r,group:{material,face:['Z+','Z−'][pl.side],order,textureOrientation,thicknessMm}};
  }));
  const groups=Map.groupBy(layers,l=>JSON.stringify(l.group));
  const m2=um2=>Number((um2+500n)/1000n)/1e9;
  const finish=Array.from(groups.values(),g=>({...g[0].group,marks:g.map(v=>v.r.mark),
    grossAreaM2:m2(g.reduce((s,{r})=>s+expectedAreaUm2(...r.panel.faceSizeMm),0n))}));
  const cuts=pack.cutting;
  const area=cuts?expectedAreaUm2(cuts.lengthMm,cuts.widthMm):0n;
  const sheets=(cuts?.sheets??[]).map(({parts,material,thicknessMm},i)=>{
    const sum=used(parts.map(b=>expected.get(b.identity)));
    return {sheet:i+1,material,coreMm:thicknessMm,lengthMm:cuts.lengthMm,widthMm:cuts.widthMm,
      partCount:parts.length,blankAreaM2:m2(sum),stockAreaM2:m2(area),utilizationPct:expectedPercent(sum,area)};
  });
  const blanks=used(records),stockArea=area*BigInt(sheets.length);
  const total=sheets.length?{sheetCount:sheets.length,partCount:records.length,
    blankAreaM2:m2(blanks),stockAreaM2:m2(stockArea),utilizationPct:expectedPercent(blanks,stockArea)}:null;
  const banding=records.flatMap(r=>r.edges.map(([edge,b])=>({edge,mark:r.mark,material:b.material,
    widthMm:b.widthMm,thicknessMm:b.thicknessMm,lengthMm:b.lengthMm,deduct:!!b.clipPanel})));
  const members=Map.groupBy((recipe.fittings??[]).flatMap(f=>f.meshPolicy==='drilling-only'?[]:f.requiredMemberPatterns??[]),v=>v.pattern??v);
  const memberPatterns=Array.from(members,([pattern,items])=>({pattern,qty:items.reduce((n,v)=>n+(v.count??1),0)}));
  const schedule={version:1,engineeringApproved:false,productionApproved:false,
    banding,memberPatterns,
    manufacturingBlankSizesVerified:false,attachmentVerified:false,panels,finish,sheets,total,
    boards:boards.map(({panels,finishedAreaM2,...r})=>r),edges:edges.map(({lengthM,...r})=>r),
    hardware:hardware.map(({article,name,qty,boreCount,fittingIds,assemblyId})=>({
      article,name,qty,boreCount,source:fittingIds.length?'native':assemblyId?'accessory':'calculated',
      ...(assemblyId?{assemblyId}:{})}))};
  if(recipe.paintedEdges?.length) schedule.paintedEdges=recipe.paintedEdges.flatMap(({identity,edges})=>{
    const rec=expected.get(identity);
    return edges.map(edge=>({identity,mark:rec.mark,edge,material:'Эмаль',thicknessMm:0,deduct:false,
      lengthMm:rec.panel.faceSizeMm['TB'.includes(edge)?0:1]}));
  });
  checkKitchen(schedule,recipe,expected,check);
  checkEquipment(schedule,recipe,records,issue);
  for(const key of ['roomEnvelope','deliveryAndErection']) {
    if(Object.hasOwn(recipe,key)) schedule[key]=recipe[key];
  }
  if(!same(schedule,pack.workshop)) issue('WORKSHOP_EXPORT');

  function check(prefix,headers,rows) {
    if(pack.layout==='compact-rd') return;
    const list=tables.filter(t=>t.id.startsWith('work-'+prefix+'-'));
    if(list.some((t,i)=>t.id!=='work-'+prefix+'-'+(i+1) || !same(headers,t.headers) || !t.rows.length) ||
       !same(rows,list.flatMap(t=>t.rows))) issue('WORKSHOP_TABLE',{prefix});
  }
  const areaText=v=>v>0 && v<0.0001?'< 0,0001':v.toFixed(4).replace('.',',');
  const faceRows=[];
  for(const f of finish) {
    const marks=f.marks.slice();
    while(marks.length) {
      const first=marks.length===f.marks.length;
      faceRows.push([title(stock(f.material)),f.face,String(f.order),mm(f.thicknessMm),
        ({0:'Y',1:'X',2:'—'})[f.textureOrientation],first?String(marks.length):'прод.',
        first?areaText(f.grossAreaM2):'',marks.splice(0,6).join(', ')]);
    }
  }
  check('finish',['Материал покрытия','Пласть','Слой','Толщ., мм','Ось','Шт.','Площадь, м²','Обозначения'],faceRows);
  const stockRows=sheets.map(r=>[String(r.sheet),title(stock(r.material)),
    mm(r.lengthMm)+'×'+mm(r.widthMm)+'×'+mm(r.coreMm),String(r.partCount),
    areaText(r.blankAreaM2),areaText(r.stockAreaM2),mm(r.utilizationPct)]);
  if(total) stockRows.push(['Итого',sheets.length+' л.','—',String(records.length),
    areaText(total.blankAreaM2),areaText(total.stockAreaM2),mm(total.utilizationPct)]);
  check('stock',['Карта','Плита','Формат, мм','Дет.','Заготовки, м²','Плиты, м²','КИМ, %'],stockRows);
}

// Resolve each join by physical panel and assembly, independently of the BOM.
// A repeated mark or a driver ID reused by another module is not a join key.
function checkEquipment(schedule,recipe,records,issue) {
  const rails=recipe.wardrobeRails??[],lights=recipe.ledChannels??[];
  schedule.wardrobeRails=rails.filter(r=>r.kind==='fixed');
  schedule.pantographs=rails.filter(r=>r.kind==='pantograph');
  schedule.ledDrivers=recipe.ledDrivers??[];
  schedule.ledProfiles=[];
  schedule.ledStrips=[];
  schedule.cables=[];
  schedule.machining=[];
  const range=(g,k)=>g.axis===k?[g.startMm,g.endMm]:
    [g.centerMm-.5*g.widthMm,g.centerMm+.5*g.widthMm];
  for(const {panel:p,grooves,mark,core} of records) for(const [i,g] of grooves.entries()) {
    const opposing=[];
    for(const h of grooves) {
      if (g.through||h.through||!!g.highFace===!!h.highFace) continue;
      const overlapMm=[];
      for(const k of [0,1]) {
        const [x1,x2]=range(g,k),[y1,y2]=range(h,k);
        if(y1<x2&&x1<y2) overlapMm.push([x1>y1?x1:y1,x2<y2?x2:y2]);
      }
      if(overlapMm.length===2) opposing.push({opId:h.opId??h.sign,overlapMm,
        webMm:sum3([core,-g.depthMm,-h.depthMm])});
    }
    const {axis,startMm,endMm,centerMm,widthMm,depthMm}=g;
    const role=g.role??(!g.through?'rear':/^DW-/.test(g.sign)?'dishwasher':
      /^GOLA-/.test(g.sign)?'gola':'countertop');
    const code=g.through?'В'+(i+1):'П'+grooves.slice(0,i+1).filter(c=>!c.through).length;
    schedule.machining.push({identity:p.identity,mark,code,opId:g.opId??g.sign,role,
      face:g.through?'through':g.highFace?'high':'low',axis,startMm,endMm,centerMm,widthMm,depthMm,opposing});
  }
  for(const led of lights) {
    const {assemblyId,panelId,opId,driverId,status}=led;
    const p=records.find(r=>r.assemblyId===assemblyId&&r.panel.panelId===panelId);
    const g=p?.grooves.find(h=>h.opId===opId&&h.role==='led');
    if(!g || status!=='unverified' || !schedule.ledDrivers.some(d=>d.assemblyId===assemblyId&&d.id===driverId))
      issue('LED_SCHEDULE_LINK',{opId});
    const base={assemblyId,panelId,mark:p?.mark,opId,driverId,status};
    const lengthMm=sum3([g?.endMm,-g?.startMm]);
    schedule.ledProfiles.push({...base,profileRef:led.profileRef,lengthMm});
    schedule.ledStrips.push({...base,stripRef:led.stripRef,lengthMm});
    schedule.cables.push({...base,...led.cable});
  }
  if(rails.some(r=>r.status!=='calculated-unverified' || r.hasPantograph!==(r.kind==='pantograph')) ||
     schedule.ledDrivers.some(d=>d.status!=='unverified')) issue('EQUIPMENT_STATUS');
}

// Reconstruct the height chain without trusting listed support elevations,
// and the profile totals without using running sums from the workshop export.
function checkKitchen(schedule,recipe,expected,check) {
  const cuts=[],openings=[],air=[];
  let keepouts;
  for(const {id,spec:s,panels} of recipe.assemblies) {
    const stack=s.applianceStack,g=s.gola,washer=s.dishwasher;
    if(!stack&&!g&&!washer) continue;
    const part=id=>expected.get(panels.find(p=>p.panelId===id)?.identity);
    const unit={assemblyId:id,module:expected.get(panels[0].identity).assemblyName};
    const t=s.panelThicknessMm;
    if(stack) {
      let y=s.plinth.heightMm+t;
      for(const [i,{kind,heightMm,widthMm,depthMm}] of stack.bays.entries()) {
        if(kind!=='open') openings.push({...unit,kind,widthMm,heightMm,depthMm,bottomYmm:y,
          support:part(i?'appliance-support-'+i:'bottom')?.mark});
        y=sum3([y,heightMm,s.shelfThicknessMm??t]);
      }
      const {shaftDepthMm,inletHeightMm,minVentAreaMm2}=stack;
      const clear=part('bottom').finishedLengthMm;
      keepouts??=kitchenKeepouts(recipe);
      air.push({...unit,shaftDepthMm,inletHeightMm,minVentAreaMm2,
        inletAreaMm2:Math.round(clear*inletHeightMm*1000)/1000,shaftAreaMm2:clear*shaftDepthMm,
        outletAreaMm2:keepouts.find(b=>b.id===id+'/air-outlet').outletAreaMm2});
    }
    if(washer) openings.push({...unit,kind:'dishwasher',widthMm:washer.openingWidthMm,
      pivotHeightMm:washer.pivotHeightMm,pivotHeightDatum:'floor',
      pivotInsetMm:washer.pivotInsetMm,pivotInsetDatum:'carcass-front-inward',
      depthMm:s.depthMm,heightMm:s.heightMm,bottomYmm:0,plinthDropMm:washer.plinthDropMm,
      facade:part('dishwasher-facade')?.mark});
    for(const p of [g?.top,...g?.middle??[]].filter(Boolean)) {
      const {heightMm,depthMm,wallMm,notchHeightMm,notchDepthMm}=p;
      const top=p===g.top;
      cuts.push({section:{type:top?'L':'C',heightMm,depthMm,wallMm},piece:{...unit,
        lengthMm:s.widthMm,bottomYmm:top?s.heightMm-heightMm:p.centerYmm-heightMm*.5,
        gripMm:top?p.frontDropMm:p.frontGapMm,notchHeightMm,notchDepthMm}});
    }
  }
  const profiles=Array.from(Map.groupBy(cuts,v=>JSON.stringify(v.section)).values(),rows=>({
    ...rows[0].section,pieces:rows.map(v=>v.piece),lengthM:sum3(rows.map(v=>v.piece.lengthMm))/1000}));
  if(profiles.length) schedule.golaProfiles=profiles;
  if(openings.length) schedule.applianceBays=openings;
  if(air.length) schedule.ventilation=air;
  check('gola',['Модуль','Тип','В×Г×ст., мм','Длина, мм','Y низа','Захват','Выборка В×Г','Всего, м'],
    profiles.flatMap(({type,heightMm,depthMm,wallMm,pieces,lengthM})=>pieces.map((p,i)=>[
      p.module,type,[heightMm,depthMm,wallMm].map(mm).join('×'),mm(p.lengthMm),
      mm(p.bottomYmm),mm(p.gripMm),[p.notchHeightMm,p.notchDepthMm].map(mm).join('×'),
      !i?String(lengthM).replace('.',','):''])));
  const roles={oven:'Духовой шкаф',microwave:'СВЧ',fridge:'Холодильник',dishwasher:'ПММ'};
  check('bays',['Модуль','Назначение','Ш×В×Г, мм','Y низа','Опора','Фасад','Вырез цоколя, мм'],
    openings.map(p=>[p.module,roles[p.kind],[p.widthMm,p.heightMm,p.depthMm].map(mm).join('×'),
      mm(p.bottomYmm),p.support??'Пол',p.facade??'—',p.facade?mm(p.plinthDropMm):'—']));
  check('vents',['Модуль','Шахта, мм','Вход, мм','Вход, мм²','Шахта, мм²','Выход, мм²','Требуется, мм²'],
    air.map(v=>[v.module,mm(v.shaftDepthMm),mm(v.inletHeightMm),mm(v.inletAreaMm2),
      mm(v.shaftAreaMm2),mm(v.outletAreaMm2),mm(v.minVentAreaMm2)]));
}
