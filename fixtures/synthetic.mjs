export function syntheticModel() {
  const panel = {
    UID: 3, Name: 'Synthetic panel', kind: 'panel', Thickness: 16,
    MaterialName: 'Synthetic MDF', Bent: false, TextureOrientation: 1,
    Position: { x: 0, y: 0, z: 0 }, GSize: { x: 600, y: 400, z: 16 },
    GabMin: { x: 0, y: 0, z: 0 }, GabMax: { x: 600, y: 400, z: 16 },
    Contour: { Count: 4 }, Butts: { Count: 0 }, Cuts: { Count: 0 }, Plastics: { Count: 0 }
  };
  return {
    Count: 2, Objects: [
      { UID: 1, Name: 'Synthetic block', kind: 'block', List: true, Count: 2,
        Objects: [{ UID: 2, Name: 'Other' }, panel] },
      { ...panel, UID: 4 }
    ]
  };
}

export const checker = Object.fromEntries(
  Object.entries({
    Panel: 'panel', Layer: 'layer', FurnAsm: 'purchasedItem', Fastener: 'fastener',
    Limits: 'dimensionalFrame', ExtrusionBody: 'extrusion', Block: 'block'
  }).map(([suffix, kind]) => ['ObjectIs' + suffix, object => object.kind === kind])
);
