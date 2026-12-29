import {legacyAcceptancePins,syntheticAcceptancePins} from './resident-acceptance.mjs';
import {magneticProject,magnet,autoConnector} from './measured-magnetic.mjs';

// Generated dimensions, materials and non-CAD pins for offline checks only.
export function tallMagneticExample({width=1094,height=1474,depth=341,doorInsetMm=50}={}) {
  const measured=magneticProject();
  measured.shelfRoles=[1,2].map(n=>({panelId:'one/cab/shelf-'+n,role:'removable'}));
  // Explicit access to PAD on the inner faces and TARGET behind the doors.
  measured.assemblyAccess={stage:'pre-assembled',surfaces:[
    {panelId:'one/cab/side-left',face:'-Z',source:'open',toolAccess:true},
    {panelId:'one/cab/side-right',face:'+Z',source:'open',toolAccess:true},
    {panelId:'one/cab/top',face:'-Z',source:'open',toolAccess:true}
  ]};
  const run=measured.runs[0],level=run.levels[0],cabinet=level.cabinet;
  measured.width=run.width=width;
  measured.height=level.height=height;
  measured.depth=depth;
  Object.assign(cabinet,{depthMm:depth-33,shelfCount:2,back:{mode:'overlay',thicknessMm:8,perimeterInsetMm:1},
    finish:{door:'enamel',body:'ldsp'}});
  cabinet.doors.gapMm=3;
  const {hinge70,flipper,pad,target}=syntheticAcceptancePins();
  const {tipBottom}=legacyAcceptancePins();
  measured.hardwareBindings=[
    ...['left','right'].flatMap(hand=>{
      const tip=magnet(hand);
      return [
        {...hinge70,id:'clip-'+hand,panelId:tip.panelId,gapMm:3},
        {...tip,...tipBottom,calibration:{...tipBottom.calibration,doorInsetMm},gapMm:3}
      ];
    }),
    ...[1,2].map(n=>({...flipper,id:'flipper-'+n,panelId:'one/cab/shelf-'+n})),
    {...autoConnector(),...pad},{...autoConnector(false),...target}
  ];
  const shopProfile={preset:'standard-rf',shelfPolicy:{sideGapMm:0},
    stockPolicy:{bodyMaterial:'particleboard',doorMaterial:'mdf',densityKgM3:650,extraMassKg:0.2},
    hingePreferences:{table:'clip-110'},openingPreferences:{kind:'magnet-adhesive'}};
  const materialByPanel=Object.fromEntries(['side-left','side-right','bottom','top','back','shelf-1','shelf-2',
    'door-left','door-right'].map(id=>{
    const coreMm=id==='back'?8:id.startsWith('door-')?22:16;
    return ['one/cab/'+id,{coreMm,material:'Synthetic '+coreMm}];
  }));
  return {measured,shopProfile,materialByPanel};
}
