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
  {skip:process.platform!=='win32',timeout:20000},async()=>{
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
    await writeFile(xml,'<!DOCTYPE x [<!ENTITY x SYSTEM "file:///etc/passwd">]><Проект>&x;</Проект>');
    await assert.rejects(exec('pwsh',args,{env:{...process.env,LOCALAPPDATA:home}}));
  }finally{await rm(home,{recursive:true,force:true});}
});
