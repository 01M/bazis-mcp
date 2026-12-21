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
