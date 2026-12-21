import {createHash} from 'node:crypto';

export const catalogBytes = Buffer.from('synthetic rigid fixture');
export const pin = createHash('sha256').update(catalogBytes).digest('hex');
export function fittingSite(kind='shelfSupport',datumMode='face') {
  const support = kind==='shelfSupport';
  const position=[16,support?390:8,40];
  const panelIds=['a/side-left',support?'a/shelf-1':'a/bottom'];
  const bores=panelIds.slice(0,support?1:2).map((panelId,i)=>({
    panelId,at:[...position],axis:[i?1:-1,0,0],d:6,t:8,drillMode:2
  }));
  return {id:'mount',catalogId:'demo',sha256:pin,kind,position,panelIds,bores,datumMode,
    ...(datumMode==='box'?{boxSize:[16,6,6]}:datumMode==='face'?{rotationAngle:0}:{}),
    meshPolicy:kind==='dowel'?'drilling-only':'required'};
}

// Local triangles span both sides of the mounting plane, including shelf contact.
export const localVertices=[[-6,2,0],[0,1,1],[0,-1,1],[0,1,1],[4,2,0],[0,-1,1]];

export const compositeCatalogBytes = Buffer.from('synthetic composite hinge fragment');
export const compositePin = createHash('sha256').update(compositeCatalogBytes).digest('hex');

export function compositeHingeSite({
  id = 'hinge-1',
  assemblyId = 'a',
  side = 'left',
  y = 100,
  sideInnerX = 16,
  doorRearZ = 24
} = {}) {
  const sign = side === 'left' ? 1 : -1;
  const sidePanelId = `${assemblyId}/side-${side}`;
  const doorPanelId = `${assemblyId}/door-${side}`;
  const position = [sideInnerX, y, doorRearZ];
  const bores = [
    { panelId: doorPanelId, at: [sideInnerX + sign * 6.5, y, doorRearZ], axis: [0, 0, -1], d: 35, t: 13, drillMode: 2 },
    { panelId: doorPanelId, at: [sideInnerX + sign * 16, y - 22.5, doorRearZ], axis: [0, 0, -1], d: 2, t: 10, drillMode: 2 },
    { panelId: doorPanelId, at: [sideInnerX + sign * 16, y + 22.5, doorRearZ], axis: [0, 0, -1], d: 2, t: 10, drillMode: 2 },
    { panelId: sidePanelId, at: [sideInnerX, y - 16, doorRearZ + 37], axis: [-sign, 0, 0], d: 2, t: 10, drillMode: 2 },
    { panelId: sidePanelId, at: [sideInnerX, y + 16, doorRearZ + 37], axis: [-sign, 0, 0], d: 2, t: 10, drillMode: 2 }
  ];
  return {
    id,
    catalogId: 'hinge71b',
    sha256: compositePin,
    kind: 'hinge',
    assembly: 'composite',
    requiredMemberPatterns: ['71B3550', '173L6100'],
    meshPolicy: 'required',
    datumMode: 'faceFace',
    panelIds: [sidePanelId, doorPanelId],
    position,
    bores
  };
}

// Local hinge arm/plate triangles relative to mounting site [sideInnerX, y, doorRearZ].
export const compositeHingeLocalVertices = [
  [0, -10, 2], [22, -10, 2], [22, 10, 38],
  [0, -10, 2], [22, 10, 38], [0, 10, 38]
];

export const moventoCatalogBytes = Buffer.from('synthetic composite movento runner fragment');
export const moventoPin = createHash('sha256').update(moventoCatalogBytes).digest('hex');

export function moventoRunnerSite({
  id = 'movento-1',
  assemblyId = 'a',
  drawerId = 'd1',
  leftX = 16,
  openingWidth = 568,
  yBottom = 30,
  zFront = 20,
  nominalLength = 350,
  boxHeight = 140
} = {}) {
  const rightX = leftX + openingWidth;
  const sideLeft = `${assemblyId}/side-left`;
  const sideRight = `${assemblyId}/side-right`;
  const drawerBottom = `${assemblyId}/${drawerId}-bottom`;
  const drawerBack = `${assemblyId}/${drawerId}-back`;
  const rearZ = zFront + nominalLength - 10;
  const position = [leftX, yBottom, zFront];
  const bores = [
    { panelId: sideLeft, at: [leftX, yBottom + 37, zFront + 37], axis: [-1, 0, 0], d: 4, t: 10, drillMode: 2 },
    { panelId: sideLeft, at: [leftX, yBottom + 37, zFront + 261], axis: [-1, 0, 0], d: 4, t: 10, drillMode: 2 },
    { panelId: sideRight, at: [rightX, yBottom + 37, zFront + 37], axis: [1, 0, 0], d: 4, t: 10, drillMode: 2 },
    { panelId: sideRight, at: [rightX, yBottom + 37, zFront + 261], axis: [1, 0, 0], d: 4, t: 10, drillMode: 2 },
    { panelId: drawerBottom, at: [leftX + 35, yBottom + 13, zFront + 40], axis: [0, 1, 0], d: 3, t: 10, drillMode: 2 },
    { panelId: drawerBottom, at: [rightX - 35, yBottom + 13, zFront + 40], axis: [0, 1, 0], d: 3, t: 10, drillMode: 2 },
    { panelId: drawerBack, at: [leftX + 32, yBottom + 7, rearZ], axis: [0, 0, -1], d: 6, t: 10, drillMode: 2 },
    { panelId: drawerBack, at: [rightX - 32, yBottom + 7, rearZ], axis: [0, 0, -1], d: 6, t: 10, drillMode: 2 }
  ];
  return {
    id,
    catalogId: 'movento350',
    sha256: moventoPin,
    kind: 'runner',
    assembly: 'composite',
    requiredMemberPatterns: [
      `760H${nominalLength}0S`,
      { pattern: 'T51.7601', count: 2 }
    ],
    meshPolicy: 'required',
    datumMode: 'box',
    boxSize: [openingWidth, boxHeight, nominalLength + 3],
    panelIds: [sideLeft, sideRight, drawerBottom, drawerBack],
    position,
    bores
  };
}

// Local runner rail triangles relative to [leftX, yBottom, zFront].
export const moventoRunnerLocalVertices = [
  [0, 4, 10], [4, 4, 10], [4, 24, 320],
  [0, 4, 10], [4, 24, 320], [0, 24, 320]
];
