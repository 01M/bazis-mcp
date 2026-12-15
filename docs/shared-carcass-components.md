# First semantic shared-carcass component increment

The existing `bazis_plan_cabinet` offline tool now accepts **either** the legacy single-opening `shelfCount` or `sections` (2–4 ordered, named clear openings). Do not combine both. Explicit opening widths plus shared partition thicknesses and the two outer sides must exactly equal carcass width. X right, Y up, Z front-to-back, millimetres. This is a geometry draft, not a finished production plan.

Each section has a unique ID, its own shelf count and optional shelf front inset. One physical vertical partition sits between adjacent sections, between the same continuous top and bottom. Stable panel IDs and resolved opening bounds expose shared left/right faces, floor/ceiling identities and common supporting depth; this depth does not certify fitting/motion clearance. Internal shelf and partition contact faces are explicit with `attachment:'unresolved'`. No fake mounting or boring is generated for these contacts. Legacy external overlays are rejected for sectioned plans until front/back compatibility is specified.

Example locally authored JSON:

```json
{
  "widthMm": 1000,
  "heightMm": 800,
  "depthMm": 400,
  "panelThicknessMm": 16,
  "frontEdgeBandThicknessMm": 1,
  "carcassJoinery": "dowel8x30",
  "sections": [
    {"id":"left","openingWidthMm":400,"shelfCount":2,"shelfFrontInsetMm":20},
    {"id":"right","openingWidthMm":552,"shelfCount":1}
  ]
}
```

This example has 8 new panels (4 outer, 1 partition, 3 shelves), 8 unresolved internal contacts and 5 clear openings. The optional existing D8×30 pattern remains a **synthetic laboratory drilling carrier** for the eight outer corner pairs only, never actual catalog dowels or new internal joinery. The established native cabinet lab can prepare/build this shape using the existing `Prepare-CabinetProbe.mjs ... --authorize --accept-cabinet --authorize-save --spec ...` or prepared MCP cabinet route. Local bounds: synthetic MDF16, front band 1 mm, D8 pattern, maximum eight internal panels total; original synthetic fixture remains in the output, no production numbering approval. The existing independent native admission oracle checks all new box positions, axes, identities and bands from the declared section widths/counts, before mutation; the existing native panel/contour/finish/drilling/readback verifier is reused, not replaced. Full native acceptance of the new route is pending. No new family-specific product worker, catalog mounting or fixture-free release is claimed.

Next: connect the semantic section plan to the modern fixture-free worker/publication lifecycle, then actual local native catalog/scheme evidence for internal joints and variable shelf/partition mounting. Group new native acceptance; do not repeat already accepted mixed layouts or invent native API behavior. The present geometry implementation is a real extension of the bounded native draft path, not a general FurnitureProject or complete construction.

## Clean geometry-only worker (natively accepted)

Version-three locally prepared project plans use the existing project-ID MCP queue and resident host. `-Family project -Worker -SectionDraftDefinition <local JSON>` authorizes exactly two different open shared-carcass drafts. Definition is `{"schemaVersion":1,"specs":[<spec>,<different spec>]}`; each spec has 2–4 sections, synthetic MDF16, 1 mm front band, no `carcassJoinery`, at most eight internal panels total. The pinned old synthetic file is copied privately, verified and its two exact fixture roots removed. Shared panel/edge construction, native numbering, commit, candidate reload, exclusive publication, final reload, independent artifact checking and anchor restoration are reused. The output must contain only one carcass block and its planned panels, with zero native calculated holes and `attachmentVerified:false`. No synthetic drilling carrier is installed. Successful acceptance status is `McpSectionDraftGeometryVerified`, not construction/production approval. Native behavior (including empty-fastener hole calculation and stable readback after numbering) accepted in both layouts at 1cfab6e / CI #143. Actual joints still require local catalog/scheme evidence. Exact CI passed and grouped native acceptance is complete for this narrow scope.

## Clean shared-carcass geometry accepted — 2026-12-15

Operator PowerShell transcript at exact revision `1cfab6eb079f7991fd8906a4c76d72eb878b81e5`, [CI #143](https://github.com/01M/bazis-mcp/actions/runs/49429644110) passed 200/200 tests, 26/26 mutations, zero skipped on Windows Node 22.14.0 and 26. The candidate passed the validation-branch gate before fast-forward to main.

One new resident host, two locally authorized version-three project drafts through the real stdio MCP worker. No accepted ready-made cabinet geometry was imported; the pinned synthetic starting file served only as a disposable fixture, removed before construction.

| Carcass dimensions W×H×D (mm) | Section clear widths (mm) | Shelf counts | Shelf front insets (mm) | Partitions | Panels | Calculated holes |
| --- | --- | --- | --- | ---: | ---: | ---: |
| 1000×800×400 | 400, 552 | 2, 1 | 20, 0 | 1 | 8 | 0 |
| 1400×900×450 | 280, 300, 340, 400 | 0, 1, 2, 2 | 0, 0, 20, 35 | 3 | 12 | 0 |

Both use synthetic MDF16 and 1 mm front band. Both jobs emitted state=verified, fixtureFree=true, positionsVerified=true, attachmentVerified=false, diagnostic=null; distinct B3D outputs (38121 and 36115 bytes), saved and reopened via independent artifact gates. Worker idle, remainingJobs=0. Controller emitted McpSectionDraftGeometryVerified (verifiedJobs=2) and ResidentSessionVerified (anchorRestored=true). This is operator transcript evidence, not remote inspection of private B3D files. No output IDs, private source paths or hashes required in tracked documentation.

Accepted scope: new common carcass geometry, stable panel identities, shared partitions, independently sized shelves (including empty section), native contour/edge evidence, native numbering and candidate/final reload, absence of unintended calculated holes, exact independent artifact checks and anchor recovery on success. The second case reaches the current eight-internal-panel limit. No actual fastening, internal joint drilling, real shop material/blank-size approval, finished cabinet, structural validation or production release. attachmentVerified=false, engineeringApproved=false, manufacturingBlankSizesVerified=false remain mandatory.

Do not repeat either layout simply to re-establish baseline. Next new capability is actual native joint/catalog mounting and independent bore association for the shared carcass, using confirmed local catalog evidence and existing trusted native operations, not synthetic drilling carriers or guessed vendor coordinates.
