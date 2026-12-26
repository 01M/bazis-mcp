import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';

async function session(args,env,check) {
  const child=spawn(process.execPath,['dist/server.js',...args],{
    env:{...process.env,BAZIS_MCP_PROFILE:env},stdio:['pipe','pipe','pipe'],windowsHide:true
  });
  const closed=once(child,'close');
  const watchdog=setTimeout(()=>child.kill(),15000);
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  let next=0, errors='';
  child.stderr.setEncoding('utf8').on('data',chunk=>{errors+=chunk;});
  async function call(method,params={}) {
    const id=++next;
    child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
    const line=await lines.next();
    assert.ok(!line.done,errors);
    const reply=JSON.parse(line.value);
    assert.equal(reply.id,id);
    return reply.result;
  }
  try {
    await call('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'profile-test',version:'1'}});
    child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    return await check((await call('tools/list')).tools,(name,input)=>call('tools/call',{name,arguments:input}));
  } finally {
    child.stdin.end();
    const [code]=await closed;
    clearTimeout(watchdog);
    assert.equal(code,0,errors);
  }
}

const bytes = value => Buffer.byteLength(JSON.stringify(value));
const measured = {width:9600,height:800,depth:400,source:'synthetic',
  runs:Array.from({length:16},(_,i)=>({id:'r'+i,width:600,levels:[{id:'body',height:800,
    cabinet:{depthMm:400,panelThicknessMm:16,shelfCount:1}}]}))};

test('stdio profile confines discovery and dispatch and reuses compact drafts across tools',async t=>{
  const full=await session([],undefined,tools=>tools);
  assert.equal(full.length,29);
  const profile=await session([], 'measured',tools=>tools);
  const expected=full.filter(t=>t.name.includes('_measured_') || t.name.includes('_order'));
  assert.equal(expected.length,7);
  assert.deepEqual(profile,expected);
  assert.ok(bytes(profile)<bytes(full)/2);
  t.diagnostic('tools/list bytes full='+bytes(full)+' measured='+bytes(profile));
  await session(['--profile=measured'],'full',async (tools,call)=>{
    assert.deepEqual(tools,profile);
    const denied=await call('bazis_ping',{});
    assert.ok(!denied || denied.isError);
    const plan=async args=>JSON.parse((await call('bazis_plan_measured_project',args)).content[0].text);
    const full=await plan({measured}), first=await plan({measured,compact:true});
    assert.equal(first.summary.totals.panels,80);
    assert.ok(bytes(first)*10<bytes(full));
    const operations=[{op:'addShelf',moduleId:'r15/body'}];
    const request={draftHandle:first.draftHandle,operations,compact:true};
    const edited=JSON.parse((await call('bazis_edit_measured_project',request)).content[0].text);
    assert.equal(edited.revision,2);
    assert.equal(edited.summary.totals.panels,81);
    const checked=JSON.parse((await call('bazis_generate_measured_drawings',{
      draftHandle:edited.draftHandle,compact:true})).content[0].text);
    assert.equal(checked.summary.verification.panelCount,81);
    assert.equal(checked.productionApproved,false);
    t.diagnostic('16 modules bytes plan full='+bytes(full)+' compact='+bytes(first)+
      ' edit direct='+bytes({measured,operations,compact:true})+' handle='+bytes(request));
    for (const row of [{op:'unknown'},null]) {
      const bad=await call('bazis_edit_measured_project',{draftHandle:first.draftHandle,operations:Array(128).fill(row)});
      assert.equal(bad.isError,true);
      assert.match(bad.content[0].text,/\[0\]/);
      assert.ok(bytes(bad)<2500);
    }
  });
});
