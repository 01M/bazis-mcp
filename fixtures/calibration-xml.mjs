import {emitXml,specificationObject as row,specificationPiece as piece} from './specification-xml.mjs';

// Produce the proposed export from the calculated holes of the reloaded
// synthetic host. Derive stock coordinates from signed finished bounds.
export function calibrationRows(recipe,inspection) {
  const hardware=[];
  const panels=recipe.assemblies.flatMap(a=>a.panels.map(p=>{
    const actual=inspection.assemblies.flatMap(a=>a.panels).find(q=>q.identity===p.identity);
    const [x,y,t]=p.faceSizeMm,cut=[x,y];
    const layers=p.plastics.map(l=>['ОблицовкаПласти'+(l.side+1),['Пласть',
      ['Наименование',l.material],['Толщина',l.thicknessMm],
      ['ОриентацияТекстуры',['Не задана','Горизонтальная','Вертикальная'][l.textureOrientation]]]]);
    const tapes=p.bands.map(b=>{
      const slot=b.edge==='front'?(p.localX[2]?(p.frontPlaneZ===p.worldMinMm[2]?1:2):
        (p.frontPlaneZ===p.worldMinMm[2]?3:4)):['','left','right','top','bottom'].indexOf(b.edge);
      if (b.clipPanel) cut[slot<3?0:1]-=b.thicknessMm;
      return ['СписокКромок'+slot,['Кромка',['Наименование',b.material],['Толщина',b.thicknessMm],
        ['Ширина',t],['ДлинаБезСвеса',slot<3?y:x],['Подрезать',b.clipPanel?'Y':'N']]];
    });
    const holes=inspection.bores.filter(h=>h.panelId===p.identity).map(h=>{
      const coords=[p.localX,p.localY,p.localZ].flatMap((axis,i)=>{
        const k=axis.findIndex(Boolean),sign=axis[k],letter='XYZ'[i];
        const from=sign>0?p.worldMinMm[k]:p.worldMaxMm[k];
        const back=i===2?p.plastics.filter(l=>l.side===1).reduce((s,l)=>s+l.thicknessMm,0):0;
        return [['Позиция'+letter,sign*(h.at[k]-from)-back],['Направление'+letter,sign*h.axis[k]]];
      });
      return ['Отверстие',['Тип','Глухое'],['Диаметр',h.d],['Глубина',h.t],...coords];
    });
    const [name,code]=p.material.split('\r');
    return row('Панель',1,['Наименование',p.name],['Позиция',actual.articlePosition],
      ['Длина_готовой_детали',x],['Ширина_готовой_детали',y],['Длина_детали_без_облицовки',cut[0]],
      ['Ширина_детали_без_облицовки',cut[1]],['Прямоугольная','Y'],['ОбщаяТолщина',t],
      ['ОсновнойМатериал',['Наименование',name],['Толщина',p.coreThicknessMm],...(code?[['Код',code]]:[])],
      ...layers,...tapes,...(holes.length?[['Отверстия',...holes]]:[]));
  }));
  for (const f of inspection.fittings) {
    const children=[];
    for (const m of f.members??[f]) {
      const [name,code]=m.name.split('\r');
      if (!code || code==='550H2700.03') continue;
      if (code.startsWith('T51.1700.04KUPP')) {
        children.push(row('Сборка',1,['Код',code],['Наименование',name],
          ['ОсновнойМатериал',['Код','T51.1700.04'],['Наименование',name],['Количество',1],
            ['ЕдИзм','_'],['ЕдИзмСМодели','шт']]));
      } else children.push(piece(f.members?'Сборка':'Фурнитура',code.replace(/\s+/gu,' '),1,name));
    }
    if (f.name.endsWith('550H2700.03'))
      hardware.push(['Сборка',['ТипОбъекта','Блок'],['Код','550H2700.03'],['Количество',1],
        ['СписокЭлементов',...children]]);
    else hardware.push(...children);
  }
  return [...panels,...hardware];
}

export function calibrationXml(recipe,inspection) {
  return emitXml(['Проект',['Изделие',['СписокЭлементов',...calibrationRows(recipe,inspection)],['Количество',1]]]);
}
