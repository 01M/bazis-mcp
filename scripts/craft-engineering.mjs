import {linearAssembly,rotateFitting,rotateVector} from './measured-corner.mjs';
import {panelSemantics,doorSpecFor,doorGaps} from './measured-panel-semantics.mjs';
import {fittingArticles,hingeDrillingError} from './measured-fittings.mjs';
import {PLATE_173L6100_SETBACK_MM} from './measured-hardware-bindings.mjs';
import {auditPanelMachining} from './machining-web.mjs';
import {assessShelves,validateBeamPolicy} from './shelf-deflection.mjs';
import {workshopLayout} from './hardware-layout.mjs';
import {hingeLimits} from './craft-defaults.mjs';

// Draft guidance for two specific 110° families. Height on the CLIP diagram
// is approximate. Never extrapolate, select a catalog file or move a bore.
const hingeCharts={
  'clip-110':[[750,6],[1500,12],[2100,17],[2500,22]],
  'sensys-110':[[1000,7.7],[1700,13.7],[2200,17.1],[2400,22]]
};
const plateAir={'magnet-adhesive':2.6,'magnet-screw':3.1};
const chart=name=>typeof name==='string' && Object.hasOwn(hingeCharts,name);
const materials=['particleboard','mdf'];
const finite=x=>Number.isFinite(x) && Math.abs(x)<=1000000;
const positive=x=>finite(x) && x>0;
const allowance=x=>finite(x) && x>=0;
const mm=x=>Math.round(x*1e9)/1e9;
const span=(p,k)=>mm(p.worldMaxMm[k]-p.worldMinMm[k]);
function requireData(ok,why) {
  if (!ok) throw Error('Craft engineering: '+why);
}
function fields(row,keys) {
  requireData(row && typeof row==='object' && !Array.isArray(row) &&
    Object.keys(row).every(k=>keys.includes(k)),'unexpected field');
}

export function validateEngineeringOptions(options) {
  fields(options,['doorMaterial','bodyMaterial','densityKgM3','extraMassKg','hingeTable','openingKind',
    'minWallMm','driftMm','tipMm','shelfBeam',...Object.keys(hingeLimits)]);
  for (const [k,{accepts}] of Object.entries(hingeLimits)) {
    const value=options[k];
    requireData(value===undefined || accepts(value),k);
  }
  requireData(options.openingKind===undefined ||
    ['handle','buffer',...Object.keys(plateAir)].includes(options.openingKind),'openingKind');
  for (const k of ['doorMaterial','bodyMaterial'])
    requireData(options[k]===undefined || materials.includes(options[k]),'material');
  for (const k of ['extraMassKg','driftMm','tipMm'])
    requireData(options[k]===undefined || allowance(options[k]),k);
  requireData(options.densityKgM3===undefined || positive(options.densityKgM3),'densityKgM3');
  requireData(options.hingeTable===undefined || chart(options.hingeTable) || options.hingeTable==='thick-door-95','hingeTable');
  if (options.shelfBeam!==undefined) validateBeamPolicy(options.shelfBeam);
  if (options.minWallMm!==undefined) {
    fields(options.minWallMm,materials);
    requireData(Object.values(options.minWallMm).every(positive),'minWallMm');
  }
}

// Gross rectangular core and explicit add-on per leaf (finish, glass, handle).
// Compare the unrounded total against all three limits.
export function estimateDoorLoad({widthMm,heightMm,coreThicknessMm,densityKgM3,extraMassKg,
  hingeTable='clip-110'}) {
  requireData([widthMm,heightMm,coreThicknessMm,densityKgM3].every(positive) &&
    allowance(extraMassKg) && chart(hingeTable),'door mass inputs');
  const volumeM3=widthMm*heightMm*coreThicknessMm/1e9;
  const massKg=volumeM3*densityKgM3+extraMassKg;
  const index=hingeCharts[hingeTable].findIndex(([height,mass])=>
    widthMm<=600 && heightMm<=height && massKg<=mass);
  return {volumeM3,densityKgM3,extraMassKg,massKg,hingeTable,recommendedCount:index<0?null:index+2};
}

// Nominal wall within the core, followed by the available process margin.
// The drill tip extends a face bore. Drift reduces the thinner edge wall.
export function assessBoreWall({entry,coreThicknessMm,diameterMm,axisMm,depthMm,
  material,pad88=false,driftMm,tipMm,minWallMm}) {
  requireData(['face','edge'].includes(entry) && [coreThicknessMm,diameterMm].every(positive) &&
    (positive(depthMm) || (entry==='edge' && depthMm===undefined)) &&
    (entry!=='edge' || finite(axisMm)) && (material===undefined || materials.includes(material)) &&
    [driftMm,tipMm].every(x=>x===undefined || allowance(x)) && typeof pad88==='boolean' &&
    (minWallMm===undefined || positive(minWallMm)),'bore inputs');
  const edge=entry==='edge';
  const nominalMm=mm(edge ? Math.min(axisMm,coreThicknessMm-axisMm)-diameterMm/2 : coreThicknessMm-depthMm);
  const deduction=edge?driftMm:tipMm;
  const remainingMm=deduction===undefined?null:mm(nominalMm-deduction);
  const issues=[],warnings=[],unverified=[];
  if ((remainingMm??nominalMm)<=0) issues.push('BORE_BREAKTHROUGH');
  else if (minWallMm!==undefined && (remainingMm??nominalMm)<minWallMm) issues.push('BORE_WALL_BELOW_MIN');
  if (remainingMm===null || minWallMm===undefined) unverified.push('BORE_PROCESS_UNVERIFIED');
  if (edge) warnings.push('EDGE_BORE_DRIFT_SENSITIVE');
  // PAD 8.8 is the fitting diameter, not the diameter of either drill.
  if (pad88) {
    if (!material) unverified.push('PAD_MATERIAL_UNVERIFIED');
    else if (coreThicknessMm<(material==='mdf'?18:16)) issues.push('PAD_CORE_TOO_THIN');
    else if (coreThicknessMm<18) unverified.push('PAD_REGIONAL_SPEC_REQUIRED');
  }
  return {entry,material,coreThicknessMm,diameterMm,depthMm,...(edge?{axisMm}:{}),
    nominalMm,remainingMm,minWallMm,issues,warnings,unverified};
}

export function validateDoorHardware(recipe) {
  const rows=recipe.doorHardware;
  if (rows===undefined) return;
  requireData(Array.isArray(rows) && rows.length>0 && rows.length<=1024,'doorHardware list');
  const doors=new Set(recipe.assemblies.flatMap(a=>a.panels)
    .filter(p=>['left','right'].includes(panelSemantics(p).hingeSide)).map(p=>p.identity));
  const mounted=new Set((recipe.fittings??[]).filter(f=>['hinge','ejector'].includes(f.kind))
    .flatMap(f=>f.panelIds));
  for (const row of rows) {
    fields(row,['identity','hingeCount','tbMm','mdMm','ejector','hingeArticle','plateArticle',
      'endOffsetMm','levelsMm']);
    requireData(doors.delete(row.identity) && !mounted.has(row.identity),'unknown or duplicate door hardware');
    requireData([2,3,4,5].includes(row.hingeCount) && positive(row.tbMm) && allowance(row.mdMm),
      'hinge specification');
    const planned=row.hingeArticle!==undefined;
    if (planned || row.plateArticle!==undefined || row.levelsMm!==undefined || row.endOffsetMm!==undefined) {
      requireData(['71B3550','71T3550','70T3550.TL'].includes(row.hingeArticle) &&
        ['173L6100','175H3100'].includes(row.plateArticle),'hinge and plate articles');
      requireData(row.levelsMm===undefined ? positive(row.endOffsetMm) :
        row.endOffsetMm===undefined && Array.isArray(row.levelsMm) && row.levelsMm.length===row.hingeCount &&
        Array.from(row.levelsMm).every((v,i)=>positive(v) && (!i || v>row.levelsMm[i-1])),'hinge levels');
    }
    const e=row.ejector;
    if (e===undefined) continue;
    fields(e,['type','centerMm','widthMm','heightMm','article','depthMm']);
    if (planned || e.article!==undefined || e.depthMm!==undefined || e.type==='buffer') {
      requireData(planned && (e.article==='K-PUSH TECH' && [50,70].includes(e.depthMm) ||
        e.article==='TIP-ON' && (e.depthMm===76 || e.type!=='buffer' && e.depthMm===50)),
        'ejector article and drilling depth');
    }
    requireData((e.type==='buffer' ? e.widthMm===undefined && e.heightMm===undefined :
      typeof e.type==='string' && Object.hasOwn(plateAir,e.type) && positive(e.widthMm) && positive(e.heightMm)) &&
      Array.isArray(e.centerMm) &&
      e.centerMm.length===3 && [0,1,2].every(k=>finite(e.centerMm[k])),'ejector specification');
  }
}

const tokens=f=>(f.requiredMemberPatterns??[]).map(p=>typeof p==='string'?p:p.pattern)
  .map(p=>p.toUpperCase());
const articles=f=>fittingArticles(f);
const hasClip=f=>articles(f).some(a=>['70T3550','70T3550.TL','70T3550.TLMB','71T3550','71B3550'].includes(a));

function geometry(assembly,door) {
  const {hingeSide,sectionId}=panelSemantics(door),left=hingeSide==='left';
  const sections=assembly.spec?.sections??[];
  const index=sections.findIndex(s=>s.id===sectionId);
  requireData(!sectionId || index>=0,'door section');
  const boundary=sectionId ? index+(left?0:1) : left?0:sections.length;
  const half=boundary>0 && boundary<sections.length;
  const key=half?'partition-'+boundary:'side-'+hingeSide;
  const carrier=assembly.panels.find(p=>p.panelId===key);
  requireData(carrier,'hinge carrier');
  const edge=left?door.worldMinMm[0]:door.worldMaxMm[0];
  const faMm=mm(left?carrier.worldMaxMm[0]-edge:edge-carrier.worldMinMm[0]);
  return {edge,faMm,half,left,carrier};
}

function checkOverlay(d,door,front,hinges,intent,g,table,report) {
  const id=d.id;
  const sites=[];
  if (intent) sites.push({tbMm:intent.tbMm,mdMm:intent.mdMm});
  for (const f of hinges) {
    const invalid=hingeDrillingError(f,g.carrier,door,front);
    if (invalid) {
      report.issues.push({id,code:'HINGE_DRILLING_CONFLICT',site:f.id,reason:invalid});
      continue;
    }
    const cups=f.bores.filter(b=>b.panelId===id && b.d===35);
    const knownPlate=articles(f).some(a=>a==='173L6100' || a==='175H3100');
    if (f.panelIds[0]!==g.carrier.identity || g.half && hasClip(f))
      report.issues.push({id,code:'HINGE_CARRIER_MISMATCH',site:f.id});
    // Both pilots were checked independently above. Expose a catalog offset
    // even on manual sites, using the finished panels and the resolved bore.
    if (articles(f).includes('173L6100')) {
      const z=front?g.carrier.worldMaxMm[2]:g.carrier.worldMinMm[2];
      const rear=front?door.worldMinMm[2]:door.worldMaxMm[2];
      const pilot=f.bores.find(b=>b.panelId===g.carrier.identity);
      const setbackMm=mm((front?1:-1)*(z-pilot.at[2]));
      const deltaMm=mm(setbackMm-PLATE_173L6100_SETBACK_MM);
      if (Math.abs(deltaMm)>.001) report.warnings.push({id,site:f.id,code:'HINGE_PLATE_SETBACK_OFFSET',
        plateArticle:'173L6100',gapMm:mm((front?1:-1)*(rear-z)),
        systemSetbackMm:PLATE_173L6100_SETBACK_MM,setbackMm,deltaMm});
    }
    if (cups.length!==1 || !knownPlate || !hasClip(f) || g.half) continue;
    const distance=(cups[0].at[0]-g.edge)*(g.left?1:-1);
    sites.push({site:f.id,tbMm:mm(distance-17.5),mdMm:0});
  }
  if (!sites.length || sites.length<hinges.length)
    report.unverified.push({id,code:'HINGE_DATUM_UNVERIFIED'});
  const clip=table==='clip-110';
  d.overlays=sites.map(site=>{
    const {tbMm,mdMm}=site;
    const base=clip?(g.half?1.5:11):(g.half?3:12.5);
    const catalogFaMm=mm(base+tbMm-mdMm);
    const deltaMm=mm(catalogFaMm-g.faMm);
    const result={...site,faMm:g.faMm,catalogFaMm,deltaMm};
    if (tbMm<3 || tbMm>7 || clip && ![0,3,6,9].includes(mdMm))
      report.issues.push({id,code:'HINGE_DATUM_OUTSIDE_TABLE',...result});
    else if (!Number.isInteger(tbMm) || !clip)
      report.unverified.push({id,code:'HINGE_CATALOG_COMBINATION_UNVERIFIED',...result});
    if (deltaMm!==0) {
      const exhausted=clip && Math.abs(deltaMm)>=2;
      const code=exhausted?'HINGE_ADJUSTMENT_EXHAUSTED':'HINGE_OVERLAY_MISMATCH';
      (exhausted?report.issues:report.warnings).push({id,code,...result});
    }
    return result;
  });
  if (d.overlays.some(o=>o.deltaMm!==d.overlays[0].deltaMm))
    report.issues.push({id,code:'HINGE_DATUM_INCONSISTENT'});
}

function airClearance(door,body,type,front,report) {
  const rear=(front?door.worldMinMm[2]:door.worldMaxMm[2])+(front?1:-1)*(door.serviceShiftMm??0);
  const gapMm=mm(front?rear-body.worldMaxMm[2]:body.worldMinMm[2]-rear);
  const minGapMm=type==='buffer'?1.5:plateAir[type];
  if (gapMm<minGapMm) report.issues.push({id:door.identity,code:'EJECTOR_GAP_TOO_SMALL',gapMm,minGapMm});
  return {type,gapMm,minGapMm};
}

function checkEjector(d,door,body,e,front,report) {
  const {id}=d;
  const rear=front?door.worldMinMm[2]:door.worldMaxMm[2];
  const clearance=airClearance(door,body,e.type,front,report);
  const [x,y,z]=e.centerMm;
  const margins=[x-door.worldMinMm[0]-e.widthMm/2,door.worldMaxMm[0]-x-e.widthMm/2,
    y-door.worldMinMm[1]-e.heightMm/2,door.worldMaxMm[1]-y-e.heightMm/2].map(mm);
  const overhangMm=Math.max(0,-Math.min(...margins));
  if (overhangMm>0) report.issues.push({id,code:'STRIKE_PLATE_OVERHANG',overhangMm});
  if (mm(z-rear)!==0) report.issues.push({id,code:'STRIKE_PLATE_REAR_DATUM'});
  const radius=e.mounted?0:5;
  if ([x,y].some((v,i)=>v-radius<body.worldMinMm[i] || v+radius>body.worldMaxMm[i]))
    report.issues.push({id,code:'EJECTOR_OUTSIDE_CARRIER'});
  return {...clearance,overhangMm,margins};
}

// Cross-check the reported envelope against the measured footprint. The
// triangle and normal checks belong to verifyFittingEvidence.
function verifyStrikeSummary(plate,checked,body) {
  const {modelSide,minSignedMm,maxSignedMm,thicknessMm,widthMm,heightMm,contactAreaMm2}=plate;
  const near=(value,target,tolerance=1e-8)=>finite(value) && Math.abs(value-target)<=tolerance;
  const air=modelSide==='air-side';
  const lowerMarginMm=checked.margins[2];
  requireData((air || modelSide==='door-side-catalog-convention') &&
    near(minSignedMm,air?-1:0) && near(maxSignedMm,air?0:1) &&
    near(thicknessMm,1) && near(thicknessMm,maxSignedMm-minSignedMm) &&
    (near(widthMm,18,1e-4) && near(heightMm,13,1e-4) ||
      panelSemantics(body).role==='side' && near(widthMm,13,1e-4) && near(heightMm,18,1e-4)) &&
    positive(contactAreaMm2) && contactAreaMm2<=widthMm*heightMm+1e-8 &&
    allowance(plate.lowerMarginMm) && mm(plate.lowerMarginMm)===lowerMarginMm &&
    plate.overhangMm===0 && checked.overhangMm===0,'inconsistent strike placement');
  return {modelSide,minSignedMm,maxSignedMm,thicknessMm};
}

function checkOpening(d,door,carrier,front,kind,hinges,mounted,report) {
  const {id}=d;
  // A handle can coexist with a push mechanism. A buffer and a magnet use
  // different return mechanisms. Never substitute one strike for another.
  if (kind==='buffer' && d.ejectors.some(e=>e.type!=='buffer'))
    report.issues.push({id,code:'EJECTOR_TYPE_CONFLICT',expected:kind,actual:d.ejectors[0].type});
  const pushes=mounted.filter(f=>f.kind==='ejector');
  const buffer=pushes.some(f=>f.mechanism==='buffer');
  const magnet=pushes.some(f=>f.mechanism==='magnetic' || articles(f).includes('956A1002'));
  for (const f of hinges) {
    const codes=articles(f);
    const sprung=codes.some(a=>/^71B\d/.test(a) || a==='71T3550');
    const unsprung=codes.some(a=>['70T3550','70T3550.TL','70T3550.TLMB'].includes(a));
    if ((buffer || kind==='buffer') && (f.mechanism==='unsprung' || codes.some(a=>a.startsWith('70T3550'))))
      report.issues.push({id,code:'BUFFER_UNSPRUNG_HINGE',site:f.id});
    if (!magnet && !Object.hasOwn(plateAir,kind)) continue;
    if (sprung || f.mechanism==='sprung')
      report.issues.push({id,code:'MAGNET_SPRUNG_HINGE',site:f.id});
    else if (!unsprung && f.mechanism!=='unsprung')
      report.issues.push({id,code:'MAGNET_HINGE_UNKNOWN',site:f.id});
  }
  if (!Object.hasOwn(plateAir,kind)) return;
  for (const e of d.ejectors) if (e.type!==kind)
    report.issues.push({id,code:'EJECTOR_TYPE_CONFLICT',expected:kind,actual:e.type});
  if (buffer)
    report.issues.push({id,code:'EJECTOR_TYPE_CONFLICT',expected:kind,actual:'buffer'});
  if (d.ejectors.length) return;
  // No characterized mount. Only the gap to the carcass front is known.
  // Leave the actual strike envelope and drill placement open.
  d.requiredEjector={...airClearance(door,carrier,kind,front,report),overhangMm:null};
  report.unverified.push({id,code:'STRIKE_PLATE_DATUM_UNVERIFIED'});
}

function checkBores(recipe,options,report,observedBores,observedPanels) {
  const panels=new Map(recipe.assemblies.flatMap(a=>a.panels).map(p=>[p.identity,p]));
  const sites=[...(recipe.fittings??[]),...(report.layout?.sites??[])];
  // An axis on the bottom implies a 10 mm transverse envelope. The depth
  // stays unknown until a specific body is selected and calibrated.
  for (const {identity,ejector} of observedBores?[]:recipe.doorHardware??[]) {
    if (!ejector) continue;
    if (ejector.article) continue;
    const asm=recipe.assemblies.find(a=>a.panels.includes(panels.get(identity)));
    const bottom=asm.panels.find(p=>p.panelId==='bottom');
    const axis=rotateVector([0,0,recipe.frontFacing==='+Z'?-1:1],asm.quarterTurn);
    const at=ejector.centerMm.map((v,k)=>axis[k]===0?v:
      axis[k]===1?bottom.worldMinMm[k]:bottom.worldMaxMm[k]);
    sites.push({id:identity+'/ejector',bores:[{panelId:bottom.identity,axis,at,d:10}]});
    report.unverified.push({id:identity,code:'EJECTOR_BORE_DEPTH_UNVERIFIED'});
  }
  for (const f of sites) {
    // The measured smooth stud has a 1 mm flange at the carrier.
    // Keep the full collar clear before native dispatch, including on
    // calculated sites. Readback still checks the actual clipped mesh.
    if (f.diagnosticStud==='2574 50' || f.kind==='shelfSupport' && f.article==='2574 50') {
      const pin=f.bores[0],shelf=panels.get(f.panelIds[1]),k=pin.axis.findIndex(Boolean);
      const edge=pin.axis[k]<0?shelf.worldMinMm[k]:shelf.worldMaxMm[k];
      const gapMm=mm((pin.at[k]-edge)*pin.axis[k]);
      if (gapMm<1) report.issues.push({id:shelf.identity,site:f.id,code:'FLIPPER_COLLAR_INTERFERENCE',gapMm});
    }
    for (const plan of f.bores) {
      const b=observedBores?observedBores.get(plan):plan;
      const id=b.panelId,p=panels.get(id);
      const material=panelSemantics(p).role==='door'?options.doorMaterial:options.bodyMaterial;
      const k=p.localZ.findIndex(v=>v!==0);
      const fromLow=p.localZ[k]===1;
      const actual=observedPanels?.get(id);
      const coreThicknessMm=observedBores?actual.coreThicknessMm:p.coreThicknessMm;
      const lowLayer=fromLow?p.coreOffsetZMm:mm(span(p,k)-coreThicknessMm-p.coreOffsetZMm);
      const face=plan.axis[k]!==0;
      // A through bore may exit opposite its entry, never through an adjacent face.
      if (face && (plan.calculatedDrillMode??plan.drillMode)===1) continue;
      const entryLayer=plan.axis[k]>0?lowLayer:mm(span(p,k)-coreThicknessMm-lowLayer);
      let depth=face?mm(b.t-entryLayer):b.t,axisMm=mm(b.at[k]-p.worldMinMm[k]-lowLayer);
      if (observedBores) {
        // The observed frame starts at local core Z=0, after the back finish.
        const low=actual.frameMm[0][k]-(fromLow?0:coreThicknessMm);
        axisMm=mm(b.at[k]-low);
        // Project both ends of the measured barrel on the core normal.
        // The tip extends its length. A transverse drift reduces either wall.
        const n=b.axis[k]/Math.hypot(...b.axis);
        if (face) {
          const rim=b.d/2*Math.sqrt(Math.max(0,1-n*n));
          depth=mm((plan.axis[k]>0?axisMm:coreThicknessMm-axisMm)+b.t*Math.abs(n)+rim);
        } else {
          const end=axisMm+n*(b.t+(options.tipMm??0));
          axisMm=mm(Math.min(axisMm,end,coreThicknessMm-axisMm,coreThicknessMm-end));
        }
      }
      if (face && depth<=0) {
        report.unverified.push({id,code:'BORE_ONLY_IN_FINISH',site:f.id});
        continue;
      }
      const limits=options.minWallMm;
      let minWallMm=limits?.[material];
      if (!material && limits && Object.keys(limits).length) {
        minWallMm=Math.max(...Object.values(limits));
        report.unverified.push({id,code:'BORE_MATERIAL_UNVERIFIED',site:f.id});
      }
      const {issues,warnings,unverified,...wall}=assessBoreWall({
        entry:face?'face':'edge',coreThicknessMm,diameterMm:b.d,
        depthMm:depth,axisMm,
        material,minWallMm,driftMm:options.driftMm,tipMm:options.tipMm,
        pad88:tokens(f).includes('2 16230 10 BL')
      });
      const bore=report.bores.push({id,site:f.id,at:b.at,...wall})-1;
      for (const [source,items] of Object.entries({issues,warnings,unverified}))
        for (const code of items) report[source].push({id,site:f.id,bore,code,
          ...(['BORE_WALL_BELOW_MIN','BORE_BREAKTHROUGH'].includes(code)?
            {atMm:b.at,remainingMm:wall.remainingMm??wall.nominalMm,minWallMm:minWallMm??null}:{})});
    }
  }
}

export function observedBoreIssues(recipe,observedBores,snapshot) {
  const report={issues:[],warnings:[],unverified:[],bores:[]};
  const panels=new Map(snapshot.assemblies.flatMap(a=>a.panels.map(p=>[p.identity,p])));
  checkBores(recipe,recipe.craft?.engineering??{tipMm:recipe.tipMm},report,observedBores,panels);
  return report.issues;
}

// Run for explicit machining and fittings as well as preset planning.
// Keep the signed world frame for bores and undo quarter-turns for door datums.
export function evaluateCraftEngineering(recipe,options={},placement=[]) {
  validateEngineeringOptions(options);
  validateDoorHardware(recipe);
  requireData(['+Z','-Z'].includes(recipe.frontFacing),'front orientation');
  const report={issues:[],warnings:[],unverified:[],doors:[],bores:[],seams:[]};
  const intents=new Map((recipe.doorHardware??[]).map(row=>[row.identity,row]));
  const motion=recipe.liftMotion??recipe.kitchenMotion??recipe.roomMotion??recipe.hingeMotion;
  const families=new Map(motion?.hingeKinematics?.map(h=>[h.identity,h.table]));
  const front=recipe.frontFacing==='+Z';
  for (const a of recipe.assemblies) {
    const asm=linearAssembly(a),turn=-(a.quarterTurn??0);
    const pairs=new Map();
    for (const panel of asm.panels) {
      const {hingeSide,sectionId}=panelSemantics(panel);
      if (!['left','right'].includes(hingeSide)) continue;
      const spec=doorSpecFor(asm,panel);
      const pairSpec=spec?.modelGapMm===undefined?null:doorGaps(spec);
      const door={...panel,serviceShiftMm:pairSpec?pairSpec.workingGapMm-pairSpec.modelGapMm:0};
      const id=door.identity,intent=intents.get(id);
      if (options.shelfClearanceMm!==undefined && !recipe.roomEnvelope?.survey.openingPath)
        report.unverified.push({id,code:'OPENING_PATH_UNVERIFIED'});
      const mounted=(recipe.fittings??[]).filter(f=>f.panelIds[1]===id).map(f=>rotateFitting(f,turn));
      const hinges=mounted.filter(f=>f.kind==='hinge');
      const family=families.get(id);
      const gauge=span(door,2),thick=[32,33].includes(gauge);
      const special='thick-door-95';
      if (thick) {
        const binding=recipe.hardwareBindings?.find(b=>b.panelId===id && b.article==='71B9550');
        const calibrated=binding && hinges.length===2 && hinges.every(f=>f.catalogId===binding.catalogId &&
          f.sha256===binding.sha256 && f.requiredMemberPatterns?.[0]==='71B9550' &&
          f.requiredMemberPatterns[1]===binding.plateArticle);
        if (intent || hinges.length && !calibrated || family && family!==special ||
            options.hingeTable!==undefined && options.hingeTable!==special)
          report.issues.push({id,code:'STANDARD_HINGE_ON_32'});
        report.unverified.push({id,code:'catalogCalibrationRequired',article:special});
      } else if (options.hingeTable===special)
        report.issues.push({id,code:'THICK_HINGE_GAUGE'});
      if (gauge===22 || gauge===24) report.unverified.push({id,code:'HINGE_SWING_AND_REVEAL_UNVERIFIED'});
      const table=thick?special:intent?.hingeArticle || hinges.some(hasClip)?'clip-110':
        options.hingeTable===special?'clip-110':options.hingeTable??family??'clip-110';
      if (options.hingeTable && table!==options.hingeTable || family && family!==table)
        report.issues.push({id,code:'HINGE_TABLE_CONFLICT'});
      const d={id,widthMm:span(door,0),heightMm:span(door,1),coreThicknessMm:door.coreThicknessMm,
        ...pairSpec,
        hingeCount:intent?.hingeCount??hinges.length,hingeTable:table,load:null,ejectors:[]};
      report.doors.push(d);
      if (intent) report.unverified.push({id,code:'DOOR_HARDWARE_NOT_MOUNTED'});
      if (!thick && options.densityKgM3!==undefined && options.extraMassKg!==undefined) {
        d.load=estimateDoorLoad({...d,densityKgM3:options.densityKgM3,extraMassKg:options.extraMassKg});
        const {recommendedCount}=d.load;
        if (recommendedCount===null) report.unverified.push({id,code:'HINGE_OUTSIDE_CHART'});
        else if (d.hingeCount<recommendedCount)
          report.warnings.push({id,code:'HINGE_COUNT_LOW',count:d.hingeCount,recommendedCount});
      } else report.unverified.push({id,code:'DOOR_MASS_UNVERIFIED'});
      const g=geometry(asm,door);
      if (pairSpec) {
        const distance=front?door.worldMinMm[2]-g.carrier.worldMaxMm[2]:g.carrier.worldMinMm[2]-door.worldMaxMm[2];
        requireData(mm(distance)===pairSpec.modelGapMm,'model door clearance');
        if (!pairSpec.modelGapMm) report.unverified.push({id,code:'ZERO_SEAT_CALIBRATION_REQUIRED'});
      }
      if (thick) d.overlays=[];
      else checkOverlay(d,door,front,hinges,intent,g,table,report);
      const pair=pairs.get(sectionId)??{};
      pair[hingeSide]={d,door};
      pairs.set(sectionId,pair);
      if (intent?.ejector) {
        const body=asm.panels.find(p=>p.panelId==='bottom');
        requireData(body,'ejector carrier');
        const e=intent.ejector;
        const contact=e.type==='buffer'?{...e,widthMm:10,heightMm:10}:e;
        d.ejectors.push(checkEjector(d,door,body,{...contact,centerMm:rotateVector(e.centerMm,turn)},front,report));
      }
      for (const f of mounted.filter(f=>f.kind==='ejector')) {
        if (!articles(f).includes('956A1002') || !articles(f).includes('955.1008')) {
          // A recessed carrier still needs stroke even if the strike is unspecified.
          if (articles(f).includes('956A1002') && f.datumMode==='faceFace' &&
              f.bores.some(b=>b.panelId===f.panelIds[0] && b.d===10)) {
            const carrier=asm.panels.find(p=>p.identity===f.panelIds[0]);
            airClearance(door,carrier,articles(f).includes('955.1008S')?'magnet-screw':'magnet-adhesive',front,report);
          }
          report.unverified.push({id,code:'EJECTOR_SPEC_UNVERIFIED',site:f.id});
          continue;
        }
        const body=asm.panels.find(p=>p.identity===f.panelIds[0]);
        const sites=placement.filter(item=>item.id===f.id);
        requireData(sites.length<=1,'duplicate strike placement');
        const plate=sites[0]?.strikePlate;
        const type='magnet-adhesive';
        if (plate) {
          requireData(Array.isArray(plate.centerMm) && plate.centerMm.length===3 &&
            Array.from(plate.centerMm).every(finite) && positive(plate.widthMm) && positive(plate.heightMm),'strike mesh datum');
          // Use the contact centre on the rear plane for both conventions. The
          // catalog origin can lie one millimetre farther into the leaf.
          const checked=checkEjector(d,door,body,{type,centerMm:rotateVector(plate.centerMm,turn),
            widthMm:plate.widthMm,heightMm:plate.heightMm,mounted:true},front,report);
          if (plate.modelSide===undefined && plate.thicknessMm===undefined && plate.overhangMm===undefined) {
            // Legacy contact coordinates can diagnose an overhang without proving the mesh.
            report.unverified.push({id,code:'STRIKE_PLATE_DATUM_UNVERIFIED',site:f.id});
          } else {
            Object.assign(checked,verifyStrikeSummary(plate,checked,body));
          }
          d.ejectors.push({...checked,centerMm:[...plate.centerMm],lowerMarginMm:checked.margins[2]});
        } else {
          d.ejectors.push({...airClearance(door,body,type,front,report),overhangMm:null,margins:null});
          report.unverified.push({id,code:'STRIKE_PLATE_DATUM_UNVERIFIED',site:f.id});
        }
        if (f.bores[0].t<76) report.unverified.push({id,code:'EJECTOR_USEFUL_DEPTH_SHORT',
          actualMm:f.bores[0].t,requiredMm:76,site:f.id});
      }
      checkOpening(d,door,g.carrier,front,options.openingKind,hinges,mounted,report);
    }
    for (const {left,right} of pairs.values()) {
      if (!left || !right) continue;
      const gapMm=mm(right.door.worldMinMm[0]-left.door.worldMaxMm[0]);
      const deltas=[left,right].map(({d})=>d.overlays[0]?.deltaMm);
      const projectedGapMm=deltas.every(finite)?mm(gapMm+deltas[0]+deltas[1]):null;
      report.seams.push({ids:[left.d.id,right.d.id],gapMm,projectedGapMm});
    }
  }
  const layout=workshopLayout(recipe,options,report,geometry);
  if (layout) report.layout=layout;
  checkBores(recipe,options,report);
  report.machining=auditPanelMachining(recipe,report.layout?.sites,{tipMm:options.tipMm});
  report.issues.push(...report.machining.issues);
  report.unverified.push(...report.machining.unverified);
  report.shelves=assessShelves(recipe,options,report);
  return {ok:report.issues.length===0,...report};
}
