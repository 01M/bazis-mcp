const geometry='scripts/panel-finish-geometry.mjs', draft='scripts/measured-draft-plan.mjs';
const xml='scripts/measured-xml-verify.mjs', diff='scripts/measured-diff.mjs';
const permutation='X1 operation permutation preserves independent readback and semantic machining differences';
const coordinates='X2 signed XML requires each row once and rejects a displaced or incomplete operation';
const zero='X3 only a paired FreeForm zero with a valid mesh can replace missing XML dimensions';
const web='the local web depends on both projected intervals and the stricter profile minimum';
const topology='complete interval topology rejects duplicate floors, missing walls, sealed ends and hidden cuts';
const runtime='multiple LED AddCut profiles and a cable entry survive both synthetic reloads';
const native='bridge/measured-draft-runtime.js', synthetic='tests/measured-draft-runtime.test.mjs';
export const grooveTopologyMutations=[
  ['diff-index',permutation,'(g.opId??i)','i',diff],
  ['diff-driver',permutation,"'ledChannels','ledDrivers','wardrobeRails'","'ledChannels','wardrobeRails'",diff],
  ['duplicate-operation',permutation,'ids.has(g.opId) ||',''],
  ['ordered-readback',permutation,'ac?.sign===eg.sign &&','ac===unmatched[0] && ac?.sign===eg.sign &&',draft],
  ['readback-name',permutation,'ac.name===eg.name &&','',draft],
  ['readback-mark',permutation,'ac?.sign===eg.sign &&','',draft],
  ['readback-type',permutation,'ac.freeForm===true :','true :',draft],
  ['readback-contour',permutation,'ac.contourSegments===4 &&','',draft],
  ['coordinate-width',coordinates,'near(w,widthMm) && near(d,depthMm)','near(d,depthMm)',xml],
  ['coordinate-length',coordinates,'near(num(act.lengthMm),expLen) &&','',xml],
  ['coordinate-type',coordinates,"String(act.type).trim() === '0' &&","",xml],
  ['coordinate-face',coordinates,"role,axis,highFace?'H':'L',centerMm","role,axis,'H',centerMm",xml],
  ['coordinate-sign',coordinates,'act.sign===mark &&','',xml],
  ['xml-pair',zero,'w===0 && d===0 && meshVerified','meshVerified',xml],
  ['xml-mesh',zero,'w===0 && d===0 && meshVerified','w===0 && d===0',xml],
  ['xml-receipt',zero,'verifyMeasuredDraftReadback(recipe,options.receipt.inspection).ok','true',xml],
  ['local-minimum',web,'Math.max(4,minWebMm)','minWebMm'],
  ['shop-minimum',web,'Math.max(4,minWebMm)','4'],
  ['projection',web,'if (!box.every(([a,b],k)=>','if (!box.some(([a,b],k)=>'],
  ['web-rounding',web,'t-g.depthMm-other.depthMm<web-eps','t-g.depthMm-other.depthMm<web-0.0011'],
  ['same-face',web,' || g.highFace===other.highFace',''],
  ...['floor','long wall','end wall'].map(kind=>[kind.replace(' ','-'),topology,
    'for (const {vs,lo,hi,label} of faces) verifyPatch',
    'for (const {vs,lo,hi,label} of faces) if (!label.includes("'+kind+'")) verifyPatch']),
  ['mouth',topology,'of mouths) {','of []) {'],
  ['interior',topology,"throw Error('Undeclared internal machining surface');",'continue;'],
  ['both-faces',topology,'verifyRectangularFaces(vertices,stock,blockOriginMm,bores);',''],
  ['readback-minimum',topology,'verifyGrooveLayout(grooves,size,minWebMm);','verifyGrooveLayout(grooves,size);'],
  ['native-freeform',runtime,'cut.CutType===panelOperations.cutType.freeForm','false',native,synthetic],
  ['native-order',runtime,'cutDetails.sort((a,b)=>a.sign<b.sign?-1:a.sign>b.sign?1:0);','',native,synthetic]
].map(([id,title,from,to,file=geometry,test='tests/groove-topology.test.mjs'])=>
  ['multi-groove-'+id,file,test,title,[[from,to]]]);
