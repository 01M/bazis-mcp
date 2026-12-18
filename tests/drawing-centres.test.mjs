import test from 'node:test';
import assert from 'node:assert/strict';
import { compareCentres } from '../scripts/drawing-centres.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

function sample() {
  const reference = [10.25, 30, 50.75].map((x,i) => ({id:String(i), x, y:8}));
  const view = reference.map(({id,x,y}) => ({id,x:id==='1'?x:x-0.5,y}));
  const table = view.map(p => ({...p,x:Math.round(p.x*10)/10}));
  return {frame:'finished-panel-xy-mm',reference,view,table};
}

test('drawing distinguishes local drift from decimal display and absent snapshots', () => {
  const data = sample();
  const r = compareCentres(data);
  assert.deepEqual(r.viewChanges, [{id:'0',dx:-0.5,dy:0},{id:'2',dx:-0.5,dy:0}]);
  assert.deepEqual(r.tableChanges, []);
  assert.equal(r.memory.state, 'unobserved');
  data.table[1].y += 0.1;
  assert.equal(compareCentres(data).tableChanges[0].id, '1');
});

test('drawing separates persistent changes from baseline differences', () => {
  const data = sample();
  const state = (before,after) => compareCentres({...data,before,after}).memory.state;
  const {reference,view} = data;
  assert.equal(state(reference,reference),'unchanged');
  assert.equal(state(reference,view),'changed-to-view');
  assert.equal(state(view,view),'baseline-differs');
  const after = structuredClone(view);
  after[0].y += 0.00001;
  assert.equal(state(reference,after),'changed-other');
});

test('drawing rejects incomplete or ambiguous evidence', () => {
  const data = sample();
  for (const patch of [{frame:'blank'},{before:data.view},{after:data.view},
    {view:[]},{table:data.table.slice(1)},{reference:null},
    {table:data.table.map(p=>({...p,x:1.123}))}]) {
    assert.throws(()=>compareCentres({...data,...patch}));
  }
  for(const patch of [{id:'1'},{id:'foreign'},{id:''},{x:null},{y:Infinity},{x:'0'}]) {
    const bad = sample();
    Object.assign(bad.view[0],patch);
    assert.throws(()=>compareCentres(bad));
  }
});

test('seeded drawing permutations preserve signed per-hole evidence', () => {
  let seed = 113;
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0);
  for(let n=0;n<64;n++) {
    const d = sample();
    const i = rand()%3;
    const dy = (rand()%2?1:-1)*(1+rand()%100)/100;
    d.view[i].y += dy;
    const after = structuredClone(d.view).reverse();
    const expected = compareCentres({...d,before:d.reference,after});
    assert.ok(Math.abs(expected.viewChanges.find(p=>p.id===String(i)).dy-dy)<1e-10);
    d.view.reverse();
    d.table.push(d.table.shift());
    assert.deepEqual(compareCentres({...d,before:d.reference.slice().reverse(),after}),expected);
  }
});

test('drawing CLI distinguishes invalid, unresolved and consistent inputs', () => {
  const dir = mkdtempSync(join(tmpdir(),'centres-'));
  try {
    const file = join(dir,'data.json');
    const entry = fileURLToPath(new URL('../scripts/drawing-centres.mjs',import.meta.url));
    const run = data => {
      writeFileSync(file,JSON.stringify(data));
      return spawnSync(process.execPath,[entry,file],{encoding:'utf8'});
    };
    const d = sample();
    assert.equal(run({}).status,1);
    const diff = run(d);
    assert.equal(diff.status,2);
    assert.equal(JSON.parse(diff.stdout).viewChanges.length,2);
    d.reference = d.view;
    assert.equal(run(d).status,2);
    assert.equal(run({...d,before:d.view,after:d.view}).status,0);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
