// Synthetic dimensions only. No catalog, shop or appliance model is implied.
export function modernKitchen(size=600) {
  const plinth=()=>({heightMm:100,frontInsetMm:50,sideMode:'under-sides'});
  const rails=insetMm=>({mode:'rails',front:{depthMm:75,thicknessMm:16,insetMm},
    rear:{orientation:'horizontal',depthMm:75,thicknessMm:16}});
  const base=()=>({depthMm:560,panelThicknessMm:16,plinth:plinth(),shelfCount:0,
    countertop:{thicknessMm:38,frontMm:40}});
  const run=(id,width,cabinet)=>({id,width,levels:[{id:'base',height:858,cabinet},
    {id:'space',height:1342,reserve:true}]});
  const top={heightMm:55,depthMm:24,wallMm:2,notchHeightMm:56,notchDepthMm:25,frontDropMm:30};
  const sink={...base(),top:rails(26),doors:{mode:'overlay-single-left',thicknessMm:18},
    gola:{minWebMm:40,top:{...top}}};
  sink.countertop.cutouts=[{id:'sink',xMm:90,frontMm:150,widthMm:420,depthMm:350,clearanceBelowMm:240}];
  const dw={...base(),dishwasher:{openingWidthMm:600,minHeightMm:815,minDepthMm:550,
    pivotHeightMm:180,pivotInsetMm:36,clearanceMm:2,plinthDropMm:24,
    facade:{thicknessMm:18,gapMm:2,sideGapMm:2,topGapMm:2,bottomGapMm:2}}};
  const drawer=(id,boxBottomYmm,bottomYmm,heightMm)=>({id,runner:'blum-movento-760h',
    nominalLengthMm:500,boxBottomYmm,boxHeightMm:170,bottomRecessMm:13,
    sideThicknessMm:16,frontBackThicknessMm:16,bottomThicknessMm:16,
    front:{mode:'overlay',bottomYmm,heightMm,thicknessMm:18,gapMm:2}});
  const drawers={...base(),top:rails(26),gola:{minWebMm:40,top:{...top},
    middle:[{heightMm:70,depthMm:24,wallMm:2,notchHeightMm:72,notchDepthMm:25,centerYmm:450,frontGapMm:36}]},
    drawers:[drawer('lower',150,102,330),drawer('upper',520,468,322)]};
  const bay=(kind,heightMm)=>({kind,heightMm,widthMm:568,depthMm:530});
  const tower={depthMm:600,panelThicknessMm:16,shelfCount:3,plinth:plinth(),
    applianceStack:{shaftDepthMm:50,inletHeightMm:40,minVentAreaMm2:20000,openBackThicknessMm:16,
      bays:[bay('open',520),bay('oven',600),bay('microwave',400),bay('open',500)]}};
  const end={...base(),shelfCount:1,top:{...rails(0),rear:{orientation:'vertical',heightMm:90,thicknessMm:16}}};
  if (size===450) {
    dw.dishwasher.openingWidthMm=450;
    sink.back={mode:'grooved',thicknessMm:6,grooveDepthMm:6,rearOffsetMm:12};
    tower.shelfCount=1;
    tower.applianceStack.bays=[bay('fridge',1780),bay('open',272)];
  }
  return {source:'Synthetic kitchen',width:1840+size,depth:600,height:2200,
    runs:[run('sink',600,sink),run('wash',size,dw),run('drawers',600,drawers)],
    corner:{turn:'left',width:1840,depth:600,fillerMm:{A:80,B:80},handleMm:{A:0,B:0},clearanceMm:2,
      runs:[{id:'tower',width:600,levels:[{id:'full',height:2200,cabinet:tower}]},run('end',600,end)]},
    kinematics:{doorMaxAngleDeg:90,nativeAnimation:true}};
}
