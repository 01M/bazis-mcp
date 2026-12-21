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
