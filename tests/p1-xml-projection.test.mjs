import {reconcileVerifiedP1Faces,P1_FACE_XML_SCOPE} from '../scripts/p1-resident/p1-xml-face-evidence.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {projectVerifiedP1,reconcileVerifiedP1} from '../scripts/p1-resident/p1-xml-projection.mjs';
import {reconcileSectionXmlRows} from '../scripts/section-xml-match.mjs';

function fixture(){
 const sha='a'.repeat(64),candidate={sha256:sha,bytes:19}; const ids=['partition-1','side-right',...Array.from({length:7},(_,i)=>'body'+i),...Array.from({length:5},(_,i)=>'p1-wall:'+i)];
 const square=[[0,0],[100,0],[100,100],[0,100]];
 const rows=ids.map((id,i)=>({id:''+i,kind:'panel',sectionId:id,name:'panel '+i,numbering:{ArtPos:''+(i+1),Designation:''},size:[100,100,16],
 panel:{material:'board\r001',thickness:16,texture:0,face:0,cuts:[],bent:false,plastics:[], contour:square.map((p,j)=>({type:'line',start:p,end:square[(j+1)%4]})),bands:[]}}));
 rows.push({id:'14',sectionId:'p1-runner',kind:'purchasedAssembly'},{id:'14/0',kind:'fastener'},{id:'15',kind:'fastener',sectionId:'p1-fitting:a'},{id:'16',kind:'fastener'});
 const hole=(panel,fitting,i)=>({panel:''+panel,fitting,localEntry:[i%50,Math.floor(i/50)+1,0],localDirection:[0,0,1],drillMode:2,depthMm:10,diameterMm:2});
 const bores=[...Array.from({length:58},(_,i)=>hole(i%9,'16',i)),...Array.from({length:4},(_,i)=>hole(i%2,'14/0',i)),...Array.from({length:98},(_,i)=>hole(9+i%5,'15',i))];
 return {status:'P1ReadOnlyReopened',stage:'complete',productionApproved:false,candidateFile:candidate,payloadSha256:sha,identity:{candidate:{...candidate},manifestSha256:sha,reportSha256:sha,payloadSha256:sha},snapshot:{panels:14,rows,bores}};
}
const face=(Side)=>({Material:'cover\r007',MaterialWidth:-1,Side,TextureOrientation:0,Thickness:.5});
function veneerFixture(){
 const r=fixture();
 [2,2,1,2,2].forEach((n,i)=>{
  const panel=r.snapshot.rows[9+i];
  panel.panel.plastics=Array.from({length:n},(_,j)=>face(j));
  panel.size[2]=16+.5*n; panel.numbering.Designation='P1.WALL.d'+i;
 });
 return r;
}
const xmlRows=({panels,holes})=>panels.map(p=>({Name:p.name,Position:p.articlePosition,Designation:p.designation,Quantity:1,
 Material:'board',MaterialCode:'001',CoreThicknessMm:16,TotalThicknessMm:p.size[2],FinishedLengthMm:100,FinishedWidthMm:100,
 EdgeCountPerPanel:p.bands,VeneerCountPerPanel:p.veneers,nativeHoles:holes.filter(h=>h.panelId===p.id)}));
test('projects 14 panels / 160 bores and keeps stock zero-veneer route',()=>{
const f=fixture(),ok=projectVerifiedP1(f,()=>true);
assert.ok(ok.eligible&&ok.panels.length===14&&ok.holes.length===160&&ok.productionApproved===false,'positive');
const xml=xmlRows(ok);
assert.ok(reconcileSectionXmlRows(ok.panels,ok.holes,xml).ok,'actual XML row matcher');
xml[0].nativeHoles=xml[0].nativeHoles.slice(1);
assert.ok(!reconcileSectionXmlRows(ok.panels,ok.holes,xml).ok,'runner bore lost');
});
test('requires independently authenticated intake',()=>assert.equal(projectVerifiedP1(fixture(),()=>false).code,'UNVERIFIED_P1_SOURCE'));
for (const [edit,code] of [
 [r=>r.candidateFile.bytes++,'UNVERIFIED_P1_SOURCE'],
 [r=>r.snapshot.rows[0].panel.plastics.push({}),'UNSUPPORTED_P1_VENEER'],
 [r=>r.snapshot.rows[0].panel.material='bare','UNSUPPORTED_P1_MATERIAL'],
 [r=>r.snapshot.rows[0].panel.contour[0].type='arc','UNSUPPORTED_P1_CONTOUR'],
 [r=>r.snapshot.bores[0].drillMode=1,'UNSUPPORTED_P1_BORE'],
 [r=>r.snapshot.bores[58].panel='3','INVALID_P1_BORE_OWNER'],
 [r=>r.snapshot.bores[58].fitting='missing','INVALID_P1_BORE_OWNER'],
 [r=>r.snapshot.bores[1]=r.snapshot.bores[0],'DUPLICATE_P1_BORE'],
 [r=>r.snapshot.bores.pop(),'WRONG_P1_INVENTORY'],
 [r=>r.snapshot.rows[1].id=r.snapshot.rows[0].id,'INVALID_P1_ROW_ID']
]) {test(code,()=>{const r=fixture();edit(r);assert.equal(projectVerifiedP1(r,()=>true).code,code);});}

test('mixed five kept drawer parts use actual finish/core values, not XML placement proof',()=>{
 const r=veneerFixture(), p=projectVerifiedP1(r,()=>true), xml=xmlRows(p);
 assert.deepEqual(p.panels.slice(9).map(d=>d.veneers),[2,2,1,2,2]);
 assert.deepEqual(p.panels.slice(9).map(d=>d.size[2]),[17,17,16.5,17,17]);
 const answer=reconcileVerifiedP1(r,()=>true,xml);
 assert.ok(answer.ok);
 for(const k of ['xmlFinishPlacementVerified','xmlFinishMaterialVerified','nativeSpecificationCompared','productionApproved'])
  assert.equal(answer[k],false,k);
 assert.throws(()=>reconcileSectionXmlRows(p.panels,p.holes,xml),/manufacturing profile/);
 assert.equal(reconcileVerifiedP1(r,()=>false,xml).ok,false);
 for(const [key,value] of [['VeneerCountPerPanel',1],['TotalThicknessMm',16],['CoreThicknessMm',17],['Designation','P1.WALL.wrong']]){
  const altered=structuredClone(xml); altered[9][key]=value;
  assert.equal(reconcileVerifiedP1(r,()=>true,altered).ok,false,key);
 }
});
test('opposite face / same count and thickness cannot occupy one export position',()=>{
 const r=veneerFixture();
 const a=r.snapshot.rows[9], b=r.snapshot.rows[11];
 a.panel.plastics=[face(0)];a.size[2]=16.5;
 const left=r.snapshot.bores.filter(h=>h.panel===a.id), right=r.snapshot.bores.filter(h=>h.panel===b.id);
 assert.equal(left.length,right.length);
 right.forEach((h,i)=>h.localEntry=left[i].localEntry.slice());
 const grouped=()=>{const p=projectVerifiedP1(r,()=>true), xml=xmlRows(p);xml[11].Position=xml[9].Position;return xml;};
 assert.equal(reconcileVerifiedP1(r,()=>true,grouped()).ok,true);
 for(const changed of [{Side:1},{Material:'other'},{MaterialWidth:1250},{TextureOrientation:1}]){
  b.panel.plastics=[{...face(0),...changed}];
  const result=reconcileVerifiedP1(r,()=>true,grouped());
  assert.equal(result.ok,false,JSON.stringify(changed));
  assert.match(result.issues.join(' '),/incompatible model profiles/);
 }
});
test('rejects unknown / unsupported or unaccounted face data rather than dropping it',()=>{
 for(const mutation of [
  p=>p.plastics[0].Side=2,p=>p.plastics[1].Side=0,
  p=>delete p.plastics[0].TextureOrientation,p=>p.plastics[0].NewField=1,
  p=>p.plastics[0].Thickness=0,p=>p.plastics[0].MaterialWidth=-2,
  p=>p.plastics[0].Material='',p=>p.plastics[0].Thickness=.8]){
  const r=veneerFixture();mutation(r.snapshot.rows[9].panel);
  assert.equal(projectVerifiedP1(r,()=>true).code,'UNSUPPORTED_P1_VENEER');
 }
});

const scoped={mapping:P1_FACE_XML_SCOPE};
function faceEvidence(veneer){
 return {tag:veneer.Side===0?'ОблицовкаПласти1':'ОблицовкаПласти2',layers:[{tag:'Пласть',fields:Object.entries({
 'Наименование':'cover','Код':'007','Длина':'100','Ширина':'100',
 'Длина_детали_без_облицовки':'99','Ширина_детали_без_облицовки':'99',
 'Длина_готовой_детали':'100','Ширина_готовой_детали':'100',
 'ОриентацияТекстуры':veneer.TextureOrientation===1?'Горизонтальная':'Вертикальная',
 'Толщина':'0,5','Количество':'1'}).map(([tag,text])=>({tag,text}))}]};
}
function facesFixture(grouped=false){
 const r=veneerFixture();
 r.snapshot.rows.slice(9,14).forEach(p=>p.panel.plastics.forEach(v=>v.TextureOrientation=v.Side+1));
 if(grouped){
  const [a,b]=[r.snapshot.rows[9],r.snapshot.rows[10]];
  const left=r.snapshot.bores.filter(h=>h.panel===a.id), right=r.snapshot.bores.filter(h=>h.panel===b.id);
  assert.equal(left.length,right.length);
  right.forEach((h,i)=>h.localEntry=left[i].localEntry.slice());
 }
 const p=projectVerifiedP1(r,()=>true), xml=xmlRows(p);
 for(const [i,row] of xml.entries())row.FaceGroups=p.panels[i].manufacturingProfile.veneerDetails.map(faceEvidence);
 if(grouped){xml.splice(10,1); xml[9].Quantity=2;}
 return {r,xml};
}
test('maps both historical faces and keeps raw dimensions/texture without approving native XML',()=>{
 const {r,xml}=facesFixture(); xml[0].FaceGroups=[{tag:'ОблицовкаПласти1',layers:[]},{tag:'ОблицовкаПласти2',layers:[]}];
 const result=reconcileVerifiedP1Faces(r,()=>true,xml,scoped);
 assert.equal(result.ok,true,JSON.stringify(result.issues));
 assert.equal(result.rows[9].faces[0].rawFields['Длина_детали_без_облицовки'],'99');
 assert.deepEqual(result.rows[9].faces.map(f=>[f.nativeSide,f.nativeTexture]),[[0,1],[1,2]]);
 for(const f of ['nativeSpecificationCompared','xmlFinishPlacementVerified','xmlFinishMaterialVerified','productionApproved'])
  assert.equal(result[f],false);
 assert.equal(reconcileVerifiedP1Faces(r,()=>true,xml).ok,false);
 assert.equal(reconcileVerifiedP1Faces(r,()=>false,xml,scoped).ok,false);
});
test('grouped row has one layer per face per panel, not one layer per XML row',()=>{
 const {r,xml}=facesFixture(true);
 const result=reconcileVerifiedP1Faces(r,()=>true,xml,scoped);
 assert.equal(result.ok,true,JSON.stringify(result.issues));
 const g=result.rows[9];
 assert.equal(g.panelQuantity,2);assert.equal(g.faceLayersPerPanel,2);assert.equal(g.expandedFaceLayerCount,4);
 g.faces.forEach(f=>assert.equal(f.layerQuantityPerPanel,1));
});
test('unknown, omitted, repeated or inconsistent XML face evidence fails closed',()=>{
 const patch=(row,k,value)=>row.FaceGroups[0].layers[0].fields.find(f=>f.tag===k).text=value;
 for(const edit of [
  row=>delete row.FaceGroups,row=>row.FaceGroups.pop(),row=>row.FaceGroups[1]=row.FaceGroups[0],
  row=>row.FaceGroups[0].layers.push(row.FaceGroups[0].layers[0]),row=>row.FaceGroups[0].tag='ОблицовкаПласти3',
  row=>row.FaceGroups[0].layers[0].fields[1]=row.FaceGroups[0].layers[0].fields[0],
  row=>row.FaceGroups[0].layers[0].fields[1].tag='unexpected',
  row=>patch(row,'Количество','2'),row=>patch(row,'Толщина','0.7'),row=>patch(row,'Код','008'),
  row=>patch(row,'Наименование','different'),row=>patch(row,'ОриентацияТекстуры','unknown'),
  row=>patch(row,'ОриентацияТекстуры','Вертикальная')
 ]){
  const {r,xml}=facesFixture();edit(xml[9]);
  assert.equal(reconcileVerifiedP1Faces(r,()=>true,xml,scoped).ok,false,edit.toString());
 }
 const {r,xml}=facesFixture();
 r.snapshot.rows[9].panel.plastics[0].TextureOrientation=0;
 assert.equal(reconcileVerifiedP1Faces(r,()=>true,xml,scoped).ok,false);
});

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {before} from '../scripts/p1-resident/xml-export-intake.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const fingerprint=bytes=>({sha256:sha(bytes),bytes:bytes.length});
const tag=(name,value)=>value==null?'':'<'+name+'>'+String(value)+'</'+name+'>';
function renderXml(rows){
 const panels=rows.map(row=>{
  const bore=h=>tag('Отверстие',tag('Тип','Глухое')+tag('Диаметр',h.diameterMm)+tag('Глубина',h.depthMm)+
    ['X','Y','Z'].map((a,i)=>tag('Позиция'+a,h.localEntry[i])+tag('Направление'+a,h.localDirection[i])).join(''));
  const face=g=>tag(g.tag,g.layers.map(p=>tag(p.tag,p.fields.map(f=>tag(f.tag,f.text)).join(''))).join(''));
  return tag('Объект',tag('ТипОбъекта','Панель')+tag('Наименование',row.Name)+tag('Позиция',row.Position)+
   tag('Обозначение',row.Designation)+tag('Количество',row.Quantity)+
   tag('ОсновнойМатериал',tag('Наименование',row.Material)+tag('Код',row.MaterialCode)+tag('Толщина',row.CoreThicknessMm))+
   tag('ОбщаяТолщина',row.TotalThicknessMm)+tag('Длина_готовой_детали',row.FinishedLengthMm)+
   tag('Ширина_готовой_детали',row.FinishedWidthMm)+tag('Отверстия',row.nativeHoles.map(bore).join(''))+
   row.FaceGroups.map(face).join(''));
 });
 return '<?xml version="1.0" encoding="UTF-8"?>'+tag('Проект',tag('Изделие',tag('Количество',1)+tag('СписокЭлементов',panels.join(''))));
}
const invoke=promisify(execFile);
async function compareDocuments(t,modelBytes,reportBytes,documents){
 const dir=fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()),'synthetic-p1-entry-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const exportDir=path.join(dir,'private-export');fs.mkdirSync(exportDir);
 const candidate=path.join(dir,'mock-candidate.b3d'), report=path.join(dir,'mock-reopen.json');
 fs.writeFileSync(candidate,modelBytes);fs.writeFileSync(path.join(exportDir,'export-copy.b3d'),modelBytes);
 fs.writeFileSync(report,reportBytes);
 const {admission,admissionSha256}=before(candidate,report,sha(reportBytes),exportDir);
 const adm=path.join(dir,'mock-admission.json');fs.writeFileSync(adm,JSON.stringify(admission)+'\n');
 const xmlFile=path.join(exportDir,'export.xml'), entry=fileURLToPath(new URL('../scripts/p1-resident/compare-bound-p1-xml.mjs',import.meta.url));
 const results=[];
 for(const [doc,trustedXml=sha(Buffer.from(doc))] of documents){
  fs.writeFileSync(xmlFile,doc);
  try{
   const output=await invoke(process.execPath,[entry,adm,admissionSha256,trustedXml],{encoding:'utf8',timeout:20000,windowsHide:true});
   results.push({...output,status:0});
  }catch(error){
   if(error.signal||error.killed||![1,2].includes(error.code))throw error;
   results.push({stdout:error.stdout,stderr:error.stderr,status:error.code});
  }
 }
 return results;
}
test('real CLI parses pinned UTF-8 bytes and rejects repinned invalid/changed documents',async t=>{
 const {r,xml}=facesFixture(true);
 const valid=renderXml(xml);
 const modelBytes=Buffer.from('synthetic mock candidate bytes for CLI-only test'),mockFile=fingerprint(modelBytes);
 const reportBytes=Buffer.from(JSON.stringify({...r,schemaVersion:1,engineeringApproved:false,mechanicalTravelVerified:false,
  historicalMeshVerified:false,candidateFile:mockFile,finalCandidateFile:mockFile,identity:{...r.identity,candidate:mockFile}}));
 // Independent export directories permit two concurrent comparisons. Keep
 // the stale pin on the same admitted copy and drain both before cleanup.
 const results=await Promise.allSettled([
  compareDocuments(t,modelBytes,reportBytes,[
   [valid],[valid+' ',sha(Buffer.from(valid))],
   [valid.replace('<Код>007</Код>','<Код>008</Код>')],
   [valid.replace('<Проект>','<!DOCTYPE Проект [<!ENTITY x "no">]><Проект>')]
  ]),
  compareDocuments(t,modelBytes,reportBytes,[
   [valid.replace('<ОблицовкаПласти1>','<ОблицовкаПласти1 attr="unsupported">')],
   [valid.replace('<Код>007</Код>','<Код>007</Код><Код>007</Код>')],
   [valid.replace('<Количество>1</Количество>','<Количество>1</Количество><Количество>1</Количество>')],
   [valid.replaceAll('ОблицовкаПласти1','ОблицовкаПласти3')]
  ])
 ]);
 for(const r of results)if(r.status==='rejected')throw r.reason;
 const [[positive,changed,repinnedFace,dtd],[attribute,duplicateCode,duplicateQuantity,unknownFace]]=results.map(r=>r.value);
 assert.equal(positive.status,0,positive.stderr||positive.stdout);
 const out=JSON.parse(positive.stdout);
 assert.equal(out.binding.xmlFile.sha256,sha(Buffer.from(valid)));
 assert.equal(out.pinnedXmlFieldsMatched,true);assert.equal(out.activeModelMachineVerified,false);
 assert.equal(out.nativeFormatAccepted,false);assert.equal(out.productionApproved,false);
 assert.ok(out.compared.rows.some(r=>r.panelQuantity===2&&r.expandedFaceLayerCount===4));
 assert.equal(changed.status,1);assert.match(changed.stderr,/Trusted XML SHA-256 differs/);
 assert.equal(repinnedFace.status,2,repinnedFace.stderr||repinnedFace.stdout);
 assert.equal(JSON.parse(repinnedFace.stdout).compared.code,'P1_XML_FACE_PROFILE_DIFFERS');
 assert.equal(duplicateCode.status,2,duplicateCode.stderr||duplicateCode.stdout);
 assert.equal(JSON.parse(duplicateCode.stdout).compared.code,'P1_XML_FACE_UNSUPPORTED');
 for(const failed of [dtd,attribute,duplicateQuantity,unknownFace]){
  assert.equal(failed.status,1,failed.stdout);
  assert.match(failed.stderr,/P1 XML parser rejected the pinned bytes/);
 }
});
