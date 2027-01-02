// Tables for review and procurement, not a machine program. Group physical
// instances, never profile representatives. Units in the file are explicit.
import {kitchenKeepouts} from './kitchen-carcass.mjs';
import {areaUm2,areaM2,areaPercent} from './measured-cutting.mjs';
import {grooveRole} from './panel-finish-geometry.mjs';

// Planned parts have no native ID. A binding for the same leaf takes
// precedence so a count check cannot double the actual purchasing quantity.
export function plannedHardware(recipe) {
  const rows=[];
  for(const d of recipe.doorHardware??[]) {
    if (d.hingeArticle) continue;
    const installed=kind=>recipe.fittings?.some(f=>f.kind===kind && f.panelIds?.includes(d.identity));
    if(d.hingeCount && !installed('hinge')) rows.push({kind:'hinge',scope:'door',name:'Петля',
      qty:d.hingeCount,article:'Расчёт · уточнить артикул'});
    if(d.ejector && !installed('ejector')) {
      const version={'magnet-adhesive':'магнит, клеевая пластина','magnet-screw':'магнит, винтовая пластина'};
      rows.push({kind:'ejector',scope:'door',name:'Толкатель',
        qty:1,article:'Расчёт · '+(version[d.ejector.type]??d.ejector.type)});
    }
  }
  // Count actual calculated sites. Spare carrier drills have no hardware.
  for (const f of recipe.craft?.layout?.sites??[]) {
    const add=(name,article,kind=f.kind)=>rows.push({kind,name,article,qty:1,
      scope:f.kind==='hinge'||f.kind==='ejector'?'door':'body'});
    if (f.kind==='hinge') {
      add('Петля',f.article);
      add('Монтажная планка',f.plateArticle,'plate');
    } else if (f.kind==='ejector') {
      add('Толкатель',f.article+' '+f.bores[0].t+' · '+(f.mechanism==='buffer'?'буфер':'магнит'));
      if (f.mechanism!=='buffer')
        add('Ответная пластина',f.article+' · '+(f.mechanism==='magnet-screw'?'винтовая':'клеевая'),'strike');
    } else if (f.kind==='shelfSupport') {
      if (f.bores.length===1) {
        add('Полкодержатель',f.article);
        continue;
      }
      add('Полкодержатель',f.housingArticle??'2574 20');
      add(f.article==='2574 50'?'Гладкий штифт':'Стяжной шток',f.article,'stud');
    } else if (f.kind==='connector') add('Стяжка',f.article);
    else if (f.kind==='dowel') add('Шкант',f.article);
    else if (f.kind!=='reserve') throw Error('Unsupported workshop site');
  }
  // A drill definition never goes on the order. The two supported
  // connector bindings separately name a physical article per joint.
  for(const f of recipe.fittings??[]) if(f.meshPolicy==='drilling-only' && f.kind==='connector') {
    const binding=recipe.hardwareBindings?.find(b=>['2 16230 10 BL','TARGETJ10/P16/M6'].includes(b.article) &&
      b.catalogId===f.catalogId && b.sha256===f.sha256 && f.panelIds?.includes(b.panelId) &&
      f.requiredMemberPatterns?.includes(b.article));
    if(binding) rows.push({kind:'connector',scope:'body',name:'Соединитель',article:binding.article,qty:1});
  }
  for(const a of recipe.accessories??[]) rows.push({kind:'accessory',scope:a.scope??'body',
    name:a.name,article:a.article,qty:a.qty,assemblyId:a.assemblyId});
  const grouped=new Map();
  for(const {qty,...part} of rows) {
    if(!Number.isSafeInteger(qty) || qty<1 || !part.name?.trim() || !part.article?.trim() ||
      !['door','body'].includes(part.scope)) throw Error('Invalid planned hardware');
    const key=JSON.stringify(part);
    if(!grouped.has(key)) grouped.set(key,{...part,catalogId:'',fittingIds:[],boreCount:0,qty:0});
    const group=grouped.get(key);
    group.qty+=qty;
    if(!Number.isSafeInteger(group.qty)) throw Error('Invalid planned quantity');
  }
  return [...grouped.values()];
}

export function workshopSchedule(bom,cutting,recipe) {
  const faces=new Map(), panels=[], banding=[];
  for (const p of bom.panels) {
    if (![p.cutLengthMm,p.cutWidthMm].every(n=>Number.isFinite(n) && n>0))
      throw new RangeError('Invalid workshop blank on '+p.identity);
    for(const b of Object.values(p.bandSides)) if(b) {
      banding.push({mark:p.mark,edge:b.code,material:b.material,widthMm:b.widthMm,
        thicknessMm:b.thicknessMm,lengthMm:b.lengthMm,deduct:Boolean(b.clipPanel)});
    }
    const ordinal=[0,0];
    for (const layer of p.plastics) {
      const {material,thicknessMm,textureOrientation,side}=layer;
      if (![0,1].includes(side) || ![0,1,2].includes(textureOrientation) ||
          !Number.isFinite(thicknessMm) || thicknessMm<0 || !material?.trim())
        throw new TypeError('Incomplete face layer');
      const face=side===0?'Z+':'Z−', order=++ordinal[side];
      const key=JSON.stringify([material,thicknessMm,textureOrientation,face,order]);
      if(!faces.has(key)) faces.set(key,{material,thicknessMm,textureOrientation,face,order,
        marks:[],grossAreaM2:0n});
      const row=faces.get(key);
      row.marks.push(p.mark);
      row.grossAreaM2+=areaUm2(p.finishedLengthMm,p.finishedWidthMm);
    }
    panels.push({identity:p.identity,designation:p.designation,mark:p.mark,position:p.articlePosition,
      module:p.assemblyName,name:p.name,material:p.material,coreMm:p.coreThicknessMm,
      finishedMm:[p.finishedLengthMm,p.finishedWidthMm,p.finishedThicknessMm],
      blankMm:[p.cutLengthMm,p.cutWidthMm],textureOrientation:p.textureOrientation,
      edges:p.bandSummary,operations:p.machiningNote});
  }
  const finish=Array.from(faces.values());
  for(const row of finish) row.grossAreaM2=areaM2(row.grossAreaM2);
  const sheets=[];
  let total=null;
  if(cutting) {
    const {lengthMm,widthMm}=cutting;
    const area=areaUm2(lengthMm,widthMm);
    let used=0n, count=0;
    function totals(partCount,um2,sheetCount) {
      const stock=area*BigInt(sheetCount);
      return {partCount,blankAreaM2:areaM2(um2),stockAreaM2:areaM2(stock),
        utilizationPct:areaPercent(um2,stock)};
    }
    for(const [i,sheet] of cutting.sheets.entries()){
      const um2=sheet.parts.reduce((sum,b)=>sum+areaUm2(b.w,b.h),0n);
      used+=um2;
      count+=sheet.parts.length;
      sheets.push({sheet:i+1,material:sheet.material,coreMm:sheet.thicknessMm,lengthMm,widthMm,
        ...totals(sheet.parts.length,um2,1)});
    }
    if(sheets.length) total={sheetCount:sheets.length,...totals(count,used,sheets.length)};
  }
  // A pattern is a lookup key, not a verified purchasing SKU. Count repeated
  // mounting kits and each kit's component multiplicity exactly once.
  const patterns=new Map();
  for(const f of recipe.fittings??[]) if(f.meshPolicy!=='drilling-only') for(const member of f.requiredMemberPatterns??[]) {
    const pattern=typeof member==='string'?member:member.pattern;
    const count=typeof member==='string'?1:member.count??1;
    if(!pattern?.trim() || !Number.isSafeInteger(count) || count<1) throw Error('Invalid hardware member');
    patterns.set(pattern,(patterns.get(pattern)??0)+count);
  }
  const paintedEdges=[];
  for(const {identity,edges} of recipe.paintedEdges??[]) {
    const panel=bom.panels.find(p=>p.identity===identity);
    if(!panel || !edges.length) throw Error('Missing painted panel or edges');
    for(const edge of edges) {
      const side=({L:'left',R:'right',T:'top',B:'bottom'})[edge];
      if(!Object.hasOwn(panel.bandSides,side) || panel.bandSides[side] ||
        paintedEdges.some(p=>p.identity===identity && p.edge===edge)) throw Error('Conflicting edge finish');
      paintedEdges.push({identity,edge,mark:panel.mark,material:'Эмаль',thicknessMm:0,deduct:false,
        lengthMm:edge==='L'||edge==='R'?panel.finishedWidthMm:panel.finishedLengthMm});
    }
  }
  return {version:1,engineeringApproved:false,productionApproved:false,
    ...(paintedEdges.length?{paintedEdges}:{}),
    manufacturingBlankSizesVerified:false,attachmentVerified:false,
    ...(recipe.roomEnvelope ? {roomEnvelope:structuredClone(recipe.roomEnvelope)} : {}),
    ...(recipe.deliveryAndErection ? {deliveryAndErection:structuredClone(recipe.deliveryAndErection)} : {}),
    panels,banding,finish,sheets,total,...kitchenSchedule(bom,recipe),...equipmentSchedule(bom,recipe),
    memberPatterns:Array.from(patterns,([pattern,qty])=>({pattern,qty})),
    boards:bom.materials.map(({material,code,coreThicknessMm,panelCount,cutAreaM2})=>
      ({material,code,coreThicknessMm,panelCount,cutAreaM2})),
    edges:bom.edgeBands.map(({material,code,thicknessMm,widthMm,count,lengthMm})=>
      ({material,code,thicknessMm,widthMm,count,lengthMm})),
    hardware:bom.hardware.map(({name,article,qty,boreCount,kind,scope,assemblyId})=>({
      name,article,qty,boreCount,source:kind==='accessory'?'accessory':scope?'calculated':'native',
      ...(assemblyId?{assemblyId}:{})}))};
}

// Dimensions here stay in the panel's original coordinate system even when
// the printed detail is turned. Only actual common ground has two cuts.
function equipmentSchedule(bom,recipe) {
  const machining=[],ledProfiles=[],ledStrips=[],cables=[];
  for (const p of bom.panels) {
    let blind=0;
    const bounds=g=>{
      const run=[g.startMm,g.endMm], width=[g.centerMm-g.widthMm/2,g.centerMm+g.widthMm/2];
      return g.axis?[width,run]:[run,width];
    };
    for (const [i,g] of p.grooves.entries()) {
      const opposing=[];
      if(!g.through) for (const other of p.grooves) {
        if (other.through || other.highFace===g.highFace) continue;
        const a=bounds(g),b=bounds(other);
        const overlap=a.map(([start,end],k)=>[Math.max(start,b[k][0]),Math.min(end,b[k][1])]);
        if(overlap.every(([lo,hi])=>hi>lo)) opposing.push({opId:other.opId??other.sign,
          overlapMm:overlap,webMm:Math.round((p.coreThicknessMm-g.depthMm-other.depthMm)*1000)/1000});
      }
      machining.push({identity:p.identity,mark:p.mark,code:g.through?'В'+(i+1):'П'+(++blind),
        role:grooveRole(g),opId:g.opId??g.sign,face:g.through?'through':g.highFace?'high':'low',
        axis:g.axis,startMm:g.startMm,endMm:g.endMm,centerMm:g.centerMm,widthMm:g.widthMm,
        depthMm:g.depthMm,opposing});
    }
  }
  for(const led of recipe.ledChannels??[]) {
    const {assemblyId,panelId,opId,driverId,lengthMm,profileRef,stripRef,status}=led;
    const {mark}=bom.panels.find(p=>p.assemblyId===assemblyId&&p.panelId===panelId);
    const link={assemblyId,panelId,mark,opId,driverId,status};
    ledProfiles.push({...link,profileRef,lengthMm});
    ledStrips.push({...link,stripRef,lengthMm});
    cables.push({...link,...structuredClone(led.cable)});
  }
  const rails=structuredClone(recipe.wardrobeRails??[]);
  return {machining,ledProfiles,ledStrips,ledDrivers:structuredClone(recipe.ledDrivers??[]),cables,
    wardrobeRails:rails.filter(r=>r.kind==='fixed'),pantographs:rails.filter(r=>r.kind==='pantograph')};
}

// Bare profiles are dimensioned stock, not catalog fittings. Group identical
// cross-sections, retaining every individual cut length and installation.
function kitchenSchedule(bom,recipe) {
  const profiles=new Map(),applianceBays=[],ventilation=[];
  let keepouts;
  for(const asm of recipe.assemblies) {
    const {widthMm,heightMm,depthMm,panelThicknessMm:t,gola,applianceStack:stack,dishwasher:dw}=asm.spec;
    if(!(gola||stack||dw)) continue;
    const parts=bom.panels.filter(p=>p.assemblyId===asm.id);
    const module={assemblyId:asm.id,module:parts[0].assemblyName};
    function piece(type,p) {
      const {heightMm:h,depthMm:d,wallMm}=p;
      const key=[type,h,d,wallMm].join('/');
      if(!profiles.has(key)) profiles.set(key,{type,heightMm:h,depthMm:d,wallMm,pieces:[],lengthM:0});
      const row=profiles.get(key);
      row.pieces.push({...module,lengthMm:widthMm,
        bottomYmm:type==='L'?heightMm-h:p.centerYmm-h/2,
        gripMm:type==='L'?p.frontDropMm:p.frontGapMm,
        notchHeightMm:p.notchHeightMm,notchDepthMm:p.notchDepthMm});
      row.lengthM=Math.round((row.lengthM*1000+widthMm)*1000)/1e6;
    }
    if(gola?.top) piece('L',gola.top);
    for(const p of gola?.middle??[]) piece('C',p);
    if(stack) {
      const supports=parts.filter(p=>['bottom','appliance-support'].includes(p.role))
        .sort((a,b)=>a.worldMaxMm[1]-b.worldMaxMm[1]);
      for(const [i,bay] of stack.bays.entries()) if(bay.kind!=='open') {
        const p=supports[i];
        applianceBays.push({...module,kind:bay.kind,widthMm:bay.widthMm,heightMm:bay.heightMm,depthMm:bay.depthMm,
          bottomYmm:Math.round((p.worldMaxMm[1]-asm.blockOriginMm[1])*1000)/1000,support:p.mark});
      }
      const {shaftDepthMm,inletHeightMm,minVentAreaMm2}=stack;
      const width=widthMm-2*t;
      keepouts??=kitchenKeepouts(recipe);
      const {outletAreaMm2}=keepouts.find(b=>b.id===asm.id+'/air-outlet');
      ventilation.push({...module,shaftDepthMm,inletHeightMm,minVentAreaMm2,
        inletAreaMm2:width*Math.round(inletHeightMm*1000)/1000,shaftAreaMm2:width*shaftDepthMm,outletAreaMm2});
    }
    if(dw) applianceBays.push({...module,kind:'dishwasher',widthMm,heightMm,depthMm,bottomYmm:0,
      pivotHeightMm:dw.pivotHeightMm,pivotHeightDatum:'floor',
      pivotInsetMm:dw.pivotInsetMm,pivotInsetDatum:'carcass-front-inward',
      facade:parts.find(p=>p.role==='dishwasher-facade').mark,plinthDropMm:dw.plinthDropMm});
  }
  return {...(profiles.size?{golaProfiles:[...profiles.values()]}:{}),
    ...(applianceBays.length?{applianceBays}:{}),...(ventilation.length?{ventilation}:{})};
}
