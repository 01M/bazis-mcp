import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseCabinetProbeOptions as parse} from '../scripts/cabinet-acceptance-options.mjs';
test('save only available with explicit separate acceptance scope',()=>{
  assert.equal(parse(['model','--authorize']).authorizeSave,false);
  assert.equal(parse(['model','--authorize','--drilled-cabinet']).authorizeSave,false);
  assert.deepEqual(parse(['model','--authorize','--accept-cabinet','--authorize-save','--spec','test.json']),
    {source:'model',stage:'acceptance',authorizeSave:true,specPath:'test.json'});
  for(const args of [[],['model','--accept-cabinet'],['model','--authorize','--accept-cabinet'],
    ['model','--authorize','--authorize-save'],['model','--authorize','--drilled-cabinet','--authorize-save'],
    ['model','--authorize','--accept-cabinet','--authorize-save','--spec']]) assert.throws(()=>parse(args));
});

test('MCP cabinet scope requires explicit build and save authorization',()=>{
  assert.equal(parse(['model','--authorize','--mcp-cabinet','--authorize-save']).stage,'mcp');
  assert.throws(()=>parse(['model','--authorize','--mcp-cabinet']));
});
