// A synthetic published frame, independent XML and the inputs that reproduce it.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileEvidence,hash} from '../scripts/local-preparation.mjs';
import {compileMeasuredInput} from '../scripts/Prepare-MeasuredDraft.mjs';
import {prepareMeasuredDraftDirectory} from '../scripts/measured-draft-bundle.mjs';
import {validateRecipeMaterialsAgainstCatalog} from '../scripts/workshop-catalog.mjs';
import {noApproval} from '../scripts/measured-package-evidence.mjs';
import {donorAccess,donorFrameInspection,donorJoinery} from './measured-donors.mjs';
import {article,identity,panelHoles} from './donor-xml.mjs';
import {emitXml,specificationObject as object} from './specification-xml.mjs';

function frameXml(){
  const hole=h=>['Отверстие',['Тип',h.type],['Диаметр',h.d],...(h.t?[['Глубина',h.t]]:[]),
    ['ПозицияX',h.x],['ПозицияY',h.y],['ПозицияZ',h.z],
    ['НаправлениеX',h.dx],['НаправлениеY',h.dy],['НаправлениеZ',h.dz]];
  const panels=['side-left','side-right','bottom','top'].map((name,i)=>{
    const [x,y]=i<2?[187,800]:[568,187];
    return object('Панель',1,['Наименование',name],identity('a/b/'+name),['Позиция',i+1],
      ['Длина_готовой_детали',x],['Ширина_готовой_детали',y],
      ['Длина_детали_без_облицовки',x],['Ширина_детали_без_облицовки',y],
      ['Прямоугольная','Y'],['ОбщаяТолщина',16],
      ['ОсновнойМатериал',['Толщина',16],['Наименование','Sheet'],['Код','S16']],
      ['Отверстия',...panelHoles(i).map(hole)]);
  });
  return emitXml(['Проект',['Изделие',['СписокЭлементов',...panels,article('screw_s1_1'),article('pin_s2_1')]]]);
}

export function orderRelease(t,{withMaterialReport=true}={}){
  const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'order-release-')));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const file=name=>path.join(root,name),dir=file('package');
  const put=(name,data)=>{fs.writeFileSync(file(name),JSON.stringify(data));return file(name);};
  const write=(name,data)=>fs.writeFileSync(path.join(dir,name),typeof data==='string'?data:JSON.stringify(data));
  const bytes=Buffer.from('BZ85 synthetic donor'),filename=file('sample.b3d');
  fs.writeFileSync(filename,bytes);
  const catalogManifest=[{catalogId:'joint_sample',filename}];
  const measured={source:'synthetic',width:600,height:800,depth:187,assemblyAccess:donorAccess(),
    runs:[{id:'a',width:600,levels:[{id:'b',height:800,cabinet:{depthMm:187,panelThicknessMm:16,shelfCount:0}}]}]};
  const options={materialName:'Sheet\rS16',frontEdgeBand:null,joinery:donorJoinery('a/b',hash(bytes))};
  const meta={orderId:'frame',revisionId:'r1',parentRevisionId:null,codeRevision:'d'.repeat(40),
    measurements:{width:600,height:800,depth:187},openQuestions:[],
    catalogVersion:'1',shopProfileVersion:'1',intent:{measured,options}};
  const materials={schemaVersion:1,sourceMode:'manual',engineeringApproved:false,
    materials:[{kind:'sheet',name:'Sheet',article:'S16',thicknessMm:16}]};
  const {plan,recipe,compliance,kinematics}=compileMeasuredInput(measured,{...options,
    projectId:'measured-'+'c'.repeat(32),shopProfile:{}});
  const fixtureBytes=Buffer.from('synthetic pinned fixture'),fixture=fileEvidence(fixtureBytes);
  const m=prepareMeasuredDraftDirectory({outDir:dir,plan,recipe,compliance,kinematics,
    materialCatalogReport:withMaterialReport?validateRecipeMaterialsAgainstCatalog(recipe,materials):null,
    fixtureBytes,expectedFixture:fixture,catalogManifest});
  const model='synthetic model';
  write('draft-attempted','1');
  write('candidate.b3d',model);
  fs.mkdirSync(path.dirname(m.outputPath));
  fs.writeFileSync(m.outputPath,model);
  const receipt={schemaVersion:1,status:'MeasuredDraftReopened',projectId:recipe.projectId,
    outputPath:m.outputPath,file:fileEvidence(Buffer.from(model)),totals:recipe.totals,
    numberingEvidence:['numbering','numbering-check','reload-candidate','reload-published'].map(
      (phase,i)=>({phase,mode:i?'check':'allObjects',verified:true})),
    anchorRestored:true,inspection:donorFrameInspection(recipe),...noApproval};
  write('receipt.json',receipt);
  const xml=frameXml();
  write('closed.xml',xml);
  return {dir,fixture,order:put('order.json',meta),profile:put('shop.json',{}),
    catalog:put('catalog.json',materials),fittings:put('fittings.json',catalogManifest),
    recipe,receipt,file,write,meta,xml};
}
