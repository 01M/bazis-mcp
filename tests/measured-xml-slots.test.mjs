import test from 'node:test';
import assert from 'node:assert/strict';
import {property} from '../fixtures/property.mjs';
import {readSpecificationRows, specificationObject as object} from '../fixtures/specification-xml.mjs';
import {verifyMeasuredXmlAgainstRecipe as verify} from '../scripts/measured-xml-verify.mjs';

const slot = n => 'СписокКромок' + n;
const tape = lengthMm => ({material:'PVC',widthMm:16,lengthMm,thicknessMm:1,clipPanel:true});
const panel = (name,x,y) => ({name,identity:'a/'+name,material:'MDF',coreThicknessMm:16, finishedThicknessMm:16,faceSizeMm:[x,y,16]});

function frontRow(name,x,y,dx,dy,n,edgeLength) {
  return object('Панель',1,['Наименование',name],['Прямоугольная','Y'],['ОсновнойМатериал',['Наименование','MDF'],['Толщина',16]],
    ['Длина_готовой_детали',x],['Ширина_готовой_детали',y],['ОбщаяТолщина',16],
    ['Длина_детали_без_облицовки',x-dx],['Ширина_детали_без_облицовки',y-dy],
    [slot(n),['Кромка',['Наименование','PVC'],['ДлинаБезСвеса',edgeLength],
      ['Толщина',1],['Ширина',16],['Подрезать','Y']]]);
}

function reject(result) {
  assert.equal(result.ok,false);
  assert.equal(result.edgeSideStatus,'mismatch');
  const issue = result.issues.find(i => i.code === 'BAND_SLOT_MISMATCH');
  assert.ok(issue,JSON.stringify(result.issues));
  assert.ok(result.issues.some(i => i.code === 'PANEL_MISMATCH'));
  return issue;
}

test('numbered XML slots distinguish equal-length local edges', () => {
  // A square blank defeats any assignment based on dimensions alone.
  const p = {...panel('door',400,400),panelOriginMm:[0,0,0],localX:[1,0,0],localY:[0,1,0],localZ:[0,0,1],
    bands:['left','right','top','bottom'].map(edge => ({...tape(400),edge,material:'PVC\r'+edge}))};
  const recipe = {assemblies:[{blockOriginMm:[0,0,0],panels:[p]}]};
  const bands = ['left','right','top','bottom'].map((code,i) => ({...tape(400),code,slot:slot(i+1)}));
  const door = {name:'door',quantity:1,material:'MDF',rectangular:'Y',materialThicknessMm:16,thicknessMm:16,
    finishedLengthMm:400,finishedWidthMm:400,cutLengthMm:398,cutWidthMm:398};
  const check = list => verify(recipe,{hardware:[],panels:[{...door,bands:list}]});
  assert.equal(check(bands.toReversed()).edgeSideStatus,'verified');
  assert.deepEqual(check(bands.toReversed()).issues,[]);
  for (const [a,b] of [[0,1],[2,3]]) {
    const swapped = structuredClone(bands);
    [swapped[a].slot,swapped[b].slot] = [swapped[b].slot,swapped[a].slot];
    const issue = reject(check(swapped));
    assert.equal(issue.expectedSlot,slot(a+1));
    assert.equal(issue.actualSlot,slot(b+1));
  }
  for (const wrong of [slot(2),slot(5),'3','',undefined]) {
    reject(check([{...bands[0],slot:wrong},...bands.slice(1)]));
  }
  property('numbered XML square edges',16,({shuffle}) => {
    const list = shuffle(structuredClone(bands));
    p.bands = shuffle(p.bands);
    assert.deepEqual(check(list).issues,[]);
    [list[0].slot,list[1].slot] = [list[1].slot,list[0].slot];
    reject(check(list));
  });
  const legacy = bands.map(({slot,...band}) => band);
  assert.equal(check(legacy).ok,true);
  assert.equal(check(legacy).edgeSideStatus,'unmapped');
  legacy[0].code = 'foreign';
  assert.equal(check(legacy).ok,false);
  // An identical strip already assigned to another side cannot explain the mismatch.
  p.bands = p.bands.map(b => ({...b,material:'PVC'}));
  const duplicate = [3,4,2,2].map(n => ({...tape(400),slot:slot(n)}));
  assert.equal(reject(check(duplicate)).actualSlot,slot(2));
});

// Both turns can face the same wall. The local depth vector then has opposite
// signs, so world-facing labels alone cannot select a slot.
const frames = [
  // facing, turn, local depth, local width, side slot, shelf slot
  ['+Z',0,[0,0,1],[1,0,0],2,4], ['-Z',0,[0,0,1],[1,0,0],1,3],
  ['+X',1,[1,0,0],[0,0,-1],2,4], ['-X',1,[1,0,0],[0,0,-1],1,3],
  ['+X',-1,[-1,0,0],[0,0,1],1,3], ['-X',-1,[-1,0,0],[0,0,1],2,4]
];

test('front slots follow signed local axes in four orientations', () => {
  function exercise([facing,turn,depth,width,sideSlot,shelfSlot],d,w,h,blockOriginMm) {
    const axis = turn ? 0 : 2;
    const origin = depth.map(n => n*23);
    const end = depth.map(n => n*(23+d));
    const frontPlaneZ = blockOriginMm[axis] + (facing[0] === '+' ? Math.max : Math.min)(origin[axis],end[axis]);
    const front = {frontPlaneZ,...(turn ? {frontAxis:0} : {})};
    const side = {...panel('side',d,h),...front,panelOriginMm:origin,localX:depth,localY:[0,1,0],
      localZ:width.map(n => -n),bands:[{edge:'front',...tape(h)}]};
    const shelf = {...panel('shelf',w,d),...front,panelOriginMm:end,localX:width,localY:depth.map(n => -n),
      localZ:[0,1,0],bands:[{edge:'front',...tape(w)}]};
    const recipe = {frontFacing:sideSlot === 2 ? '+Z' : '-Z',assemblies:[{frontFacing:facing,
      blockOriginMm,quarterTurn:turn,panels:[side,shelf]}]};
    const xml = readSpecificationRows(['Блок',['ТипОбъекта','Блок'],['Количество',1],['СписокЭлементов',
      frontRow('shelf',w,d,0,1,shelfSlot,w),frontRow('side',d,h,1,0,sideSlot,h)]]);
    const checked = verify(recipe,xml);
    assert.deepEqual(checked.issues,[]);
    assert.equal(checked.edgeSideStatus,'verified');
    for (const [i,wrong] of [[0,7-shelfSlot],[1,3-sideSlot]]) {
      const moved = structuredClone(xml);
      moved.panels[i].bands[0].slot = slot(wrong);
      reject(verify(recipe,moved));
      delete moved.panels[i].bands[0].slot;
      reject(verify(recipe,moved));
    }
    for (const patch of [{frontPlaneZ:frontPlaneZ+1},{frontPlaneZ:undefined},{localY:depth},
      {localX:depth.map(String)}, {localX:undefined}]) {
      const invalid = structuredClone(recipe);
      Object.assign(invalid.assemblies[0].panels[0],patch);
      reject(verify(invalid,xml));
    }
  }
  for (const frame of frames) exercise(frame,380,568,720,[850,30,270]);
  property('numbered XML front edge planes',12,({int,shuffle}) => {
    for (const frame of shuffle(frames)) {
      exercise(frame,int(2000,6000)/10,int(330,820),int(510,920),[int(-1700,1700),30,int(-1500,1500)]);
    }
  });
});
