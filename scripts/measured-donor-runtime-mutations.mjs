const mount='one pinned donor import clones both hands inside the block and rechecks every contact through both reloads';
const source='donor pins and native definitions fail before cloning and import errors clean staging';
const copy='cloning verifies owner and identity and rejects residual donor roots and inconsistent links';
const settle='donor through depths settle only during numbering';
const refuse='numbering rejects unrelated fitting and bore changes with bounded diagnostics';
const project='donor numbering projection binds the connector and its one through bore';
const reload='donor reload records stable and oscillating definitions with exact bores';
const strict='donor reload rejects early changes and unequal load or check snapshots';
const preserve='reload projection preserves positions, blind holes, unrelated geometry and every bore';
export const measuredDonorRuntimeMutations=[
  ['reload-disabled',reload,'measuredDraftPlan.donorReloadTransition(grant.recipe, expected, snapshot)','null'],
  ['reload-stage',strict,'reload && hasConnector && !phaseMismatch','hasConnector && !phaseMismatch'],
  ['reload-load',strict,'peer.json !== actualJson',"step !== 'load' && peer.json !== actualJson"],
  ['reload-check',strict,'peer.json !== actualJson',"step !== 'check' && peer.json !== actualJson"],
  ['reload-digest',reload,'beforeSha256:sha256(expectedSnapshotJson)','beforeSha256:sha256(actualJson)'],
  ['reload-receipt',reload,'{donorReloadTransitions} : {}','{} : {}'],
  ['reload-empty',mount,'donorReloadTransitions.length ?','true ?'],
  ['reload-inspection',reload,'inspection: publishedSnapshot','inspection: JSON.parse(candidatePhases.load.json)'],
  ['numbering-disabled',settle,'measuredDraftPlan.donorNumberingTransition(grant.recipe,preSnapshot,numberedSnapshot)','null'],
  ['numbering-bypass',refuse,"check(donorNumberingTransition, 'Numbering changed fittings.');",''],
  ['numbering-mismatch',refuse,'if (before !== after) snapshotMismatch =','if (false) snapshotMismatch ='],
  ['numbering-uids',refuse,'before:preIdentities,after:uidIdentities','before:[],after:uidIdentities'],
  ['numbering-receipt',settle,'{ donorNumberingTransition, donorNumberingBeforeSha256 }','{}'],
  ['group',mount,'mountDonors(sites);','sites.forEach(f=>mountDonors([f]));'],
  ['extension',source,'/\\.b3d$/i','/\\.(?:b3d|f3d)$/i'],
  ['header',source,"bytes.subarray(0,4).toString('latin1')","bytes.subarray(0,4).toString('ascii')"],
  ['sha',source,'verifyFileMatches(file.filename,file);\n      const sources','const sources'],
  ['single-link',source,'st.nlink === 1 && st.size > 4','st.size > 4'],
  ['identity',source,'!sources.has(id)','true'],
  ['before-clone',source,'for (const f of sites) checkDonor(sources.get(f.donor.identity),f);',''],
  ['rigid',source,'o && rigid(o) && o.Name===f.donor.nativeName','o && !o.List && o.Name===f.donor.nativeName'],
  ['list',source,'o && rigid(o) && o.Name===f.donor.nativeName','o && objectTypeChecker.ObjectIsFastener(o) && o.Name===f.donor.nativeName'],
  ['name',source,'o.Name===f.donor.nativeName','true'],
  ['datum',source,'o.DatumMode===3','true'],
  ['mesh',source,'o.TriCount()===0','true'],
  ['surfaces',source,'o.TriLists[k].Count===0','true'],
  ['count',source,'o.Holes?.Count===2','true'],
  ['through',source,'a.drillMode===(screw?1:2)','true'],
  ['diameter',source,'near(a.d,8)','true'],
  ['first-entry',source,'equalVec(a.at,[screw?0:16,0,0])','true'],
  ['end-depth',source,'near(a.t,screw?16:20)','true'],
  ['first-direction',source,'equalVec(a.axis,[1,0,0])','true'],
  ['second-entry',source,'equalVec(b.at,[16,0,0])','true'],
  ['second-direction',source,'equalVec(b.axis,[screw?1:-1,0,0])','true'],
  ['second-diameter',source,'near(b.d,screw?5:8)','true'],
  ['pilot',source,'near(b.t,screw?35:10)','true'],
  ['blind',source,'b.drillMode===2','true'],
  ['expiry',source,"Date.now()<grant.expiresAt,'Draft authorization expired before donor clone.'","true,'Draft authorization expired before donor clone.'"],
  ['target',mount,'CloneObject(sources.get(f.donor.identity),block)','CloneObject(sources.get(f.donor.identity),currentFileData.model)'],
  ['pose',mount,'[x[2],0,-x[0]]','[0,0,-1]'],
  ['origin',mount,'v-16*x[i]-origin[i]','v-16*x[i]'],
  ['seam',mount,'v-16*x[i]-origin[i]','v-origin[i]'],
  ['clone',copy,'checkDonor(copy,f);',''],
  ['tag',copy,'identityOf(copy)===f.id','true'],
  ['cleanup',mount,'objects3d.DeleteObject(findStaging());',''],
  ['unexpected-root',copy,'after.length===prior.size && after.every(o=>prior.delete(String(o.UID)))','true'],
  ['final-pin',copy,'verifyFileMatches(file.filename,file);\n  }\n\n  function mountMode','}\n\n  function mountMode'],
  ['link-count',copy,'linked?.length===expected.size','true'],
  ['link-uid',copy,'expected.delete(id)','expected.has(id)'],
  ['pair-order',mount,'FindConnectedFasteners(...targets)','FindConnectedFasteners(...targets.reverse())'],
  ['number',mount,'articlePosition:o.ArtPos','articlePosition:undefined'],
  ['raw',mount,'rawDefinitions:rawById.get(id)} : {}),\n      ...(site.kind','rawDefinitions:[]} : {}),\n      ...(site.kind']
].map(([id,test,from,to])=>['measured-donor-runtime-'+id,'bridge/measured-draft-runtime.js',
  'tests/measured-draft-runtime.test.mjs',test,[[from,to]]]);

export const measuredDonorNumberingMutations=[
  ['donor','site.donor && site.kind', 'site.kind'],
  ['connector',"site.kind==='connector' && site.assembly",'site.assembly'],
  ['rigid',"site.assembly==='rigid'","true"],
  ['mode','[hole,definition,target,raw,nextRaw].every(h=>h?.drillMode===1)','true'],
  ['raw-before','raw.t!==beforeT || nextRaw.t!==afterT','nextRaw.t!==afterT'],
  ['raw-after','nextRaw.t!==afterT','false',['definition.t=raw.t=afterT;','definition.t=afterT; raw.t=nextRaw.t;']],
  ['depth','Math.abs(deltaMm)>1e-9','Math.abs(deltaMm)>1e-5'],
  ['bore-depth','Math.abs(afterBoreT-beforeBoreT)>1e-9','Math.abs(afterBoreT-beforeBoreT)>1e-5'],
  ['bore-match','Math.abs(afterT-afterBoreT)>1e-12','Math.abs(afterT-afterBoreT)>1e-9'],
  ['panel','b.panelId===hole.panelId && b.drillMode===1','b.drillMode===1'],
  ['bore-mode','b.panelId===hole.panelId && b.drillMode===1','b.panelId===hole.panelId'],
  ['projection','changes.length && JSON.stringify(projected)===JSON.stringify(after)','changes.length']
].map(([id,from,to,...extra])=>['measured-donor-numbering-'+id,'scripts/measured-draft-plan.mjs',
  'tests/measured-draft-runtime.test.mjs',project,[[from,to],...extra]]);

export const measuredDonorReloadMutations=[
  ['positions','donorDepthProjection(recipe,before,after,false)',
    'donorDepthProjection(recipe,unnumberedSnapshot(before),unnumberedSnapshot(after),false)'],
  ['bores','changes.push(change);','projected.bores=after.bores; changes.push(change);'],
  ['match','Math.abs(afterT-afterBoreT)>1e-9','Math.abs(afterT-afterBoreT)>1e-5'],
  ['bound','Math.abs(deltaMm)>1e-9','numbering && Math.abs(deltaMm)>1e-9'],
  ['raw','raw.t!==beforeT || nextRaw.t!==afterT','numbering && raw.t!==beforeT || nextRaw.t!==afterT'],
  ['rigid',"site.assembly==='rigid'","(!numbering || site.assembly==='rigid')"]
].map(([id,from,to])=>['measured-donor-reload-'+id,'scripts/measured-draft-plan.mjs',
  'tests/measured-draft-runtime.test.mjs',preserve,[[from,to]]]);
