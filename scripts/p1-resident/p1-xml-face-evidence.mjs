// P1-only parsed face evidence. Caller must preserve XML direct-child order,
// duplicate tags, and raw values. This module does not read or authenticate an XML file.
import {projectVerifiedP1} from './p1-xml-projection.mjs';
import {reconcileP1XmlRows} from '../section-xml-match.mjs';

export const P1_FACE_XML_SCOPE='historical-stage12-face-v1';
const sideOf=new Map([['ОблицовкаПласти1',0],['ОблицовкаПласти2',1]]);
const textureOf=new Map([['Горизонтальная',1],['Вертикальная',2]]);
const dimensions=['Длина','Ширина','Длина_детали_без_облицовки','Ширина_детали_без_облицовки',
 'Длина_готовой_детали','Ширина_готовой_детали'];
const fieldNames=new Set(['Наименование','Код',...dimensions,'ОриентацияТекстуры','Толщина','Количество']);
const fail=message=>{throw Error(message);};
const ownKeys=(o,names)=>o&&typeof o==='object'&&Object.keys(o).length===names.length&&names.every(k=>Object.hasOwn(o,k));
const nonempty=s=>typeof s==='string'&&s.trim().length>0;
const decimal=raw=>{
 if(typeof raw!=='string'||!/^[0-9]{1,9}(?:[.,][0-9]{1,9})?$/.test(raw))fail('Unsupported numeric syntax.');
 const x=Number(raw.replace(',','.'));
 if(!Number.isFinite(x)||x<=0)fail('Invalid positive number.');
 return x;
};

function parseFaces(row){
 if(!Array.isArray(row.FaceGroups)||row.FaceGroups.length>2)fail('Face evidence missing or unsupported.');
 const seen=new Set(),faces=[];
 const groups=row.FaceGroups.map(group=>{
  if(!ownKeys(group,['tag','layers'])||!sideOf.has(group.tag)||seen.has(group.tag)||
      !Array.isArray(group.layers)||group.layers.length>1)fail('Unsupported or duplicate face group.');
  seen.add(group.tag);
  for(const node of group.layers){
   if(!ownKeys(node,['tag','fields'])||node.tag!=='Пласть'||!Array.isArray(node.fields)||
      node.fields.length!==fieldNames.size)fail('Unsupported or incomplete face layer.');
   const fields=new Map();
   for(const f of node.fields){
    if(!ownKeys(f,['tag','text'])||!fieldNames.has(f.tag)||fields.has(f.tag)||!nonempty(f.text))
     fail('Unknown, empty or repeated face field.');
    fields.set(f.tag,f.text);
   }
   for(const k of dimensions)decimal(fields.get(k));
   const rawTexture=fields.get('ОриентацияТекстуры'), nativeTexture=textureOf.get(rawTexture);
   if(nativeTexture===undefined)fail('Uncalibrated XML face texture.');
   const quantity=decimal(fields.get('Количество'));
   // One Пласть per face per MODEL PANEL, not the XML row's expanded panel quantity.
   // No historical support for repeated layers or a multiplicity greater than one.
   if(quantity!==1)fail('Unsupported face-layer quantity.');
   faces.push({xmlGroup:group.tag,nativeSide:sideOf.get(group.tag),rawTexture,nativeTexture,
    name:fields.get('Наименование'),code:fields.get('Код'),thicknessMm:decimal(fields.get('Толщина')),
    layerQuantityPerPanel:quantity,rawFields:Object.fromEntries(fields)});
  }
  return group.tag;
 });
 if(faces.length!==row.VeneerCountPerPanel)fail('XML face inventory disagrees with panel row.');
 return {groups,faces};
}

export function reconcileVerifiedP1Faces(receipt,verifyIntake,parsedRows,{mapping}={}){
 const scope={nativeSpecificationCompared:false,xmlFinishPlacementVerified:false,
  xmlFinishMaterialVerified:false,manufacturingBlankSizesVerified:false,productionApproved:false};
 const reject=(code,issues=[])=>({ok:false,code,issues,rows:[],...scope});
 if(mapping!==P1_FACE_XML_SCOPE)return reject('P1_FACE_MAPPING_NOT_SELECTED');
 const projection=projectVerifiedP1(receipt,verifyIntake);
 if(!projection.eligible)return {...projection,...reject(projection.code)};
 if(!Array.isArray(parsedRows)||parsedRows.length===0||parsedRows.length>100)
  return reject('INVALID_P1_FACE_ROW_INVENTORY');
 const evidence=[];
 for(const [i,row] of parsedRows.entries()){
  try {evidence.push(parseFaces(row));}
  catch(e){return reject('P1_XML_FACE_UNSUPPORTED',[{rowIndex:i,message:e.message}]);}
 }
 const mapped=reconcileP1XmlRows(projection.panels,projection.holes,parsedRows);
 if(!mapped.ok)return {...mapped,...scope};
 const panels=new Map(projection.panels.map(p=>[p.id,p]));
 const rows=[];
 for(const [i,row] of mapped.rows.entries()){
  const {groups,faces}=evidence[i], panelQuantity=parsedRows[i].Quantity;
  for(const id of row.ids){
   const native=panels.get(id).manufacturingProfile.veneerDetails;
   if(native.length!==faces.length)return reject('P1_XML_FACE_COUNT_DIFFERS',[{rowIndex:i,panelId:id}]);
   for(const f of faces){
    const n=native.find(n=>n.Side===f.nativeSide);
    const mat=(n?.Material??'').split('\r');
    if(!n||mat.length!==2||mat.some(s=>!nonempty(s))||mat[0]!==f.name||mat[1]!==f.code||
      ![1,2].includes(n.TextureOrientation)||n.TextureOrientation!==f.nativeTexture||
      Math.abs(n.Thickness-f.thicknessMm)>.001)
     return reject('P1_XML_FACE_PROFILE_DIFFERS',[{rowIndex:i,panelId:id,group:f.xmlGroup}]);
   }
  }
  rows.push({...row,panelQuantity,xmlFaceGroups:groups,faceLayersPerPanel:faces.length,
   expandedFaceLayerCount:panelQuantity*faces.length,faces});
 }
 return {ok:true,issues:[],rows,mapping,modelSha256:projection.modelSha256,
  historicalMappedFaceFieldsMatched:true,...scope};
}
