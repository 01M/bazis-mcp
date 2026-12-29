// Each variant runs against the clean, exact test name in a source-only copy.
const defaults=["scripts/craft-defaults.mjs","tests/craft-defaults.test.mjs"];
const plan=["scripts/measured-draft-plan.mjs","tests/craft-defaults.test.mjs"];
const summary=["scripts/measured-compact.mjs","tests/craft-defaults.test.mjs"];
const edit=["scripts/measured-edit-operations.mjs","tests/craft-defaults.test.mjs"];
const engineering=["scripts/craft-engineering.mjs","tests/craft-engineering.test.mjs"];
const compliance=["scripts/measured-compliance.mjs","tests/door-gaps.test.mjs"];
const gost=["scripts/gost-rules.mjs","tests/door-gaps.test.mjs"];
const closure=["scripts/measured-draft-plan.mjs","tests/door-gaps.test.mjs"];
const workshop=["scripts/drawing-workshop.mjs","tests/compact-rd.test.mjs"];
const drawings=["scripts/measured-drawings-model.mjs","tests/compact-rd.test.mjs"];
const inventory=["scripts/drawing-inventory.mjs","tests/compact-rd.test.mjs"];
const verification=["scripts/measured-drawings-verify.mjs","tests/compact-rd.test.mjs"];
const preferences="opt-in defaults preserve explicit edges and distinguish the survey from the opening";
const groups="strict production groups reconcile legacy limits and refuse incoherent controls";
const painted="painted edges preserve finished size and the journal retains the real local grain";
const wet="missing moisture evidence stays open and denied protection blocks the affected zone";
const purchases="purchased accessories require a physical owner, positive quantity and a supply scope";
const reserve="shelf and section edits preserve both vertical and lateral installation reserves";
const mass="door mass includes finish and selects within the correct chart and width";
const overlay="independent cup and plate datums predict the pair gap before adjustment";
const ejector="ejectors require the actual rear gap and the entire plate inside all four edges";
const wall="blind wall includes drill drift, point and material limits independently";
const pinned="pinned mounting geometry wins over declarations and calibrated symbols";
const intent="door hardware rejects missing, ambiguous and nonfinite declarations";
const opening="opening preferences screen physical air without inventing a plate or drilling";
const seam="free meeting seam keeps its own maximum, basis and baseline comparison";
const exception="a single opening exception cannot mask an opposite edge or a second leaf";
const shared="two half-overlay hinge sides require both physical minima regardless of a shop maximum";
const stock="compact RD reconciles paint, purchases, body positions and all projections with actual stock";
const station="property: both albums choose the ejector axis then actual leaf and shelf instead of the centre seam";
const pages="property: compact RD continuations keep complete articles and local hardware without shrinking";
const installation="installation without fillers omits trimming and marks interpolated observations";
export const craftMutations=[
  ["craft-stock",...defaults,preferences,[["total===undefined?3:total/2","total===undefined?1:total/2"]]],
  ["craft-explicit",...defaults,preferences,[["if (body.niche[key]===undefined)","if (true)"]]],
  ["craft-filler",...defaults,preferences,[["|| body.fillers || body.countertop","|| body.countertop"]]],
  ["craft-side",...defaults,preferences,[["r.perimeterGapMm,canon?2:1,","r.perimeterGapMm,2,"]]],
  ["craft-seam",...defaults,preferences,[["r.centerGapMm,italian?4:3,","r.centerGapMm,2,"]]],
  ["craft-opening",...defaults,preferences,[["d.openingSpec?.[side]===undefined","false"]]],
  ["craft-approval",...defaults,preferences,[["basis:'standard-rf',customSpecMaxMm:3","basis:'standard-rf',customSpecMaxMm:4"]]],
  ["craft-shop",...defaults,preferences,[["if (d[field]===undefined)","if (true)"]]],
  ["craft-scope",...defaults,preferences,[["id+'/section/'+section.id","id"]]],
  ["craft-source",...defaults,preferences,[["fromShop?'shop-profile':'standard-rf'","'standard-rf'"]]],
  ["craft-air",...defaults,preferences,[["'gapMm',air,2","'gapMm',air,3"]]],
  ["craft-conflict",...defaults,groups,[["if (out[k]!==undefined &&","if (false &&"]]],
  ["craft-unexpected",...defaults,groups,[["Object.hasOwn(rules,k) && rules[k](v)","!Object.hasOwn(rules,k) || rules[k](v)"]]],
  ["craft-finite",...defaults,groups,[["Number.isFinite(x) && x >= 0","x >= -1"]]],
  ["craft-wet-overrule",...defaults,groups,[["if (edge.wetZone && policy.wetZone===false)","if (false)"]]],
  ["craft-finish",...defaults,groups,[["requireValue(!core || core===","requireValue(true || core==="]]],
  ["craft-deduction",...defaults,painted,[["if (enamel) band=null;","if (enamel) band={thicknessMm:1};"]]],
  ["craft-axis",...defaults,painted,[["const axis=vertical?1:0","const axis=vertical?0:1"]]],
  ["craft-paint",...defaults,painted,[["'paintedEdgeDeductionMm',0","'paintedEdgeDeductionMm',1"]]],
  ["craft-coat",...defaults,painted,[["if (enamel && override!==undefined)","if (false)"]]],
  ["craft-coverage",...defaults,painted,[["expected.length===actual.size && expected.every(id=>actual.has(id))","true"]]],
  ["craft-grain",...defaults,painted,[["overrideGrain??(enamel?","(enamel?"]]],
  ["craft-duplicate",...defaults,painted,[["panels.delete(e.identity);",""]]],
  ["craft-band",...defaults,painted,[["thicknessMm:override??1","thicknessMm:1"]]],
  ["craft-grain-plan",...plan,painted,[["textureOrientation: finish?.textureOrientation??0","textureOrientation: 0"]]],
  ["craft-map",...plan,painted,[["sameRecordValue(craft.profile,craftProfile(options.shopProfile))","true"]]],
  ["craft-log",...summary,painted,[["...(result.appliedDefaults?{appliedDefaults:result.appliedDefaults}:{})","...{}"]]],
  ["craft-protection",...defaults,wet,[["if (policy[key]===false)","if (false)"]]],
  ["craft-unknown",...defaults,wet,[["if (policy[key]===undefined)","if (false)"]]],
  ["craft-service",...defaults,wet,[["if (policy.wetZone) decision","if (false) decision"]]],
  ["craft-verdict",...plan,wet,[["if (!report.ok) compliance.ok=false;",""]]],
  ["craft-review",...plan,wet,[["...(compliance.craftEngineering?.issues??[])","...[]"]]],
  ["craft-wet-replay",...plan,wet,[["...wetZoneIssues(recipe.assemblies,recipe.craft.policies)","...[]"]]],
  ["craft-sku",...defaults,purchases,[["item.name+' '+item.article","item.name"]]],
  ["craft-quantity",...defaults,purchases,[["item.qty>0 &&",""]]],
  ["craft-owner",...defaults,purchases,[["assemblies.some(a=>a.id===item.assemblyId) &&",""]]],
  ["craft-height",...edit,reserve,[["height-verticalSpace(c)","height"]]],
  ["craft-base",...edit,reserve,[["+(c.niche?.bottomGapMm??0)",""]]],
  ["craft-width",...edit,reserve,[["))-sideSpace(c,mod.craft)","))-sideSpace(c)"]]],
  ["craft-rebalance",...edit,reserve,[["if (verticalSpace(c)!==oldHeight)","if (false)"]]],
  ["craft-eng-gross-scale",...engineering,mass,[["widthMm*heightMm*coreThicknessMm/1e9","widthMm*heightMm*coreThicknessMm/1e6"]]],
  ["craft-eng-omit-addons",...engineering,mass,[["volumeM3*densityKgM3+extraMassKg","volumeM3*densityKgM3"]]],
  ["craft-eng-narrow-table",...engineering,mass,[["widthMm<=600","widthMm<600"]]],
  ["craft-eng-ignore-width",...engineering,mass,[["widthMm<=600","true"]]],
  ["craft-eng-ignore-height",...engineering,mass,[["heightMm<=height","true"]]],
  ["craft-eng-round-weight",...engineering,mass,[["massKg<=mass","Math.round(massKg)<=mass"]]],
  ["craft-eng-mixed-table",...engineering,mass,[["hingeCharts[hingeTable].findIndex","hingeCharts['clip-110'].findIndex"]]],
  ["craft-eng-count-low",...engineering,mass,[["d.hingeCount<recommendedCount","d.hingeCount>recommendedCount"]]],
  ["craft-eng-absent-addons",...engineering,mass,[["options.extraMassKg!==undefined","true"]]],
  ["craft-eng-nominal-fa",...engineering,overlay,[["base+tbMm-mdMm","base+tbMm+mdMm"]]],
  ["craft-eng-wrong-datum",...engineering,overlay,[["carrier.worldMaxMm[0]-edge","carrier.worldMinMm[0]-edge"]]],
  ["craft-eng-seam-double",...engineering,overlay,[["gapMm+deltas[0]+deltas[1]","gapMm+2*deltas[0]"]]],
  ["craft-eng-adjustment-limit",...engineering,overlay,[["Math.abs(deltaMm)>=2","Math.abs(deltaMm)>2"]]],
  ["craft-eng-negative-adjustment",...engineering,overlay,[["Math.abs(deltaMm)>=2","deltaMm>=2"]]],
  ["craft-eng-table-tb",...engineering,overlay,[["tbMm<3","tbMm<2"]]],
  ["craft-eng-trigger-only",...engineering,ejector,[["'magnet-adhesive':2.6","'magnet-adhesive':1.5"]]],
  ["craft-eng-screw-plate",...engineering,ejector,[["'magnet-screw':3.1","'magnet-screw':2.6"]]],
  ["craft-eng-gap-equality",...engineering,ejector,[["gapMm<minGapMm","gapMm<=minGapMm"]]],
  ["craft-eng-plate-width",...engineering,ejector,[["door.worldMaxMm[0]-x-e.widthMm/2","door.worldMaxMm[0]-x"]]],
  ["craft-eng-plate-height",...engineering,ejector,[["y-door.worldMinMm[1]-e.heightMm/2","y-door.worldMinMm[1]"]]],
  ["craft-eng-plate-bottom",...engineering,ejector,[["overhangMm>0","overhangMm>0.5"]]],
  ["craft-eng-plate-rear",...engineering,ejector,[["mm(z-rear)!==0","false"]]],
  ["craft-eng-missing-bore",...engineering,ejector,[["if (!ejector) continue","if (ejector) continue"]]],
  ["craft-eng-thin-wall",...engineering,wall,[["Math.min(axisMm,coreThicknessMm-axisMm)","coreThicknessMm/2"]]],
  ["craft-eng-drift",...engineering,wall,[["nominalMm-deduction","nominalMm"]]],
  ["craft-eng-spike",...engineering,wall,[["edge?driftMm:tipMm","edge?driftMm:0"]]],
  ["craft-eng-breakthrough",...engineering,wall,[["(remainingMm??nominalMm)<=0","(remainingMm??nominalMm)<0"]]],
  ["craft-eng-min-wall",...engineering,wall,[["(remainingMm??nominalMm)<minWallMm","nominalMm<minWallMm"]]],
  ["craft-eng-pad-mdf",...engineering,wall,[["material==='mdf'?18:16","material==='mdf'?16:18"]]],
  ["craft-eng-unknown-hinge",...engineering,pinned,[["distance-17.5","distance-16"]]],
  ["craft-eng-pinned-table",...engineering,pinned,[["hinges.some(hasClip)?'clip-110'","false?'clip-110'"]]],
  ["craft-eng-pinned-pad",...engineering,pinned,[["tokens(f).includes('2 16230 10 BL')","false"]]],
  ["craft-eng-coating",...engineering,pinned,[["b.at[k]-p.worldMinMm[k]-lowLayer","b.at[k]-p.worldMinMm[k]"]]],
  ["craft-eng-mount-duplicated",...engineering,pinned,[["!mounted.has(row.identity)","true"]]],
  ["craft-eng-intent-duplicated",...engineering,intent,[["doors.delete(row.identity)","doors.has(row.identity)"]]],
  ["craft-eng-plate-z",...engineering,intent,[["[0,1,2].every(k=>finite(e.centerMm[k]))","true"]]],
  ["craft-eng-conflict-preference",...engineering,opening,[["if (e.type!==kind)","if (false)"]]],
  ["craft-eng-conflict-buffer",...engineering,opening,[["if (kind==='buffer' && d.ejectors.some(e=>e.type!=='buffer'))","if (false)"]]],
  ["craft-eng-declare-handle",...engineering,opening,[["if (kind==='buffer' && d.ejectors.some(e=>e.type!=='buffer'))","if (kind==='handle' && d.ejectors.length)"]]],
  ["craft-eng-omit-unverified",...engineering,opening,[["d.requiredEjector={...airClearance(door,carrier,kind,front,report),overhangMm:null}","d.requiredEjector={...airClearance(door,carrier,kind,front,report),overhangMm:0}"]]],
  ["craft-eng-prefer-depth",...engineering,opening,[["airClearance(door,carrier,kind,front,report)","airClearance(door,carrier,'magnet-adhesive',front,report)"]]],
  ["craft-eng-ignore-sprung",...engineering,opening,[["if (sprung || f.mechanism==='sprung')","if (f.mechanism==='sprung')"]]],
  ["craft-eng-unknown-mechanism",...engineering,opening,[["if (!unsprung && f.mechanism!=='unsprung')","if (false)"]]],
  ["craft-eng-skip-shallow",...engineering,opening,[["if (d.ejectors.length) return;","if (!d.ejectors.length) return;"]]],
  ["door-gap-seam-actual",...compliance,seam,[["dimension(b.worldMinMm[0], a.worldMaxMm[0])","d.centerGapMm"]]],
  ["door-gap-seam-split",...compliance,seam,[["dimension(b.worldMinMm[0], a.worldMaxMm[0])","dimension(b.worldMinMm[0], a.worldMaxMm[0])/2"]]],
  ["door-gap-seam-kind",...compliance,seam,[["kind:'free-seam'","kind:'door'"]]],
  ["door-gap-seam-scope",...compliance,seam,[["...d.centerSpec",""]]],
  ["door-gap-seam-basis",...gost,seam,[["if (g.basis !== undefined || g.customSpecMaxMm !== undefined)","if (g.basis !== undefined)"]]],
  ["door-gap-seam-preset",...gost,seam,[["kind === 'free-seam' && customSpecMaxMm === 3","kind === 'free-seam'"]]],
  ["door-gap-seam-advisory",...gost,seam,[["if (res.ok && res.exceedsDefaultGost)","if (false)"]]],
  ["door-gap-seam-reference",...gost,seam,[["{referenceOnly:true}","{referenceOnly:false}"]]],
  ["door-gap-seam-baseline",...gost,seam,[["exceedsDefaultGost: toUm(gapMm, true) > toUm(standardLimitMm)","exceedsDefaultGost: toUm(gapMm, true) > toUm(limitMm)"]]],
  ["door-gap-reveal-side",...compliance,exception,[["const limit = d.openingSpec?.[edge];","const limit = d.openingSpec?.left;"]]],
  ["door-gap-reveal-bottom",...compliance,exception,[["dimension(leaf.worldMinMm[1], bottom.worldMinMm[1])","d.perimeterGapMm"]]],
  ["door-gap-reveal-top",...compliance,exception,[["dimension(top.worldMaxMm[1], leaf.worldMaxMm[1])","d.perimeterGapMm"]]],
  ["door-gap-reveal-second",...compliance,exception,[["of pair ? [a,b] : [a]","of [a]"]]],
  ["door-gap-reveal-spec",...gost,exception,[["if (!only(spec, ['basis','customSpecMaxMm']) ||","if ("]]],
  ["door-gap-reveal-reserved",...gost,exception,[["basis === 'standard-rf' && kind === 'free-seam' &&","basis === 'standard-rf' &&"]]],
  ["door-gap-partition-left",...compliance,shared,[["Math.round((l.half.minGapMm ?? 1.6)*1000)","1600"]]],
  ["door-gap-partition-right",...compliance,shared,[["Math.round((r.half.minGapMm ?? 1.6)*1000)","0"]]],
  ["door-gap-partition-min",...compliance,shared,[["gapMm >= minimumMm","gapMm > minimumMm"]]],
  ["door-gap-partition-evidence",...compliance,shared,[["missing.add('HALF_OVERLAY_CLEARANCE_UNVERIFIED')","void 0"]]],
  ["door-gap-partition-block",...compliance,shared,[["if (physicalGapIssues.length) result.ok = false;",""]]],
  ["door-gap-partition-floor",...gost,shared,[["toUm(h.minGapMm) < 1600","toUm(h.minGapMm) < 1500"]]],
  ["door-gap-partition-stock",...gost,shared,[["d.thicknessMm !== 22 ||",""]]],
  ["door-gap-partition-verdict",...closure,shared,[["for (const issue of compliance.physicalGapIssues ?? [])","for (const issue of [])"]]],
  ["door-gap-partition-tamper",...closure,shared,[["recipe.verdict.issues.some(i=>sameRecordValue(i,issue)),'Half-overlay conflict missing from verdict'","true,'Half-overlay conflict missing from verdict'"]]],
  ["door-gap-inset-independent",...closure,shared,[["doorCfg.insetsMm?.[side] ?? doorCfg.perimeterGapMm","doorCfg.perimeterGapMm"]]],
  ["compact-rd-skip-paint",...workshop,stock,[["paintedEdges.some(p=>p.identity===identity && p.edge===edge)","false"]]],
  ["compact-rd-paint-axis",...workshop,stock,[["lengthMm:edge==='L'||edge==='R'?panel.finishedWidthMm:panel.finishedLengthMm","lengthMm:panel.finishedWidthMm"]]],
  ["compact-rd-paint-deduction",...workshop,stock,[["material:'Эмаль',thicknessMm:0,deduct:false","material:'Эмаль',thicknessMm:0,deduct:true"]]],
  ["compact-rd-skip-drill",...drawings,stock,[["if(f.meshPolicy==='drilling-only' && !f.donor) continue;",""]]],
  ["compact-rd-drilling-sku",...workshop,stock,[["if(f.meshPolicy!=='drilling-only') for(const member","for(const member"]]],
  ["compact-rd-door-quantity",...workshop,stock,[["group.qty+=qty;","group.qty=qty;"]]],
  ["compact-rd-exclude-accessories",...workshop,stock,[["for(const a of recipe.accessories??[]) rows.push","for(const a of []) rows.push"]]],
  ["compact-rd-body-filter",...drawings,stock,[["||f.scope==='door'?[]:","?[]:"]]],
  ["compact-rd-paint-inventory",...inventory,stock,[["if(recipe.paintedEdges?.length) schedule.paintedEdges","if(false) schedule.paintedEdges"]]],
  ["compact-rd-plate-inventory",...inventory,stock,[["'магнит, клеевая пластина':","'магнит':"]]],
  ["compact-rd-station-centre",...drawings,station,[["return [...new Set([...candidates,...fallback].filter(meaningful))];","return [centre];"]]],
  ["compact-rd-axis",...drawings,station,[["sites.push({identity:d.identity,point:d.ejector.centerMm});",""]]],
  ["compact-rd-no-leaf",...drawings,station,[["const leaves=targets('door'), shelves=targets('shelf');","const leaves=[], shelves=targets('shelf');"]]],
  ["compact-rd-axis-verifier",...verification,stock,[["X!==s.sourceCoverage.X ||",""]]],
  ["compact-rd-leader-verifier",...verification,stock,[["leaders[0].x1!==marks[0]?.cx ||",""]]],
  ["compact-rd-air",...drawings,stock,[["leaf.worldMinMm[2]-base.worldMaxMm[2]","leaf.worldMinMm[2]-base.worldMinMm[2]"]]],
  ["compact-rd-gap-verifier",...verification,stock,[["if(!same(s.labels.filter(l=>l.kind==='niche').map(l=>l.text),niche))","if(false)"]]],
  ["compact-rd-body-verifier",...verification,stock,[["!near(r.x,c.x+(x-min[0])*scale) ||",""]]],
  ["compact-rd-cover-verifier",...verification,stock,[["!cover.labels.some(l=>l.kind==='revision' && l.text==='Ревизия    '+revision) ||",""]]],
  ["compact-rd-projections",...verification,stock,[["near(r.w,w*sc) && near(r.h,h*sc)","near(r.h,h*sc)"]]],
  ["compact-rd-dimension-verifier",...verification,stock,[["checkDimension(b,'rd-body-height',span[1]);",""]]],
  ["compact-rd-omit-horizontal",...drawings,stock,[["if(b<Y && Y<B) for(const [lo,hi,left,right]","if(false) for(const [lo,hi,left,right]"]]],
  ["compact-rd-position",...drawings,stock,[["choices[right].push(anchor);",""]]],
  ["compact-rd-printed-data",...verification,stock,[["if(!same(observed,data)) issue('RD_DATA',{key});",""]]],
  ["compact-rd-continuation",...drawings,pages,[["const chunk=rows.slice(i,i+space());","const chunk=rows.slice(i,i+space()+1);"]]],
  ["compact-rd-truncate",...drawings,pages,[["rows.push(wrapped.map(c=>c[i]??''))","rows.push(wrapped.map(c=>i?'':c[i]))"]]],
  ["compact-rd-continuation-check",...verification,pages,[["s.sourceCoverage.part!==index+1 ||",""]]],
  ["compact-rd-table-check",...verification,pages,[["t.id!==prefix+part || !same(t.headers,headers)","t.id!==prefix+part"]]],
  ["compact-rd-minimum",...verification,pages,[["t.fontMm<3 || t.rowH<6","t.rowH<6"]]],
  ["compact-rd-trim",...drawings,installation,[["const trim=room.scribes.length>0;","const trim=true;"]]],
  ["compact-rd-interpolation",...drawings,installation,[["(p.interpolated?' (интерполяция)':'')","''"]]],
  ["compact-rd-interpolation-print",...verification,installation,[["interpolated?mmText(yMm)+' (интерполяция)':mmText(yMm)","mmText(yMm)"]]],
];
