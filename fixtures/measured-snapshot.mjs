export function exactSnapshotFromRecipe(recipe, { withPositions = true } = {}) {
  let pos = 1;
  return {
    fixtureFree: true,
    rootCount: recipe.assemblies.length,
    calculatedHoles: 0,
    assemblies: recipe.assemblies.map(asm => ({
      id: asm.id,
      blockName: asm.blockName,
      originMm: [...asm.blockOriginMm],
      panels: asm.panels.map(p => ({
        identity: p.identity,
        name: p.name,
        designation: p.designation,
        articlePosition: withPositions ? String(pos++) : '',
        material: p.material,
        coreThicknessMm: p.coreThicknessMm,
        finishedSizeMm: [...p.faceSizeMm],
        positionMm: [...p.panelOriginMm],
        frameMm: [[0,0,0],p.localX,p.localY,p.localZ].map(dir =>
          dir.map((v,k) => asm.blockOriginMm[k] + p.panelOriginMm[k] + v*100)),
        ...(!p.curve ? {outlineMm: rectangle(...p.faceSizeMm)} : {}),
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
