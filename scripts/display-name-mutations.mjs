const labels='Russian labels and exact overrides leave the semantic recipe intact';
const invalid='display overrides reject unknown owners and broken native strings before use';
const runtime='display names preserve measured keys and designations through numbering and both reloads';
const readback='equal display names cannot replace native identity, designation or geometry';
const xml='display XML rejects a namesake swap even when geometry grouping ignores labels';
const grouped='one display XML representative can cover only matching members at the same native position';
const cards='A3 keeps module captions and all designations on shared profiles with repeated labels';
const runtimeFile='bridge/measured-draft-runtime.js';
const plan='scripts/measured-draft-plan.mjs';
const verify='scripts/measured-xml-verify.mjs';
const drawing='scripts/measured-drawings-model.mjs';

export const displayNameMutations=[
  ['implicit',plan,labels,"const russian = options.displayNames === 'ru';",'const russian = true;'],
  ['fixed-shelf',plan,labels,"if (shelfRole === 'removable') name","if (role === 'shelf') name"],
  ['unused-map',plan,invalid,'!panelNames.size && !assemblyNames.size','true'],
  ['map-value',plan,invalid,'for (const name of names.values()) checkDisplayName(name);',''],
  ['native-key',runtimeFile,runtime,'[[IDENTITY_KEY, p.identity]]','[[IDENTITY_KEY, p.displayName ?? p.identity]]'],
  ['native-designation',runtimeFile,runtime,'panel.Designation = p.designation;','panel.Designation = p.displayName ?? p.designation;'],
  ['native-name',runtimeFile,runtime,'panel.Name = p.displayName ?? p.name;','panel.Name = p.name;'],
  ['native-module',runtimeFile,runtime,'asm.displayName ?? asm.blockName','asm.blockName'],
  ['lookup-by-name',plan,readback,'panelByIdentity.get(exp.identity)','actualPanels.find(p => p.name === exp.displayName)'],
  ['skip-name',plan,readback,'if (act.name !== panelName)','if (false)'],
  ['skip-designation',plan,readback,'if (act.designation !== exp.designation)','if (false)'],
  ['skip-module',plan,readback,'if (actualAsm.blockName !== blockName)','if (false)'],
  ['xml-caption',verify,xml,'name: p.displayName ?? p.name','name: p.name'],
  ['xml-namesake',verify,xml,'group.row.identity === exp.identity','true'],
  ['xml-owner',verify,xml,'owner && owner !== owners.get(row.identity)','false'],
  ['xml-designation',verify,xml,'group.row.designation === exp.designation','true'],
  ['xml-unbound-group',verify,grouped,'representative ? 0 : 1','representative || group.row.quantity > 1 ? 0 : 1'],
  ['xml-identity-per-slot',verify,grouped,'representative ? 0 : 1','representative ? 0 : group.end'],
  ['receipt-namesake','scripts/measured-receipt-positions.mjs',xml,' || p.designation !== panel.designation',''],
  ['card-label',drawing,cards,'if (panel.displayName !== undefined) return panel.displayName;',''],
  ['card-module',drawing,cards,"if (asm.displayName !== undefined) return mark+' · '+asm.displayName;",''],
  ['plan-edit','scripts/order-reconcile.mjs','manual and planned display labels reconcile on each semantic key',
    'name:p.displayName??p.name','name:p.name','tests/order-reconcile.test.mjs']
].map(([id,file,title,from,to,test=title===runtime?'tests/measured-draft-runtime.test.mjs':'tests/display-name.test.mjs'])=>
  ['display-'+id,file,test,title,[[from,to]]]);
