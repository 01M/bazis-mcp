// Independent, local verification of the BAZIS editor's reformatting.
// Compare a fresh reconstruction of the trusted checkout with the file,
// never blindly approve a digest supplied by the editor or manifest.
// No source execution, dynamic evaluation or parser dependency in BAZIS.
import ts from 'typescript';
import vm from 'node:vm';
import path from 'node:path';
import {check,same,read,hash,residentHostBundle,fileEvidence} from './local-preparation.mjs';
import {readSingleLinkFile} from './local-files.mjs';
import {isDeepStrictEqual} from 'node:util';
import {readEmptySeed} from './empty-seed.mjs';

export function verifyFormatting(expected,actual){
  const decode=b=>new TextDecoder('utf-8',{fatal:true,ignoreBOM:false}).decode(b);
  const a=decode(expected),b=decode(actual);
  if(expected.equals(actual))return;
  // Validate real JavaScript syntax without running it, then compare the
  // parser's complete node and token tree. Exact token spelling is required,
  // including literals, regex, operators, and template contents. AST shape
  // catches line-break-sensitive changes (return, postfix, async, etc.).
  // JSDoc is exposed by TypeScript as a node, not an executable token.
  // Permit only the observed EOL and indentation before leading stars;
  // preserve comment text, all other node kinds and all executable tokens.
  new vm.Script(a);new vm.Script(b);
  const parse=text=>ts.createSourceFile('host.js',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  const left=parse(a),right=parse(b);
  check(!left.parseDiagnostics.length&&!right.parseDiagnostics.length,'Host source parse failed.');
  const docText=s=>s.replace(/\r\n/g,'\n').replace(/\n[ \t]+(?=\*)/g,'\n');
  // Location lookup scans trivia and the line map. Only a mismatch needs it.
  function mismatch(kind,y){
    throw Error('Host '+kind+' differs at line '+(right.getLineAndCharacterOfPosition(y.getStart(right)).line+1));
  }
  function compare(x,y){
    if(x.kind!==y.kind)mismatch('source syntax',y);
    if(x.kind===ts.SyntaxKind.JSDocComment){
      if(docText(x.getText(left))!==docText(y.getText(right)))mismatch('JSDoc text',y);
      return;
    }
    const xc=x.getChildren(left),yc=y.getChildren(right);
    if(xc.length!==yc.length)mismatch('source structure',y);
    if(!xc.length){
      if(x.getText(left)!==y.getText(right))mismatch('source token',y);
      return;
    }
    for(let i=0;i<xc.length;i++)compare(xc[i],yc[i]);
  }
  compare(left,right);
}

export function verifyResidentSource(dir,manifest,revision){
  check(manifest.Revision===revision&&same(manifest.RunDirectory,dir)&&
    same(manifest.ModelPath,path.join(dir,'anchor.b3d'))&&same(manifest.ScriptPath,path.join(dir,'host.js'))&&
    typeof manifest.LaunchEmptyAuthorized==='boolean','Host source manifest identity differs.');
  const anchor=manifest.AnchorMode==='empty-seed'?readEmptySeed(manifest.ModelPath):
    read(manifest.ModelPath,64*1024*1024,{singleLink:true});
  check(isDeepStrictEqual(fileEvidence(anchor),manifest.AnchorFile),'Host anchor bytes differ.');
  const {script,plan}=residentHostBundle(dir,manifest.AnchorFile,revision,manifest.LaunchEmptyAuthorized,manifest.AnchorMode);
  const expected=Buffer.from(script,'utf8');
  check(hash(expected)===manifest.ScriptSha256,'Trusted host reconstruction differs.');
  // Only host.js passes through the editor. Require byte equality for the
  // complete checkout-built plan, even if the host itself is byte-identical.
  if(plan)check(readSingleLinkFile(path.join(dir,'measured-plan.js'),plan.length,{exactSize:true}).equals(plan),
    'Trusted measured plan reconstruction differs.');
  const actual=read(manifest.ScriptPath,16*1024*1024,{singleLink:true});
  if(hash(expected)!==hash(actual))verifyFormatting(expected,actual);
  return hash(actual);
}
