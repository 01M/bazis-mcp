export function exactSnapshotFromRecipe(recipe, { withPositions = true } = {}) {
  let pos = 1;
  return {
    fixtureFree: true,
    rootCount: recipe.assemblies.length,
    calculatedHoles: 0,
    assemblies: recipe.assemblies.map(asm => ({
      id: asm.id,
      blockName: asm.displayName ?? asm.blockName,
      originMm: [...asm.blockOriginMm],
      panels: asm.panels.map(p => ({
        identity: p.identity,
        name: p.displayName ?? p.name,
        designation: p.designation,
        articlePosition: withPositions ? String(pos++) : '',
        material: p.material,
        coreThicknessMm: p.coreThicknessMm,
        finishedSizeMm: [...p.faceSizeMm],
        positionMm: [...p.panelOriginMm],
        frameMm: [[0,0,0],p.localX,p.localY,p.localZ].map(dir =>
          dir.map((v,k) => asm.blockOriginMm[k] + p.panelOriginMm[k] + v*100)),
        ...(!p.curve ? {outlineMm: rectangle(...p.faceSizeMm)} : {}),
        ...(!p.curve && !p.grooves && !p.mitreCuts ? {
          faceVertices:stockFaces(p.faceSizeMm[0],p.faceSizeMm[1],-p.coreOffsetZMm,p.finishedThicknessMm-p.coreOffsetZMm)
        } : {}),
        boundsMinMm: [...p.worldMinMm],
        boundsMaxMm: [...p.worldMaxMm],
        bent: false,
        cuts: 0,
        contourSegments: 4,
        textureOrientation: p.textureOrientation,
        frontFace: p.frontFace,
        bands: p.bands.map((b, idx) => ({
          ...b,
          elemIndex: idx,
          cutIndex: -1
        })),
        veneers: p.plastics.map(pl => ({
          material: pl.material,
          thicknessMm: pl.thicknessMm,
          materialWidthMm: pl.materialWidthMm,
          side: pl.side,
          textureOrientation: pl.textureOrientation
        }))
      }))
    }))
  };
}

function rectangle(w,h) {
  return [[[0,0],[w,0]],[[w,0],[w,h]],[[w,h],[0,h]],[[0,h],[0,0]]];
}

// Synthetic stock tessellation. Cut rectangles use local x0,y0,x1,y1
// and an optional entry face. Omit the face for a through opening.
export function stockFaces(w,h,zLo,zHi,cuts=[]) {
  const vs=[];
  for (const z of [zLo,zHi]) {
    const holes=cuts.filter(c=>c[4]===undefined || c[4]===z);
    const grid=(k,end)=>[...new Set([0,end,...holes.flatMap(c=>[c[k],c[k+2]])])].sort((a,b)=>a-b);
    const xs=grid(0,w),ys=grid(1,h);
    for (let i=1;i<xs.length;i++) for (let j=1;j<ys.length;j++) {
      const l=xs[i-1],r=xs[i],b=ys[j-1],t=ys[j];
      if (holes.some(([x0,y0,x1,y1])=>l>=x0 && b>=y0 && r<=x1 && t<=y1)) continue;
      vs.push([l,b,z],[r,b,z],[r,t,z],[l,b,z],[r,t,z],[l,t,z]);
    }
  }
  return vs;
}
