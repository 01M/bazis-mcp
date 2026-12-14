import {property} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import ts from 'typescript';
import {verifyFormatting,verifyResidentSource} from '../scripts/resident-source-evidence.mjs';
import {prepareResidentHost,newRun,hash} from '../scripts/local-preparation.mjs';

test('independent source verification permits formatting but not executable token or ASI changes',()=>{
 const code='const a=(()=>{\n// comment\nconst near=(a,b)=>Math.abs(a-b)<0.001;\nreturn {near};\n})();\n';
 const formatted='const a = (() => {\r\n\t// comment\r\n\tconst near = (a, b) => Math.abs(a - b) < 0.001;\r\n\treturn { near };\r\n})();\r\n';
 assert.doesNotThrow(()=>verifyFormatting(Buffer.from(code),Buffer.from('\uFEFF'+formatted)));
 for(const change of [formatted.replace('0.001','0.01'),formatted.replace('a - b','a + b'),formatted.replace('return { near }','return\n { near }'),formatted.replace('Math.abs','Math.floor'),formatted+'\na.near(0,0);']){
   assert.throws(()=>verifyFormatting(Buffer.from(code),Buffer.from(change)));
 }
 for(const [a,b] of [['const x="a b";','const x="ab";'],['const x=/a b/;','const x=/ab/;'],['const x=`a b`;','const x=`ab`;'],['function f(){return 1;}','function f(){return\n1;}']])
   assert.throws(()=>verifyFormatting(Buffer.from(a),Buffer.from(b)));
 assert.throws(()=>verifyFormatting(Buffer.from(code),Buffer.from([0xff])));
});
test('trusted complete host reconstruction accepts actual spacing edits and rejects changed code or manifest',()=>{
 const root=fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(),'bazis-source-')));
 try{
   const revision='a'.repeat(40),dir=newRun(root,'host-'),h=prepareResidentHost(dir,Buffer.from('anchor model'),revision);
   const original=fs.readFileSync(h.ScriptPath,'utf8');
   // The observed BAZIS formatter changes spaces around operators and
   // indentation. Exercise an independent formatter over the complete bundle
   // without changing tokens (TypeScript formatting edits, not printer).
   const sf=ts.createSourceFile('host.js',original,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
   assert.equal(sf.parseDiagnostics.length,0);
   // Reproduce both comment differences reported from the actual BAZIS host.
   let comments=0;
   const formatted=original.replace('const productPlanner=(()=>{','const productPlanner = (() => {').replace('const near=(a,b)=>','const near = (a, b) => ')
     .replace(/\/\*\*[\s\S]*?\*\//g,doc=>{
       if(!/^\/\*\* (Independent width oracle|Absolute reference width oracle)/.test(doc))return doc;
       comments++;return doc.replace(/\n(?= \*)/g,'\r\n\t');
     });
   assert.equal(comments,2,'Both observed JSDoc comments must be exercised.');
   fs.writeFileSync(h.ScriptPath,formatted);
   assert.equal(verifyResidentSource(dir,h,revision),hash(formatted));
   fs.writeFileSync(h.ScriptPath,formatted.replace('Math.abs(a-b)<0.001','Math.abs(a-b)<0.002'));
   assert.throws(()=>verifyResidentSource(dir,h,revision),/source token differs/);
   assert.throws(()=>verifyResidentSource(dir,{...h,ScriptSha256:hash(fs.readFileSync(h.ScriptPath))},revision),/reconstruction differs/);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('BAZIS JSDoc indentation and CRLF changes are accepted, but text and executable tokens are not',()=>{
 const original='/** Independent width oracle. The initial 80–100% range is a draft scope,\n * not a manufacturer limit.\n */\nfunction f(x){return x<2;}\n';
 const formatted=original.replace(/\n(?= \*)/g,'\r\n\t').replace('f(x){return x<2;}','f(x) { return x < 2; }');
 assert.doesNotThrow(()=>verifyFormatting(Buffer.from(original),Buffer.from(formatted)));
 for(const change of [formatted.replace('draft scope','changed scope'),formatted.replace('x < 2','x < 3'),formatted.replace('return x','return\nx')])
   assert.throws(()=>verifyFormatting(Buffer.from(original),Buffer.from(change)));
});

test('property: editor whitespace and JSDoc variants preserve tokens; semantic changes fail',()=>{
  property('editor-formatting',64,r=>{
    const n=r.int(1,999),indent=' '.repeat(r.int(0,8)),nl=r.pick(['\n','\r\n']);
    const original='/** Width oracle.\n * Keep source.\n */\nfunction f(x){return x<'+n+';}\n';
    const formatted=['/** Width oracle.',indent+' * Keep source.',indent+' */','function f(x) { return x < '+n+'; }',''].join(nl);
    const encoded=Buffer.from((r.pick([true,false])?'\uFEFF':'')+formatted);
    assert.doesNotThrow(()=>verifyFormatting(Buffer.from(original),encoded));
    for(const bad of [formatted.replace('Keep source','Change source'),formatted.replace('x < '+n,'x < '+(n+1)),formatted.replace('return x','return\nx')])
      assert.throws(()=>verifyFormatting(Buffer.from(original),Buffer.from(bad)));
  });
});
