# Measured elevation to review geometry

Run npm run build, then node scripts/Inspect-Measured.mjs INPUT NEW_PRIVATE_DIR. Keep both plan.json and offline review.html outside Git. No native writes.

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
