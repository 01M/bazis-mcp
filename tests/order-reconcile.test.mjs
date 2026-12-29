import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {property} from '../fixtures/property.mjs';
import {sampleOrder} from '../fixtures/order-review.mjs';
import {fileEvidence} from '../scripts/local-preparation.mjs';
import {reconcileOrder} from '../scripts/order-reconcile.mjs';

const panel=(o,id)=>o.snapshot.rows.find(p=>p.semanticId==='a/'+id);
const line=(result,id)=>result.rows.find(p=>p.semanticId==='a/'+id);
const fields=row=>row.manual.map(d=>d.field);
function move(p,d,axis=1) {
  for (const point of [p.position,p.bounds.min,p.bounds.max,...p.frameMm,...p.worldPose]) point[axis]+=d;
}
function remove(o,id) {
  const s=o.snapshot,p=panel(o,id);
  s.rows.splice(s.rows.indexOf(p),1);
  s.calculatedDrilling=s.calculatedDrilling.filter(b=>b.panelUid!==p.uid);
  s.summary.panels--; s.summary.objects--; s.summary.bands-=p.bandCount;
}

test('manual and planned display labels reconcile on each semantic key',()=>{
  const o=sampleOrder();
  o.nextRecipe=structuredClone(o.recipe);
  for(const p of o.nextRecipe.assemblies[0].panels.filter(p=>p.panelId.startsWith('side-')))
    p.displayName='Боковина';
  panel(o,'side-left').name='Боковина';
  panel(o,'side-right').name='Стойка';
  const result=reconcileOrder(o);
  assert.equal(line(result,'side-left').state,'converged');
  assert.equal(line(result,'side-right').state,'conflict');
});

test('manual and intended edits stay on semantic panels through renumbering',()=>{
  function check(width,frontFacing,y) {
    const o=sampleOrder({width,frontFacing,dowel:true});
    o.nextRecipe=sampleOrder({width,frontFacing,dowel:true,material:'oak'}).recipe;
    const a=panel(o,'shelf-1'),b=panel(o,'side-left');
    [a.articlePosition,b.articlePosition]=[b.articlePosition,a.articlePosition];
    move(a,y);
    b.material='ash';
    panel(o,'top').material='oak';
    const before=structuredClone(o);
    const result=reconcileOrder(o);
    assert.deepEqual(o,before);
    assert.equal(result.ok,false);
    assert.equal(result.summary.renumbered,2);
    assert.equal(line(result,'top').state,'converged');
    assert.equal(line(result,'bottom').state,'intent');
    assert.equal(line(result,'shelf-1').state,'independent');
    assert.ok(fields(line(result,'shelf-1')).includes('position'));
    assert.equal(line(result,'side-left').state,'conflict');
    assert.deepEqual(fields(line(result,'side-left')),['material']);
    assert.equal(line(result,'side-left').intent[0].after,'oak');
    const brief=reconcileOrder({...o,compact:true});
    assert.deepEqual(brief.summary,result.summary);
    assert.equal(brief.rows[0].state,'conflict');
    assert.equal(brief.ok,false);
    assert.equal(brief.reviewRequired,true);
    assert.doesNotMatch(JSON.stringify(brief),/ash|oak|sha256/);
    for(const key of ['attachmentVerified','productionApproved','engineeringApproved','manufacturingBlankSizesVerified'])
      assert.equal(brief[key],false);
  }
  check(600,'-Z',20);
  property('order three-way material and position',12,r=>check(r.int(500,920),r.pick(['+Z','-Z']),r.int(1,120)));
});

test('native numbers and traversal order never identify a panel or its drilling',()=>{
  property('renumber and permute readback',20,r=>{
    const o=sampleOrder({dowel:true});
    o.snapshot.rows=r.shuffle(o.snapshot.rows);
    o.snapshot.calculatedDrilling=r.shuffle(o.snapshot.calculatedDrilling);
    for(const p of o.snapshot.rows.filter(p=>p.kind==='panel')) p.articlePosition=String(r.int(7,9));
    const same=reconcileOrder(o);
    assert.equal(same.summary.unchanged,6);
    assert.equal(same.summary.renumbered,6);
    assert.equal(same.reviewRequired,true);
    const left=panel(o,'side-left');
    const hole=o.snapshot.calculatedDrilling.find(b=>b.panelUid===left.uid).holes[0];
    hole.depthMm+=r.int(1,4);
    const result=reconcileOrder(o);
    assert.deepEqual(fields(line(result,'side-left')),['holes']);
    assert.equal(result.summary.unchanged,5);
    assert.equal(line(result,'side-left').manual[0].before[0].depth,8);
    hole.depthMm=8;
    move(left,9); hole.position[1]+=9;
    assert.ok(!fields(line(reconcileOrder(o),'side-left')).includes('holes'));
  });
});

test('shape, finish, cut geometry and copy-only removals are reported independently',()=>{
  const o=sampleOrder();
  panel(o,'bottom').localSize[1]++;
  panel(o,'bottom').contour[0].start[0]++;
  panel(o,'shelf-2').bands[0].Material='ABS';
  const top=panel(o,'top');
  top.cutCount=o.snapshot.summary.cuts=1;
  top.cuts=[{attributes:{Name:'slot',Sign:'1',CutType:0},contour:top.contour,trajectory:top.contour.slice(0,1)}];
  top.mesh={triangles:1,vertices:[[0,0,0],[1,0,0],[0,1,0]]};
  remove(o,'shelf-1');
  panel(o,'side-right').semanticId='a/new';
  const result=reconcileOrder(o);
  assert.deepEqual(fields(line(result,'bottom')),['size','contour']);
  assert.deepEqual(fields(line(result,'shelf-2')),['edges']);
  assert.deepEqual(fields(line(result,'top')),['grooves','cutMesh']);
  assert.equal(result.summary.manualRemoved,2);
  assert.equal(result.summary.manualAdded,1);
  assert.equal(line(result,'new').manual[0].before,false);
  o.nextRecipe=sampleOrder({material:'changed'}).recipe;
  assert.equal(line(reconcileOrder(o),'shelf-1').state,'conflict');
  property('same-count finish and machining edits',15,r=>{
    const copy=structuredClone(o);
    const p=panel(copy,'shelf-2');
    const k=r.pick(['ElemIndex','CutIndex','Thickness','Width']);
    p.bands[0].Material=panel(sampleOrder(),'shelf-2').bands[0].Material;
    p.bands[0][k]+=1;
    assert.deepEqual(fields(line(reconcileOrder(copy),'shelf-2')),['edges']);
  });
});

test('lost and duplicated keys never become deletions or a guessed match',()=>{
  const order=sampleOrder();
  panel(order,'shelf-1').semanticId=null;
  const result=reconcileOrder(order);
  assert.equal(result.ok,false);
  assert.equal(result.summary.manualRemoved,0);
  assert.deepEqual(line(result,'shelf-1').issues,['POSSIBLE_IDENTITY_LOSS']);
  assert.ok(result.rows.some(row=>row.issues.includes('MISSING_SEMANTIC_ID')));
  property('copied key or unreadable observation',16,r=>{
    const o=sampleOrder();
    const a=panel(o,'shelf-1'),b=panel(o,'shelf-2');
    b.semanticId=a.semanticId;
    b.articlePosition=r.pick([a.articlePosition,b.articlePosition]);
    o.snapshot.rows=r.shuffle(o.snapshot.rows);
    const duplicate=line(reconcileOrder(o),'shelf-1');
    assert.equal(reconcileOrder(o).summary.manualRemoved,0);
    assert.deepEqual(duplicate.issues,['DUPLICATE_SEMANTIC_ID']);
    assert.equal(duplicate.uids.length,2);
    assert.deepEqual(duplicate.manual,[]);
    b.semanticId='a/shelf-2';
    delete a[r.pick(['material','bands','frameMm','position'])];
    assert.equal(line(reconcileOrder(o),'shelf-1').state,'ambiguous');
  });
});

test('crossed shelf slots and ordinal reuse require human identity review',()=>{
  property('shelf slot crossing',16,r=>{
    const o=sampleOrder();
    move(panel(o,'shelf-1'),r.int(320,490));
    const result=reconcileOrder(o);
    assert.equal(result.ok,false);
    for(const id of ['shelf-1','shelf-2']) assert.ok(line(result,id).issues.includes('ORDINAL_REASSIGNMENT'));
  });
  const o=sampleOrder();
  o.nextRecipe=sampleOrder({heights:[250,502]}).recipe;
  assert.equal(line(reconcileOrder(o),'shelf-1').state,'ambiguous');
  assert.equal(reconcileOrder(o).summary.intentRemoved,1);
  remove(o,'shelf-2');
  assert.equal(line(reconcileOrder(o),'shelf-2').state,'converged');
});

test('partition identity follows the neighboring section IDs and physical order',()=>{
  const sections=['left','middle','right'];
  property('partition neighbors',8,r=>{
    const width=r.int(580,920);
    const o=sampleOrder({width,sections});
    assert.equal(reconcileOrder(o).summary.unchanged,6);
    o.nextRecipe=sampleOrder({width,sections:[...sections].reverse()}).recipe;
    assert.equal(reconcileOrder(o).summary.ambiguous,2);
    delete o.nextRecipe;
    move(panel(o,'partition-1'),230,0);
    assert.equal(reconcileOrder(o).summary.ambiguous,2);
  });
});

test('planned front bands follow signed local stock edges on both wings',()=>{
  function check(width,frontFacing,turn) {
    const o=sampleOrder({width,frontFacing,turn});
    const plus=frontFacing==='+Z';
    // Flip both fronts, preserving the return's local basis.
    o.nextRecipe=sampleOrder({width,frontFacing:plus?'-Z':'+Z',
      turn:turn && (turn==='left'?'right':'left')}).recipe;
    panel(o,'side-left').bands[0].Material='manual';
    const result=reconcileOrder(o);
    assert.equal(line(result,'side-left').state,'conflict');
    assert.equal(result.summary.conflict,1);
    for (const asm of o.recipe.assemblies) for (const p of asm.panels) {
      if (p.panelId==='corner-filler') continue;
      const {intent}=result.rows.find(r=>r.semanticId===p.identity);
      if (!turn) assert.deepEqual(intent.map(d=>d.field),['edges']);
      const [low,high]=p.role==='side'?['left','right']:['top','bottom'];
      const [band]=p.bands;
      assert.equal(band.edge,'front');
      assert.deepEqual(intent.find(d=>d.field==='edges'),{field:'edges',
        before:[{...band,resolvedSide:plus?high:low}],after:[{...band,resolvedSide:plus?low:high}]});
    }
  }
  check(600,'-Z');
  for (const turn of ['left','right']) for (const facing of ['+Z','-Z']) check(600,facing,turn);
  property('reversed front edge intent',8,({int,pick})=>
    check(int(500,950),pick(['+Z','-Z']),pick(['left','right'])));
});

test('planned band attributes conflict with manual edits on the same local side',()=>{
  const o=sampleOrder();
  o.nextRecipe=structuredClone(o.recipe);
  const [band]=o.nextRecipe.assemblies[0].panels.find(p=>p.panelId==='top').bands;
  band.material='oak tape';
  panel(o,'top').bands[0].Material='white tape';
  const row=line(reconcileOrder(o),'top');
  assert.equal(row.state,'conflict');
  assert.deepEqual(row.intent[0].after,[{...band,resolvedSide:'top'}]);
  assert.deepEqual(line(reconcileOrder({...o,compact:true}),'top').intent,['edges']);
});

test('return partitions compare physical order along Z for either corner hand',()=>{
  function check(turn,frontFacing,width,step) {
    const o=sampleOrder({width,turn,frontFacing,sections:['first','middle','last']});
    o.nextRecipe=structuredClone(o.recipe);
    assert.equal(reconcileOrder(o).summary.unchanged,14);
    const p=o.snapshot.rows.find(r=>r.semanticId==='b/partition-1');
    const sign=(turn==='left')===(frontFacing==='+Z')?-1:1;
    move(p,sign*step,2);
    assert.equal(reconcileOrder(o).summary.manual,1);
    // Partition spacing is 180 mm of clear opening plus 16 mm of board.
    move(p,sign*(196-step),2);
    for (const displacement of [0,step]) {
      move(p,sign*displacement,2);
      const result=reconcileOrder(o);
      assert.equal(result.ok,false);
      assert.deepEqual(result.rows.filter(r=>r.state==='ambiguous').map(r=>[r.semanticId,r.issues]),
        ['b/partition-1','b/partition-2'].map(id=>[id,['ORDINAL_REASSIGNMENT']]));
    }
  }
  for (const turn of ['left','right']) for (const facing of ['+Z','-Z']) check(turn,facing,600,1);
  property('return partition order',8,({pick,int})=>
    check(pick(['left','right']),pick(['+Z','-Z']),int(580,940),int(1,100)));
});

test('compact reports count unidentified additions without dropping conflicts',()=>{
  const o=sampleOrder();
  for(let i=0;i<16;i++) {
    const p=structuredClone(panel(o,'top'));
    p.uid='copy-'+i;
    p.semanticId=null;
    o.snapshot.rows.push(p);
    o.snapshot.calculatedDrilling.push({panelUid:p.uid,holes:[]});
    o.snapshot.summary.objects++;o.snapshot.summary.panels++;o.snapshot.summary.bands+=p.bandCount;
  }
  panel(o,'bottom').material='x';
  const result=reconcileOrder({...o,compact:true,nextRecipe:sampleOrder({material:'y'}).recipe});
  assert.equal(result.rows.length,12);
  assert.equal(result.rows[0].state,'conflict');
  assert.equal(result.omitted,10);
  assert.equal(result.summary.manualAdded,16);
  assert.equal(result.summary.ambiguous,16);
});

test('a baseline requires the matching independently checked receipt and intended plan',()=>{
  for(const change of [o=>o.receipt.projectId='unrelated',o=>o.receipt.numberingEvidence.pop(),
    o=>o.receipt.file.bytes=0,o=>o.receipt.inspection.assemblies[0].panels[0].material='other',
    o=>o.nextRecipe={...o.recipe,nativeVerified:true},o=>o.snapshot.sourceUnchanged=false,
    o=>o.receipt.inspection.bores=[{}],o=>delete o.receipt.inspection.assemblies[0].panels[0].veneers]) {
    const o=sampleOrder();
    change(o);
    assert.throws(()=>reconcileOrder(o));
  }
  property('tampered receipt frame',10,r=>{
    const o=sampleOrder();
    r.pick(o.receipt.inspection.assemblies[0].panels).frameMm[0][r.int(0,2)]+=r.int(1,10);
    assert.throws(()=>reconcileOrder(o),/readback/);
  });
});

test('local review checks actual B3D bytes without modifying the evidence',t=>{
  const dir=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'order-review-')));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const o=sampleOrder();
  const files=['copy.b3d','snapshot.json','recipe.json','receipt.json'].map(f=>path.join(dir,f));
  const data=Buffer.from('BZ85-projection');
  o.snapshot.source=fileEvidence(data);
  const contents=[data,...[o.snapshot,o.recipe,o.receipt].map(x=>Buffer.from(JSON.stringify(x)))];
  files.forEach((f,i)=>fs.writeFileSync(f,contents[i]));
  const run=()=>spawnSync(process.execPath,['scripts/Review-Order.mjs',...files,'--compact'],{encoding:'utf8'});
  const result=run();
  assert.equal(result.status,0,result.stderr);
  assert.equal(JSON.parse(result.stdout).summary.unchanged,6);
  files.forEach((f,i)=>assert.deepEqual(fs.readFileSync(f),contents[i]));
  data[4]++;
  fs.writeFileSync(files[0],data);
  assert.match(run().stderr,/does not match/);
});
