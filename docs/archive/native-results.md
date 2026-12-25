# Historical native bridge and laboratory observations

## Stage 7.4 carcass joinery & closed XML accepted — 2026-12-25

2026-12-25, BAZIS-Mebelshchik 2026.12.3 / Script API 9, exact CI-verified code revision `3be2367` ([validation CI](https://github.com/01M/bazis-mcp/actions/runs/51771278942), [main CI](https://github.com/01M/bazis-mcp/actions/runs/51813078533): **499/499 tests, 0 skipped, 198/198 source-only mutations** on Windows Node `22.14.0` and `26`).

### Read-only API 9 carcass joinery probe (`Probe-JoineryApi.js`)

Single read-only session (`JoineryApiProbeCompleted`, `anchorRestored: true`, zero `.b3d` writes) introspected live `fastenerOperations` (`datumMode`, `paramFastType`, `holeDrillMode`, `basePlaneMount`, `CreateFurnitureInfo`, `MountFurniture`, `NewHoleDrilling`, `FindConnectedFasteners`, `AddFastenerHole`, `GetFastenerElementList`) and `TFurnitureInfo` prototype (`LoadFromXBS`, `SaveToXBS`, `Params`, `FileName`, etc.), and proved two key native contracts:

- **Parametric `Fasteners.config` boundary:** passing bare config names (such as euroscrew or confirmats+dowels schemes) to `CreateFurnitureInfo(name)` resolves them as relative file paths under the hardware folder, triggers modal file-read errors and yields `FindDatumMode() === 0`; `CreateFurnitureInfo()` with no arguments initializes `Params = null`. Non-interactive API 9 mounting via `MountFurniture` requires pinned `.f3d`/`.fr3d` catalog files on disk.
- **Four live-verified local `.f3d`/`.fr3d` carcass connectors on the `+Z` rig:**
  - **Italiana Ferramenta `PAD` (`2 16230 10 BL`, `.f3d`):** `datumMode: face (1)`, rigid drilling-only (`0` triangles), mounts on side inner face (`rotationAngle: 0`), drills coaxial `Ø5 × 11.5 mm` blind in side + `Ø8 × 30 mm` blind in mating edge.
  - **Italiana Ferramenta `TARGET J10` (`TARGETJ10/P16/M6`, `.f3d`):** `datumMode: faceFace (2)`, rigid drilling-only (`0` triangles), requires `edge-first` panel order (`panel1 = edge, panel2 = side`) at the inner face of the horizontal panel, drills `Ø8 × 13 mm` blind in side + perpendicular intersecting `Ø10 × 40 mm` edge bore and `Ø10 × 8 mm` face bore at `20 mm` offset in the horizontal panel.
  - **Recessed 16 mm cam connector (`42.0110.01GEH` + `42.0720`, `.fr3d`):** `datumMode: faceFace (2)`, composite (`10,920` triangles), `edge-first`, drills `Ø25 × 12 mm` in side + `Ø5 × 33 mm` in horizontal panel.
  - **Corner bracket `40 × 40 × 20` (`3147`, `.f3d`):** `datumMode: faceFace (2)`, rigid physical mesh (`208` triangles), `edge-first`, drills `2× Ø2.5 × 2.5 mm` in each panel.

### Joined-carcass Stage 7.4 bathroom cabinet + strict closed XML (`3be2367`)

Extended the accepted `1106 × 1205 × 220 mm` full-hardware bathroom cabinet (`9/9` real `.FDB`-validated enamel panels, `2` animated doors, `+Z`, `comparePanelNames: false`, `16` composite fittings with `physicalMeshVerified: true`) via the new `--joinery` carcass joinery compiler (`scripts/measured-joinery.mjs`) across all four carcass corner seams (`zOffsetsFromFrontMm: [50, 140]`):

- **Bottom ↔ left/right sides:** `4×` rigid `drilling-only` `Italiana Ferramenta PAD` (`2 16230 10 BL`, `face`, `8` blind bores `Ø5 × 11.5` + `Ø8 × 30`).
- **Top ↔ left/right sides:** `4×` rigid `drilling-only` `Italiana Ferramenta TARGET J10` (`TARGETJ10/P16/M6`, `faceFace`, `edge-first`, `12` blind bores including perpendicular intersecting `Ø10 × 40` + `Ø10 × 8` + `Ø8 × 13`).

`Review-MeasuredBatch.mjs --require-xml --strict-zero-width` and `Verify-MeasuredXml.mjs --strict-zero-width` passed on the first run (**`allReopened: true`, `state: "reopened"`, `xmlChecked: true`, `zeroWidthProfiles: 0`, `ok: true`**): `MeasuredDraftReopened`, `anchorRestored: true`, `fixtureFree: true`, `1,640,272`-byte candidate/published `.b3d` exact SHA-256 match, `9/9` designations restored across all four `ArrangeObjects` phases (`ArtPos 1..7`, distinct handed `ArtPos 3` vs `4` for side panels and `6` vs `7` for top vs bottom), `16/16` physical-mesh fittings `physicalMeshVerified: true` and `8/8` `drilling-only` carcass connectors honestly flagged `physicalMeshVerified: false`, and genuine closed XML matching **`9/9` panels, `68/68` bores, all 8 hardware article counts (`6× 70T3550`, `6× 173L6100`, `8× 2574 20`, `8× 2574 36`, `2× 956A1002`, `2× 955.1008`, `4× 2 16230 10 BL`, `4× TARGETJ10/P16/M6`), `0` issues, `0` zero-width profiles, `0` possible duplicates**.

Do not repeat this accepted joined-carcass bathroom run. Parametric euroscrew/dowel `.f3d` export (if workshop requires `KON 7×50` / `Rastex 15/15 D` / `Шкант 8×30`), shop blank/enamel allowances, unseen timed real customer order, and all four approval flags remain `false`.

## Stage 7.3 full-hardware bath, radius desk & catalog probes — 2026-12-25

2026-12-25, BAZIS-Mebelshchik 2026.12.3 / Script API 9, exact CI-verified code revisions `14fac20` ([Windows CI](https://github.com/01M/bazis-mcp/actions/runs/51757314762): 492/492 tests, 183/183 mutations) and `16e67ba` ([Windows CI](https://github.com/01M/bazis-mcp/actions/runs/51760025678): 494/494 tests, 0 skipped, 186/186 source-only mutations on Windows Node `22.14.0` and `26`).

### Fixed-rig catalog inspection (`Inspect-Catalog.js` at `14fac20`)

Single read-only session (`CatalogInspectCompleted`, `anchorRestored: true`, zero `.b3d` writes) confirmed exact right-handed `+Z` rig bounds across all six panels (`side-left`, `side-right`, `bottom`, `shelf`, `top`, `door`) and `7/7` `ok: true` probes:

- **Composite `FLIPPER` (`2574 20` + `2574 36`, `.fr3d`) left & right:** both mounted cleanly (`faceFace = 2`, `192` tris) and produced `2/2` calculated blind bores (`Ø5 × 9 mm` `drillMode: 0 → 2` on side + `Ø15 × 12 mm` `drillMode: 2` edge-open pocket at `sideInner ± 6.5 mm` on shelf underside).
- **Composite `BLUM TIP-ON` door kits (`.fr3d`, long `956A1002 + 955.1008` and standard `956.1002 + 955.1008`):** mounted cleanly via `faceFace (2)` (`panel1 = bottom`, `panel2 = door`, `132` tris, `4` members). Live bore evidence showed the catalog definition (`Ø10 × 76 mm` / `Ø10 × 50 mm`) originates at the door rear face (`Z = 382`) and BAZIS clips it across the `2 mm` actuation air gap to `74 mm` / `48 mm` calculated depth entering the `bottom` front edge (`Z = 380`).
- **Standalone `TIP-ON` (`.f3d`, `faceEdge = 4`):** mounted in both `panel1 + panel2` and single-panel modes (`96` tris, `0` hole carriers).
- **Recessed `K-PUSH TECH 20 мм` (`57004020IJ`, `.f3d`, `face = 1`):** confirmed that `datumMode.face` always snaps to the panel's main plast face (`Y = 16`, drilling vertically through thickness) rather than a front butt edge.

### Full-hardware Stage 7.3 bathroom cabinet + closed XML (`16e67ba`)

Reconstructed the `1106 × 1205 × 220 mm` clearance bathroom cabinet (`9/9` real `.FDB`-validated enamel panels, `1 mm` overlay rear inset, `2 mm` actuation standoff, `+Z`, `comparePanelNames: false`, `2` animated doors) with **16 real catalog fittings** (`6×` unsprung BLUM `70T3550 + 173L6100` hinges with side pilots at `doorRearZ − 37 = 161 mm`, `8×` composite `FLIPPER 2574 20 + 2574 36` supports, and `2×` magnetic BLUM `TIP-ON 956A1002 + 955.1008` kits with `definitionStandoffMm: 2` clipped `76 → 74 mm` at `Y = 16 − 9 = 7 mm`), totaling **`48` calculated bores**.

`Review-MeasuredBatch.mjs --require-xml --strict-zero-width` passed with **`allReopened: true`, `state: "reopened"`, `xmlChecked: true`, `zeroWidthProfiles: 0`**: `MeasuredDraftReopened`, `anchorRestored: true`, `1,639,199`-byte candidate/published `.b3d` exact SHA-256 match, `16/16` fittings `physicalMeshVerified: true` (`toleranceMm: 0.0001`), `9/9` designations restored across all four `ArrangeObjects` phases (`ArtPos 1..7`), and genuine closed XML matching **`9/9` panels, `48/48` bores, `6× 70T3550`, `6× 173L6100`, `8× 2574 20`, `8× 2574 36`, `2× 956A1002`, `2× 955.1008`, `0` issues, `0` zero-width profiles, `0` possible duplicates**.

### Stage 7.3 radius desk (`33 mm` stacks + `R1330` curve + `MOVENTO L=400`, `16e67ba`)

Built and reopened a two-assembly `1384 × 800 × 560 mm` radius desk reconstruction (`15/15` real `.FDB`-validated panels: `33 mm` double-core `16 + 16 + 0.5 × 2` oak-veneered desk carcass panels, `17 mm` oak-veneered shelf and inset drawer facade, compliant `16 mm` finished drawer box sides, `16` face layers total), **`MOVENTO L=400 BLUMOTION`** (`760H4000S + 2× T51.7601`, `19` members, `7` mating panels including `drw1-front`, `4/4` blind `Ø2 × 10 mm` side bores, animated `+400 mm` drawer slide), and the **first live-accepted non-lab general `panelCurves` bent panel** (`wing/low/side-right`, `R = 1330 mm` CCW, `280 × 767 × 16 mm` developed → `277.936 × 767 × 45.012 mm` bent, `652` triangles, `ArtPos 5` distinct from flat `ArtPos 7`).

Receipt verified `MeasuredDraftReopened`, `anchorRestored: true`, `351,665`-byte `.b3d`, `physicalMeshVerified: true` on `MOVENTO`, `15/15` designations restored across all four `ArrangeObjects` phases and both native reloads. Inspection of the genuine closed XML export confirmed `33 mm` multi-layer `<ПорядокОблицовкиПласти>`, exact `4/4` side bores at `Z = ±16.5 mm`, clean `760H4000S` + `2× T51.7601` hardware counts with `0` zero-width profiles, and established live curved-panel XML behavior: BAZIS exports bent `TFurnPanel` objects as `<Панель>` rows with developed rectangular sizes (`280 × 767 × 16`, `<Прямоугольная>Y</Прямоугольная>`) and distinct `ArtPos`, **omitting bend radius `R1330` from XML** — validating the existing refusal to approve bent-panel manufacturing from XML alone.

Do not repeat these accepted bath or desk reconstructions. Shop blank/enamel allowances, carcass joinery (euroscrews/dowels/Rastex), living-room scale-up, unseen timed customer order, and all four approval flags remain `false`.

## Stage 7.1 catalog inspection and Stage 7.3 workshop-catalog bath draft — 2026-12-25

2026-12-25, BAZIS-Mebelshchik 2026.12.3 / Script API 9, exact CI-verified code revision `24df3a0` ([Windows CI](https://github.com/01M/bazis-mcp/actions/runs/51753688570): 487/487 tests, 0 skipped, 175/175 source-only mutations on Node 22.14.0 and 26).

### Read-only local catalog hardware inspection (`Inspect-Catalog.js`)

Single read-only session on the pinned synthetic fixture (`status: "CatalogInspectCompleted"`, `anchorRestored: true`, zero `.b3d` commits or saves) captured live API 9 `fastenerOperations.datumMode` (`face=1`, `faceFace=2`, `faceButt=3`, `faceEdge=4`, `parallelFaces=5`, `box=6`, `joint=7`) and exact subtree/drilling evidence across six newly collected local workshop catalog files:

- **Unsprung 110° overlay hinge (`70T3550.TLMB` + `173L6100`, `.fr3d`):** `datumMode: faceFace (2)`, `14` members, `11,604` triangles, `5/5` calculated blind bores (`Ø35 × 13 mm` cup + `2× Ø2 × 10 mm` door pilots + `2× Ø2 × 10 mm` side pilots) — ready for direct mounting in `+Z` measured drafts paired with magnetic push-to-open ejectors.
- **`MOVENTO L=400 BLUMOTION 40 кг` (`760H4000S` + `2× T51.7601`, `.fr3d`):** `datumMode: box (6)`, `19` members including `1` elastic `frame`, `21,368` triangles, `4` blind `Ø2 × 10 mm` side bores (`Z = -37 / -293 mm`, `Y = +39 mm`), zero zero-width sync profiles.
- **Composite `FLIPPER` shelf support (`2574 20` + `2574 36`, `.fr3d`):** `datumMode: faceFace (2)`, `3` members, `192` triangles, `Ø15 × 12 mm` (`drillMode: 2`) housing at `X = sideInner + 6.5 mm` and `Ø5 × 9 mm` (`drillMode: 0` auto) euroscrew pin at `Y = shelfBottom + 7 mm`; at `0 mm` shelf gap the `drillMode: 0` pin also calculated a shelf edge contact bore while the `1 mm` edge-overhanging Ø15 pocket requires explicit edge-open bore handling before production mounting.
- **Recessed magnetic `K-PUSH TECH 20 мм` (`57004020IJ`, `.f3d`):** `datumMode: face (1)`, rigid (`208` triangles), `Ø10 × 50 mm` (`drillMode: 0`).
- **Recessed `TIP-ON` door actuator (`.f3d`):** `datumMode: faceEdge (4)` — requires adding `faceEdge` mounting support before native edge mounting.
- **Door straightener (`WS067.001.013`, `.f3d`):** `datumMode: face (1)`, rigid drilling-only (`0` triangles), fixed-length `2634 mm` groove (`Ø12`) + two `Ø35 × 12 mm` end cups at `±1257 mm` (explaining unmatched straightener definitions on shorter doors).

### First workshop-catalog-bound Stage 7.3 reference build + closed XML

Rebuilt the `1106 × 1205 × 220 mm` clearance variant of the bathroom cabinet (`16 mm` body, `22 mm` overlay double doors with corrected `2 mm` actuation standoff and `2 mm` perimeter/center gaps, `8 mm` overlay rear with `1 mm` perimeter inset, `+Z` face-forward, `comparePanelNames: false`, `2` animated doors, `0` bands/fittings) using 9/9 workshop material names validated offline against the private local `.FDB` catalog (`--material-catalog`, `sourceMode: "fdb-text-scan"`).

`Review-MeasuredBatch.mjs --require-xml --strict-zero-width` passed with `allReopened: true`, `state: "reopened"`, `xmlChecked: true`, `zeroWidthProfiles: 0`, `MeasuredDraftReopened`, `anchorRestored: true`, `57,125`-byte candidate/published `.b3d` exact match, 9/9 cleared designations restored across all four `ArrangeObjects` phases (`ArtPos 1..4` cleanly grouped by geometry), and genuine closed XML matching 9/9 panels (`0` issues). Hardware mounting, shop blank allowances, enamel edge process confirmation and all four approval flags remain `false`.

## Synthetic panel lab accepted — 2026-12-25

2026-12-25, BAZIS-Mebelshchik 2026.12.3 / Script API 9, exact revision `1308d6d` (code baseline `15f745a`, [Windows CI](https://github.com/01M/bazis-mcp/actions/runs/51014226890): 477/477 tests, 0 skipped, 163/163 source-only mutations on Node 22.14.0 and 26). A freshly prepared `--panel-lab` package passed `Review-MeasuredBatch.mjs` with `allReopened: true`, `state: "reopened"`, `status: "MeasuredDraftReopened"`, `anchorRestored: true` and unchanged pinned fixture digest.

All four synthetic panels (`0` bands, `4` coating/core layers, `0` calculated bores) passed construction, all four `ArrangeObjects` phases (`allObjects` + three `check` calls, restoring 4/4 cleared designations each with stable `ArtPos 1..4`), `CommitCurrentChanges`, candidate save and reload, exclusive publication (`9,735` bytes, candidate and published `.b3d` byte-for-byte identical and matching `receipt.file` SHA-256), and final reload:

- **`probe/bend` (`ArtPos 1`):** R600 bent panel (`300 × 200 mm` developed, `16 mm` core, single directed arc path, `direction: 0`, `652` triangles, finished bounds `287.655 × 200 × 87.492 mm`).
- **`probe/round` (`ArtPos 4`):** R60 corner-fillet panel (`300 × 200 × 16 mm`, `5` contour segments). `roundCommit` confirmed the exact R60 retessellation during `CommitCurrentChanges` (`64 → 48` triangles, 13 → 9 uniform arc segments, `isLabRoundCommit: true`) and exact subsequent persistence (`roundCommit.after === receipt.inspection`) across save and both native reloads.
- **`probe/stack` (`ArtPos 2`):** `300 × 200 × 33 mm` multi-layer panel (`16 mm` core + `16 mm` side-1 layer + `0.5 mm` side-0 and `0.5 mm` side-1 outer veneer layers, core-outward order preserved).
- **`probe/leather` (`ArtPos 3`):** `300 × 200 × 17 mm` panel (`16 mm` core + `1 mm` side-0 coating layer).

As in prior runs, BAZIS reformatted the executed JS copy on disk; `Review-MeasuredBatch.mjs` reconstructed the trusted bundle from `1308d6d` and verified syntax/token equivalence (`verifyFormatting`; exact executed byte identity remains unproven). No XML was exported (panel lab excludes XML). Synthetic diagnostic materials only — do not repeat this four-panel lab. Real material DB binding, production allowances, bend tooling radii, hardware mounts and all four approval flags remain `false`.

## Round panel commit

The four-panel lab at `8c2332c` stopped after commit. Both private snapshots passed independent readback. The only JSON changes were the R60 mesh vertices and triangle count (64 to 48). Its directed analytic contour stayed identical. The uniform quarter-circle grids used 13 and 9 segments respectively, with maximum planar vertex error below 0.000000001 mm against their own grids. Offline replay verified outward orientation, adjacent walls, opposite edge pairing and no duplicate directed edges on both prisms. The R600 bend and layered panels were unchanged. Recovery and fixture digest verified, no candidate or publication. Repeat only with the corrected synthetic package to test persistence.

## Panel lab commit mismatch

The synthetic four-panel lab at `e73e067` reached commit. Independent replay of the post-numbering snapshot against the recipe passed for four panels and four layers. The R600 bend had 652 triangles and the R60 rounded panel had 64. The layered specimens measured 33 and 17 mm. Both numbering operations verified four restored designations each.

`CommitCurrentChanges` returned, then exact comparison failed before candidate save. The failed job retained only the post-numbering snapshot. No specific field change is established. The anchor reopened and its file digest matched the fixture. No candidate, publication or receipt. Preserve this job and use a new synthetic panel lab to capture the difference. Native persistence remains unverified.

> Historical protocol v3 and synthetic laboratory evidence. Dates, pending checks and original scopes below are retained as recorded. For the later product worker, seed reuse, XML and composition chronology see [native transfer](cabinet-native-transfer.md); for current acceptance status use [status](../status.md). Positive synthetic laboratory acceptance is not approval for arbitrary native writes.
Date: 2026-12-06 (operator's local date). Tested source: `27752b7`.
BAZIS-Mebelshchik 2026.12.3 (64-bit), Script API 9, embedded Node v22.14.0.
Evidence: operator-provided PowerShell outputs and earlier scratch-panel creation experiment. No customer files, names, model paths, material records or tokens are included here.

## Results

| Check | Observation |
| --- | --- |
| Local build and automated tests | 17 passed, 0 failed or skipped; npm reported 0 known vulnerabilities |
| Startup and persistence | Authenticated repeated requests succeeded |
| Authentication | Native smoke test passed anonymous rejection and authenticated readiness |
| Synthetic saved panel model A | 2 root objects, 3 total objects, 1 panel |
| Panel readback | 600 × 400 × 16.5 mm overall local dimensions, 16 mm base thickness, 4 contour elements, 1 plastic; empty readIssues |
| Document scope | After an attempted switch, the bridge still reported A, identical context and counts. Visible GUI state was not independently confirmed. |
| Shutdown A | Acknowledged, port released |
| Restart on saved model B | New context; previous A context rejected |
| Production-derived scratch model B | 4 root objects, 270 total objects, 18 panels; native smoke test passed pagination, UID lookup, and expected counts; no panel readIssues printed |
| Shutdown B | Acknowledged, port released |

## Desktop Codex integration

Operator-reported end-to-end results on the synthetic saved model A, using the local unified ChatGPT desktop app and the user Codex configuration file. All six MCP tools succeeded with protocol 3, bridge 0.1.0, Script API 9, embedded Node v22.14.0, win32/x64 and readOnly true. The model info returned two roots; the tree returned three objects; panel listing and object lookup returned the same panel and no readIssues. Geometry, base thickness, designation, contour count and veneer count agreed with the independent native readback. The operator reported no changes to the model.

An earlier invocation returned BRIDGE_UNAVAILABLE while the local port was not listening and the independent PowerShell ping also failed. Starting the native bridge resolved the failure without a reported configuration or sandbox change. This distinguishes stdio MCP availability from native bridge readiness.

## Timing

30 sequential PowerShell Invoke-RestMethod panel-list calls on model B (default page limit 25, all 18 panels; structural traversal of 270 objects per call). Timed via Measure-Command, not isolated native execution time. Operator reported no request errors.

| Metric | Milliseconds |
| --- | ---: |
| Minimum | 8.6561 |
| Mean | 16.29857 |
| Maximum | 28.8626 |

Raw per-call samples were not retained in the report. No percentiles, concurrency or long-duration stability claims.

## Supported workflow and pending checks

Operate one saved, unedited scratch document per bridge session. Verify model info and expected counts; shut down and restart from the intended document when changing targets. The structural context is not a native document identifier, GUI-focus detector, or full geometry revision.

Additional lifecycle checks on a saved synthetic laboratory copy: the operator could interact with the BAZIS interface during the read-only bridge session. The smoke test returned 3 objects and 1 panel, shutdown released the port, and the operator explicitly confirmed matching pre/post SHA-256 hashes. The editor subsequently ran independent laboratory probes.

## Native transaction probes (2026-12-06)

Operator-reported API 9 experiments, restricted to a saved disposable synthetic model, with the HTTP bridge stopped during the mutation probes:

- Registered a panel name change with RegisterObjectChanging(panel, false); RevertCurrentChanges restored the baseline name and tested tree projection.
- Created a root block; RevertCurrentChanges restored the same tested tree projection. The full intermediate tree was not visible in the screenshot, so the exact intermediate count was not independently verified.
- Renamed the panel and committed the operation with CommitCurrentChanges. A second registered rename was reverted, and the first committed name was preserved.
- A third registered rename was left uncommitted before CancelExecution. A new read-only bridge session returned the first committed name, confirming that the last uncommitted rename was cancelled while the earlier committed rename survived in memory.
- The operator confirmed the scratch B3D SHA-256 remained equal to its baseline after both experiments. Committing to the native history did not write the B3D file in these experiments.

These observations are limited to the tested projection, operations, and runtime. They do not prove rollback for arbitrary geometry, global material state, or concurrent/manual edits. A subsequent read-only session must not be used to imply that the committed dirty model is saved on disk.

The compound async probe (07-compound-transaction.js) subsequently passed. An injected failure after creation of a block and 320 × 200 × 16 mm panel was followed by successful RevertCurrentChanges. A separate pair was created and committed, then the script was cancelled without saving. The independent read-only session returned 5 objects and 2 panels, including the original panel and the committed new panel (UID 111, owner 110, 4 contour elements, 0 edge treatments/cuts/plastics, empty readIssues). The earlier rolled-back UIDs 108/109 were not reused for that creation. The operator confirmed unchanged B3D SHA-256. These results establish the tested compound creation path, not general rollback or restoration of active material selection.

Local authorization preflight at 118efdc: CI #8 passed both Windows Node versions; operator npm test 20/20 passed. Preparation succeeded, native startup logged preflight passed, smoke returned 3 objects/1 panel and readOnly true, shutdown released the port. A later attempted launch on another scratch model returned the expected generic preflight rejection; grant expiry at that exact attempt was not independently confirmed.

## First native MCP creation

Operator-reported local Codex App acceptance on 2026-12-06 using bridge code at 99f7340 (CI #9 passed both Windows Node versions; local npm test 24/24 passed). The smoke script initially rejected the expected writable environment because its old check assumed readOnly true; this was corrected at 7bb38dc (CI #10 passed).

The operator prepared a new synthetic session. Codex called the creation tool exactly once with block name MCP First Block, panel name MCP First Panel, width 800 and height 450. The response returned block UID 108, panel UID 109, a fresh modelContext and saved false. Independent MCP reads confirmed 3 roots, 5 objects and 2 panels, the new context matched, and the original panel UID 107 matched every returned baseline field. The new panel's owner was 108 at depth 1; local size 800 × 450 × 16 mm, origin position, global bounds from zero to (800,450,16), fixed synthetic material and designation LAB.MUT.001, straight panel, texture orientation 0, 4 contour elements and no edge treatments/cuts/plastics or readIssues. The environment returned readOnly true after creation. No additional write was reported.

This establishes the successful creation path through Codex → MCP → native BAZIS. Actual segment coordinates and native repeated-call denial still require verification. Synthetic tests cover failure injection and repeat denial; they are not native evidence. The first successful native MCP operation is not full mutation acceptance.

## Independent save and reopen of first MCP result

The 08-save-reopen probe verified the original fixture hash and the zero-byte persistent write-attempted marker, wrote a separate BZ85 file (31832 bytes), reported source unchanged and the current native filename unchanged. Output SHA-256: 6e68116f0ab1f0f06e8225070a4f87823443c5886c183338a0612eb64b60f60d. The operator independently matched that hash, closed the source without saving, reopened result.b3d, and started an ordinary read-only bridge. The smoke check passed (3 roots, 5 objects, 2 panels), and both panels preserved their UIDs, parent UIDs, names, designations, material, thickness, local sizes, origin positions, global bounds and feature counts, with empty readIssues. This establishes persistence of the tested projection. It does not establish exact contour coordinates or every hidden native property. Saving used a separate operator-run native probe, not MCP.

## Native MCP create, save and independent reopen

Operator-reported native acceptance of d9d030f, CI #12 successful on Windows Node 22.14.0 and 26.x. In a fresh locally authorized synthetic session, Codex called creation once and save once. Creation produced block UID 108 and panel UID 109 (900 × 500 × 16 mm). Independent readback verified 5 objects, 3 roots and 2 panels, unchanged original panel projection and empty readIssues. The save response reported saved true, reopenRequired true, 33300 bytes and SHA-256 8a61540c43aced7a886a2e6b34329b80e2921689aa1419bd6cdb81edf2ebd39e. The returned model context and tree/panel responses remained consistent across save; readOnly changed from false before save to true afterwards.

Independent PowerShell checks matched output size/hash and source fixture SHA-256, confirmed both consumption markers exist and pending.b3d is absent. Shutdown released the port. The operator closed the source without saving, reopened result.b3d and started the ordinary bridge. Native smoke passed with 5 objects and 2 panels, 3 roots and readOnly true. Both panel projections retained identity, owner, names, designations, material, thickness, local sizes, origin positions, global bounds and feature counts; no readIssues. This closes the positive MCP creation/save/reopen acceptance on the tested synthetic fixture, including the observed publication path. It does not prove complete hidden state, exact contour coordinates, arbitrary filesystem behavior or negative native scenarios.

## Remaining native negative acceptance

Use only disposable synthetic documents. Read-only negative acceptance passed on the reopened synthetic MCP output (operator-reported Codex App test). One valid creation request returned WRITE_NOT_AUTHORIZED, one valid save request returned SAVE_NOT_AUTHORIZED, and a tree request with an all-zero context returned MODEL_CONTEXT_CHANGED. Environment remained readOnly true; all returned model/tree/panel fields, including context, remained identical (5 objects, 3 roots, 2 panels). The output SHA-256 independently matched the published hash after these tests. The source hash was independently verified at the prior positive acceptance stage, not rechecked in this negative run. Creation-only authorized session negative acceptance passed (operator-reported native Codex and PowerShell evidence): fresh synthetic model, 3 objects, 2 roots, 1 panel, readOnly false and AuthorizedSaveAttempts 0. Width 0 was rejected at the MCP input validator, not by the native bridge. Valid dimensions with all-zero context returned MODEL_CONTEXT_CHANGED. Save with the valid context returned SAVE_NOT_AUTHORIZED. Model info, tree, panel list and environment responses remained identical; both consumption markers were absent. This proves non-consumption for these tested requests. Save denial before creation when a separate save grant exists still requires a distinct test. Native invalid-dimension HTTP validation is covered by synthetic tests, not this Codex test. Creation-only session continued successfully: one authorized creation produced Security Test Block UID 108 and Security Test Panel UID 109 (350 × 250 × 16 mm). Independent readback confirmed 5 objects and 2 panels, readOnly true. A separate intentional second creation with fresh context returned WRITE_NOT_AUTHORIZED; save returned SAVE_NOT_AUTHORIZED. All returned model/tree/panel/environment fields remained unchanged after both denials. PowerShell confirmed write-attempted exists, save-attempted absent and source SHA-256 unchanged. Repeat creation and separate save permission checks passed. In a fresh session with both permissions, verify premature save denial before creation, then one successful creation and save, repeat save denial and persistent restart denial while the grant is still unexpired. Never retry a failed or uncertain operation. Fault injection remains covered by the synthetic tests and the independent native rollback probe; do not inject faults into a customer model.

Outstanding: no-model behavior, exact cancellation scope for pre-existing user edits (do not test on customer data), native duplicate start where applicable, remaining negative native mutation checks and deeper geometry verification. Desktop Codex read-only integration and the positive compound creation path have passed.

## Measured draft 2026-12-21

27e0c7d stopped at numbering-check after successful pre-numbering readback. The truncated failure report showed five empty designations. No commit or publication. Anchor recovery verified.

A fresh c1e5df2 attempt on the same recipe returned MeasuredDraftReopened. All seven panel designations required restoration after allObjects and after each of three check calls, including both reload checks. Raw reopened snapshots matched before repairs. ArtPos remained stable. Independent receipt readback verified seven panels, seven bands, fourteen veneers and zero calculated drilling. Candidate and published file digests matched the receipt. Anchor restoration and fixture digest verified.

The on-disk script after execution differed from its manifest SHA-256. Regeneration using the saved grant reproduced the manifest digest. The observed copy had a BOM and whitespace differences only, with identical parsed tokens and normalized syntax. Byte identity of the executed copy is unproven. This evidence covers a diagnostic variant with provisional shop limits only. No engineering, attachment, blank-size or production approval.

## Measured draft grouped run 2026-12-21

Operator executed three locally prepared `c473d49` packages (A, B, C) in BAZIS 2026.12.3 / Script API 9 on disposable pinned synthetic fixtures with provisional shop profile limits. Private paths, order identifiers, catalog binaries and digests remain outside Git.

- **A (`MeasuredDraftReopened`, `anchorRestored: true`):** mixed-thickness veneered section (`16 mm` core body + `2×0.5 mm` veneer = `17 mm`, three `25 mm` core shelves + `2×0.5 mm` veneer = `26 mm` with `1.25 mm` side gap and `10 mm` inset depth deduction, `10 mm` uncoated inset back — 8 panels, 7 bands, 14 veneers, 0 calculated holes). Designations restored across all four `ArrangeObjects` calls (`allObjects` + three `check` calls), candidate and published reloads matched, disk B3D SHA-256 matched `receipt.json`.
- **B (`MeasuredDraftReopened`, `anchorRestored: true`):** two adjacent `16/25 mm` carcasses with `10 mm` overlay backs and `20 mm` front reserve closing to `400 mm` depth (12 panels, 10 bands, 0 veneers, 0 calculated holes). Identical parts across both blocks shared native `ArtPos` while retaining unique `MD.01.*` and `MD.02.*` designations through candidate/published reloads and anchor restoration; disk B3D SHA-256 matched `receipt.json`.
- **C (`MeasuredDraftFailed`, `publication: not-published`, `recovery: reopened-anchor-verified`):** four pinned rigid catalog shelf supports mounted (`!List`, `FindDatumMode() === 2`), mesh triangle frames resolved, and sparse `FindBodyInfo` succeeded on undrilled shelf and back; stopped at `pre-numbering-readback` with `native hole mismatch` on the first support. No output published.
- **C2 (`c3e8629`, `MeasuredDraftFailed`, `reopened-anchor-verified`):** compact `failure.json` diagnostic recorded exact live `fastenerOperations.datumMode` values (`face = 1`, `faceFace = 2`, `faceButt = 3`, `box = 6`) and showed that passing `panel1 = side, panel2 = shelf` oriented local `-X` upward into the shelf (`[0, 1, 0]`) instead of into the side panel.
- **C3 (`f2842a8`, `MeasuredDraftReopened`, `anchorRestored: true`):** after mounting `faceFace` shelf supports with `panel1 = shelf, panel2 = receiving side`, all four pinned rigid catalog supports passed full physical mesh verification (`physicalMeshVerified: true`, `frame: local`, `toleranceMm: 0.0001`, shank depth `8.0 mm`, projection `9.0 mm`, collar `Ø7 × 1.0 mm` inside `1.25 mm` shelf gap, support radius `2.5 mm` flush with shelf underside, zero unintended panel intrusion), `NewHoleDrilling` verified exactly four `Ø5 × 9 mm` (`drillMode: 2`) side bores and zero bores on the shelf and inset back (sparse `FindBodyInfo`), all four `ArrangeObjects` phases restored 6 designations without altering fittings/bores or `ArtPos`, candidate and published reloads matched identically, and disk B3D SHA-256 matched `receipt.json`.
- **D1 (`ce8a8eb`, `MeasuredDraftReopened`, `anchorRestored: true`):** first live acceptance of Stage 1 ("closed double-door cabinet") in the universal measured-draft generator (`600 × 800 × 400 mm`, `16 mm` body, `25 mm` shelf with `1.25 mm` side gaps, `10 mm` uncoated inset back, two `297 × 796 × 18 mm` overlay doors with `2 mm` standoff/perimeter/center gaps checked by ГОСТ 16371-2014 clause 5.2.2). Independent receipt readback verified all 8 panels, 13 edge bands (`7673.5 mm`, including all 4 edges `left/right/bottom/top` on both doors and 0 on the back), 4 pinned composite `.fr3d` BLUM `71B3550` + `173L6100` hinges (`assembly: composite`, 14 members, 5 fastener carriers, `11,948` triangles each, `frame: local`, `toleranceMm: 0.0001`, zero foreign-panel intrusion) alongside 4 pinned rigid `.f3d` `faceFace` shelf supports (128 triangles each, collar `1.0 mm` inside `1.25 mm` gap, `2.5 mm` support radius flush with shelf underside) in the same model, and all 24 calculated bores (6 on each side panel and 6 on each door; 0 on shelf, bottom, top and inset back). Native `ArrangeObjects` assigned distinct `ArtPos` across mirrored left/right sides and doors (`1..8`), restored all 8 blank `Designation` values across all four arrangement phases, preserved identical snapshots across both native reloads (`candidate.b3d` and published `.b3d`, byte-for-byte equal, `1,113,191` bytes, disk SHA-256 matched `receipt.json`), and restored the pinned synthetic anchor unchanged. As observed in prior runs, the BAZIS script editor reformatted the executed JS copy on disk (byte identity of executed JS remains unproven).
- **E2 (`1efb190`, `MeasuredDraftReopened`, `anchorRestored: true`):** first live acceptance of Stage 3 (parametric `MOVENTO` drawer + real local pinned `.fr3d` BLUM `MOVENTO L=350 TIP-ON BLUMOTION 40 кг` composite `box`-mode runner) in the universal measured-draft generator (`600 × 450 × 400 mm`, `16 mm` body, `10 mm` bare inset back, 5 parametric drawer box panels using `SKW = innerWidth - 42 mm`, `SKL = 340 mm` and `12 mm` open underside recess under `drawer-front`/`drawer-back`, plus 4-edge banded `18 mm` overlay drawer facade with `2 mm` ГОСТ gaps). Independent readback verified all 11 panels, 8 bands (`3668 mm`), 1 composite `box`-mode runner mounted with `rotate180Y: true` (`35` subtree members, `2` nested `ObjectIsLimits` frames, `760H3500S` × 1 + `T51.7601` × 2 verified, `4` carriers, `28,888` triangles, `frame: local`, `toleranceMm: 0`, `physicalMeshVerified: true`, zero collisions against carcass bottom/top/back, drawer front and drawer facade), and all 4 calculated `Ø2 × 10 mm` (`drillMode: 2`) blind bores on `side-left` and `side-right`. Native `ArrangeObjects` assigned `ArtPos` `1..11`, restored all 11 blank `Designation` values across all four arrangement phases, preserved identical candidate and published `.b3d` bytes (`452,218` bytes, disk SHA-256 matched `receipt.json`), and restored the pinned synthetic anchor unchanged.
- **E1 / E1b (`1efb190`, `612fc25`, `MeasuredDraftFailed`, `publication: not-published`, `recovery: reopened-anchor-verified`):** live diagnostic of 45° mitre bevels after `AddPlastic` on `16 + 2×0.5 = 17 mm` veneered `bottom` and `top` with `0 mm` (`E1`) and `1 mm` (`E1b`) cutter overrun. Both passed projected bevel area and all 4 endpoints, and failed closed with `UNCUT_BEVEL_CORNER` (`minDistMm: 16.5`, `expectedMinMm: 17`), establishing that BAZIS 2026.12.3's native `AddPlastic + AddCut(freeForm)` tessellator emits a deterministic single end-cap triangle artifact on the `0.5 mm` sharp-tip veneer layer regardless of cutter overrun. Anchor restored unchanged; no waiver granted.
- **E1c (`612fc25`, `MeasuredDraftReopened`, `anchorRestored: true`):** live acceptance of Stage 2 (45° mitre bevels + mirrored `ArtPos` separation) on unveneered `16 mm` MDF (`600 × 800 × 380 mm`, `10 mm` inset back, `5` panels, `2` front edge bands on `side-left`/`side-right` `1600 mm`, front banding automatically omitted on bevelled `bottom` and `top`). Independent readback verified both 45° bevels (`21` and `23` panel triangles, zero uncut corners, exact `566 × 16 = 9056 mm²` bevel area and all 4 endpoints), distinct mirrored `FrontFace` (`0` vs `1`) and distinct native `ArtPos` (`4` vs `3`), 4/4 `ArrangeObjects` phases restoring all 5 blank `Designation` values, identical candidate and published `.b3d` bytes (`35,113` bytes, disk SHA-256 matched `receipt.json`), and restored anchor unchanged.
- **Stage 4 real BAZIS XML verification (`D1.xml`, `E2.xml`):** genuine specification XML exports from accepted `D1` (`101,580` bytes) and `E2` (`74,401` bytes) were independently verified against their `recipe.json` and `receipt.json` via `scripts/Verify-MeasuredXml.mjs` (both `.b3d` files verified unchanged on disk). `D1.xml` passed `ok: true` with `8/8` panels (exact finished and clipped unbanded cut dimensions, materials and `ArtPos 1..8`), `13/13` edge bands, `24/24` local bores matching to `< 0.001 mm`, `4× 71B3550`, `4× 173L6100`, `4×` rigid D5 supports, `0` zero-width profiles and `0` double-counted items. `E2.xml` passed `ok: true` with `11/11` panels (`ArtPos 1..11`), `8/8` bands, `4/4` local bores matching to `< 0.001 mm`, `1× 760H3500S`, `2× T51.7601`, `0` double-counted items, and `1` zero-width vendor profile (`Профиль1`, TIP-ON sync shaft) surfaced transparently.
- **F1c + `F1.xml` (Stage 5 live acceptance at `cff4c89`, [CI #240](https://github.com/01M/bazis-mcp/actions/runs/50819244775), `MeasuredDraftReopened`, `anchorRestored: true`):** first full multi-module composite furniture acceptance combining hinged overlay doors, two stacked parametric `MOVENTO L=350` drawers, removable shelves on `D5` supports across both modules, and enforced `86°` door-vs-drawer opening kinematics (`1226 × 800 × 400 mm`: left `600 mm` double-door module + `26 mm` reserve divider + right `600 mm` double-drawer + upper-shelf module, `kinematicsOk: true`, `0` conflicts with `left/cab/door-right: 86°`, blocked at `110°`). Independent readback verified all `26` panels across `2` assemblies, `26` edge bands (`14,239 mm`), `14` pinned real local catalog fittings totaling `106,552` 3D mesh triangles (`4×` composite BLUM `71B3550 + 173L6100` hinges, `2×` composite BLUM `MOVENTO L=350 TIP-ON BLUMOTION 40 кг` runners with `rotate180Y: true` at `toleranceMm: 0`, and `8×` rigid `D5` supports — all `physicalMeshVerified: true`, `frame: local`), `36` calculated blind bores, all 4 `ArrangeObjects` phases restoring `26/26` designations, identical candidate/published `.b3d` (`1,962,451` bytes, disk SHA-256 matched `receipt.json`), and restored anchor unchanged. Genuine exported `F1.xml` passed `scripts/Verify-MeasuredXml.mjs` with `ok: true`, `issues: []`, matching `26/26` panels (with receipt `ArtPos` and clipped unbanded cut dimensions), `26/26` bands, `36/36` local bores (`< 0.001 mm`), `4× 71B3550`, `4× 173L6100`, `2× 760H3500S`, `4× T51.7601`, `8×` rigid D5, `0` double-counted items, and `2` vendor TIP-ON sync shafts (`Профиль1`) surfaced transparently. Note: BAZIS GUI export flagged identical-geometry differently-named parts (`top`/`bottom`, `d1`/`d2` box parts) because our `ArrangeObjects` enables `comparePanelNames = true` while user GUI settings leave name comparison off; continuing preserved exact `receipt.json` positions.

Engineering, attachment, blank-size and production approvals remain `false`.

## Panel lab bend activation

2026-12-22, API 9, `5624d7b`. On the pinned synthetic fixture the first panel of `--panel-lab` (R600, development 300 × 200 mm, core 16 mm) failed with `Bent contour is not assigned` at `construct-assemblies`, `probe/bend`, phase `build`. The old code enabled bending before populating the path. The exact native throwing call was not recorded. No commit or publication. Recovery reported `reopened-anchor-verified` and the fixture digest matched. Preserve markers. Verify the replacement in a fresh directory only. The updated failure report distinguishes path lookup, creation, insertion, assignment, attachment, flag, direction, build and inspection.

## Stage 7 bend capture

Two updated read-only captures on BAZIS 2026.12.3 API 9 matched the unchanged original digests. All five bent panels reported a single directed arc and an extrusion direction. Independently computed arc lengths matched the developed contour spans within 0.001 mm. Prior versus current panel bounds and calculated drilling matched. Existing fitting discrepancies remain. This is native read evidence only. Forming radii, blank allowances and generated panel behaviour remain open.

## Stage 6 F2b

2026-12-21, BAZIS 2026.12.3 / Script API 9, revision `4c5f2a0`. The two-module +Z draft reopened with `MeasuredDraftReopened`, `anchorRestored: true`, 14 fittings and 36 calculated holes. The published 1,961,583-byte model matched the receipt SHA-256 and candidate. The on-disk script differed in formatting. Rebundling the embedded grant at this revision reproduced both manifest digests, the recipe matched, and the script syntax trees agreed.

The operator confirmed the front view, both doors opening outward with the right limited, and both drawers moving forward. Native defaults before configuration showed left −Y, right +Y and two +Z slides. The recipe sets 110° / 86° and 350 mm travel with both MOVENTO units unrotated. These values were not independently measured in motion. The four animated blocks contain panels. Catalog assemblies remain separate, so hinge cups and sliding hardware stay in the closed pose during playback. This acceptance excludes hardware articulation and attachment.

Closed F2b.xml with geometry grouping (`comparePanelNames: false`) passed Verify-MeasuredXml against recipe and receipt. All 26 panels, 26 bands and 36 bores matched, including door bores. Hardware patterns matched 4 × 71B3550, 4 × 173L6100, 2 × 760H3500S and 4 × T51.7601, with 8 rigid supports and no possible duplicates. Optional `--strict-zero-width` failed solely on two zero-width profiles at position 14, consistent with F1c. Keep doors and drawers closed for export. All four approvals remain false.
