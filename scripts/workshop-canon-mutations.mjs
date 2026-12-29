const site='workshop-site',mesh='workshop-mesh',fronts='workshop-fronts',layout='hardware-layout';
const travel='opening path includes the highest floor, rug, sag and tolerance down to one micron';
const plane='room and transport use the signed installed door plane';
const strike='adhesive strike has a signed closed contact patch independent of the kit point';
const holes='both 173L6100 pilots and the clipped 956A1002 depth use their own carrier fronts';
const air='signed installed air and native seating are independent of the strike mount point';
const sheets='both albums dimension installed fronts and label a different model seat';
const defaults='shop defaults distinguish total niche deduction, contour, free seam and mechanical travel';
const levels='workshop hinge levels avoid shelf faces and account for the entire cross assembly';
const drawers='internal drawer needs setback or a clear raised zone with verified hinge pitch';
const clip='only the seated CLIP cup can meet the side in the 0.1 mm front flange';
const prism='955.1008 requires two oriented caps, a closed rim and a pose on the signed outer plane';
const craft='craft-engineering',summary='mounted strikes retain the contact centre and signed model side on each leaf';
const runtime='measured-draft-runtime';
export const workshopCanonMutations=[
  ['deduction',site,'room-envelope','niche deduction is a total across two explicit sides','total===left+right','true'],
  ['double-floor',site,'room-envelope','rough survey deducts the finished floor once and still requires a final survey','rise===undefined || rise===0','true'],
  ['sweep',site,'room-envelope',travel,'availableMm<8','availableMm<=8'],
  ['sag',site,'room-envelope',travel,'-high-path.rugMm-path.sagMm','-high-path.rugMm'],
  ['working',site,'room-envelope',plane,'um(workingGapMm)-um(modelGapMm)','0'],
  ['shipping',site,'delivery-erection',plane,'installedPanelBounds({spec,frontFacing},p,recipe.frontFacing)','{minMm:p.worldMinMm,maxMm:p.worldMaxMm}'],
  ['issue',site,'order-revision','fresh bytes leave open decisions and signatures unresolved','if (current.openQuestions.length) reasons.push','if (false) reasons.push'],
  ['conflict',site,'order-reconcile','reconciliation names dependent outputs without certifying file freshness','if (summary.conflict) reasons.push','if (false) reasons.push'],
  ['penetration',mesh,'measured-fittings',strike,"d<=1+roundoff,'955.1008 penetrates door","true,'955.1008 penetrates door"],
  ['margin',mesh,'measured-fittings',strike,'lowerMarginMm>=0','lowerMarginMm>=-9'],
  ['member',mesh,'measured-fittings',strike,'m.firstTriangle===next','true'],
  ['article',mesh,'measured-fittings',strike,'if (f.modelGapMm===0 || f.diagnosticStud)','if (f.diagnosticStud)'],
  ['normal',mesh,'measured-fittings',strike,"area>0,'wrong 955.1008","true,'wrong 955.1008"],
  ['pilots',mesh,'measured-fittings',holes,'!pinned || !holes.every','false || !holes.every'],
  ['depth',mesh,'measured-fittings',holes,'near(b.t,76-gap)','true'],
  ['side',mesh,'measured-fittings',holes,'const hits=collisions(stock);','const hits=[];'],
  ['clip-arm',mesh,'measured-fittings',clip,'i<seat.firstTriangle+seat.triangleCount','i<seat.firstTriangle+seat.triangleCount || leaves.some(m=>m.firstTriangle===i)'],
  ['clip-plate',mesh,'measured-fittings',clip,'i<seat.firstTriangle+seat.triangleCount','i<seat.firstTriangle+seat.triangleCount || i>=item.members.at(-1).firstTriangle'],
  ['clip-flange',mesh,'measured-fittings',clip,'depth(p)>=-0.1-1e-8','depth(p)>=-f.workingGapMm'],
  ['clip-radius',mesh,'measured-fittings',clip,'inCup(p) && depth(p)>=','depth(p)>='],
  ['clip-face',mesh,'measured-fittings',clip,'sign*(p[2]-frontZ)','sign*(p[2]-cup.at[2])'],
  ['clip-noise',mesh,'measured-fittings',clip,'Math.min(toleranceMm,1e-8)','toleranceMm'],
  ['clip-installed',mesh,'measured-fittings',clip,'sign*f.workingGapMm','0'],
  ['clip-foreign',mesh,'measured-fittings',clip,'if (id===f.panelIds[1]) continue;', 'if (id!==side.identity) continue;'],
  ['strike-detached',mesh,'measured-fittings',prism,
    'Math.abs(minSignedMm-(air?-1:0))<=roundoff && Math.abs(maxSignedMm-(air?0:1))<=roundoff','true'],
  ['strike-pose',mesh,'measured-fittings',prism,'Math.abs(depth(origin)-maxSignedMm)<=roundoff','true'],
  ['strike-overhang',mesh,'measured-fittings',prism,'maxX<=door.worldMaxMm[0] && maxY<=door.worldMaxMm[1]','true'],
  ['strike-axis',mesh,'measured-fittings',prism,'axisOnPlate && Math.abs','Math.abs'],
  ['strike-projection',mesh,'measured-fittings',prism,'v+distance*axis.axis[k]','v'],
  ['strike-carrier',mesh,'measured-fittings',prism,'>=thicknessMm-roundoff','>=0'],
  ['strike-model-side',mesh,'measured-fittings',prism,"air?'air-side':'door-side-catalog-convention'","'air-side'"],
  ['craft-strike-side',craft,craft,summary,'near(maxSignedMm,air?0:1)','near(maxSignedMm,0)'],
  ['craft-strike-margin',craft,craft,summary,'mm(plate.lowerMarginMm)===lowerMarginMm','true'],
  ['craft-strike-overhang',craft,craft,summary,'plate.overhangMm===0','true'],
  ['craft-strike-duplicate',craft,craft,summary,'sites.length<=1','true'],
  ['mesh-range',runtime,runtime,'composite FLIPPER (edgeOpen + auto drillMode) and faceEdge TIP-ON ejector survive ArrangeObjects and both reloads',
    'triangleCount:vertices.length/3-firstTriangle','triangleCount:vertices.length/3'],
  ['mesh-failure',runtime,runtime,'zero seat calibration preserves current partial mesh evidence and stops before drilling on a lost member',
    'if (partial) partial.reading=', 'if (false) partial.reading='],
  ['zero-air',fronts,'measured-panel-semantics',air,'workingGapMm<2','workingGapMm<0'],
  ['strike-center',fronts,'craft-engineering',air,'centerMm:rotateVector(plate.centerMm,turn)','centerMm:f.position'],
  ['undeclared',mesh,'measured-fittings',strike,"!strike || fittingArticles(f).includes('955.1008')","true"],
  ['unknown-air','craft-engineering','craft-engineering','pinned mounting geometry wins over declarations and calibrated symbols',
    "articles(f).includes('955.1008S')","false"],
  ['strike-unknown',fronts,'craft-engineering',air,'overhangMm:null,margins:null','overhangMm:0,margins:[]'],
  ['travel',fronts,'craft-engineering',air,'door.serviceShiftMm??0','0'],
  ['raw-shift','craft-engineering','craft-engineering','pinned mounting geometry wins over declarations and calibrated symbols',
    'pairSpec.workingGapMm-pairSpec.modelGapMm:0','pairSpec.workingGapMm-pairSpec.modelGapMm:panel.serviceShiftMm'],
  ['datum',fronts,'measured-draft-plan',air,'sameRecordValue(frontDatums(recipe),recipe.frontDatums??[])','true'],
  ['print',fronts,'measured-drawings-model',sheets,'fmtMm(r.installedDepthMm)','fmtMm(r.modelFaceMm)'],
  ['profile',fronts,'craft-defaults',defaults,'italian?4:3','3'],
  ['perimeter',fronts,'craft-defaults',defaults,'canon?2:1','1'],
  ['niche',fronts,'craft-defaults',defaults,'total===undefined?3:total/2','total===undefined?3:total'],
  ['envelope',layout,layout,levels,'straight?17.5:28.5','17.5'],
  ['avoid',layout,'measured-hardware-bindings',levels,'p.worldMinMm[1]+dy-clearance','p.worldMinMm[1]+dy-20'],
  ['drawer',layout,layout,drawers,'setbackMm<requiredMm','setbackMm<=requiredMm'],
  ['pitch',layout,layout,drawers,'mm(v-levels[i-1])>=500','mm(v-levels[i-1])>=400'],
  ['raised',layout,layout,drawers,'h.position[1]+half<=low','h.position[1]<=high']
].map(([id,test,file,title,from,to])=>['canon-'+id,file===runtime?'bridge/'+file+'.js':'scripts/'+file+'.mjs',
  'tests/'+test+'.test.mjs',title,[[from,to]]]);

// Simulate accepting an open shell despite unchanged counts, and treating
// the catalog side as arbitrary stock up to 1.5 mm thick.
workshopCanonMutations.push(
  ['canon-strike-rim','scripts/measured-fittings.mjs','tests/workshop-mesh.test.mjs',prism,[
    ['!(used&bit)','true'],['[...edges.values()].every(bits=>bits===3)','true']]],
  ['canon-strike-penetration-1.5','scripts/measured-fittings.mjs','tests/workshop-mesh.test.mjs',prism,[
    ['d<=1+roundoff','d<=1.5+roundoff'],
    ['Math.abs(maxSignedMm-(air?0:1))<=roundoff','true'],['Math.abs(thicknessMm-1)<=roundoff','thicknessMm<=1.5']]]);
