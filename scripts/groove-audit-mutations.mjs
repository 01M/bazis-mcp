const source='tests/groove-audit.test.mjs', planner='scripts/measured-draft-plan.mjs';
const geometry='scripts/panel-finish-geometry.mjs';
const local='rear cutter admission binds each local datum independently of mark and world volume';
const xml='strict rear XML separates displaced cuts and preserves legacy marks';
const lid='blind cavities reject spanning triangles and lids with every vertex on the rim';
const coverage='both stock faces exclude only declared pockets and the actual drilled section';
export const grooveAuditMutations=[
  ['axis',local,'g.axis===axis && g.highFace===high','g.highFace===high'],
  ['face',local,'g.axis===axis && g.highFace===high','g.axis===axis'],
  ['start',local,'same(g.startMm,start)','true'],
  ['end',local,'same(g.endMm,end)','true'],
  ['center',local,'near(g.centerMm,(a+b)/2,signed?1e-7:0.0005001)','true'],
  ['world',local,'equalVec(g.worldMinMm,world(min),1e-7)','true'],
  ['xml-check',xml,"recipe.rearGrooveIdentity!==undefined || recipe.kitchenMotion ||\n      recipe.assemblies.some(a=>a.spec?.back?.mode==='grooved' ||",
    'recipe.kitchenMotion || recipe.assemblies.some(a=>','scripts/measured-xml-verify.mjs'],
  ['xml-identity',xml,'g.sign===(signed?rearGrooveSign(mark,g.axis,g.centerMm,g.startMm,g.endMm,g.highFace):mark)','true'],
  ['xml-center',xml,"[mark, 'R'+axis, center, start, end, high?'H':'L']","[mark, 'R'+axis, start, end, high?'H':'L']",geometry],
  ['lid-entry',lid,'openZ+direction*toleranceMm','openZ-direction*toleranceMm',geometry],
  ['lid-clipping',lid,'if (intersectsCavity(tri,planes))','if (tri.some(pt=>planes.every(([k,b,s])=>(pt[k]-b)*s>=0)))',geometry],
  ['face-readback',coverage,'verifyRectangularFaces(mesh,exp,expectedAsm.blockOriginMm,panelBores.get(exp.identity)??[]);',''],
  ['face-both',coverage,'for (const high of [false,true])','for (const high of [false])',geometry],
  ['face-gaps',coverage,'gaps.some(d=>d>eps)','false',geometry],
  ['face-overlap',coverage,'gaps.some(d=>d < -eps)','false',geometry],
  ['face-depth',coverage,'depth>bore.t+eps','false',geometry],
  ['face-radius',coverage,'Math.hypot(x-at[0],y-at[1])<=radius+eps','true',geometry],
  ['native-center','plinth, grooved back (AddCut freeForm 4-segment) and parallelFaces inter-module joinery survive ArrangeObjects and both reloads',
    'c.Trajectory.AddLine(g.centerMm, s0, g.centerMm, s1);','c.Trajectory.AddLine(g.centerMm+5, s0, g.centerMm+5, s1);',
    'bridge/measured-draft-runtime.js','tests/measured-draft-runtime.test.mjs']
].map(([id,title,from,to,file=planner,target=source])=>['rear-'+id,file,target,title,[[from,to]]]);
