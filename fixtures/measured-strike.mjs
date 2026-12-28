// Synthetic closed prism, with the contact normal pointing into the door.
export function strikeTriangles([x,y,z],sign) {
  const points=[0,-1].flatMap(d=>[[-9,-6.5],[9,-6.5],[9,6.5],[-9,6.5]]
    .map(([u,v])=>[x+u,y+v,z+sign*d]));
  const faces=[[0,1,2],[0,2,3],[4,6,5],[4,7,6]];
  for (let i=0;i<4;i++) {
    const j=(i+1)%4;
    faces.push([i,i+4,j+4],[i,j+4,j]);
  }
  return faces.flatMap(face=>(sign===1?face:face.reverse()).map(i=>[...points[i]]));
}

export function addStrike(item,center,sign) {
  const plate=strikeTriangles(center,sign);
  if (item.members[0].parentIndex!==null) {
    for (const m of item.members) m.parentIndex=0;
    item.members.unshift({name:'kit',kind:'assembly',parentIndex:null});
  }
  const bodyCount=item.vertices.length/3;
  let firstTriangle=0;
  for (const m of item.members) {
    m.firstTriangle=firstTriangle;
    m.triangleCount=0;
    if (m.name.includes('956A1002')) m.triangleCount=bodyCount;
    if (m.name.includes('955.1008')) {
      m.triangleCount=plate.length/3;
      m.pose=[center,...[0,1,2].map(k=>center.map((v,j)=>v+Number(j===k)))];
    }
    firstTriangle+=m.triangleCount;
  }
  item.vertices.push(...plate);
}
