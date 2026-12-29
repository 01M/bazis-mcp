// Fixed synthetic coupons and local evidence intake. No native calls or RPC.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {createHash,randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {privateDirectory,readSingleLinkFile} from './local-files.mjs';
import {emptySeedPin} from './empty-seed.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {checkCards,dowelEndDepth} from './joinery-evidence.mjs';

export const flags={engineeringApproved:false,productionApproved:false,manufacturingBlankSizesVerified:false,attachmentVerified:false};
export const articles={connector:'KON 7x50 IB',dowel:'8x30'};
export const stock={material:'МДФ тестовый 16 мм',code:'LAB-MDF16'};

// Independent global predictions, +Z towards the front. Only the witnessed
// connector identity and dowel end depth vary. Never infer depth from readback.
export function specimen(edited=false,cards) {
  if (cards !== undefined) checkCards(cards);
  const depthMm=cards ? dowelEndDepth(cards) : 22;
  const panels=[],sites=[],joints=[];
  for (const [index,id] of ['D187L','D187R','D219L','D219R'].entries()) {
    const left=id.endsWith('L'), sign=left?1:-1, depth=Number(id.slice(1,4));
    const base=256*index, seam=base+(left?16:176), y=left?8:120;
    const outer=seam-sign*16, start=left?seam:base;
    const receiverId=id+(left?'/side-left':'/side-right'),identity=id+(left?'/bottom':'/top');
    panels.push({identity:receiverId,faceSizeMm:[depth,128],panelOriginMm:[Math.max(outer,seam),0,0],
      worldMinMm:[Math.min(outer,seam),0,0],worldMaxMm:[Math.max(outer,seam),128,depth],
      localX:[0,0,1],localY:[0,1,0],localZ:[-1,0,0]},
    {identity,faceSizeMm:[176,depth],panelOriginMm:[start,y-8,depth],
      worldMinMm:[start,y-8,0],worldMaxMm:[start+176,y+8,depth],
      localX:[1,0,0],localY:[0,0,-1],localZ:[0,1,0]});
    const offsetsMm=[37,depth-54],dowelOffsetsMm=[69,edited&&id==='D219L'?101:depth-86];
    joints.push({receiverId,identity,offsetsMm,dowelOffsetsMm});
    for (const kind of Object.keys(articles)) {
      const screw=kind==='connector';
      for (const [i,offset] of (screw?offsetsMm:dowelOffsetsMm).entries()) {
        const z=depth-offset;
        const bore=(panelId,x,dx,d,t,drillMode=2)=>({panelId,at:[x,y,z],axis:[dx,0,0],d,t,drillMode});
        sites.push({id:id+'/'+kind+'/'+(i+1),kind,article:cards ? cards[kind].article : articles[kind],
          panelIds:[receiverId,identity],seam:[seam,y,z],
          bores:[screw?bore(receiverId,outer,sign,8,16,1):bore(receiverId,seam,-sign,8,10),
            bore(identity,seam,sign,screw?5:8,screw?35:depthMm)]});
      }
    }
  }
  return {stock,panels,sites,recipe:{workshopHardware:{joints}}};
}

export const hash=data=>createHash('sha256').update(data).digest('hex');
export const json=data=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
const check=(pass,message)=>{if(!pass)throw Error(message);};
const validId=id=>typeof id==='string' && /^joinery-[a-f0-9]{32}$/.test(id);
const pin=s=>typeof s==='string' && /^[a-f0-9]{64}$/.test(s);
const ttl=60*60*1000;
const start='Start-JoineryProbe.b3d',run='Run-JoineryProbe.js',inspect='edited/Inspect-Edited.js';
const readFile=file=>readSingleLinkFile(file,128*1024*1024);
const present=file=>fs.lstatSync(file,{throwIfNoEntry:false})!==undefined;
const source=name=>fs.readFileSync(new URL(name,import.meta.url),'utf8').replace(/\r\n?/g,'\n');

export function probeArguments(args) {
  const opts={};
  for (let i=0;i<args.length;i++) {
    const key=args[i];
    check(!Object.hasOwn(opts,key),'Duplicate option');
    if (['--authorize-lab','--authorize-save'].includes(key)) opts[key]=true;
    else {
      check(['--revision','--mode','--seed-sha256','--reference','--connector-sha256','--dowel-sha256'].includes(key),'Unknown option');
      opts[key]=args[++i];
    }
  }
  check(opts['--authorize-lab']===true && opts['--authorize-save']===true,'Separate local and save authorization required');
  const mode=opts['--mode'],revision=opts['--revision'],seedSha256=opts['--seed-sha256'];
  check(/^[a-f0-9]{40}$/.test(revision) && pin(seedSha256),'Supply exact revision and seed pin');
  const replay=mode==='f3d';
  check(replay || mode==='reference','Unsupported mode');
  const referenceId=opts['--reference']??null;
  const sourcePins=replay?{connector:opts['--connector-sha256'],dowel:opts['--dowel-sha256']}:null;
  check(replay?validId(referenceId)&&Object.values(sourcePins).every(pin)&&sourcePins.connector!==sourcePins.dowel:
    Object.keys(opts).length===5,'Supply a verified reference and two distinct pins for f3d only');
  return {revision,mode,seedSha256,referenceId,sourcePins};
}

// A vm.Script has no access to the editor's lexical scope. Receive the API
// explicitly, including live accessors for the document after native loads.
function probeBody(edited,cards) {
  const evidence=source('./joinery-evidence.mjs').replace(/^export /gm,'');
  const files=source('./local-files.mjs').split('export function ensureLocalLab(')[0]
    .replace(/^import .*;$/gm,'').replace(/^export /gm,'');
  const code=[
    "(env => { 'use strict';",
    'const {grant,require,Buffer,process,Date,globalThis,apiVersion,fastenerOperations,objectData,geometry3d,',
    'materialData,objects3d,objectTypeChecker,historyOperations,modelIOOperations,currentFileData}=env;',
    "const fs=require('fs'),path=require('path'),{createHash}=require('crypto');",
    'const {privateDirectory,readSingleLinkFile}=(()=>{',files,'return {privateDirectory,readSingleLinkFile};})();',
    'const evidence=(()=>{',evidence,'return {checkCards,dowelClearance,checkSnapshot,compareSnapshots};})();',
    source('../bridge/joinery-probe-runtime.js'),source('../bridge/joinery-probe-controller.js'),
    'const scope=JSON.parse('+JSON.stringify(JSON.stringify({edited,bench:specimen(edited,cards)}))+');',
    'runJoineryProbe({...scope,grant},evidence);','})',''
  ].join('\n');
  new vm.Script(code,{filename:'joinery-body.js'});
  return Buffer.from(code);
}

// The manifest itself is pinned in each entry. Replacing a body together
// with its local digest must not authorize it, even before external review.
export function probeBundle(grant,cards) {
  const digest=data=>({bytes:data.length,sha256:hash(data)});
  const body=probeBody(false,cards),editBody=grant.mode==='f3d'?probeBody(true,cards):null;
  const manifest=Buffer.from(JSON.stringify({grant:digest(Buffer.from(JSON.stringify(grant))),
    body:digest(body),editBody:editBody?digest(editBody):null}));
  const loader=source('../bridge/joinery-probe-entry.js').trimEnd();
  function entry(edited) {
    const code=loader+'('+JSON.stringify(grant.dir)+','+edited+','+JSON.stringify(digest(manifest))+');\n';
    new vm.Script(code,{filename:edited?inspect:run});
    return Buffer.from(code);
  }
  return {'manifest.json':manifest,[run]:entry(false),'joinery-body.js':body,
    ...(editBody?{[inspect]:entry(true),'edited/joinery-body.js':editBody}:{})};
}

// Keep the TypeScript parser out of preparation, the native VM and pure
// source-only tests. A changed entry must pass the same parser as host.js.
const require=createRequire(import.meta.url);
function verifyEntry(expected,actual) {
  if(!expected.equals(actual)) require('./resident-source-evidence.mjs').verifyFormatting(expected,actual);
}
export function verifyProbeSources(grant,cards,read,compare=verifyEntry) {
  const bundle=probeBundle(grant,cards);
  for(const [name,expected] of Object.entries(bundle)) {
    const actual=read(name);
    if(name===run||name===inspect) compare(expected,actual);
    else check(expected.equals(actual),'Changed '+name);
  }
}

function referencePin(read) {
  return Object.fromEntries(['receipt.json','witness.json','export.xml'].map(name=>[name,hash(read(name))]));
}

// Production callers take only the current private working directory and
// current clean revision. Tests use isolated scratch files and a mock version.
export function prepareProbe(args,root,revision,seed,reference) {
  const options=probeArguments(args);
  check(options.revision===revision,'Wrong revision');
  privateDirectory(root);
  const seedPin=emptySeedPin(seed);
  check(seedPin.sha256===options.seedSha256,'Seed pin mismatch');
  const cardsData=readFile(path.join(root,'cards.json'));
  const cards=json(cardsData);
  checkCards(cards);
  const input={'cards.json':cardsData,[start]:seed,'anchor.b3d':seed};
  let referenceFiles=null;
  if (options.mode==='f3d') {
    check(reference?.grant.mode==='reference' && reference.grant.probeId===options.referenceId &&
      reference.grant.revision===revision && reference.grant.cardsSha256===hash(cardsData) &&
      reference.grant.seedSha256===seedPin.sha256,'Reference scope mismatch');
    referenceFiles=referencePin(reference.read);
    for (const [kind,expected] of Object.entries(options.sourcePins)) {
      const leaf=kind+'.f3d',data=readFile(path.join(root,leaf));
      check(hash(data)===expected,'Source pin mismatch');
      input[leaf]=data;
    }
  }
  const base=path.join(root,'evidence');
  if (!present(base)) fs.mkdirSync(base);
  privateDirectory(base);
  const probeId='joinery-'+randomUUID().replaceAll('-',''),dir=path.join(base,probeId);
  const issuedAt=Date.now();
  const grant={...options,probeId,dir,issuedAt,expiresAt:issuedAt+ttl,authorizeLab:true,authorizeSave:true,
    cardsSha256:hash(cardsData),referenceFiles,...flags};
  const bundle=probeBundle(grant,cards);
  fs.mkdirSync(dir);
  privateDirectory(dir);
  fs.mkdirSync(path.join(dir,'export'));
  if (options.mode==='f3d') fs.mkdirSync(path.join(dir,'edited'));
  Object.assign(input,bundle,{'grant.json':JSON.stringify(grant)});
  for (const [name,data] of Object.entries(input)) {
    const file=path.join(dir,name);
    privateDirectory(path.dirname(file));
    fs.writeFileSync(file,data,{flag:'wx'});
    check(hash(readFile(file))===hash(data),'Changed preparation file');
  }
  return [path.join(dir,start),path.join(dir,run)];
}

export function readAttempt(id,root=process.cwd(),revision=currentCleanRevision({includeUntracked:true}),{closedReview=false}={}) {
  check(validId(id),'Invalid probe ID');
  const dir=privateDirectory(path.join(root,'evidence',id));
  const read=name=>{
    check(/^(edited\/|export\/)?[\w.-]+$/.test(name),'Invalid evidence leaf');
    return readFile(path.join(dir,name));
  };
  const load=name=>json(read(name));
  for (const leaf of ['failure.json','revoked.json','edited/failure.json','edited/revoked.json'])
    check(!present(path.join(dir,leaf)),'Failed or revoked attempt');
  check(present(path.join(dir,'edited/probe-attempted'))===present(path.join(dir,'edited/receipt.json')),
    'Incomplete edited inspection');
  const grant=load('grant.json'),receipt=load('receipt.json'),cards=load('cards.json');
  const replay=grant.mode==='f3d';
  // The standalone CLI can recheck the closed end-first reference. This
  // never authorizes a transfer and still rebuilds all source bytes below.
  const archived=closedReview && grant.mode==='reference' &&
    grant.revision==='904e37f61483d9c5e1e1e0743dc544aa33f60cfb';
  check(grant.probeId===id && grant.dir===dir && (grant.revision===revision || archived) && /^[a-f0-9]{40}$/.test(revision) &&
    grant.authorizeLab===true && grant.authorizeSave===true && grant.expiresAt-grant.issuedAt===ttl &&
    grant.issuedAt<=Date.now() && Number.isSafeInteger(grant.issuedAt),'Wrong attempt scope');
  checkCards(cards);
  check(grant.cardsSha256===hash(read('cards.json')) && grant.seedSha256===emptySeedPin(read(start)).sha256 &&
    grant.seedSha256===hash(read('anchor.b3d')),'Changed input');
  if (replay) {
    check(validId(grant.referenceId) && grant.referenceId!==id && grant.sourcePins.connector!==grant.sourcePins.dowel,'Invalid replay');
    for (const k of Object.keys(articles)) check(hash(read(k+'.f3d'))===grant.sourcePins[k],'Changed source');
    const parent=privateDirectory(path.join(root,'evidence',grant.referenceId));
    check(isDeepStrictEqual(grant.referenceFiles,referencePin(name=>readFile(path.join(parent,name)))),'Changed reference');
  } else check(grant.mode==='reference' && grant.referenceId===null && grant.sourcePins===null,'Invalid reference');
  const grantSha256=hash(read('grant.json'));
  check(grantSha256===receipt.grantSha256 &&
    grantSha256===hash(JSON.stringify(grant)),'Changed grant');
  verifyProbeSources(grant,cards,read);
  for (const key of Object.keys(flags)) check(grant[key]===false && receipt[key]===false,'Approval forbidden');
  const model=read('export/'+id+'.b3d');
  check(model.subarray(0,4).toString()==='BZ85' && hash(model)===receipt.modelSha256 &&
    hash(read('candidate.b3d'))===receipt.modelSha256 && receipt.modelSha256!==grant.seedSha256,'Wrong model');
  check(receipt.probeId===id && receipt.revision===grant.revision && receipt.route===grant.mode &&
    receipt.api===9 && receipt.dialogs===(replay?0:2) && receipt.cleanStop===true && receipt.publishedFile===true &&
    receipt.anchorRestored===true && receipt.independentReadback===true && receipt.candidateReopened===true &&
    receipt.publishedReopened===true,'Incomplete receipt');
  for (const kind of Object.keys(articles)) check(isDeepStrictEqual(load('selection-'+kind+'.json'),
    receipt.selections[kind]),'Selection changed');
  let last=grant.issuedAt;
  for (const marker of ['probe-attempted','save-attempted',...(present(path.join(dir,'edited/receipt.json'))?['edited/probe-attempted']:[])]) {
    const row=load(marker);
    check(row.grantSha256===grantSha256 && row.probeId===id && Number.isSafeInteger(row.at) &&
      row.at>=last && row.at<grant.expiresAt && row.at<=Date.now(),'Invalid attempt marker');
    last=row.at;
  }
  return {dir,grant,receipt,cards,read};
}
