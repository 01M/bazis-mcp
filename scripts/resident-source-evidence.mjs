// Independent, local verification of the BAZIS editor's reformatting.
// Compare a fresh reconstruction of the trusted checkout with the file,
// never blindly approve a digest supplied by the editor or manifest.
// No source execution, dynamic evaluation or parser dependency in BAZIS.
import ts from 'typescript';
import vm from 'node:vm';
import path from 'node:path';
import {check,same,read,hash,residentHostSource,fileEvidence} from './local-preparation.mjs';
import {equivalent} from './reference-plan.mjs';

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
  function compare(x,y){
    check(x.kind===y.kind,'Host source syntax differs at line '+(right.getLineAndCharacterOfPosition(y.getStart(right)).line+1));
    if(x.kind===ts.SyntaxKind.JSDocComment){
      check(docText(x.getText(left))===docText(y.getText(right)),
        'Host JSDoc text differs at line '+(right.getLineAndCharacterOfPosition(y.getStart(right)).line+1));
      return;
    }
    const xc=x.getChildren(left),yc=y.getChildren(right);
    check(xc.length===yc.length,'Host source structure differs at line '+(right.getLineAndCharacterOfPosition(y.getStart(right)).line+1));
    if(!xc.length){
      check(x.getText(left)===y.getText(right),'Host source token differs at line '+(right.getLineAndCharacterOfPosition(y.getStart(right)).line+1));return;
    }
    for(let i=0;i<xc.length;i++)compare(xc[i],yc[i]);
  }
  compare(left,right);
}

export function verifyResidentSource(dir,manifest,revision){
  check(manifest.Revision===revision&&same(manifest.RunDirectory,dir)&&
    same(manifest.ModelPath,path.join(dir,'anchor.b3d'))&&same(manifest.ScriptPath,path.join(dir,'host.js'))&&
    typeof manifest.LaunchEmptyAuthorized==='boolean','Host source manifest identity differs.');
  const anchor=read(manifest.ModelPath,64*1024*1024,{singleLink:true});
  check(equivalent(fileEvidence(anchor),manifest.AnchorFile),'Host anchor bytes differ.');
  const expected=Buffer.from(residentHostSource(dir,manifest.AnchorFile,revision,manifest.LaunchEmptyAuthorized),'utf8');
  check(hash(expected)===manifest.ScriptSha256,'Trusted host reconstruction differs.');
  const actual=read(manifest.ScriptPath,16*1024*1024,{singleLink:true});
  if(hash(expected)!==hash(actual))verifyFormatting(expected,actual);
  return hash(actual);
}
