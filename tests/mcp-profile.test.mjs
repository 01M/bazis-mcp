import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {installationSurvey,installationVariants,installationStock} from '../fixtures/installation.mjs';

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

test('stdio comparison is read-only, guard-bound and returns identical structured and text values',async()=>{
  await session(['--profile=measured'],'measured',async (tools,call)=>{
    const name='bazis_compare_measured_variants';
    assert.equal(tools.find(t=>t.name===name).annotations.readOnlyHint,true);
    const measured=installationSurvey(),variants=installationVariants();
    delete measured.runs[2].levels[2].cabinet.liftOffClearanceMm;
    const plan=()=>call('bazis_plan_measured_project',{measured,shopProfile:installationStock,compact:true});
    const missing=await plan();
    assert.deepEqual(missing.structuredContent,JSON.parse(missing.content[0].text));
    assert.equal(missing.structuredContent.ok,false);
    const q=missing.structuredContent.openQuestions.find(q=>q.code==='MISSING_LIFT_OFF_CLEARANCE');
    assert.equal(q.inputField,'cabinet.liftOffClearanceMm');
    assert.equal(q.id,'work/upper');
    measured.runs[2].levels[2].cabinet.liftOffClearanceMm=16;
    const {draftHandle,revision,measuredSha256,summary}= (await plan()).structuredContent;
    assert.equal(summary.deliveryAndErection.verdict,'assemble-upright-required');
    const request={draftHandle,revision,measuredSha256,variants};
    const first=await call(name,request);
    assert.deepEqual(first.structuredContent,JSON.parse(first.content[0].text));
    assert.deepEqual(first.structuredContent.variants.map(v=>v.status),['complete','complete','complete','blocked']);
    assert.deepEqual(await call(name,request),first);
    const stale=await call(name,{...request,measuredSha256:missing.structuredContent.measuredSha256});
    assert.equal(JSON.parse(stale.content[0].text).code,'DRAFT_MISMATCH');
    for (const bad of [[],variants.slice(0,1),[...variants,...variants],variants.map(v=>({...v,id:'x'}))])
      assert.equal((await call(name,{...request,variants:bad})).isError,true);
    const draw=await call('bazis_generate_measured_drawings',{draftHandle,revision,measuredSha256,compact:true});
    assert.deepEqual(draw.structuredContent,JSON.parse(draw.content[0].text));
    assert.equal(draw.structuredContent.summary.verification.panelCount,49);
    assert.equal(draw.structuredContent.summary.roomEnvelope.scribeCount,1);
  });
});
const measured = {width:9600,height:800,depth:400,source:'synthetic',
  runs:Array.from({length:16},(_,i)=>({id:'r'+i,width:600,levels:[{id:'body',height:800,
    cabinet:{depthMm:400,panelThicknessMm:16,shelfCount:1}}]}))};

test('stdio profile confines discovery and dispatch and reuses compact drafts across tools',async t=>{
  const full=await session([],undefined,tools=>tools);
  assert.equal(full.length,30);
  const profile=await session([], 'measured',tools=>tools);
  const expected=full.filter(t=>t.name.includes('_measured_') || t.name.includes('_order'));
  assert.equal(expected.length,8);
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
