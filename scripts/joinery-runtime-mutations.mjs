const stock='standalone specimen requires authorization, stock readback and active material restoration';
const raw='reference records both choices before article and datum checks and never mounts a cancelled choice';
const types='reference checks exposed screw and pin constants after recording both selections';
const replay='pinned replay never opens a chooser and rechecks the same files through the last mount';
const native='both hands retain full native trees, meshes, links and associated bores across a fresh read';
const pair='property: faceButt mounts the end first and records the side first on both hands and depths';
const pilot='property: every measured pilot depth and secondary sink survive incorrect clipping';
const faults='joinery stops on an unverified pair, extra mount, foreign drilling or corrupt tree and retains diagnostics';
export const joineryRuntimeMutations=[
  ['authorization',stock,'guard.verify(stage)===true','true'],
  ['active-host',stock,"!globalThis[Symbol.for('bazis-mcp.resident-host')]","true"],
  ['bridge',stock,"!globalThis[Symbol.for('bazis-mcp.bridge')]","true"],
  ['unexpected-document',stock,'actual.toLowerCase()===expected.toLowerCase()','true'],
  ['empty',stock,'model.Count===0&&',''],
  ['material',stock,'o.MaterialName===material','true'],
  ['thickness',stock,'o.Thickness===16','true'],
  ['restore-stock',stock,'materialData.SetupActiveMaterial(...prior);',''],
  ['verify-restore',stock,'active().every((v,i)=>v===prior[i])','true'],
  ['missing-raw',raw,'guard.recordSelection(kind,data);','if(accepted&&datum===3)guard.recordSelection(kind,data);'],
  ['early-stop',raw,'return {info,data};',"check(datum===3,'datum');return {info,data};"],
  ['params',raw,"observe('FastType',()=>p.FastType)",'null'],
  ['fabricated-datum',raw,"observe('FindDatumMode',()=>info.FindDatumMode())",'3'],
  ['accept-joint',raw,'data.datum===3&&',''],
  ['wrong-article',raw,'guard.confirmArticle(kind,data)===true','true'],
  ['cancelled',raw,'accepted===true&&!errors.length','!errors.length'],
  ['screw-enum',types,'types?.screw===1','true'],
  ['pin-enum',types,'types.pin===3','true'],
  ['dialog-on-replay',replay,"!reference||observe('ChooseFurnitureInfo'","observe('ChooseFurnitureInfo'"],
  ['source-path',replay,'FileName===path&&',''],
  ['final-pin',replay,'pin();\n        check(result','check(result'],
  ['dialog-total',native,'dialogs++;',''],
  ['panel-key',native,'tag(o,p.identity);',''],
  ['fitting-key',native,'tag(result,site.id);',''],
  ['reverse-pair',pair,'panel1:butt,panel2:side','panel1:side,panel2:butt'],
  ['vertex',native,'xyz(t.Vertex3)','xyz(t.Vertex2)'],
  ['definitions',native,'rows(o.Holes.Count,j=>hole(o.Holes.Items[j]))','[]'],
  ['links',native,'api.FindConnectedFasteners(...targets)','[]'],
  ['invent-depth',pilot,'t:h.Depth','t:h.Diameter===5?35:h.Depth'],
  ['sink',pilot,'observed.countersinks.push(bore);','void 0;'],
  ['before',faults,'guard.confirmBefore(before)===true','true'],
  ['duplicate-mount',faults,'model.Count===roots.length+1&&',''],
  ['foreign-body',faults,'bore.body===uid(p)&&',''],
  ['foreign-carrier',faults,'carriers.has(bore.carrier)','true'],
  ['partial-observation',faults,"guard.recordSnapshot?.('partial',observed);",''],
  ['missing-triangle',faults,'row.vertices.length===3*count','true']
].map(([id,test,from,to])=>['joinery-native-'+id,'bridge/joinery-probe-runtime.js',
  'tests/joinery-runtime.test.mjs',test,[[from,to]]]);
