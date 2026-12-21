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

## Universal native carcass draft (`Prepare-MeasuredDraft.mjs`)

Each arrangement records phase, mode, restored count and verification in `numberingEvidence`. Bind UID to semantic identity within each document, restore only cleared panel designations and confirm ArtPos survives every check. Raw candidate and published snapshots must match the committed snapshot before any numbering operation on reload. The legacy designationsRestoredCount covers allObjects alone.

After `npm run build`, generate a standalone, syntax-checked BAZIS Script API 9 draft from any measured JSON and optional private shop `ProductionProfile`:

```powershell
node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR `
  [--shop-profile SHOP_PROFILE.json] [--catalog-manifest CATALOG.json] [--fixture PINNED_FIXTURE.b3d] `
  [--material NAME] [--veneer 0.5] [--band 1 | --no-band] [--shelf-gap 1.25] `
  [--expires-minutes 60] [--allow-compliance-warnings]
```

What this enforces:
- Uses ONLY the exact pinned synthetic cabinet fixture (`31158` bytes, SHA-256 `fb3415e8...`) as an isolated starting document — refuses any customer `.b3d`.
- Compiles all assemblies in `plan.transfer` via pure zero-dependency `scripts/measured-draft-plan.mjs`: supports fractional `clearHeights`, optional symmetric side-gap deduction (`--shelf-gap`) on `shelf-*` panels, optional two-sided face veneers (`--veneer`, with core substrate validation via `resolveVeneeredThickness` and core Z offset), front edge banding (`AddButt`), global inter-assembly AABB collision rejection and automatic GOST + shop `ProductionProfile` checks.
- Refuses to prepare a native script on compliance failure unless `--allow-compliance-warnings` is explicitly passed (always recorded in `manifest.json` and `compliance-report.json`).
- Bundles self-contained `bridge/measured-draft-runtime.js` + embedded validators into `Build-MeasuredDraft.js` (syntax-checked via `vm.Script`) alongside `Start-MeasuredDraft.b3d`, `plan.json`, `recipe.json`, `compliance-report.json` and `manifest.json`.
- When executed in BAZIS Script API 9 on `Start-MeasuredDraft.b3d`, the runtime verifies the pinned fixture, deletes it by UID, constructs every assembly block and panel, checks zero unexpected calculated drilling, runs native `ArrangeObjects` while preserving `UID -> Designation`, commits, saves `candidate.b3d`, independently reloads `candidate.b3d`, publishes `export/<projectId>.b3d` exclusively, reloads the published file, restores the pinned anchor and writes `receipt.json` (`MeasuredDraftReopened`).
- Always keeps `engineeringApproved: false`, `productionApproved: false`, `manufacturingBlankSizesVerified: false` and `attachmentVerified: false`. One diagnostic single-assembly run passed at c1e5df2 ([scope](archive/native-results.md#measured-draft-2026-12-21)). Multi-assembly native verification, hardware mounting, mitre cuts and shop blank allowances remain separate gates.

## Independent shelf, rear and hinged overlay door dimensions

The measured cabinet accepts optional integer finished `shelfThicknessMm` (defaults to `panelThicknessMm`), `back` as `{mode: "overlay" | "inset", thicknessMm: positive integer}` or legacy `"overlay6"`, and `doors` as `{mode: "overlay-single-left" | "overlay-single-right" | "overlay-double", thicknessMm: positive integer, gapMm?: mm, perimeterGapMm?: mm, centerGapMm?: mm}` or legacy `"overlay-double16"`. All panel thicknesses are limited to 100 mm. Front/door thickness plus standoff gap plus `depthMm` plus overlay rear thickness must equal available depth (and any explicit `front` envelope must match `doors`). Inset backs fill the opening between rails and sides flush at the rear and reduce shelf depth by their exact thickness. No grooves or machining allowances. Backs get neither automatic veneer nor edge bands. Doors receive all four edge bands (`left`, `right`, `bottom`, `top` when banding is enabled), optional separate `doorVeneer` (defaulting to body veneer), and automatic ГОСТ 16371-2014 clause 5.2.2 opening gap checks (`<= 2.0 mm` for perimeter and double-door center gaps). Single doors reject `centerGapMm`. The shop profile checks resulting cores across carcass, shelves, doors and bare backs.

## Optional rigid and composite (`TFurnAsm`) catalog fittings

Bind each catalog ID to a private SHA-256 pin. Compare `FindDatumMode` before mounting and distinguish `face`, `faceFace`, `faceButt` and `box`. Rigid catalog fittings (`.f3d`) use a required physical mesh for supports and connectors; only explicitly `drilling-only` dowels with zero triangles can report `physicalMeshVerified: false`. Composite catalog assemblies (`.fr3d` or `.f3d`, `assembly: "composite"`, `o.List === true`) support `kind: "hinge"` (requiring `faceFace` datum and mating `[side, door]` panels) and `kind: "connector"`, walk up to 64 unique-UID non-panel subtree members, verify word-boundary `requiredMemberPatterns` (e.g. `71B3550`, `173L6100`), register every leaf fastener carrier with `NewHoleDrilling`, check all calculated bores 1-to-1 and test leaf meshes against all foreign panels. Compare native bounds with both raw and `ToGlobal` vertex frames, rejecting ambiguity. Recheck all members, carriers, calculated bores and fitting identities after both native reloads. Rigid `faceFace` shelf supports (C3 at `f2842a8`) and mixed composite `.fr3d` BLUM `71B3550` + `173L6100` hinges + 4-edge banded overlay doors + rigid D5 supports (D1 at `ce8a8eb`) are live-verified on BAZIS 2026.12.3 for their tested scopes. Veneered door/hinge combinations, shop blank allowances and engineering approval remain separate gates.

Use the top-level optional `fittings` array. The executable synthetic [site examples](../fixtures/measured-fittings.mjs) use fixture-specific IDs. For measured input, substitute the complete panel identities from the layout (run/level/panel). The separate local manifest is an array of `{catalogId, filename}` with one canonical absolute local `.f3d` or `.fr3d` filename per distinct catalog ID. Keep both inputs and every output outside Git. Only the private grant contains catalog filenames. Pin bytes at preparation, before any native edit, before mount and after mount.

- Each site supplies unique `id`, `catalogId`, lowercase `sha256`, `kind` (`shelfSupport`, `connector`, `dowel`, `hinge`), optional `assembly` (`"rigid"` default or `"composite"`), optional `requiredMemberPatterns` (composite only), `meshPolicy`, `datumMode`, `panelIds` in mounting order (`[side, shelf]` for supports, `[side, door]` for hinges), `position` and `bores`. Position and bore vectors use world millimetres in the transfer frame, `+Z` into the cabinet. No catalog paths in sites.
- Per the [API 9 reference](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html), `face` uses `panel1` and explicit `rotationAngle`, `faceButt` and `faceFace` use `panel1` and `panel2` (for `faceFace` shelf supports, live API 9 passes `panel1 = shelf, panel2 = receiving side`; for `faceFace` hinges, `panel1 = side, panel2 = door`), and `box` uses positive `boxSize`. All require a matching native datum. Rigid sites require one rigid fastener root (`!o.List && ObjectIsFastener`); composite sites require one non-panel list root (`o.List`) with unique UIDs across the subtree and zero panel descendants. Proxy profiles or extra roots fail closed.
- Each bore has panelId, entry at, cardinal inward unit axis, positive diameter d and depth t, and integer drillMode. The first is the primary seating datum on panel1. Both joint panels must mate and receive drilling. Dowel bores must oppose one another on the same axis. Intersecting bore envelopes are conservatively rejected. Preserve one definition per calculated bore. At most 256 sites, 32 bores each and 500000 triangles total per snapshot.
- The shelf is panel2. Its actual lateral gap constrains the collar. For a round support, measure the largest radius relative to the native X-axis bore inside the shelf footprint. Require the upper generator to meet the underside within 0.001 mm and reject overrun. Where the mesh has no top contact vertex, require rim samples surrounding the axis. Keep the collar outside the footprint. Test triangles against all panels, allowing only the declared cylindrical bores. Mesh frame selection requires exactly one vertex interpretation contained by the native bounds. No acceptance from bounds alone. The receipt inspection contains fitting definitions, geometry, calculated bores and placement verdicts. A drilling-only result cannot establish physical fit.
- Live checks still needed for each selected asset: native local definition transformation, calculated world coordinates, datum and owner behavior, mesh frame, contact, numbering and both reloads. No strength or series-wide approval follows from one passing variant.

### Mesh precision

meshPanelCollisions uses toleranceMm in the panel argument, finite from 0 to 0.001 mm, default zero. Apply it only to radial and axial limits and clipped polygons confined to one stock boundary. Native raw components must all round-trip through float32 before the measured fitting verifier uses 0.0001 mm for receivers and the supported shelf. Other panels keep zero tolerance. No adjustment of planned bore position, measured diameter, transformation, saved mesh or rotation angle. Both frame and drilling checks remain mandatory.

## 45-degree mitre bevels and opening kinematics (Stage 2 — E1c live accepted for solid MDF)

- Optional top-level `mitreCuts` array specifies per-panel 45° bevel cuts (`{panelId, axis: 0|1, max, high, name?, sign?, mirrorGroup?}`). `compileMeasuredDraftRecipe` rejects rear-panel cuts, duplicate edges, cuts wider than panel stock, and banded bevel edges (automatically omitting the automatic front band when the front edge is mitre-bevelled).
- Two panels sharing a `mirrorGroup` must share identical finished dimensions with opposite `high` bevel sides; the compiler automatically assigns distinct `frontFace` (`0` vs `1`) and distinct cut signs (`M45L` / `M45H`) so `ArrangeObjects` preserves separate `ArtPos` values (`verifyMirroredBevelSeparation`).
- In `bridge/measured-draft-runtime.js`, `panelOperations.AddCut(panel, panelOperations.cutType.freeForm, name, sign)` executes **after** `AddPlastic` over the full finished Z envelope `[-coreOffsetZMm, finishedThicknessMm - coreOffsetZMm]` with a `1 mm` CNC cutter overrun past stock faces along the exact 45° plane. Readback verifies `Cuts.Count`, `cutDetails` and actual panel local triangle vertices via `verifyMitreBevelMesh` across both native reloads so uncut corners fail closed. Live acceptance `E1c` passed on unveneered `16 mm` MDF at `612fc25` (`ArtPos` `4` vs `3`, zero uncut corners); combining `AddPlastic(0.5 mm) + AddCut(45°)` remains blocked by a confirmed BAZIS 2026.12.3 native tessellator quirk (`UNCUT_BEVEL_CORNER` `t - 0.5 mm` on one sharp-tip veneer end-cap triangle, observed on `E1` and `E1b` without waiver).
- Pure module `scripts/opening-kinematics.mjs` (`analyzeOpeningKinematics`) evaluates simultaneous door-vs-door swing, door-vs-drawer travel and static obstacle clashes via 2D SAT in the X–Z plane with vertical Y-overlap gating, computing exact safe opening-angle limiters (e.g. `86°` hinge limiters). Wired into top-level measured JSON `kinematics`, `compileMeasuredDraftRecipe` and `Prepare-MeasuredDraft.mjs` (persisting `kinematics-report.json` and `manifest.kinematicsOk`, with optional `enforce: true` blocking colliding drafts). Reports `simplifiedPivotModel: true, nativeKinematicsVerified: false`.

## Parametric drawers, composite `MOVENTO` runners and strict blind-bore joinery (Stage 3 — E2 live accepted)

- Optional `cabinet.drawers` array (`system: "blum-movento-760h" | "blum-tandem-560h"`, nominal length `nominalLengthMm`, box dimensions `boxHeightMm`, `sideThicknessMm`, `bottomThicknessMm`, `bottomRecessMm`, `bottomYMm`, optional `facade` with `mode: "overlay" | "inset"`, `thicknessMm`, `heightMm`, `bottomYMm`, `gapMm`, `perimeterGapMm`) generates five non-overlapping drawer box panels (`drawer-side`, `drawer-front`, `drawer-back`, `drawer-bottom`, optional `drawer-facade`) using exact BLUM `SKW = innerWidth - 42 mm` and `SKL = NL - 10 mm` clearances, with `drawer-front` and `drawer-back` resting atop `drawer-bottom` so the full `bottomRecessMm` underside recess remains open for rails and `T51.7601` locks.
- Overlay drawer fronts close the measured front depth envelope identically to overlay doors (`measuredFrontOffsetUm`), receive 4-edge banding + `doorVeneer`, and enforce ГОСТ 16371-2014 clause 5.2.2 opening gap limits (`<= 2.0 mm` overlay, `<= 1.5 mm` inset). All cabinet drawers are automatically exported into `analyzeOpeningKinematics` for door-vs-drawer clash detection.
- Composite `box`-mode catalog fittings (`kind: "runner"`, `assembly: "composite"`, `datumMode: "box"`, `panelIds` of 2..6 panels, positive `boxSize`, optional `rotate180Y: true` to orient native `-Z`-depth catalog runners into the `+Z`-inward transfer frame) support `{ pattern, count }` article assertions (e.g. `760H3500S` × 1 and `T51.7601` × 2), up to 128 unique-UID subtree members including up to 4 nested native `ObjectIsLimits` elastic bounding frames, explicit `mounted.Orient` / `mounted.Position` placement after `MountFurniture(info, { boxSize, position, furnOwner })`, and strict blind-bore residual verification (`drillMode === 2` rejects `t >= panelThickness - 0.001 mm` breakthrough) across `ArrangeObjects` and both native reloads. Live acceptance `E2` passed at `1efb190` with a real local `.fr3d` BLUM `MOVENTO L=350 TIP-ON BLUMOTION 40 кг` runner (`toleranceMm: 0`, `physicalMeshVerified: true`).

## Production XML verification (`Verify-MeasuredXml.mjs`, Stage 4 — D1.xml & E2.xml verified)

Run `node scripts/Verify-MeasuredXml.mjs --recipe RECIPE.json --xml EXPORT.xml [--receipt RECEIPT.json] [--strict-zero-width]` to cross-check a genuine BAZIS specification XML export against a compiled measured-draft recipe (and optional live receipt `ArtPos`). Pure zero-dependency `scripts/measured-xml-verify.mjs` enforces an exact 1-to-1 panel bijection (expanding grouped `Количество > 1` rows), verifies finished and clipped unbanded cut dimensions, thicknesses, base materials, edge bands (`СписокКромок1..4`), veneers, exact local bore coordinates/directions/diameters/depths/types (`Глухое`/`Сквозное`), composite hardware article totals, rigid hardware minimums, and fails closed on `auditSpecificationXml` double-counting (`POSSIBLE_DOUBLE_COUNTING`) while surfacing zero-width catalog profiles (`zeroWidthProfiles`) transparently. Verified against genuine BAZIS 2026.12.3 exports `D1.xml` (`8/8` panels, `13/13` bands, `24/24` bores, `0` issues) and `E2.xml` (`11/11` panels, `8/8` bands, `4/4` bores, `1` vendor sync shaft flagged, `0` issues). All four approval flags remain `false`.
