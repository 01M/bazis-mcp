import { z } from 'zod';

const modelContext = z.string().regex(/^[0-9a-f]{64}$/);
const uid = z.string().regex(/^-?\d{1,20}$/);
const text = z.string().max(256).nullable();
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const coordinate = z.number().finite();
const vector = z.strictObject({ x: coordinate, y: coordinate, z: coordinate });
const size = z.strictObject({
  x: coordinate.nonnegative(), y: coordinate.nonnegative(), z: coordinate.nonnegative()
});
const kind = z.enum([
  'panel', 'layer', 'purchasedItem', 'fastener', 'dimensionalFrame',
  'extrusion', 'block', 'list', 'other'
]);
const base = {
  uid, parentUid: uid.nullable(), depth: count.max(127), kind, name: text,
  isList: z.boolean()
};
const validHierarchy = (item: { uid: string; parentUid: string | null; depth: number }) =>
  item.uid !== item.parentUid && (item.depth === 0) === (item.parentUid === null);
const treeItem = z.strictObject(base).refine(validHierarchy);
const detail = {
  ...base, designation: text, articlePosition: text,
  position: vector.nullable(), size: size.nullable(),
  boundsMin: vector.nullable(), boundsMax: vector.nullable(),
  isAssemblyUnit: z.boolean()
};
const panelData = z.strictObject({
  material: text, thickness: coordinate.positive(), bent: z.boolean(),
  textureOrientation: z.number().int(),
  contourElements: count, edgeTreatments: count, cuts: count, plastics: count
});
function validBounds(item: {
  boundsMin: z.infer<typeof vector> | null; boundsMax: z.infer<typeof vector> | null;
}) {
  const { boundsMin: a, boundsMax: b } = item;
  if (a === null || b === null) return true;
  return a.x <= b.x && a.y <= b.y && a.z <= b.z;
}
const panelItem = z.strictObject({
  ...detail, kind: z.literal('panel'), panel: panelData
}).refine(validHierarchy).refine(validBounds);
const objectItem = z.union([
  z.strictObject({ ...detail, kind: z.literal('panel'), panel: panelData, modelContext }).refine(validHierarchy).refine(validBounds),
  z.strictObject({ ...detail, kind: kind.exclude(['panel']), modelContext }).refine(validHierarchy).refine(validBounds)
]);

function page<T extends z.ZodType>(item: T) {
  return z.strictObject({
    modelContext, offset: count.max(100000), total: count.max(100000),
    nextOffset: count.max(100000).nullable(), items: z.array(item).max(100)
  });
}
const treePage = page(treeItem);
const panelPage = page(panelItem);
const environment = z.strictObject({
  bridge: z.string().min(1).max(64), protocol: z.literal(2), api: z.literal(9),
  node: z.string().min(1).max(64), platform: z.literal('win32'),
  arch: z.literal('x64'), readOnly: z.literal(true)
});
// The synthetic VM on non-Windows hosts reports its actual platform/arch.
// Production support remains Windows x64; permit other Node hosts in diagnostics.
const runtimeEnvironment = environment.extend({
  platform: z.string().min(1).max(32), arch: z.string().min(1).max(32)
});

const schemas: Readonly<Record<string, z.ZodType>> = {
  ping: z.strictObject({ ready: z.literal(true) }),
  environment: runtimeEnvironment,
  model: z.strictObject({ filename: z.string().max(256), rootObjects: count, modelContext }),
  tree: treePage,
  panels: panelPage,
  object: objectItem,
  shutdown: z.strictObject({ stopping: z.literal(true) })
};

export function validResult(method: string, params: object, result: unknown): boolean {
  if (!Object.hasOwn(schemas, method)) return false;
  const schema = schemas[method];
  if (!schema?.safeParse(result).success) return false;
  if (method === 'object') {
    const data = result as z.infer<typeof objectItem>;
    const request = params as { uid?: string; modelContext?: string };
    return data.uid === request.uid && data.modelContext === request.modelContext;
  }
  if (method === 'tree' || method === 'panels') {
    const data = result as z.infer<typeof treePage> | z.infer<typeof panelPage>;
    const { offset = 0, limit = 25, modelContext: expectedContext } = params as {
      offset?: number; limit?: number; modelContext?: string
    };
    const expectedLength = Math.min(limit, Math.max(0, data.total - offset));
    const end = offset + data.items.length;
    return data.modelContext === expectedContext && data.offset === offset && data.items.length === expectedLength &&
      data.nextOffset === (end < data.total ? end : null) &&
      new Set(data.items.map(item => item.uid)).size === data.items.length;
  }
  return true;
}
