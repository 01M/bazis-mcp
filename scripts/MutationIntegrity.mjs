// Repeatable targeted mutation gate. Never mutate the working tree or a B3D.
import {cpSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {applyMutationEdits,mutationTestEnvironment,assertMutationKilled,mutationSandboxDirectories} from './mutation-evidence.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),temp=mkdtempSync(join(tmpdir(),'bazis-mutation-'));
const project='tests/project-composition.test.mjs',queue='tests/product-worker.test.mjs',adapters='tests/native-worker-adapters.test.mjs',
  depth='tests/hinged-depth.test.mjs',hinge='tests/hinged-source.test.mjs',positions='tests/production-positions.test.mjs';
const comp='bridge/project-composition.js',worker='bridge/product-worker.js',planner='scripts/reference-plan.mjs',
  nativeHinge='bridge/hinged-product.js',movento='bridge/build-reference-movento.js';
const compositionSuccess='native composition executes ownership, import, placement, drilling, numbering and independent candidate reload before publication';
const compositionFault='native composition faults fail closed and recover a nonempty verified base; no failed output is published';
const adapterSuccess='real worker adapters route the exact authorized job to each native runtime and verify output';
const queueSuccess='depth and exact recipe reach builder; all transitions persisted before verified status';
const depthSuccess='depth oracle shrinks both local contour axes, preserves thickness, rigid fitting pose and drilling';
const mutations=[
 ['measured-compliance-drop-overall','scripts/measured-compliance.mjs','tests/measured-compliance.test.mjs','checks overall measured dimensions against GOST 16371-2014 and flags unconfigured shop profile',[['overallDimensions: [...overallDimensions, ...(extra.overallDimensions ?? [])],','overallDimensions: [...(extra.overallDimensions ?? [])],']]],
 ['measured-compliance-drop-shelves','scripts/measured-compliance.mjs','tests/measured-compliance.test.mjs','extracts measured panels and shelves for caller-supplied shop ProductionProfile checks',[['if (p.panelId.startsWith(\'shelf-\')) {','if (false) {']]],
 ['gost-waive-dim-tier','scripts/gost-rules.mjs','tests/gost-rules.test.mjs','enforces GOST 16371-2014 Table 1 overall dimension tolerances and upper range limit',[['if (value <= 2000) return 4;','if (value <= 2000) return 5;']]],
 ['gost-waive-door-gap','scripts/gost-rules.mjs','tests/gost-rules.test.mjs','enforces GOST 16371-2014 clause 5.2.2 door and inset-drawer opening gap limits',[['const standardLimitMm = kind === \'door\' ? 2.0 : 1.5;','const standardLimitMm = kind === \'door\' ? 3.0 : 1.5;']]],
 ['gost-waive-glass-thickness','scripts/gost-rules.mjs','tests/gost-rules.test.mjs','enforces GOST 16371-2014 warpage, glass shelf thickness and deflection rules',[['const minThicknessMm = span <= 500 ? 4 : span <= 650 ? 5 : (intermediateSupports ? 5 : 6);','const minThicknessMm = span <= 500 ? 4 : span <= 650 ? 5 : 5;']]],
 ['gost-waive-wardrobe-depth','scripts/gost-rules.mjs','tests/gost-rules.test.mjs','enforces GOST 13025.1-85 functional dimensions across clothing, linen, books, dishes, drawers and kitchens',[['reqMin(clause, \'depthMm\', spec.depthMm, 560);','reqMin(clause, \'depthMm\', spec.depthMm, 500);']]],
 ['gost-waive-eskd-scale','scripts/gost-rules.mjs','tests/gost-rules.test.mjs','validates ESKD GOST 2.302-68 drawing scales and rejects non-standard ratios',[['return STANDARD_SCALES.has(normalized);','return /^\\d+(?:\\.\\d+)?:\\d+(?:\\.\\d+)?$/.test(normalized);']]],
 ['shop-waive-sheet-limit','scripts/gost-rules.mjs','tests/gost-rules.test.mjs','separates caller-supplied shop ProductionProfile checks from GOST norms and leaves missing profiles unverified',[['if (toUm(longSide) > toUm(maxLong) || toUm(shortSide) > toUm(maxShort))','if (false)']]],
 ['mesh-waive-interior-clip','scripts/mesh-collisions.mjs','tests/mesh-collisions.test.mjs','clips triangles crossing panel stock before evaluating cylindrical bores',[['poly = clip(poly, k, max[k], -1);','/* disabled upper clip */']]],
 ['mesh-waive-single-bore','scripts/mesh-collisions.mjs','tests/mesh-collisions.test.mjs','requires every clipped polygon vertex to fit inside one single bore',[['!contains.some(inside => poly.every(inside))','!poly.every(pt => contains.some(inside => inside(pt)))']]],
 ['fitting-waive-collar-clearance','scripts/catalog-fitting-check.mjs','tests/catalog-fitting-check.test.mjs','rejects insufficient collar clearance on zero-gap shelf and accepts explicit gap',[['metrics.collarThicknessMm >= collarClearanceMm - AXIS_EPS','false']]],
 ['fitting-waive-foreign-mesh','scripts/catalog-fitting-check.mjs','tests/catalog-fitting-check.test.mjs','rejects mesh intrusion into foreign panels while permitting declared bore clearance',[['const hits = meshPanelCollisions(vertices, panel);','const hits = [];']]],
 ['mitre-waive-uncut-corner','scripts/panel-finish-geometry.mjs','tests/panel-finish-geometry.test.mjs','catches an uncut back-veneer corner even when projected 45-degree bevel area matches',[['if (minDist < t - toleranceMm)','if (false)']]],
 ['mirror-waive-artpos-split','scripts/panel-finish-geometry.mjs','tests/panel-finish-geometry.test.mjs','requires distinct frontFace and distinct ArtPos for opposite-bevel mirrored panels',[['if (a.artPos.trim() && a.artPos.trim() === b.artPos.trim())','if (false)']]],
 ['measured-ignore-upper','scripts/measured-transfer.mjs','tests/measured-transfer.test.mjs','seeded extent changes preserve both bounds and reversed depth',[['lower!==0||upper!==0','lower!==0']]],
 ['overlay-contact-as-collision','scripts/drawer-overlay.mjs','tests/drawer-overlay.test.mjs','seeded push threshold is invariant under Z translation and body setback',[['high > f.min[2]','high >= f.min[2]']]],
 ['drawer-waive-cup-end','scripts/drawer-joints.mjs','tests/drawer-joints.test.mjs','drawer rejects detached cup even with intact axial pair',[['h.p[1]===end[1]','true']]],
 ['drawer-waive-face-location','scripts/drawer-joints.mjs','tests/drawer-joints.test.mjs','seeded drawer sizes retain matches and catch one displaced face',[['same(h.p,entry)','(mate==="low"?h.p[1]===entry[1] && Math.abs(h.p[0]-entry[0])<1:same(h.p,entry))']]],
 ['drawing-hide-shift','scripts/drawing-centres.mjs','tests/drawing-centres.test.mjs','drawing distinguishes local drift from decimal display and absent snapshots',[['differences(reference, view)','differences(reference, reference)']]],
 ['drawing-ignore-baseline','scripts/drawing-centres.mjs','tests/drawing-centres.test.mjs','drawing separates persistent changes from baseline differences',[['differences(reference, before)','differences(reference, reference)']]],
 ['xml-waive-model-profile','scripts/section-xml-match.mjs','tests/section-xml-match.test.mjs','native XML renumbers 8+9 to 20 quantity two only for equivalent complete model profiles and matching machining',[["equivalent(a.manufacturingProfile,b.manufacturingProfile)&&",""]]],
 ['xml-waive-bore-matching','scripts/section-xml-match.mjs','tests/section-xml-match.test.mjs','native XML renumbers 8+9 to 20 quantity two only for equivalent complete model profiles and matching machining',[["&&sameBores(r.nativeHoles,p.drilling,xmlBore)",""]]],
 ['xml-waive-unique-allocation','scripts/section-xml-match.mjs','tests/section-xml-match.test.mjs','XML allocation reserves unique representatives and rejects ambiguous or reused assignments',[["if(match(slots,(row,other)=>row===slots[i].row&&other===id))","if(false)"]]],
 ['hinged-use-raw-direction','scripts/reference-plan.mjs','tests/hinged-depth.test.mjs','hinged seed near-unit direction cannot manufacture a false blind residual',[["const unitDirection=scale(h.direction,1/Math.hypot(...h.direction));","const unitDirection=h.direction;"]]],
 ['resident-waive-first-ack-deadline','bridge/resident-host.js','tests/resident-host.test.mjs','host rejects first acknowledgement observed after deadline even with an earlier controller timestamp',[["check(Date.now()<r.startBefore,'First host acknowledgement arrived after admission deadline.');",""]]],
 ['resident-waive-post-restore-revocation','bridge/resident-host.js','tests/resident-host.test.mjs','controller revocation during native anchor restoration prevents completion receipts on both routes',[["check(!stopped&&workerAuthorized(r,workerDir),'Controller revoked during anchor restoration.');",""]]],
 ['extension-waive-post-restore-revocation','bridge/resident-host.js','tests/resident-host.test.mjs','controller revocation during native anchor restoration prevents completion receipts on both routes',[["notRevoked();\n    write(path.join(wd,'host-native-complete.json'),receipt);","write(path.join(wd,'host-native-complete.json'),receipt);"]]],
 ['resident-ignore-active-revocation','bridge/resident-host.js','tests/resident-host.test.mjs','active resident bridge without controller acknowledgement closes on late ready or timeout and never reuses anchor',[["if(activeWorker){workerDir=activeWorker.wd;workerAuthorized(activeWorker.r,workerDir);}",""]]],
 ['resident-ignore-ack','bridge/resident-host.js','tests/resident-host.test.mjs','active resident bridge without controller acknowledgement closes on late ready or timeout and never reuses anchor',[["if(acknowledged(r,wd))return true;","return true;"]]],
 ['resident-queue-ignore-revocation','bridge/product-worker.js','tests/product-worker.test.mjs','revoked resident queue cannot start a previously admitted deferred native job',[["||(ops.canDispatch&&!ops.canDispatch())",""]]],
 ['hinged-waive-blind-residual','scripts/reference-plan.mjs','tests/hinged-depth.test.mjs','hinged seed blind depth retains material along signed face and edge drilling axes',[["Number.isFinite(exit)&&exit-h.depthMm>0.001","true"]]],
 ['resident-waive-start-deadline','bridge/resident-host.js','tests/resident-host.test.mjs','resident admission deadline and cancellation fence prevent delayed worker and extension dispatch',[["Number.isSafeInteger(r.startBefore)&&r.startBefore>now&&r.startBefore<=now+30000","true"]]],
 ['resident-waive-controller-stop','bridge/resident-host.js','tests/resident-host.test.mjs','resident admission deadline and cancellation fence prevent delayed worker and extension dispatch',[["check(!fs.existsSync(path.join(dir,'batch-stopped.json')),'Resident controller stopped; host reuse forbidden.');","check(true,'Resident controller stopped; host reuse forbidden.');"]]],
 ['blind-waive-residual','scripts/reference-joints.mjs','tests/reference-joints.test.mjs','blind bore rejects opposite-face breakthrough and near-zero residual in all cardinal directions',[["if(!(h.depthMm<max[n]-min[n]-eps&&(h.direction[n]>0?max[n]-tip[n]:tip[n]-min[n])>eps))return false;",""]]],
 ['position-waive-profile','scripts/section-position-groups.mjs','tests/section-position-groups.test.mjs','article grouping permits identical local manufacturing profiles and rejects differing geometry, finish or machining',[["!equivalent(p.profile,previous.profile)||",""]]],
 ['position-waive-machining','scripts/section-position-groups.mjs','tests/section-position-groups.test.mjs','article grouping permits identical local manufacturing profiles and rejects differing geometry, finish or machining',[["||!matching",""]]],
 ['hinged-waive-front-status','bridge/product-worker.js','tests/product-worker.test.mjs','hinged section MCP status requires explicit front attachment and unresolved motion clearance',[["if(hinged&&(result.frontAttachmentVerified!==true||result.motionClearanceVerified!==false))","if(false)"]]],
 ['rear-contour-waive-edge-match','scripts/section-extension-evidence.mjs','tests/section-extension-native.test.mjs','unbanded rear rectangle admits native reversed line endpoints but rejects altered edge geometry',[["(a,b)=>equivalent(a,b)||equivalent(a,{...b,start:b.end,end:b.start})","()=>true"]]],
 ['screen-waive-transfer-admission','scripts/section-transfer-screen.mjs','tests/movento-opening-transfer.test.mjs','MOVENTO screening reports every eligible pair without selecting or authorizing a donor',[["compileMoventoOpeningTransfer(intent.drawers[0],a,target)","({drawerPanels:[],bores:[],translationMm:[0,0,0]})"]]],
 ['extension-waive-accepted-hinge-mesh','scripts/section-extension-evidence.mjs','tests/section-extension-native.test.mjs','private extension preserves an accepted hinged common carcass and rejects consistent hinge mesh corruption',[["&&equivalent(r.mesh,a.mesh)",""]]],
 ['resident-extension-waive-independent-receipt','bridge/resident-host.js','tests/resident-host.test.mjs','resident extension fails closed on changed grant, candidate, report or independent approval',[["receipt.privateEvidenceVerified===true&&",""]]],
 ['batch-waive-private-publication','scripts/resident-batch.mjs','tests/resident-batch.test.mjs','mixed resident batch counts private extensions separately and rejects claimed publication',[["&&receipt.published===false",""]]],
 ['extension-evidence-waive-production-status','scripts/section-extension-evidence.mjs','tests/section-extension-native.test.mjs','private extension evidence refuses a consistent unapproved manufacturing status',[["'manufacturingBlankSizesVerified','productionDocumentsVerified'","'manufacturingBlankSizesVerified'"]]],
 ['production-packet-waive-edge-length','scripts/section-production-packet.mjs','tests/section-production-packet.test.mjs','production packet refuses missing identity, edge placement, associated drilling or source digests',[["near(e.lengthMm,Math.hypot(line.endMm[0]-line.startMm[0],line.endMm[1]-line.startMm[1]))","true"]]],
 ['extension-waive-native-association','bridge/section-extension.js','tests/section-extension-snapshot.test.mjs','native extension rejects wrong source association, changed source drilling and unsupported root inventory',[["check(sameSet(actual,transfer.bores),","check(true,"]]],
 ['rear-waive-stock','scripts/rear-section-plan.mjs','tests/rear-section-plan.test.mjs','rear attachment rejects changed stock, short seams and existing machining conflicts before mutation',[["p.material===rear.material&&",""]]],
 ['movento-transfer-waive-material','scripts/movento-opening-transfer.mjs','tests/movento-opening-transfer.test.mjs','MOVENTO transfer rejects wrong support finish, changed native bores, cross-boundary joinery and collisions',[["a.material===b.material&&",""]]],
 ['hinge-waive-root-transfer','bridge/section-hinges.js','tests/hinged-section-native.test.mjs','native hinged section rejects changed catalog, wrong carriers, old bore changes and reparent/reopen corruption',[["check(eq(atRoot,after)&&eq(before.hingeEvidence,after.hingeEvidence.slice(0,-1)),","check(true,"]]],
 ['hinge-waive-native-article','bridge/section-hinges.js','tests/hinged-section-native.test.mjs','native hinged section rejects changed catalog, wrong carriers, old bore changes and reparent/reopen corruption',[["out.filter(r=>/\\b71B3550\\b/.test(r.name)).length===1&&",""]]],
 ['movento-binding-waive-id','scripts/furniture-source-binding.mjs','tests/furniture-source-binding.test.mjs','MOVENTO binding requires exact registered identity and never approves transfer from dimensions alone',[["&&asset.file?.sha256===id",""]]],
 ['batch-waive-restored-anchor','scripts/resident-batch.mjs','tests/resident-batch.test.mjs','resident batch rejects a stale later grant before any request and never continues after uncertain native completion',[["&&receipt.anchorRestored===true",""]]],
 ['section-production-waive-depth','scripts/section-production-projection.mjs','tests/section-production-projection.test.mjs','section production projection rejects reflected bases, unknown bodies, displaced contours and out-of-body bores',[["tip.every((x,i)=>x>=-0.001&&x<=size[i]+0.001)&&h.depthMm<size[along]-0.001&&\n    (localDirection[along]>0?size[along]-tip[along]:tip[along])>0.001","true"]]],
 ['numbering-waive-finish','bridge/cabinet-runtime.js','tests/joined-native.test.mjs','numbering transition rejects finish changes and out-of-scope designation changes with first-field diagnostics',[["const project=allowNumbering?numberingFields:unnumbered;","const project=allowNumbering?rows=>numberingFields(rows).map(({textureOrientation,frontFace,...p})=>p):unnumbered;"]]],
 ['joined-waive-attachment','bridge/product-worker.js','tests/product-worker.test.mjs','joined project queue requires true attachments and explicit unverified physical mesh evidence',[["if(joined&&(result.attachmentVerified!==true||result.physicalMeshVerified!==false))","if(false)"]]],
 ['joined-waive-bore-conflicts','bridge/cabinet-runtime.js','tests/joined-native.test.mjs','native joined admission rejects shared-partition drilling conflicts before creating any objects',[["||volumes.some(b=>b.id===body.id&&intersects(v,b))",""]]],
 ['dowel-waive-representation','bridge/dowel-calibration-probe.js','tests/dowel-representation.test.mjs','drilling-only native dowels retain exact source representation; missing definitions and mesh changes fail closed',[["if(!productPlanner.equivalent(actual,expected))throw Error('Native dowel representation differs from pinned donor.');","/* disabled native representation comparison */"]]],
 ['dowel-calibration-waive-article','scripts/reference-joints.mjs','tests/dowel-calibration-transfer.test.mjs','observed dowel calibration keeps strict transfer intact and permits only measured unveneered 16 mm hypothesis',[["c.fitting.name!=='Шкант 8х30'||c.bores.length!==2","c.bores.length!==2"]]],
 ['joint-ignore-thickness','scripts/reference-joints.mjs','tests/reference-joints.test.mjs','property: reference joint transport preserves blind bore geometry and rejects thickness, face and clearance changes',[["equivalent(candidate.receiver,signature(to.receiver))","true"]]],
 ['joint-ignore-bore-fit','scripts/reference-joints.mjs','tests/reference-joints.test.mjs','joint discovery refuses unverified or inconsistent reference evidence and unsupported bore patterns',[["check(p&&boreFitsPanel(h,p),'Unsupported blind bore geometry.');","check(p,'Unsupported blind bore geometry.');"]]],
 ['section-skip-numbering','bridge/cabinet-runtime.js','tests/clean-section-runtime.test.mjs','native section draft executes clean construction and independent candidate and published reloads',[["      nativeMoventoArrange(arrangePositions,model,'allObjects');","      /* disabled native numbering */"]]],
 ['section-waive-drilling','bridge/cabinet-runtime.js','tests/clean-section-runtime.test.mjs','native section draft faults recover original fixture and never publish an unverified output',[["check(!info||info.Holes.Count===0,'Unexpected native draft drilling.');","/* disabled native drilling evidence */"]]],
 ['catalog-word-boundary','bridge/probes/10-catalog-hinges.js','tests/hardware-lab.test.mjs','property: calibrated hinge articles must occur exactly once at word boundaries',[["/\\b71B3550\\b/.test(name)","/71B3550/.test(name)"]]],
 ['catalog-skip-final-pin','bridge/probes/10-catalog-hinges.js','tests/hardware-lab.test.mjs','property: catalog fallback accepts only the pinned fragment and rechecks it before construction',[["if(!same(info.FileName,catalog.filename)||info.FindDatumMode()!==catalog.datumMode)","if(false)"]]],
  ['skip-calibrated-detail',comp,project,'calibrated mixed composition verifies full fine snapshots and restores original accuracy before completion',[["setAccuracy(verificationAccuracy);","/* disabled calibrated detail */"]]],
  ['skip-calibrated-restoration',comp,project,'calibrated mixed composition verifies full fine snapshots and restores original accuracy before completion',[["          setAccuracy(originalAccuracy);","          /* disabled restoration */"]]],
 ['skip-source-oracle',comp,project,'native composition rejects a consistently wrong source before import or publication',[["      productPlanner.verifyCompositionSource(c,s);","      // independent gate disabled"]]],
 ['composition-noop',comp,project,compositionSuccess,[["function runNativeComposition(g,io){","function runNativeComposition(g,io){ return {file:null,inspection:null};"]]],
 ['skip-import',comp,project,compositionSuccess,[["check(modelIOOperations.LoadFileIntoCurrentModel(g.sources[importIndex].copy,model)","if(false)check(modelIOOperations.LoadFileIntoCurrentModel(g.sources[importIndex].copy,model)"]]],
 ['skip-reload',comp,project,compositionSuccess,[["check(modelIOOperations.LoadModelFromFile(filename),'Composition native reload failed.');","if(false)check(modelIOOperations.LoadModelFromFile(filename),'Composition native reload failed.');"]]],
 ['skip-recovery',comp,project,compositionFault,[["let recovery={status:'not-attempted'};\n    try{","let recovery={status:'not-attempted'};\n    try{throw Error('disabled recovery');"]]],
 ['skip-comparisons',comp,project,compositionFault,[["function compare(actual,expected,components=g.sources){","function compare(actual,expected,components=g.sources){ return;"]]],
 ['skip-drilling',comp,project,compositionSuccess,[["calc.DrillHoles();","if(false)calc.DrillHoles();"]]],
 ['skip-numbering',comp,project,compositionSuccess,[["nativeMoventoArrange(arrangePositions,model,'allObjects');","if(false)nativeMoventoArrange(arrangePositions,model,'allObjects');"]]],
 ['project-adapter-disabled',worker,adapters,adapterSuccess,[["function createNativeProjectWorker(grant,ErrorType,canDispatch){","function createNativeProjectWorker(grant,ErrorType,canDispatch){throw Error('disabled');"]]],
 ['product-adapter-disabled',worker,adapters,adapterSuccess,[["function createProductWorker(grant,ErrorType,canDispatch){","function createProductWorker(grant,ErrorType,canDispatch){throw Error('disabled');"]]],
 ['drop-depth',worker,queue,queueSuccess,[["return ops.plan(width,depth);","return ops.plan(width);"]]],
 ['drop-recipe',worker,queue,queueSuccess,[["ops.build(Object.freeze(view(j)),recipe)","ops.build(Object.freeze(view(j)),null)"]]],
 ['drop-durable-status',worker,queue,queueSuccess,[["j.state='running';ops.record(view(j));","j.state='running';"],["ops.record(verified);Object.assign(j,verified);","Object.assign(j,verified);"]]],
 ['stale-depth-bounds',planner,depth,depthSuccess,[["const result={...r,bounds};","const result={...r,bounds:r.bounds};"]]],
 ['corrupt-rigid-basis',planner,depth,depthSuccess,[["result.pose=r.pose.map(p=>move(p,a));","result.pose=r.pose.map((p,i)=>move(p,a).map((x,j)=>x+(i>0&&j===0?10:0)));"]]],
 ['corrupt-drill-mode',planner,depth,depthSuccess,[["const draft={...seed,carcassSizeMm:[seed.carcassSizeMm[0],seed.carcassSizeMm[1],depthMm],rows,bores,","const draft={...seed,carcassSizeMm:[seed.carcassSizeMm[0],seed.carcassSizeMm[1],depthMm],rows,bores:bores.map(h=>({...h,drillMode:99})),"]]],
 ['corrupt-drill-dimensions',planner,depth,depthSuccess,[["const draft={...seed,carcassSizeMm:[seed.carcassSizeMm[0],seed.carcassSizeMm[1],depthMm],rows,bores,","const draft={...seed,carcassSizeMm:[seed.carcassSizeMm[0],seed.carcassSizeMm[1],depthMm],rows,bores:bores.map(h=>({...h,diameterMm:999,depthMm:999})),"]]],
 ['corrupt-opening-width',planner,depth,depthSuccess,[["const draft={...seed,carcassSizeMm:[seed.carcassSizeMm[0],seed.carcassSizeMm[1],depthMm],rows,bores,","const draft={...seed,openingWidthMm:1,carcassSizeMm:[seed.carcassSizeMm[0],seed.carcassSizeMm[1],depthMm],rows,bores,"]]],
 ['hinged-noop',nativeHinge,hinge,'native hinged runtime rejects unauthorized document before any native mutation',[["function runHingedProduct(g,io){","function runHingedProduct(g,io){return null;"]]],
 ['disable-position-comparisons',movento,positions,'native arranger loads installed settings, compares finish and drilling, rejects native errors',[["'compareMaterialAttendance'])o[k]=true;","'compareMaterialAttendance'])o[k]=(k==='comparePanelHoles');"]]]
];
function run(file){
 const env=mutationTestEnvironment(process.env);
 const r=spawnSync(process.execPath,['--test','--test-reporter=tap',file],{cwd:temp,encoding:'utf8',timeout:30000,env});
 if(r.error||r.signal)throw Error('Test execution failed: '+(r.error??r.signal));
 return {status:r.status,log:r.stdout+'\n'+r.stderr};
}
try{
 for(const d of mutationSandboxDirectories)cpSync(join(root,d),join(temp,d),{recursive:true});
 for(const target of new Set(mutations.map(m=>m[2]))){
   const b=run(target);if(b.status!==0)throw Error('Mutation baseline failed '+target+'\n'+b.log);
 }
 let killed=0;
 for(const [name,file,target,expected,edits] of mutations){
   const filename=join(temp,file),original=readFileSync(filename,'utf8');
   try{
     writeFileSync(filename,applyMutationEdits(original,edits,name));
     assertMutationKilled(run(target),expected,name);
     killed++;console.log('KILLED '+name);
   }finally{writeFileSync(filename,original);}
 }
 console.log('Mutation integrity: '+killed+'/'+mutations.length+' killed');
}finally{rmSync(temp,{recursive:true,force:true});}
