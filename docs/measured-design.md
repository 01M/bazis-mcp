# Measured elevation to review geometry

Run npm run build, then node scripts/Inspect-Measured.mjs INPUT NEW_PRIVATE_DIR [SHOP_PROFILE_JSON]. Keep plan.json, transfer-review.json, compliance-report.json and offline review.html outside Git. No native writes. Omitting SHOP_PROFILE_JSON runs national GOST overall checks and records SHOP_PROFILE_NOT_CONFIGURED.

Synthetic input in mm with up to three decimals

~~~json
{"source":"synthetic elevation","width":900,"height":1200,"depth":400,"runs":[
  {"id":"a","width":900,"levels":[
    {"id":"low","height":600,"cabinet":{"panelThicknessMm":16,"depthMm":370,"shelfCount":1}},
    {"id":"high","height":600,"bays":[{"id":"one","x":40,"y":40,"width":820,"height":520}]}
  ]}
]}
~~~

Runs advance from the left. Levels rise from the nominal base. Bay coordinates start at the lower left of each level. IDs are unique among siblings. Each run closes to total height and the run widths close to total width. Specify reserve=true for a reserved level. Omitting all treatments leaves an unresolved volume.

Clear rectangles in each row share bottom and height. Complementary horizontal strips span the width and vertical strips stop at them. They are conceptual envelopes. Cabinet levels reuse planCabinet for open carcasses. Preview Z increases toward the viewer from the rear, reflecting planner Z using panel extent. Any depth difference remains in front. Never feed preview coordinates directly to the worker or the front-origin overlay screen.

Source records manual review. Resolve survey datums, spans, joins, hardware, finishes, allowances and approval separately.

## Measurement checks

Optional level checks contain an id, axis (width, height or depth) and terms. Each term supplies id, length in mm, count, source and an explicit assumed boolean. Positive residuals are unallocated. Negative residuals exceed the available dimension. Even exact arithmetic with assumed inputs remains provisional. Checks report alternatives independently and never authorize construction.

Optional site fields are height, commonDatum, minGap, maxGap and source. An unknown datum suppresses subtraction. A common datum allows comparison to the inclusive range. Optional cabinet.front requires thickness, gap and source. The two dimensions must exactly consume the remaining depth. This reserves space without mounting hardware.

Use cabinet.clearHeights for bottom-to-top openings in mm. Supply one more opening than shelves. The clear heights and all horizontal panels must close the level exactly. Only the plain preview shelves move. The existing integer cabinet planner and native worker have no fractional placement guarantee.

## Lower assemblies and transfer review

A level may instead specify modules, ordered left to right with a unique id and positive width. They inherit the level height and must exactly fill its width. Each can hold a cabinet, bays, a reserve or an unresolved zone, plus independent checks. No nested modules. Use bays for conceptual envelopes when panel construction is uncertain. Keep unassigned space explicit.

The CLI also emits private transfer-review.json. Only plain cabinet panels appear in assemblies. Each panel is expressed in local front-origin coordinates with positive Z into the body. The comparison removes the laboratory block offset and checks both bounds of each axis against nominal cabinet probe placements by unique ID. Deltas are measured minus nominal in mm. Zero differences do not verify native geometry, contour, finishes, stock, drilling or permission. Both paths use the same underlying cabinet planner. This diagnostic detects placement changes and frame errors, and cannot independently certify the builder. Never use the report as a worker grant.

## Measured placements

Each transfer entry retains nominal probe deltas and includes layout with blockOriginMm and placements in the project frame (positive Z inward from the front envelope). Owner origins are local. Bounds and front planes are global. Explicit openings drive shelves from above, checked against the elevation from below. The lab fixture translation is removed. Native build readiness stays false until a separately authorized operation verifies the actual model.
