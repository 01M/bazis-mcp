import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {modules,applyModuleEdit,reconcilePanelMaterials} from '../scripts/measured-edit-operations.mjs';
import {diffMeasuredRecipes} from '../scripts/measured-diff.mjs';

test('removing a stack clears its supports only when the stack exists',()=>{
  const exercise=(shelves,bays)=>{
    const c={panelThicknessMm:16,shelfCount:shelves};
    const change=applianceStack=>applyModuleEdit({depth:600},{c,level:{height:2200}},
      {op:'setApplianceStack',applianceStack});
    const snapshot=()=>({assemblies:[{id:'a',spec:structuredClone(c),panels:[]}]});
    const original=snapshot();
    change(null);
    assert.deepEqual(snapshot(),original);
    change({bays:Array.from({length:bays},()=>({kind:'oven'}))});
    assert.equal(c.shelfCount,bays-1);
    const tower=snapshot();
    change(null);
    assert.deepEqual(c,{panelThicknessMm:16,shelfCount:0});
    assert.deepEqual(diffMeasuredRecipes(tower,snapshot()).construction.removed,
      [{id:'a',before:{applianceStack:tower.assemblies[0].spec.applianceStack}}]);
  };
  exercise(2,4);
  property('ordinary and bearing shelves',18,({int})=>exercise(int(1,12),int(2,6)));
});

test('rail and plinth edits keep automatic sections free and preserve explicit lower datums',()=>{
  const exercise=(drop,plinthHeight,lower)=>{
    const fixed={id:'fixed',shelfCount:1,clearHeights:[lower,752-lower]};
    const automatic={id:'auto',shelfCount:2};
    const c={panelThicknessMm:16,sections:[fixed,automatic]};
    const change=op=>applyModuleEdit({depth:500},{c,level:{height:800}},op);
    const top={mode:'rails',front:{thicknessMm:drop},rear:{orientation:'vertical'}};
    const plinth={heightMm:plinthHeight,frontInsetMm:50};
    for (let i=0;i<2;i++) change({op:'setTop',top});
    assert.deepEqual(c.top,top);
    assert.deepEqual(fixed.clearHeights,[lower,768-drop-lower]);
    assert.equal(automatic.clearHeights,undefined);
    const recipe=spec=>({assemblies:[{id:'a',panels:[],spec}]});
    assert.deepEqual(diffMeasuredRecipes(recipe({}),recipe(c)).construction.added,[{id:'a',after:{top}}]);
    for (let i=0;i<2;i++) change({op:'setPlinth',plinth});
    assert.deepEqual(fixed.clearHeights,[lower,768-drop-lower-plinthHeight]);
    assert.equal(automatic.clearHeights,undefined);
    change({op:'setTop',top:null});
    change({op:'setPlinth',plinth:null});
    assert.deepEqual(fixed.clearHeights,[lower,752-lower]);
    assert.deepEqual(automatic,{id:'auto',shelfCount:2});
  };
  exercise(22,100,300);
  property('mixed automatic and explicit openings',20,({int})=>exercise(int(18,40),int(50,150),int(200,400)));
});

function row() {
  const unit=(id,depthMm)=>({id,width:600,cabinet:{depthMm,panelThicknessMm:16,shelfCount:0}});
  const level={id:'body',height:800,modules:[unit('a',450),unit('b',430)]};
  const project={width:1200,height:800,depth:450,runs:[{id:'one',width:1200,levels:[level]}]};
  const [a,b]=level.modules.map(m=>m.cabinet);
  const target=modules(project).get('one/body/unit/a');
  const resize=fields=>applyModuleEdit(project,target,{op:'resize',...fields});
  return {project,a,b,resize};
}

test('resize preserves explicit lower openings and rejects a collapsed upper opening',()=>{
  property('unequal shelf datums',32,({int})=>{
    const {a,b,resize}=row();
    const lower=int(100001,340999);
    Object.assign(a,{shelfCount:1,clearHeights:[lower/1000,(752000-lower)/1000]});
    delete b.shelfCount;
    b.sections=[{id:'l',openingWidthMm:276,shelfCount:1,clearHeights:[200,552]},
      {id:'r',openingWidthMm:276,shelfCount:0}];
    // A no-op must not even rewrite the same value.
    const openings=a.clearHeights;
    a.clearHeights=Object.freeze([...openings]);
    const original=structuredClone([a,b]);
    resize({height:800});
    assert.deepEqual([a,b],original);
    a.clearHeights=openings;
    const delta=int(-90,140);
    resize({height:800+delta});
    assert.deepEqual(a.clearHeights,[lower/1000,(752000+delta*1000-lower)/1000]);
    assert.deepEqual(b.sections[0].clearHeights,[200,552+delta]);
    assert.equal(b.sections[1].clearHeights,undefined);
    assert.throws(()=>resize({height:150}),/above the last shelf/);
  });
});

test('depth resize is local unless the project envelope is explicitly targeted',()=>{
  property('module and project depth',32,({int})=>{
    const {project,a,b,resize}=row();
    const depth=int(451,590);
    resize({depth});
    assert.deepEqual([project.depth,a.depthMm,b.depthMm],[depth,depth,430]);
    const shallow=int(320,400);
    resize({depth:shallow,scope:'module'});
    assert.deepEqual([project.depth,a.depthMm,b.depthMm],[depth,shallow,430]);
    resize({depth:depth+20,scope:'project'});
    assert.deepEqual([project.depth,a.depthMm,b.depthMm],[depth+20,shallow+20,450]);
    assert.throws(()=>resize({height:850,scope:'project'}),/requires depth/);
    for (const extra of [{fittings:[{}]},{joinery:[{}]},{kinematics:{obstacles:[{}]}}]) {
      const another=row();
      Object.assign(another.project,extra);
      assert.throws(()=>another.resize({depth}),/implicitly expand/);
    }
  });
});

test('panel bindings require explicit new materials and keep surviving layers',()=>{
  property('panel material reconciliation',32,({int})=>{
    const depth=int(10,32);
    const placement=(panelId,t)=>({panelId,faceSizeMm:[500,300,t]});
    const plan={transfer:[{id:'one/body',layout:{placements:[placement('side',17),placement('new',depth)]}}]};
    const side='one/body/side',fresh='one/body/new';
    const layers=[{side:1,thicknessMm:1,material:'finish',textureOrientation:1}];
    const previous={[side]:{material:'board',coreMm:16,layers},'one/body/removed':{material:'old',coreMm:16}};
    const config={materialByPanel:previous};
    assert.throws(()=>reconcilePanelMaterials(plan,config,new Map()),/Missing material binding/);
    const updates=new Map([[side,'oak'],[fresh,'white']]);
    assert.throws(()=>reconcilePanelMaterials(plan,config,new Map([...updates,['one/body/unknown','oak']])),/Unknown panel/);
    reconcilePanelMaterials(plan,config,updates);
    assert.deepEqual(config.materialByPanel,{[side]:{material:'oak',coreMm:16,layers},
      [fresh]:{material:'white',coreMm:depth}});
    assert.equal(previous[side].material,'board');
  });
});
