import {editMeasuredProject} from './measured-edit.mjs';
import {validateHardwareBindings} from './measured-hardware-bindings.mjs';

// Fixed laboratory surveys. Only the catalog pins and their calibrated mount
// offsets come from the operator. No supplied panel IDs, manual sites or code.
const articles={
  hinge71:'71B3550',hinge70:'70T3550',flipper:'FLIPPER',tipBottom:'956A1002',tipSide:'956A1002',
  runner350:'760H3500S',runner400:'760H4000S',pad:'2 16230 10 BL',target:'TARGETJ10/P16/M6'
};
function validatePins(pins) {
  if (!pins || typeof pins!=='object' || Array.isArray(pins) || !pins.hinge71 ||
      !pins.flipper || !(pins.runner350 || pins.runner400))
    throw Error('Acceptance requires hinge71, flipper and at least one calibrated MOVENTO runner');
  const ids=new Map(), hashes=new Map();
  for (const [key,p] of Object.entries(pins)) {
    if (!Object.hasOwn(articles,key) || !p || p.article!==articles[key] ||
        ['id','panelId','bodyPanelId','manualSites'].some(k=>Object.hasOwn(p,k)))
      throw Error('Unexpected acceptance pin, article or manual override');
    if (ids.has(p.catalogId) && ids.get(p.catalogId)!==p.sha256 ||
        hashes.has(p.sha256) && hashes.get(p.sha256)!==p.article)
      throw Error('Conflicting acceptance pins');
    ids.set(p.catalogId,p.sha256);
    hashes.set(p.sha256,p.article);
    validateHardwareBindings([{...p,id:key,panelId:'one/base/door-left',
      ...(key.startsWith('tip')?{bodyPanelId:'one/base/'+(key==='tipSide'?'side-right':'bottom')}:{})}]);
  }
}

const cutout=xMm=>({id:'sink',xMm,frontMm:110,widthMm:400,depthMm:350,clearanceBelowMm:150});
const body=depthMm=>({depthMm,panelThicknessMm:16,shelfCount:0});
const leaf=(side,thicknessMm=16)=>({mode:'overlay-single-'+side,thicknessMm});
const base=(height,cabinet)=>({id:'base',height,cabinet});
function linear(width,height,depth,cabinet,hardwareBindings) {
  return {source:'Acceptance survey',width,height,depth,runs:[{id:'one',width,levels:[base(height,cabinet)]}],
    ...(hardwareBindings?{hardwareBindings,kinematics:{nativeAnimation:true,doorMaxAngleDeg:90}}:{})};
}
function builtIn() {
  return linear(1000,900,620,{...body(560),
    niche:{widthMm:1000,depthMm:620,leftGapMm:2,rightGapMm:3,frontGapMm:5,rearGapMm:5},
    fillers:[{side:'left',widthMm:45},{side:'right',widthMm:30,setbackMm:8}],
    countertop:{thicknessMm:38,leftMm:20,rightMm:40,frontMm:35,rearMm:15,cutouts:[cutout(150)]}});
}
const size=({width,height,depth})=>({width,height,depth});
function resized(id,survey,dimensions,frontFacing) {
  const result=editMeasuredProject(survey,[{op:'resize',moduleId:'one/base',...dimensions}],{frontFacing});
  const {hardware,holes}=result.diff;
  if (!result.ok) {
    const codes=[...new Set(result.recipe.verdict.issues.map(i=>i.code))];
    throw Error('Acceptance resize blocked: '+id+' '+codes.join(', '));
  }
  if (![hardware,holes].every(d=>d.changed.length && !d.added.length && !d.removed.length))
    throw Error('Acceptance resize did not retain and move calibrated sites and bores: '+id);
  return {id,measured:result.measured,frontFacing,resize:{from:size(survey),to:size(result.measured),
    movedSites:hardware.changed.map(v=>v.id),movedBores:holes.changed.map(v=>v.id)}};
}
function sections(pins) {
  const bindings=[
    {...pins.hinge71,id:'left',panelId:'one/base/door-left-a'},
    {...pins.hinge71,id:'right',panelId:'one/base/door-right-b'},
    {...pins.flipper,id:'flipper',panelId:'one/base/section-b-shelf-1'}
  ];
  if (pins.pad) bindings.push({...pins.pad,id:'pad',panelId:'one/base/bottom'});
  if (pins.target) bindings.push({...pins.target,id:'target',panelId:'one/base/top'});
  const survey=linear(900,800,450,{depthMm:432,panelThicknessMm:16,sections:[
    {id:'a',openingWidthMm:426,shelfCount:0,doors:leaf('left')},
    {id:'b',openingWidthMm:426,shelfCount:1,doors:leaf('right')}
  ]},bindings);
  return resized('resize-sections',survey,{width:920,height:820,depth:470},'+Z');
}
function magnetic(pins,side) {
  const id=side?'tipSide':'tipBottom', panelId='one/base/door-left',bindings=[];
  if (pins.hinge70) bindings.push({...pins.hinge70,id:'hinge70',panelId});
  if (pins[id]) bindings.push({...pins[id],id,panelId,bodyPanelId:'one/base/'+(side?'side-right':'bottom')});
  const survey=linear(520,900,450,{...body(426),doors:leaf('left',22)},bindings);
  return resized(side?'resize-side':'resize-bottom',survey,{width:540,height:960,depth:470},side?'-Z':'+Z');
}

function drawerBody(pin) {
  const {bodyDepthMm,drawerHeightMm,bottomRecessMm}=pin.calibration;
  const short=pin.article==='760H3500S', inset=!short && bodyDepthMm===480;
  const thicknessMm=inset?16:short?18:19;
  const depth=inset?480:short?400:500;
  const front={mode:inset?'inset':'overlay',bottomYmm:inset?20:2,heightMm:drawerHeightMm+(inset?40:80),
    thicknessMm,gapMm:inset?2:depth-bodyDepthMm-thicknessMm,perimeterGapMm:inset?1.5:2};
  const drawer={id:'d',runner:'blum-movento-760h',nominalLengthMm:short?350:400,boxBottomYmm:30,
    boxHeightMm:drawerHeightMm,bottomRecessMm,sideThicknessMm:16,frontBackThicknessMm:16,bottomThicknessMm:16,
    boxFrontZmm:inset?18:0,front};
  return {depth,cabinet:{...body(bodyDepthMm),drawers:[drawer]}};
}

function resizedDrawer(pin,nl) {
  const {depth,cabinet}=drawerBody(pin);
  const survey=linear(600,800,depth,cabinet,[{...pin,id:'rail',panelId:'one/base/d-bottom'}]);
  return resized('resize-'+nl,survey,{width:620},nl===350?'+Z':'-Z');
}

function corner(turn,pins,runner) {
  const left=turn==='left', {depth,cabinet}=drawerBody(runner);
  const lift={mode:'overlay-lift',thicknessMm:16};
  const gap=()=>({id:'gap',height:600,reserve:true});
  const upper=fields=>({id:'upper',height:420,depth:338,cornerFillerMm:60,
    cabinet:{depthMm:320,panelThicknessMm:16,...fields}});
  const a={id:'a',width:600,levels:[
    base(800,{...body(560),countertop:{thicknessMm:38,frontMm:30,cutouts:[cutout(80)]}}),
    gap(),upper({shelfCount:0,doors:lift})]};
  // Keep the return lift at the outer end. Its travel must clear the
  // neighbouring whole lift, including the closed position, on either hand.
  const sections=[{id:'outer',shelfCount:0,openingWidthMm:330,doors:lift},
    {id:'inner',shelfCount:0,openingWidthMm:462}];
  const b={id:'b',width:600,levels:[
    base(800,{...cabinet,countertop:{thicknessMm:38,frontMm:depth-cabinet.depthMm}}),
    gap(),upper({sections:left?sections:sections.reverse()})]};
  const hand=left?'left':'right';
  const end={id:'end',width:480,levels:[base(800,{...body(depth-18),doors:leaf(hand)}),
    {id:'above',height:1020,reserve:true}]};
  return {source:'Acceptance corner '+turn,width:600+cabinet.depthMm+60,depth:590,height:1820,runs:[a],
    corner:{turn,width:1700,depth,fillerMm:{A:60,B:60},handleMm:{A:0,B:0},clearanceMm:2,
      runs:left?[end,b]:[b,end]},
    kinematics:{ceilingYMm:1880,nativeAnimation:true,doorMaxAngleDeg:110,
      doorLimiters:{'a/upper/door-top':90,'b/upper/door-top-outer':95,['end/base/door-'+hand]:90}},
    hardwareBindings:[{...runner,id:'rail',panelId:'b/base/d-bottom'},
      {...pins.hinge71,id:'return',panelId:'end/base/door-'+hand}]};
}

export function buildResidentAcceptanceCases(pins) {
  validatePins(pins);
  const cases=[{id:'built-in',frontFacing:'+Z',measured:builtIn()},sections(pins)];
  if (pins.hinge70 || pins.tipBottom) cases.push(magnetic(pins,false));
  if (pins.tipSide) cases.push(magnetic(pins,true));
  if (pins.runner350) cases.push(resizedDrawer(pins.runner350,350));
  if (pins.runner400) cases.push(resizedDrawer(pins.runner400,400));
  cases.push({id:'corner-left',frontFacing:'+Z',measured:corner('left',pins,pins.runner350??pins.runner400)},
    {id:'corner-right',frontFacing:'-Z',measured:corner('right',pins,pins.runner400??pins.runner350)});
  return {cases,omitted:Object.keys(articles).filter(k=>!Object.hasOwn(pins,k))};
}
