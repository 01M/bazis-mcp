const hinge='workshop hinges use the named screw line, actual overlay and shelf clearance';
const frame='property: cup setback, count and plate drilling follow signed axes and finished edges';
const push='buffer and magnetic pushers separate flange, bore, spring and plate air';
const shelf='FLIPPER spare drills share one four-support shelf and preserve distinct pin heights';
const rows='property: extra shelf rows follow both partition faces without multiplying procurement';
const kon='through screws require concealed sides and paired dowels, concealed joints keep their cam contract';
const hand='property: through machining follows the actual receiving hand and explicit exposure';
const native='uncalibrated manual articles cannot acquire native status through a local digest';
export const hardwareLayoutMutations=[
  ['article-md',hinge,'half || mdMm!==0 ||','half ||'],
  ['overlay',hinge,'faMm!==11+tbMm-mdMm','false'],
  ['spacing',hinge,'v<60 ||',''],
  ['cup',hinge,'17.5+tbMm','17.5-tbMm'],
  ['cup-depth',hinge,'face(0,0,35,13)','face(0,0,35,12)'],
  ['pilot',hinge,'face(9.5,-22.5','face(8.5,-22.5'],
  ['cruciform',hinge,'plate(-16,37)','plate(-15,37)'],
  ['straight',hinge,'plate(0,52)','plate(0,51)'],
  ['shelf-hit',hinge,'minX>=31','minX>=0'],
  ['reserve-hit',hinge,'row?row.levelsMm.map(v=>v-row.yMm):[0]','[0]'],
  ['plate-hit',hinge,"'dowel','reserve','shelfSupport'","'dowel','shelfSupport'"],
  ['approval',hinge,'catalogCalibrationRequired:true','catalogCalibrationRequired:false'],
  ['count',frame,'length:hingeCount','length:2'],
  ['cup-hand',frame,'edge+s*(17.5+tbMm)','edge+17.5+tbMm'],
  ['direction',frame,'[0,0,front],d,t','[0,0,1],d,t'],
  ['buffer',push,"type==='buffer' && unsprung","false"],
  ['magnet',push,"type?.startsWith('magnet-') && !unsprung","false"],
  ['diameter',push,'-front],10,e.depthMm','-front],12,e.depthMm'],
  ['flange',push,'push.flangeDiameterMm=12','push.flangeDiameterMm=10'],
  ['flange-edge',push,'v-6<body.worldMinMm[i]','v-5<body.worldMinMm[i]'],
  ['depth',push,'[50,70].includes(e.depthMm)','true','craft-engineering'],
  ['spring-code',native,"['71T3550','sprung'], ","",'measured-fittings'],
  ['tl-code',native,"['70T3550.TL','unsprung'], ","",'measured-fittings'],
  ['native-label',native,'175H3100|257450|','', 'measured-fittings'],
  ['actual-members',native,'observed.members.map(m=>m?.name)','[]','measured-fittings'],
  ['native-through',native,"f.kind==='connector' && f.bores.some(b=>b.d===8","false && f.bores.some(b=>b.d===8",'measured-fittings'],
  ['pin',shelf,'smooth?6:7','7'],
  ['fixing',shelf,'smooth?6:7','6'],
  ['housing',shelf,'[0,1,0],15,12','[0,1,0],15,11'],
  ['smooth-only',shelf,'check(smooth && [below,above]','check([below,above]'],
  ['pitch',shelf,'[30,32].includes(pitchMm)','true'],
  ['edge',shelf,'minEdgeMm??0','0'],
  ['occupation',shelf,'if (shift.every','if (false && shift.every'],
  ['spare',shelf,"put(site(id+'/reserve/'","if (false) put(site(id+'/reserve/'"],
  ['extra-studs',shelf,"f.kind==='shelfSupport'","['reserve','shelfSupport'].includes(f.kind)",'drawing-workshop'],
  ['independent-count',shelf,"planned('shelfSupport','Полкодержатель','2574 20',4)","planned('shelfSupport','Полкодержатель','2574 20',5)",'drawing-inventory'],
  ['divider',rows,'[-s,0,0],5,9','[-1,0,0],5,9'],
  ['range',rows,'above+below+1','above+below'],
  ['pair',kon,'dowelOffsetsMm.length===offsetsMm.length','true'],
  ['dowel',kon,'face(8,10),end(8,22)','face(8,10),end(8,20)'],
  ['visible',kon,"!['wall','niche','adjacent'].includes(cover)",'false'],
  ['reveal',kon,'depth+b.d/2','depth'],
  ['open-cam',kon,'if (!b) pocket.edgeOpen=true','if (false) pocket.edgeOpen=true'],
  ['cam-depth',kon,'T<span(edge,1)','T<=span(edge,1)'],
  ['hand',hand,'[frame.receiverOppositeCoord,y,z]','[x,y,z]'],
  ['through',hand,'end(5,53-width)','end(5,37)'],
  ['duplicate',hand,'!exposure.has(row.identity)','true']
].map(([id,name,before,after,source='hardware-layout'])=>['layout-'+id,'scripts/'+source+'.mjs',
  'tests/hardware-layout.test.mjs',name,[[before,after]]]);
