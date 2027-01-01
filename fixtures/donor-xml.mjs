import {specificationObject as object} from './specification-xml.mjs';

export const identity = id => ['ПользовательскиеСвойства',
  ['Свойство',['Имя','bazis-mcp.measured.identity'],['Значение',id]]];
export function article(id, n=8) {
  const screw=id.startsWith('screw');
  const name=screw?'Test screw 7x50':'Test pin 8x30';
  return object('Фурнитура',n,identity(id),['Код',screw?'SCREW-S':'PIN-S'],['Наименование',name],
    ['Позиция',screw?'5':'6'],['ОсновнойМатериал',['Код',screw?'M-SCREW':'M-PIN'],
      ['Наименование',name],['Количество',n],['ЕдИзм','шт'],['ЕдИзмСМодели','шт']]);
}

// A synthetic 600 x 800 frame. Keep the local XML coordinates independent
// of the recipe's world-space projection and its drilling definitions.
export function panelHoles(i,extra) {
  const holes=[];
  for (const z of i===4?[]:[150,54,118,86]) {
    const screw=z===150 || z===54;
    if (i<2) {
      const outside=(i===0)===screw;
      for (const y of [8,792])
        holes.push({x:z,y,z:outside?16:0,dx:0,dy:0,dz:outside?-1:1,d:8,
          type:screw?'Сквозное':'Глухое',t:screw?undefined:10});
    } else {
      for (const x of [0,568])
        holes.push({x,y:187-z,z:8,dx:x?-1:1,dy:0,dz:0,d:screw?5:8,
          type:'Глухое',t:screw?35:20});
    }
  }
  if (extra && i===0) holes.push({x:147,y:400,z:0,dx:0,dy:0,dz:1,d:6,t:8,type:'Глухое'});
  if (extra && i===4) holes.push({x:0,y:40,z:8,dx:1,dy:0,dz:0,d:6,t:8,type:'Глухое'});
  return holes;
}
