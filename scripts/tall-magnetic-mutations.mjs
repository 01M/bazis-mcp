const tall='tall CLIP bindings preserve overlay, spacing and the rear datum across hands and signed fronts';
const limits='four hinge spacing survives manual edits and both plate pilots stay on the side';
const magnet='magnetic definition clips at the explicit three millimetre rear gap on either front';
export const tallMagneticMutations=[
  ['legacy-height',tall,'h <= 2100','h <= 1201'],
  ['threshold',tall,'h <= 1500','h < 1500'],
  ['three-only',tall,'h <= 1500 ? 3 : 4','3'],
  ['inner-spacing',tall,'(h-2*offset)/3','h/3'],
  ['upper-center',tall,'levels[1][1]-step','levels[0][1]+step'],
  ['rear-gap',tall,'const expectedGap = b.modelGapMm ?? b.gapMm ?? 2','const expectedGap = 2'],
  ['spring-datum',tall,'near(gap,3) && unsprung','near(gap,3)','measured-fittings'],
  ['rear-pair',tall,'composite && pinned','composite','measured-fittings'],
  ['cup',tall,'equal(11+tb,fa)','true'],
  ['carrier',limits,'[16,18].includes(size(side,0)) && fa','true && fa'],
  ['overlap-min',limits,'fa >= 14','fa >= 13'],
  ['overlap-max',limits,'fa <= 16','fa <= 17'],
  ['step',limits,'80*(count-1)','80*2'],
  ['manual-step',limits,'mm(y-ordered[i-1])>=80','true'],
  ['plate-low',limits,'y-16 >= side.worldMinMm[1]','true'],
  ['plate-high',limits,'y+16 <= side.worldMaxMm[1]','true'],
  ['gap-range',magnet,'[2,3].includes(b.gapMm)','true'],
  ['gap-constant',magnet,'const gap = b.modelGapMm ?? b.gapMm ?? 2','const gap = 2'],
  ['standoff',magnet,'definitionStandoffMm:gap','definitionStandoffMm:2'],
  ['depth',magnet,'depth = 76-gap','depth = 74'],
  ['blind',magnet,'size(body,2)>depth','size(body,2)>=depth']
].map(([id,title,from,to,file='measured-hardware-bindings'])=>[
  'tall-magnetic-'+id,'scripts/'+file+'.mjs','tests/'+(title===tall?'hardware-layout':
    title===limits?'measured-hardware-bindings':'measured-magnetic-bindings')+'.test.mjs',title,[[from,to]]
]);
