# Checking projected drawer joint bores

Run `node scripts/drawer-joints.mjs <private-projection.json>` or import `inspectDrawer`. Run `node --test tests/drawer-joints.test.mjs` for a complete synthetic example and generated variations. No native calls or file writes. Exit 1 stops on the first invalid input or inconsistent joint. Exit 0 reports consistency within this projection only.

## Scope and input

Use a verified single-unit rectangular five-panel assembly with flush tops and a bottom spanning the full depth. Independently establish panel identity, physical planes, orientation and bore ownership before projecting. Keep source documents and private projections outside Git. Only include the joint bores. Account for all other operations separately against the source inventory. Scanning the XML for matching sizes alone cannot establish identity.

Set `frame` to `flush-top-opposed-sides-v1` only after confirming the following convention in millimetres. Each entry of `panels` supplies unique string `id`, finished local X and Y extents `length` and `height` starting at zero, physical `lowZ` and `highZ` including face layers, and `bores`.

| Role | Local X | Local Y | Contact |
| --- | --- | --- | --- |
| low | rear to front | up | inner high Z |
| high | rear to front | up | inner low Z |
| front | low to high | up | high Z toward front |
| back | low to high | up | low Z toward rear |
| bottom | low to high | front to rear | high Z under front and back |

Use local entry points on finished planes and exact cardinal directions in the specification reader's bore format (`localEntry`, `localDirection`, `diameterMm`, `depthMm`, `drillMode` 2). No fitting or rounding. Supply independently known positive axial pair counts in `counts` for every front/back/bottom to low/high seam plus front-bottom and back-bottom, keyed as e.g. `front-low`.

Each allowed recipe in `rules` specifies edgeDiameter, edgeDepth, faceDiameter, faceDepth and cup. Use null for no cup. Otherwise supply diameter, depth and local drilling direction signs by role, e.g. `{"diameter":12,"depth":14,"direction":{"front":-1,"back":1,"bottom":1}}`. Keep the recipe independent of the observations.

## Interpretation

The diagnostic derives opposing entries from panel dimensions and checks exact pairing, axis, blind residual, distinct allocation and optional intersection of the axial endpoint with the cup centreline inside the cup depth. It rejects missing mates, unsupported holes and leftover joint operations. The minimum reported residual concerns the side face holes only.

A coherent shift of an entire joint can still pass. Retain the independent design comparison and source hashes. This diagnostic cannot attest physical poses, catalog compatibility, strength, collisions, hardware travel or production readiness. It grants no build or export capability.
