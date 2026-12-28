import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {craftExample} from '../fixtures/craft.mjs';
import {craftProfile,resolveCraftDefaults,validateCraftInventory} from '../scripts/craft-defaults.mjs';
import {compileMeasuredDraftRecipe,validateMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';
import {makeAssemblyTransfer} from '../fixtures/measured-transfer.mjs';
import {parseMeasuredDraftArgs} from '../scripts/measured-draft-args.mjs';
import {modules,applyModuleEdit} from '../scripts/measured-edit-operations.mjs';
import {compactMeasuredResult} from '../scripts/measured-compact.mjs';

const body=x=>x.runs[0].levels[0].cabinet;
const resolve=(input,shopProfile={})=>resolveCraftDefaults(input,{preset:'standard-rf',shopProfile});

test('CLI shelf gap inherits the shop profile unless explicitly set including zero',()=>{
  const flag='--removable-shelf-side-gap';
  const parse=(...flags)=>parseMeasuredDraftArgs(['--input','synthetic.json','--resident',...flags]).shelfGap;
  assert.equal(parse(),undefined);
  assert.equal(parse(flag,'0'),0);
  assert.equal(parse('--shelf-gap','1.25'),1.25);
  assert.throws(()=>parse(flag,'1','--shelf-gap','0'),/Duplicate option/);
  assert.throws(()=>parse(flag),/Missing value/);
  property('cli-shelf-gap',16,({int,pick})=>{
    const width=int(500,900), side=int(1,16)/8;
    const shopProfile={preset:'standard-rf',shelfPolicy:{sideGapMm:side}};
    const {craft,appliedDefaults}=resolve({runs:[{id:'bay',levels:[{id:'unit',cabinet:{}}]}]},shopProfile);
    const transfer=[makeAssemblyTransfer({id:'bay/unit',widthMm:width,clearHeights:[376,376]})];
    const plan={source:'synthetic',width,height:800,depth:360,transfer,craft,appliedDefaults};
    for (const override of [undefined,0,int(1,10)/4]) {
      const gap=override??side;
      const args=override===undefined?[]:[pick([flag,'--shelf-gap']),String(override)];
      const result=compileMeasuredDraftRecipe(plan,{removableShelfSideGapMm:parse(...args)});
      const shelf=result.recipe.assemblies[0].panels.find(p=>p.role==='shelf');
      assert.deepEqual([shelf.worldMinMm[0],shelf.worldMaxMm[0],shelf.faceSizeMm[0],shelf.appliedSideGapMm],
        [16+gap,width-16-gap,width-32-2*gap,gap]);
      const defaults=result.appliedDefaults.filter(d=>d.parameter==='removableShelfSideGapMm');
      assert.deepEqual(defaults.map(d=>[d.basis,d.value]),override===undefined?[['shop-profile',side]]:[]);
    }
  });
});

test('opt-in defaults preserve explicit edges and distinguish the survey from the opening',()=>{
  const {measured}=craftExample();
  const original=structuredClone(measured);
  assert.deepEqual(resolveCraftDefaults(measured),{input:original});
  const result=resolve(measured);
  assert.deepEqual(measured,original);
  const c=body(result.input);
  assert.deepEqual(c.niche,{widthMm:906,depthMm:303,topGapMm:3,bottomGapMm:3,leftGapMm:3,rightGapMm:3});
  assert.deepEqual(c.doors,{mode:'overlay-double',thicknessMm:22,gapMm:3,centerGapMm:3,perimeterGapMm:1,
    centerSpec:{customSpecMaxMm:3,basis:'standard-rf'}});
  assert.ok(result.appliedDefaults.every(d=>d.basis==='standard-rf' && d.subject==='bay/wall' && d.pending.length>0));
  assert.deepEqual(result.appliedDefaults.map(d=>d.parameter),
    ['niche.leftGapMm','niche.rightGapMm','perimeterGapMm','centerGapMm','centerSpec']);
  const a=body(measured);
  a.doors='overlay-double16';
  a.fillers=[{side:'left',widthMm:28}];
  assert.deepEqual(body(resolve(measured).input).niche,a.niche);
  assert.equal(body(resolve(measured).input).doors,a.doors);
  delete a.doors;
  delete a.fillers;
  delete a.niche;
  a.sections=[{id:'one',doors:{mode:'overlay-single-left',thicknessMm:18}},{id:'two'}];
  const s=resolve(measured);
  assert.deepEqual(body(s.input).sections[0].doors,{mode:'overlay-single-left',thicknessMm:18,gapMm:2,perimeterGapMm:1});
  assert.ok(s.appliedDefaults.every(d=>d.subject==='bay/wall/section/one'));
  assert.ok(!body(s.input).niche);
  property('craft-overrides',48,r=>{
    const {measured,shopProfile}=craftExample();
    const [seam,rim,side]=[r.int(2,6),r.int(0,4),r.int(0,7)];
    const {doors,niche}=body(measured);
    niche.leftGapMm=0;
    doors.perimeterGapMm=r.int(0,2);
    delete doors.gapMm;
    shopProfile.openingPreferences.gapMm=2.7;
    shopProfile.reveals={centerGapMm:seam,perimeterGapMm:rim,nicheGapMm:side,openingSpecMaxMm:{left:4}};
    const o=resolveCraftDefaults(measured,{shopProfile});
    const {doors:d,niche:n}=body(o.input);
    assert.deepEqual([n.leftGapMm,n.rightGapMm,n.topGapMm,n.bottomGapMm],[0,side,3,3]);
    assert.deepEqual([d.perimeterGapMm,d.centerGapMm,d.gapMm],[doors.perimeterGapMm,seam,2.7]);
    assert.deepEqual(d.centerSpec,{customSpecMaxMm:seam,basis:'shop-profile'});
    assert.deepEqual(d.openingSpec,{left:{basis:'shop-profile',customSpecMaxMm:4}});
    assert.deepEqual(o.appliedDefaults.map(d=>d.parameter),
      ['niche.rightGapMm','gapMm','centerGapMm','centerSpec','openingSpec.left']);
    assert.ok(o.appliedDefaults.every(d=>d.basis==='shop-profile'));
  });
});

test('strict production groups reconcile legacy limits and refuse incoherent controls',()=>{
  const {measured,shopProfile}=craftExample();
  const profile=craftProfile(shopProfile);
  for (const value of [-1,-0.001,NaN,Infinity])
    assert.throws(()=>craftProfile({kerfMm:value}),/Invalid craft/);
  assert.deepEqual(profile.allowedCoreThicknessesMm,[8,16,18,22]);
  assert.deepEqual(profile.maxUnsupportedShelfSpanMm,{16:900,18:900});
  assert.equal(craftProfile({machiningPolicy:{minWebMm:6}}).minWebMm,6);
  assert.equal(craftProfile({shelfPolicy:{minRemovableShelfSideGapMm:0}}).minRemovableShelfSideGapMm,0);
  assert.throws(()=>craftProfile({...shopProfile,allowedCoreThicknessesMm:[18]}),/Conflicting/);
  assert.throws(()=>resolveCraftDefaults(measured,{preset:null}),/preset/);
  for (const [key,bad] of Object.entries({sheetSizeMm:[0,2000],kerfMm:NaN,trimMm:null,minEdgeBandablePartMm:0,
    stockPolicy:{densityKgM3:Infinity},reveals:{nicheGapMm:-1},edgePolicy:{bodyBandMm:0},
    machiningPolicy:{minWallMm:{other:3}},shelfPolicy:{sideGapMm:'1'},jointPreferences:{kind:'unknown'},
    hingePreferences:{table:'unlisted'},openingPreferences:{gapMm:-1},unknown:{}}))
    assert.throws(()=>craftProfile({...shopProfile,[key]:bad}),/Invalid craft/);
  assert.throws(()=>resolve(measured,{stockPolicy:{doorMaterial:'particleboard'}}),/material and finish/);
  assert.throws(()=>resolve(measured,{edgePolicy:{wetZone:true},preset:'other'}),/preset/);
  const finish=body(measured).finish;
  finish.wetZone=false;
  assert.throws(()=>resolve(measured,{edgePolicy:{wetZone:true}}),/wet zone/);
  finish.unknown=true;
  assert.throws(()=>resolve(measured),/finish/);
});

function sample(config={}) {
  const {measured,shopProfile}=craftExample();
  const b=body(measured);
  Object.assign(b.finish,config);
  delete b.doors.gapMm;
  b.doors.thicknessMm=22;
  const {input,craft,appliedDefaults}=resolve(measured,shopProfile);
  const entry=makeAssemblyTransfer({id:'bay/wall',widthMm:600,heightMm:800,depthMm:360,
    originMm:[0,0,24],doors:body(input).doors});
  return {source:'synthetic',width:600,height:800,depth:384,transfer:[entry],craft,appliedDefaults};
}

test('painted edges preserve finished size and the journal retains the real local grain',()=>{
  const plan=sample();
  const result=compileMeasuredDraftRecipe(plan);
  const {recipe,appliedDefaults,compliance}=result,panels=recipe.assemblies[0].panels;
  const doors=panels.filter(p=>p.role==='door');
  assert.equal(doors.length,2);
  assert.ok(doors.every(p=>!p.bands.length && p.textureOrientation===2 && p.material==='МДФ под эмаль 22 мм'));
  assert.ok(panels.some(p=>p.role==='side' && p.textureOrientation===0 && p.bands[0].thicknessMm===1));
  assert.ok(panels.some(p=>p.role==='bottom' && p.textureOrientation===1));
  assert.deepEqual(recipe.paintedEdges,doors.map(p=>({identity:p.identity,edges:['L','R','B','T']})));
  assert.equal(appliedDefaults.filter(d=>d.parameter==='paintedEdgeDeductionMm' && d.value===0).length,2);
  assert.ok(appliedDefaults.some(d=>d.parameter==='edgeBandMm' && d.value===1));
  assert.deepEqual(compactMeasuredResult(result).appliedDefaults,appliedDefaults);
  assert.ok(compliance.craftEngineering.doors.every(d=>d.load.densityKgM3===740 && d.load.extraMassKg===0.25));
  assert.deepEqual(compileMeasuredDraftRecipe(plan).appliedDefaults,appliedDefaults);
  for (const change of [r=>delete r.paintedEdges,r=>r.paintedEdges.pop(),r=>r.paintedEdges[0].edges.pop(),
    r=>r.paintedEdges.push(r.paintedEdges[0]),r=>r.paintedEdges[0].identity=panels[0].identity]){
    const r=structuredClone(recipe);
    change(r);
    assert.throws(()=>validateMeasuredDraftRecipe(r),/painted|enamel/);
  }
  assert.throws(()=>compileMeasuredDraftRecipe(plan,{shopProfile:{preset:'standard-rf'}}),/changed/);
  assert.throws(()=>compileMeasuredDraftRecipe({...plan,craft:undefined},{preset:'standard-rf'}),/planMeasured/);
  plan.craft.profile.edgePolicy.doorBandMm=2;
  assert.throws(()=>compileMeasuredDraftRecipe(plan),/Conflicting enamel/);
  property('stock-grain-override',20,r=>{
    const plan=sample();
    const g=r.pick(['x','y','none']),band=r.pick([0.4,0.8,1,2]);
    plan.craft.profile.grainByMaterial={'МДФ под эмаль 22 мм':g};
    plan.craft.profile.edgePolicy.bodyBandMm=band;
    const {recipe,appliedDefaults}=compileMeasuredDraftRecipe(plan);
    for(const p of recipe.assemblies[0].panels) {
      if(p.role==='door') {
        assert.equal(p.textureOrientation,['y','x','none'].indexOf(g));
        const d=appliedDefaults.find(d=>d.parameter==='grain' && d.subject===p.identity);
        assert.deepEqual([d.value,d.basis],[g,'shop-profile']);
      }
      for(const b of p.bands) assert.equal(b.thicknessMm,band);
    }
  });
});

test('missing moisture evidence stays open and denied protection blocks the affected zone',()=>{
  const run=finish=>compileMeasuredDraftRecipe(sample({wetZone:true,...finish}));
  const unknown=run({});
  for(const key of ['MOISTURE_RATED','SEALED_CUTS','STEAM_PROTECTED'])
    assert.ok(unknown.compliance.unverified.includes('WET_ZONE_'+key+'_UNVERIFIED'));
  assert.ok(unknown.appliedDefaults.some(d=>d.parameter==='wetProtection' && d.pending.includes('serviceAccess')));
  property('craft-moisture',20,r=>{
    const field=r.pick(['moistureRated','sealedCuts','steamProtected']);
    const result=run({moistureRated:true,sealedCuts:true,steamProtected:true,[field]:false});
    assert.equal(result.ok,false);
    assert.equal(result.compliance.ok,false);
    assert.equal(result.verdict.status,'blocked');
    assert.deepEqual(result.verdict.zones[0].issues.filter(i=>i.code==='WET_ZONE_PROTECTION_MISSING'),
      [{id:'bay/wall',code:'WET_ZONE_PROTECTION_MISSING',field}]);
    result.recipe.verdict.ok=true;
    assert.throws(()=>validateMeasuredDraftRecipe(result.recipe),/Craft conflict/);
    result.recipe.verdict.ok=false;
    result.recipe.verdict.issues=result.recipe.verdict.issues.filter(i=>i.field!==field);
    assert.throws(()=>validateMeasuredDraftRecipe(result.recipe),/Craft conflict/);
  });
});

test('purchased accessories require a physical owner, positive quantity and a supply scope',()=>{
  const {measured}=craftExample();
  const recipe={assemblies:[{id:'bay/wall'}],accessories:measured.accessories};
  validateCraftInventory(recipe);
  for(const data of [{article:'DRILL'},{name:'Сверление'},{qty:0},{qty:1.2},{assemblyId:'other'},
    {scope:'hole'},{name:''},{scope:undefined},{op:'drill'}])
    assert.throws(()=>validateCraftInventory({...recipe,accessories:[{...recipe.accessories[0],...data}]}));
});

test('shelf and section edits preserve both vertical and lateral installation reserves',()=>{
  property('craft-edit-reserves',16,r=>{
    const {measured,shopProfile}=craftExample();
    const b=body(measured);
    const top=r.int(1,6),bottom=r.int(1,5),side=r.int(1,6);
    b.niche.topGapMm=top;
    b.niche.bottomGapMm=bottom;
    shopProfile.reveals.nicheGapMm=side;
    const {craft}=resolve(measured,shopProfile);
    const mod=modules(measured,{transfer:[],craft}).get('bay/wall');
    applyModuleEdit(measured,mod,{op:'addShelf'});
    const sum=()=>b.clearHeights.reduce((n,h)=>n+Math.round(h*1000),0)/1000;
    assert.equal(sum(),1186-top-bottom-5*18);
    applyModuleEdit(measured,mod,{op:'setNiche',niche:{...b.niche,topGapMm:top+1}});
    assert.equal(sum(),1186-top-bottom-1-5*18);
    applyModuleEdit(measured,mod,{op:'addSection',section:{id:'two',openingWidthMm:340,shelfCount:0}});
    assert.equal(b.sections[0].openingWidthMm,906-2*side-3*18-340);
  });
});
