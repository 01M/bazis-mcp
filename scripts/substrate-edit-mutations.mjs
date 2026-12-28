const edits='scripts/measured-edit-operations.mjs', diff='scripts/measured-diff.mjs';
const stack='removing a stack clears its supports only when the stack exists';
const levels='rail and plinth edits keep automatic sections free and preserve explicit lower datums';
const stock='edge deductions must leave positive stock on both blank axes at compile and admission';
const drills='closed hinge cups and seam bores must fit the clipped substrate in every orientation';
const fittings='scripts/measured-fittings.mjs';

export const substrateEditMutations=[
  ...['inside(p,adapter.facadeYmm)','inside(wall,adapter.wallYmm)','adapter.article.trim().length>0'].map((from,i)=>
    ['gola-adapter-'+i,'scripts/kitchen-gola.mjs','tests/kitchen-gola.test.mjs',
      'Gola adapter anchors use the real facade and wall planes and survive the construction diff',[[from,'true']]]),
  ...[
    ['stack-erase-ordinary',stack,'&& !c.applianceStack) return;', '&& false) return;'],
    ['stack-keep-supports',stack,'c.applianceStack.bays.length-1:0','c.applianceStack.bays.length-1:c.shelfCount'],
    ['stack-skip-diff',stack,"'dishwasher','applianceStack'","'dishwasher'",diff],
    ['top-skip-diff',levels,"'top','gola'","'gola'",diff],
    ['top-forget',levels,"setTop:'top'","setTop:'gola'"],
    ['top-skip-heights',levels,"if (field==='top') return rebalanceHeights(c,level.height);","if (field==='top') return;"],
    ['top-pin-auto',levels,"if (field==='top') return rebalanceHeights(c,level.height);",
      "if (field==='top') return rebalanceHeights(c,level.height,c.sections??[c]);"],
    ['plinth-pin-auto',levels,'else delete c.plinth;\n    return rebalanceHeights(c,level.height);',
      'else delete c.plinth;\n    return rebalanceHeights(c,level.height,c.sections??[c]);']
  ].map(([id,title,from,to,file=edits])=>[id,file,'tests/measured-edit-integrity.test.mjs',title,[[from,to]]]),
  ...[
    ['blank-zero',stock,'size.every(n=>Number.isFinite(n) && n>0)','size.every(n=>Number.isFinite(n) && n>=0)','scripts/panel-finish-geometry.mjs'],
    ['blank-unchecked',stock,'computePanelCutSizeMm(p);','','scripts/measured-draft-plan.mjs'],
    ['blank-normal-only',stock,'panel.localX[panel.frontAxis??2]','panel.localZ[0]','scripts/panel-finish-geometry.mjs'],
    ['core-cup',drills,'checkBoreSubstrate(asm.panels.find(p=>p.identity===bore.panelId),bore,mate,b.diagnosticStud?1:0);','void bore;','scripts/measured-hardware-bindings.mjs'],
    ['core-seam',drills,'checkBoreSubstrate(panels.get(bore.panelId).panel,bore,mate);','void bore;','scripts/measured-joinery.mjs'],
    ['core-recheck',drills,'checkBoreSubstrate(targetPanel,b,mate,smoothStudy(f)?1:0);',''],
    ['core-wrong-hand',drills,"(edge==='right' || edge==='top') ===","(edge==='right' || edge==='top') !=="],
    ['core-front-axis',drills,'k=panel.frontAxis??2','k=2'],
    ['core-no-radius',drills,'thicknessMm+bore.d/2','thicknessMm'],
    ['core-clip-disabled',drills,'if (!clipPanel) continue;','']
  ].map(([id,title,from,to,file=fittings])=>[id,file,'tests/clipped-substrate.test.mjs',title,[[from,to]]])
];
