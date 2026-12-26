import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {inspectReference, referenceContour} from '../scripts/reference-audit.mjs';
import {auditOrderReference as audit} from '../scripts/order-audit.mjs';

// No recipe, semantic keys or generator names. Two panels have the same ArtPos.
const pose=(x=0,z=0)=>[[x,0,z],[x+1,0,z],[x,1,z],[x,0,z+1]];
function sample(width=50) {
  const points=[[0,0],[width,0],[width,50],[0,50]];
  const panels=[0,-width].map((x,i)=>({
    uid:['a','b'][i],name:'Part',kind:'panel',articlePosition:'1',material:'MDF',thickness:16,
    localSize:[width,50,17],bounds:{min:[x,0,0],max:[x+width,50,17]},worldPose:pose(x),
    bent:false,contour:points.map((start,j)=>({type:'line',start,end:points[(j+1)%4]})),
    cutCount:0,cuts:[],bandCount:0,bands:[],plasticCount:1,plastics:[{Material:'oak',Side:0,Thickness:1}]
  }));
  const f={uid:'f',kind:'fastener',name:'Шкант 8×30',worldPose:pose(),
    holeDefinitions:[1,-1].map(d=>({position:[0,10,8],direction:[d,0,0],
      diameterMm:8,depthMm:d===1?22:10,drillMode:2}))};
  return {purpose:'read-only-order-reference',units:'mm',schemaVersion:1,apiVersion:9,
    rows:[...panels,f],readIssues:[],sourceUnchanged:true,source:{bytes:100,sha256:'b'.repeat(64)},
    calculatedDrilling:panels.map(({uid},i)=>({panelUid:uid,holes:[{
      ...structuredClone(f.holeDefinitions[i]),fastenerUid:'f',localEntry:[width*i,10,8],
      localDirection:[i?-1:1,0,0]
    }]})),summary:{readIssues:0,panels:2,calculatedHoles:2}};
}
const has=(issues,code)=>issues.some(x=>x.code===code);
const approvals=['attachmentVerified','engineeringApproved','productionApproved','manufacturingBlankSizesVerified'];

test('foreign order preserves panel and joint evidence without recipe, numbering or approvals',()=>{
  function verify(r) {
    for (const key of approvals) r[key]=true;
    const before=structuredClone(r);
    const full=audit(r);
    assert.deepEqual(r,before);
    assert.equal(full.ok,true);
    assert.deepEqual(full.summary,{panels:2,joints:1,mechanismsReviewed:0,
      calculatedHoles:2,defects:0,ambiguities:0,missingData:0});
    assert.deepEqual(full.panels.map(p=>p.bores),[1,1]);
    assert.deepEqual(full.joints[0].panels.toSorted(),['a','b']);
    assert.equal(full.joints[0].matchedObservedLayout,true);
    const brief=audit(r,{compact:true});
    for (const key of approvals) for (const x of [full,brief]) assert.equal(x[key],false);
    assert.ok(!JSON.stringify(full).includes(r.source.sha256));
  }
  verify(sample());
  property('foreign-order-keys',12,({int,shuffle})=>{
    const r=sample(int(30,3000));
    r.rows=shuffle(r.rows);
    r.calculatedDrilling=shuffle(r.calculatedDrilling);
    verify(r);
  });
});

test('order audit separates measured layer contradictions, unmatched drilling and unknown bends',()=>{
  function verify(mm,offset) {
    const r=sample(), [a,b,f]=r.rows;
    a.plastics[0].Thickness=mm;
    b.bent=true;
    b.bandCount=1;
    b.bands=[{Material:'edge',Width:0,Thickness:0.4,ElemIndex:0}];
    f.holeDefinitions[0].position[1]+=offset;
    const result=audit(r);
    assert.deepEqual(result.defects,[{code:'LAYER_STACK_MISMATCH',uid:'a',layerSumMm:16+mm,finishedMm:17}]);
    assert.equal(result.ok,false);
    assert.deepEqual(result.missingData,[{code:'BEND_TRAJECTORY_REQUIRED',uid:'b'}]);
    assert.deepEqual(result.ambiguities.map(i=>i.code).toSorted(),
      ['UNPAIRED_BORE','UNPAIRED_DEFINITION','VERIFY_EDGE_PROCESS']);
    assert.equal(result.ambiguities.find(i=>i.code==='UNPAIRED_BORE').panelUid,'a');
    assert.equal(result.joints[0].matchedObservedLayout,true);
    f.holeDefinitions=[];
    assert.ok(has(audit(r).missingData,'NO_DEFINITIONS'));
    f.name='foreign';
    assert.ok(has(audit(r).missingData,'UNCLASSIFIED_HARDWARE'));
    f.name='9059487';
    assert.ok(has(audit(r).ambiguities,'REFERENCE_JOINT_LAYOUT'));
  }
  verify(2,1);
  property('order-audit-independent-evidence',12,({int})=>verify(int(2,10),int(1,20)/100));
});

test('order audit does not pair absent, duplicated or unverified body drilling',()=>{
  const cases=[
    r=>r.calculatedDrilling=null,
    r=>r.calculatedDrilling.pop(),
    r=>r.calculatedDrilling.push(r.calculatedDrilling[0]),
    r=>r.calculatedDrilling[1].holes=null,
    r=>r.calculatedDrilling[1].holes[0].localEntry[0]++,
    r=>r.calculatedDrilling[1].holes[0].fastenerUid='missing',
    r=>r.calculatedDrilling[1].holes[0].depthMm=NaN,
    r=>{const h=r.calculatedDrilling[1].holes[0];h.localDirection[0]-=0.0007;h.direction[0]-=0.0014;},
    r=>r.rows[1].worldPose[1][0]++,
    r=>r.summary.calculatedHoles=3,
    r=>r.rows.push(structuredClone(r.rows[0])),
    r=>{r.readIssues=[{uid:'a',field:'calculatedHoles'}];r.summary.readIssues=1;}
  ];
  function verify(edit,width) {
    const r=sample(width);
    edit(r);
    const result=audit(r);
    assert.equal(result.ok,false);
    assert.equal(result.summary.calculatedHoles,null);
    assert.equal(result.joints[0].bores,null);
    assert.deepEqual(result.defects,[]);
    assert.ok(!has(result.ambiguities,'UNPAIRED_DEFINITION'));
    assert.ok(!has(result.ambiguities,'REFERENCE_JOINT_LAYOUT'));
    assert.throws(()=>inspectReference(r));
  }
  for (const edit of cases) verify(edit,50);
  property('order-audit-uncertain-pair',32,({int,pick})=>verify(pick(cases),int(40,500)));
  const r=sample();
  r.calculatedDrilling.push(r.calculatedDrilling[0]);
  assert.ok(has(audit(r).ambiguities,'DUPLICATE_DRILLING_BODY'));
  r.rows.push(r.rows[0]);
  assert.ok(has(audit(r).ambiguities,'DUPLICATE_UID'));
});

test('reference contours require finite typed arc and circle observations',()=>{
  function verify(radius) {
    const circle={type:'circle',center:[1,2],radius};
    const arc={type:'arc',center:[0,0],start:[0,radius],end:[radius,0],ccw:true};
    assert.equal(referenceContour([arc,circle]),true);
    for (const invalid of [{...arc,ccw:1},{...arc,center:[0,Infinity]},
      {...circle,radius:-radius},{...circle,center:[0]},{...arc,type:'spline'}]) {
      assert.equal(referenceContour([invalid]),false);
      const r=sample();
      r.rows[0].contour.push(invalid);
      assert.ok(has(audit(r).missingData,'INCOMPLETE_PANEL'));
    }
  }
  verify(12);
  property('foreign-contour-readback',8,({int})=>verify(int(1,900)));
});

test('copied keys, bores and declarations remain separate ambiguities',()=>{
  function verify(width,i) {
    const r=sample(width),holes=r.calculatedDrilling[i].holes,defs=r.rows[2].holeDefinitions;
    r.rows[0].semanticId=r.rows[1].semanticId='panel';
    holes.push(structuredClone(holes[0]));
    defs.push(structuredClone(defs[i]));
    r.summary.calculatedHoles++;
    const result=audit(r);
    assert.deepEqual(result.defects,[]);
    for (const code of ['DUPLICATE_SEMANTIC_ID','DUPLICATE_BORE','DUPLICATE_DEFINITION','AMBIGUOUS_DRILLING'])
      assert.ok(has(result.ambiguities,code),code);
    assert.equal(result.panels.length,2);
  }
  verify(50,0);
  property('order-audit-copies',16,({int})=>verify(int(30,1000),int(0,1)));
});

test('incomplete panel evidence is local and unstable snapshots cannot prove defects',()=>{
  const cases=[
    r=>r.rows[0].material=null,
    r=>r.rows[0].contour[1].start=[null,10],
    r=>r.rows[0].plastics=null,
    r=>r.rows[0].localSize[2]=Infinity,
    r=>r.rows[0].bandCount=1,
    r=>{r.rows[0].cutCount=1;r.rows[0].cuts=[{}];},
    r=>{r.readIssues=[{uid:'a',field:'thickness'}];r.summary.readIssues=1;}
  ];
  function verify(edit,mm) {
    const r=sample();
    for (const p of r.rows.slice(0,2)) p.thickness=mm;
    edit(r);
    const report=audit(r);
    assert.ok(has(report.missingData,'INCOMPLETE_PANEL'));
    assert.deepEqual(report.defects.map(x=>x.uid),['b']);
    for (const bad of [{sourceUnchanged:false},{source:null},{source:{bytes:10,sha256:'invalid'}},
      {readIssues:null},{readIssues:[null],summary:{...r.summary,readIssues:1}}]) {
      const uncertain=audit({...r,...bad});
      assert.deepEqual(uncertain.defects,[]);
      assert.ok(uncertain.missingData.length>0);
    }
  }
  for (const edit of cases) verify(edit,18);
  property('order-audit-unreadable',16,({int,pick})=>verify(pick(cases),int(18,25)));
  for (const bad of [{units:'cm'},{schemaVersion:2},{apiVersion:8},{purpose:'draft'}])
    assert.throws(()=>audit({...sample(),...bad}),/API 9/);
});

test('order audit checks only explicit bindings and distinguishes a missing hinge specification',()=>{
  function verify(gap) {
    const r=sample(), [a,b,f]=r.rows;
    a.worldPose=pose(0,17+gap);
    a.bounds={min:[0,0,17+gap],max:[50,50,34+gap]};
    b.worldPose=pose();
    b.bounds={min:[0,0,0],max:[50,50,17]};
    f.name='foreign';
    f.holeDefinitions=[];
    r.rows.push({...f,uid:'t',name:'956A1002'});
    for (const d of r.calculatedDrilling) d.holes=[];
    r.summary.calculatedHoles=0;
    const spec={type:'magnetic-tip-on',body:'b',front:'a',ejector:'t',hinge:'f'};
    assert.deepEqual(audit(r).defects,[]);
    const result=audit(r,{bindings:[spec,{...spec,body:'missing'}]});
    assert.equal(result.summary.mechanismsReviewed,1);
    assert.ok(has(result.missingData,'UNVERIFIED_BINDING'));
    assert.ok(has(result.missingData,'VERIFY_UNSPRUNG_HINGE'));
    assert.equal(has(result.defects,'TIP_ON_GAP'),gap<1.5);
  }
  for (const gap of [1.499,1.5,1.501]) verify(gap);
  property('order-audit-tip-on-binding',12,({int})=>verify(int(0,30)/10));
});

test('compact order audit counts every issue and bounds long fields',()=>{
  function verify(n) {
    const r=sample();
    r.rows[0].thickness++;
    r.rows[2].holeDefinitions[0].depthMm--;
    r.readIssues=Array.from({length:n},(_,i)=>({uid:'b',field:i?'additionalMaterials':'x'.repeat(800)}));
    r.summary.readIssues=n;
    const full=audit(r),brief=audit(r,{compact:true});
    assert.deepEqual(brief.summary,full.summary);
    assert.equal(brief.ok,false);
    assert.equal(brief.panels,undefined);
    assert.equal(brief.joints,undefined);
    for (const key of ['defects','ambiguities','missingData']) {
      assert.ok(brief[key].length>0 && brief[key].length<=8);
      assert.equal(brief[key].length+brief.omitted[key],full[key].length);
    }
    assert.equal(brief.missingData[0].truncated,true);
    assert.equal(brief.missingData[0].path,'missingData[0]');
    assert.ok(!JSON.stringify(brief).includes('x'.repeat(512)));
  }
  verify(9);
  property('order-audit-compact-limit',12,({int})=>verify(int(1,100)));
});
