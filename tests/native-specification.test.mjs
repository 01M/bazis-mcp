import {propertyAsync} from '../fixtures/property.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm, readdir, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
test('native XML evidence compares finished dimensions, quantities and bores without approving blanks',
  {skip:process.platform!=='win32',timeout:90000},async()=>{
  const home=await mkdtemp(join(tmpdir(),'bazis-spec-'));
  try{
    const dir=join(home,'BazisMcpLab','movento-'+'a'.repeat(32)),out=join(dir,'export');
    await mkdir(out,{recursive:true});
    const model=join(out,'result.b3d'),bytes=Buffer.from('synthetic model evidence');
    await writeFile(model,bytes);
    const file={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
    const inspection={fixtureFree:true,joineryHolesMatched:true,runnerHolesMatched:true,
      panels:[{id:'p',name:'Synthetic panel',material:'MDF\rA',thickness:16,size:[100,200,17],bands:0,veneers:0}],
      joineryHoles:[{panelId:'p',diameterMm:5,depthMm:10,drillMode:2,localEntry:[10,20,0],localDirection:[0,0,1]},{panelId:'p',diameterMm:8,depthMm:17,drillMode:1,localEntry:[30,40,17],localDirection:[0,0,-1]}],runnerHoles:[]};
    for(const [name,value] of Object.entries({'session.json':{OutputPath:model,CarcassWidthMm:200},
      'build-result.json':{status:'saved-draft',file,inspection},'reopen-result.json':{status:'reopened-draft',file,inspection}}))
      await writeFile(join(dir,name),JSON.stringify(value));
    const xml=join(home,'spec.xml');
    await writeFile(xml,'<?xml version="1.0" encoding="UTF-8"?><Проект><Изделие><СписокЭлементов><Объект><ТипОбъекта>Панель</ТипОбъекта><Наименование>Synthetic panel</Наименование><Обозначение>DRAFT.WALL.p</Обозначение><Количество>1</Количество><Длина_готовой_детали>200</Длина_готовой_детали><Ширина_готовой_детали>100</Ширина_готовой_детали><Длина_детали_без_облицовки>199</Длина_детали_без_облицовки><Ширина_детали_без_облицовки>99</Ширина_детали_без_облицовки><ОбщаяТолщина>17</ОбщаяТолщина><ОсновнойМатериал><Наименование>MDF</Наименование><Код>A</Код><Толщина>16</Толщина></ОсновнойМатериал><Отверстия><Отверстие><ПозицияX>10</ПозицияX><ПозицияY>20</ПозицияY><ПозицияZ>0</ПозицияZ><НаправлениеX>0</НаправлениеX><НаправлениеY>0</НаправлениеY><НаправлениеZ>1</НаправлениеZ><Диаметр>5</Диаметр><Тип>Глухое</Тип><Глубина>10</Глубина></Отверстие><Отверстие><ПозицияX>30</ПозицияX><ПозицияY>40</ПозицияY><ПозицияZ>17</ПозицияZ><НаправлениеX>0</НаправлениеX><НаправлениеY>0</НаправлениеY><НаправлениеZ>-1</НаправлениеZ><Диаметр>8</Диаметр><Тип>Сквозное</Тип></Отверстие></Отверстия></Объект></СписокЭлементов></Изделие></Проект>');
    const args=['-NoProfile','-File','scripts/Read-MoventoSpecification.ps1','-SpecificationPath',xml,'-RunDirectory',dir];
    const {stdout}=await exec('pwsh',args,{env:{...process.env,LOCALAPPDATA:home}});
    assert.match(stdout,/NativeSpecificationCompared/);
    const reports=(await readdir(dir)).filter(n=>/^native-specification-.*\.json$/.test(n));
    assert.equal(reports.length,1);
    const report=JSON.parse(await readFile(join(dir,reports[0]),'utf8'));
    assert.equal(report.Summary.ManufacturingBlankSizesVerified,false);
    assert.equal(report.Summary.EngineeringApproved,false);
    assert.equal(report.Summary.PanelsWithNativeUncoatedDimensions,1);
    assert.equal(report.Panels[0].UncoatedLengthMm,199);
    assert.equal(report.Summary.PanelsWithUnresolvedMaterialId,1);
    assert.equal(report.Summary.MaterialDatabaseBindingVerified,false);
    assert.equal(report.NativeItems.length,1);
    assert.equal(report.NativeItems[0].Type,'Панель');
    assert.equal(report.ProcurementApproved,false);
    assert.equal(report.Summary.ExportedThroughHoles,1);
    assert.equal(report.Summary.ExportedBlindHoles,1);
    assert.equal(report.Summary.PanelsWithMatchingHoleDiameterDepthInventory,1);
    assert.equal(report.Summary.LocalHoleGeometryVerified,true);assert.equal(report.Summary.FinishPlacementVerified,false);
    const validXml=await readFile(xml,'utf8');
    for(const invalid of [validXml.replace('<ПозицияX>10</ПозицияX>','<ПозицияX>100</ПозицияX>'),
      validXml.replace('<НаправлениеZ>1</НаправлениеZ>','<НаправлениеZ>-1</НаправлениеZ>'),validXml.replace('<Код>A</Код>','<Код>B</Код>'),validXml.replace('</Объект>','<СписокКромок1><Кромка/></СписокКромок1></Объект>')]){
      await writeFile(xml,invalid);
      const bad=await exec('pwsh',args,{env:{...process.env,LOCALAPPDATA:home}});
      assert.match(bad.stdout,/NativeSpecificationNeedsReview/);
    }
    await propertyAsync('native-xml-through-blind-hierarchy',4,async r=>{
      const native=structuredClone(inspection),blind=native.joineryHoles[0],through=native.joineryHoles[1],code='A'+r.int(1,10000);
      blind.localEntry=[r.int(5,45),r.int(5,90),0];blind.diameterMm=r.int(3,8);blind.depthMm=r.int(4,12);
      through.localEntry=[r.int(55,95),r.int(110,190),17];through.diameterMm=r.int(3,8);
      native.panels[0].material='MDF\r'+code;
      for(const [name,status] of [['build-result.json','saved-draft'],['reopen-result.json','reopened-draft']])
        await writeFile(join(dir,name),JSON.stringify({status,file,inspection:native}));
      const hole=h=>'<Отверстие>'+['X','Y','Z'].map((a,i)=>'<Позиция'+a+'>'+h.localEntry[i]+'</Позиция'+a+'>').join('')+
        ['X','Y','Z'].map((a,i)=>'<Направление'+a+'>'+h.localDirection[i]+'</Направление'+a+'>').join('')+
        '<Диаметр>'+h.diameterMm+'</Диаметр><Тип>'+(h.drillMode===1?'Сквозное':'Глухое')+'</Тип>'+
        (h.drillMode===1?'':'<Глубина>'+h.depthMm+'</Глубина>')+'</Отверстие>';
      const parentQty=r.int(2,8),childQty=r.int(2,8),hierarchy='<Объект><ТипОбъекта>Сборка</ТипОбъекта><Наименование>Assembly</Наименование><Количество>'+parentQty+
        '</Количество><СписокЭлементов><Объект><ТипОбъекта>Фурнитура</ТипОбъекта><Наименование>Carrier</Наименование><Код>-Отв.</Код><Количество>'+childQty+
        '</Количество></Объект></СписокЭлементов></Объект>';
      const generated=validXml.replace('<Код>A</Код>','<Код>'+code+'</Код>').replace(/<Отверстия>.*?<\/Отверстия>/,'<Отверстия>'+r.shuffle([blind,through]).map(hole).join('')+'</Отверстия>')
        .replace('</СписокЭлементов></Изделие>',hierarchy+'</СписокЭлементов></Изделие>');
      const previous=new Set(await readdir(dir));
      await writeFile(xml,generated);
      assert.match((await exec('pwsh',args,{env:{...process.env,LOCALAPPDATA:home}})).stdout,/NativeSpecificationCompared/);
      const reportFile=(await readdir(dir)).find(n=>!previous.has(n)&&/^native-specification-.*\.json$/.test(n));
      const generatedReport=JSON.parse(await readFile(join(dir,reportFile),'utf8'));
      assert.equal(generatedReport.Summary.ExportedThroughHoles,1);assert.equal(generatedReport.Summary.ExportedBlindHoles,1);
      assert.equal(generatedReport.Summary.LocalHoleGeometryVerified,true);
      assert.equal(generatedReport.NativeItems[1].Children[0].ExpandedQuantity,parentQty*childQty);
      assert.equal(generatedReport.NativeItems[1].Children[0].HoleOnly,true);assert.equal(generatedReport.ProcurementApproved,false);
      for(const broken of [
        generated.replace('<Глубина>'+blind.depthMm+'</Глубина>','<Глубина>'+(blind.depthMm+r.int(1,3))+'</Глубина>'),
        generated.replace('<ПозицияX>'+blind.localEntry[0]+'</ПозицияX>','<ПозицияX>'+(blind.localEntry[0]+r.int(1,5))+'</ПозицияX>'),
        generated.replace('<НаправлениеZ>1</НаправлениеZ>','<НаправлениеZ>-1</НаправлениеZ>'),
        generated.replace('<Код>'+code+'</Код>','<Код>'+code+'x</Код>'),
        generated.replace('</Отверстия>','</Отверстия><СписокКромок1><Кромка/></СписокКромок1>')
      ]){
        assert.notEqual(broken,generated);
        await writeFile(xml,broken);
        assert.match((await exec('pwsh',args,{env:{...process.env,LOCALAPPDATA:home}})).stdout,/NativeSpecificationNeedsReview/);
      }
      assert.equal(createHash('sha256').update(await readFile(model)).digest('hex'),file.sha256);
    });
    await writeFile(xml,'<!DOCTYPE x [<!ENTITY x SYSTEM "file:///etc/passwd">]><Проект>&x;</Проект>');
    await assert.rejects(exec('pwsh',args,{env:{...process.env,LOCALAPPDATA:home}}));
  }finally{await rm(home,{recursive:true,force:true});}
});
