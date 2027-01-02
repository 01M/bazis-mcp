# Measured elevation to review geometry

Start with [a measured input](#measured-planning-and-editing-decisions), inspect the [compact MCP result](#compact-mcp-results) and check the [current acceptance matrix](status.md). All dimensions below use millimetres unless marked otherwise. Examples are synthetic unless tied to a specific native run.

| Task | Reference |
| --- | --- |
| Resolve dimensions and hardware | [Shop defaults](#craft-defaults-and-compact-working-drawings), [calculated drilling and motion](#workshop-package-2), [pinned hardware](#panel-relative-hardware-bindings) |
| Size and edit cabinets | [Built-in example](#built-in-cabinets), [section fronts](#section-fronts), [edit operations](#editing-a-project), [sheet stock](#sheet-stock) |
| Plan the installation | [Room, delivery and physical variants](#room-installation-and-delivery), [two walls](#two-walls-at-90-degrees), [lift fronts](#wall-units-and-lift-up-fronts) |
| Detail equipment | [Kitchen](#modern-kitchen-construction), [lighting and wardrobe](#c1-lighting-and-wardrobe-equipment) |
| Review the result | [Drawings](#workshop-drawings), [compact A3 example](#reproduce-the-a3-review), [closed XML](#private-xml-reports), [reference comparisons](#stage-7-reference-review) |
| Prepare a native draft | [Start document](#empty-start-document), [single resident order](operator-guide.md#one-real-order), [batch review](#batch-review) |

The [six-model run](archive/native-results.md#resident-host-lifecycle-zero-root-seed--anchor-restoration-d1b0c3e) and [single 3 mm cabinet](archive/native-results.md#tall-two-door-cabinet) establish specific native results. New kitchen, LED, wardrobe, site, delivery and workshop calculations have offline evidence. Keep all four approvals false.

## Required carcass contacts

The measured input defaults to `orderScope: "full-order"`. A mechanism sample can declare `"diagnostic"` or `"calibration"` in its original input. These scopes waive completeness only. The [registry](../scripts/carcass-contacts.mjs) is built from finished panels after rotation. Preparation checks the assembly specifications, panel IDs in the transfer and its placements, hardware bindings, scope, roles and access against the plan before opening catalog files. A recipe without a planned partition cannot omit its two contacts. The generated worker recomputes the evidence in `recipe.carcass` on admission. Old unscoped output remains readable offline.

Assign `shelfRoles` by full panel identity. A fixed shelf spans the opening and adds two contacts. Its role also drives the beam calculation. A removable shelf uses its own gap and requires bound supports for a full order. Older beam `fixedShelfIds` are translated at input. A conflicting explicit role fails. Unspecified shelves retain the removable default. Deleting the supports leaves an unresolved entry.

```json
{
  "orderScope": "full-order",
  "shelfRoles": [{"panelId": "bay/unit/shelf-1", "role": "removable"}],
  "assemblyAccess": {
    "stage": "pre-assembled",
    "finishedFloorYMm": 0,
    "eyeHeightMm": 1600,
    "surfaces": [
      {"panelId": "bay/unit/side-left", "face": "+Z", "source": "niche", "toleranceMm": 1, "toolAccess": true},
      {"panelId": "bay/unit/side-right", "face": "-Z", "source": "niche", "toleranceMm": 1, "toolAccess": true}
    ]
  }
}
```

This fragment assumes both side normals point left. Verify the actual world normals in `carcass.surfaces`. Every panel has two local faces ±Z and four ends ±X, ±Y. The source is `wall`, `niche`, `adjacent`, `ceiling`, `plinth`, `open`, `visible` or `unknown`. On a covered surface, optional `coverageMm` gives two [min, max] intervals in increasing world axis order, omitting the normal axis. Without intervals the declaration covers the entire face. Allow for the full head radius and the specified tolerance. Unknown overlap, unavailable tools and a visible exit disqualify a screw. `toolAccess` records confirmed access along that surface normal at the declared stage. In `in-situ` mode a covered face is unavailable. The older `workshopHardware.sideVisibility` cannot supply this evidence or be mixed with the new map.

Each key combines both identities, the local mating face and end, and the purpose. The registry covers sides against bottom, top or rails, appliance supports and fixed shelves, and partition ends against the corresponding horizontals. Doors, removable shelves and an overlay back add no frame connectors. Inspect `contacts[].choice`, `siteIds`, `range`, `blockers` and the complete `unresolved` list. On a suitable hidden 16 mm side the proposal is an outward KON 7×50 IB with no interior cups. For a concealed alternative compare both faces at eye height relative to finished floor, including whether the seam lies behind a door or drawer front. An exposed surface marked `visible` is excluded even when facing away. `ask` requires an explicit design decision. The view estimate cannot certify sight lines, tool travel or lifting clearance.

Confirmed PAD and TARGET bindings and [pinned donor pairs](#pinned-joinery-donor) can close admissible frame contacts. Calculated pairs stay separate from native fittings. A proposal creates no extra holes or purchases. Inspect engineering and machining reports for conflicts. Raw joinery and arbitrary catalog labels require separate calibration. Recompute after a change to the room, panels, hand, access or fastener. See [shop limits](workshop-standards.md) and [admission](operator-guide.md#one-real-order).

## Pinned joinery donor

The [closed end-first reference](joinery-probe.md#closed-end-first-reference) on `904e37f` matched 16 fittings, 32 bores and four linked pairs through two reloads, restored anchor and clean stop. Zero export warnings, four congruent panel pairs and distinct object and main material codes apply to that reference. The [measured donor cabinet](archive/native-results.md#measured-donor-cabinet) on `5957770a` confirmed the transfer through both reloads, four linked pairs and strict closed XML with all 80 holes.

1. Use the existing `joinery` groups as in [the synthetic fixture](../fixtures/measured-donors.mjs). Both groups reference one local single-link `.b3d` with the same catalog ID and SHA-256. Require the exact `BZ85` signature. No embedded paths or selection dialogs. Pin each source `identity`, exact `nativeName` (name, carriage return, object code), XML `name`, `objectCode`, `materialCode` and `unit` in `donor`. Use the verified card and closed witness. An arbitrary pin cannot establish a shop calibration.
2. Keep the receiver side first, the horizontal second and both at 16 mm. Use `rigid`, `drilling-only`, `faceButt`, mid thickness and explicit offsets from the front. The complete grid requires two outside screws and two dowels per contact. With 187 mm depth use 37 and 133 mm for the screws and the two intervening 32 mm grid points for dowels. The rear screw inset is 54 mm. Both outer faces need full head coverage including tolerance, `pre-assembled` access and `toolAccess: true`. The recipe replays `donorJoinery` and the contact registry before admission.
3. The worker imports the model into a temporary block, reacquires wrappers and resolves each unique rigid source by identity. It checks datum 3, names and local definitions before cloning into the owning assembly. The origin lies on the outer face, local X points into the horizontal and local Y points down. Requiring exactly the original roots after removing staging prevents imported parts from entering the model. Donors remain children during numbering, commit, candidate and published reloads.
4. Verify the transformed definitions, independent calculated holes, exact carriers on each pair, owner, assigned identities, positions and closed XML. The screw needs Ø8 through 16 mm and Ø5 × 35 mm. The pin needs Ø8 × 10 and Ø8 × 20 mm. `dowelBottomClearanceMm: 0` misses the +2 mm shop allowance. A separate seat, different pilot or altered end depth stops this route. No physical mesh claim is made for these two drilling-only articles.
5. Reconcile one complete hardware group per article and module or distinct one-piece rows, with the installed representatives and matching numbering. Reject foreign rows, missing or surplus pieces and conflicts with the parallel material record. Both articles count once per installation in A3 and the workshop list. Never add duplicate accessories or calculated sites. For a new order follow the [operator review](operator-guide.md#one-real-order) with separate authorization and an unchanged closed model. All four approvals stay false.

## Workshop canon v1

Choose `preset: "workshop-v1"` for a 2 mm contour and a 3 mm free seam, or `"italian-2-4"` for 2 and 4 mm. Both allow an explicit 2, 3 or 4 mm seam. `standard-rf` below preserves its earlier defaults. Record shop choices under `reveals`, `openingPreferences` and `hingePreferences`. Explicit project geometry takes precedence. [Workshop checks](workshop-standards.md) describe the physical limits.

### Model and installed door planes

Use the same pair on the door set and its 70T3550 and 956A1002 bindings. Omit legacy `gapMm` when using the pair. A project with only `gapMm: 2` or `gapMm: 3` keeps its previous geometry. Physical zero is invalid.

```json
{"mode":"overlay-double","thicknessMm":22,"modelGapMm":0,"workingGapMm":3,"perimeterGapMm":2,"centerGapMm":3}
```

This door fragment needs calibrated bindings for **each** leaf. Zero is diagnostic and requires 70T3550 with 173L6100 and 956A1002 with 955.1008. Explicit model seats are 0, 2 and 3 mm. Service air accepts 2 through 3.1 mm to include the screw plate threshold. It drives installed depth, niche closure, delivery, opening and both drawing layouts. For a flush neighbouring open unit, set its `cabinet.alignFrontWith` to the door module identity, for example `"bay/level/unit/closed"`. Inspect `recipe.frontDatums` for signed model and installed faces, installed depth and measured insert faces. The drawings show installed views and identify a different CAD seat. Local drill cards stay in the native frame.

For these pins use `37 − modelGapMm` from the side front and `76 − modelGapMm` from the bottom front. Check both pilots, the original 76 mm definition and the actual clipped depth. Verify member identity before drilling. The runtime records `firstTriangle` and `triangleCount` per member. A failed calibration may have partial private mesh evidence. Preserve the same attempt and stop the batch.

At zero seat, check the unshifted hinge against side stock outside both finite pilots. Only the 70T3550.TLMB member seated deep in the Ø35 recess can carry the [observed flange](archive/native-results.md#zero-seat-diagnostic-a). Every intersecting triangle must fit the cup projection, with a flat rim and at most 0.1 mm into the front face. Check the cup again at the signed working gap against the carrier and other panels. The links and 173L6100 get no shift or added tolerance.

For 955.1008 let `d = sign × (Z − rear)` in the local frame. A closed 18 × 13 × 1 mm prism requires a matching origin on its high-d face, outward winding, paired edges, complete caps and a magnet axis on the actual contact patch. Check every door margin and allow for the physical plate thickness in the installed air. Preserve `placement[].strikePlate` with the world contact centre at the rear, actual signed bounds, thickness, area and margins.

| `modelSide` | Signed bounds (mm) | Origin d | Rear contact normal |
| --- | --- | --- | --- |
| `air-side` | [−1, 0] | 0 | +sign Z |
| `door-side-catalog-convention` | [0, +1] | +1 | −sign Z |

### Shop inputs and evidence

For a single bay, `cabinet.shelfFrontInsetMm` moves the actual shelf front. A glass support check requires the 10 mm inset in the geometry. Zero-seat readback requires the exact 70T3550.TLMB member with 173L6100. Unrecognized suffixes cannot establish calibration.

* `niche.widthDeductionMm` equals `leftGapMm + rightGapMm`. `reveals.nicheWidthDeductionMm` can supply a symmetric total. A `shelfPolicy.totalDeductionMm` requires twice its `sideGapMm`. Use top-level `shelfDetails` for individual finished shelves.

```json
{"shelfDetails":[{"identity":"bay/level/shelf-1","source":"project","sideGapMm":0.5,"totalDeductionMm":1,
  "edgesMm":{"front":2,"left":0.4,"right":0.4,"rear":0.4}}]}
```

* Sources are `project`, `shop` or `catalog`. All four gauges are required when `edgesMm` is supplied. Accepted gauges are 0.4, 0.8, 1 and 2 mm. Enamel rejects tape. Keep `FRACTIONAL_PACK_UNVERIFIED` and `VENEER_BALANCE_UNVERIFIED` open until stock and process evidence exist.
* For loose `workshopHardware.shelves` use `D5-collar`, `D5-smooth` or `glass` with source, both insets and `seat` containing `projectionMm`, `collarMm`, `minBearingMm`, `boreDepthMm`, `axisDropMm` and `diameterMm`. The pinned diagnostic `FLIPPER` with `diagnosticStud: "2574 50"` defaults to 2574 20 and 2574 50. Select the brown housing explicitly as described in [pinned studies](#pinned-calibration-studies). See [shelf support evidence](#shelf-support-evidence) for the measured pin profiles and open fit checks.
* In `workshopHardware.joints` use `KON 7x50 IB`, `KON 7x50 N` or `KON 7x70 IB` with `dowelArticle` of `8x30` or `10x30` and `dowelSeatMm` of 10 or 12. The unsuffixed 7x50 retains its old estimate. Countersink, substrate and actual drilling require independent evidence.
* `hingePreferences.shelfClearanceMm` (50–60) controls axis-to-face clearance. Automatic placement can use unequal pitches. Explicit levels remain fixed. `drawerSetbackMm` (80–100) applies to the closest part of an internal drawer. A shallow drawer must clear every hinge vertically with successive centres 500–600 apart. Travel remains unverified.
* In `roomEnvelope` supply `source`, `measurementStage` and `floorDatum` (`rough` or `finished`). A rough datum needs `floorBuildUpMm`. A finished datum disallows further build-up. Record `openingPath` with `floorMaxYMm` over the whole sweep, `rugMm`, `sagMm` and `source`. Require at least 8 mm net. A rough survey cannot close site review.
* Read `freshness`, `technicalCompleteness` and `signatureStatus` separately. File comparison alone cannot establish technical completeness. Reconciliation lists `affectedOutputs` on changed rows. Draft signatures remain unsigned and all four approval flags remain false.

## Craft defaults and compact working drawings

Enable `preset: "standard-rf"` on the measured input, the measured MCP request or the shop profile. Existing recipes and the fixed `overlay-double16` option retain their geometry. The preset fills missing inputs. Shop choices override preset values, explicit dimensions remain in force and physical checks always apply. No preference selects an unverified native fitting.

Read `appliedDefaults[]` at planning time and again after compilation, which adds per-panel decisions. Each entry has a `subject`, `parameter`, `value`, `basis`, `revision` and `pending` evidence list. The compact MCP response retains the journal. Review `compliance.openingGapChecks`, `compliance.craftEngineering` and unresolved evidence before relying on any dimensions.

### Cabinet and door dimensions

* Declare a finished `cabinet.niche` to request installation reserves. Without fillers or a countertop, omitted left and right reserves default to 3 mm each. Set `topGapMm` and `bottomGapMm` explicitly after checking support and insertion. The example uses 3 mm on all four sides. A free-standing cabinet gains no fictitious surrounding walls.
* For `doors.mode: "overlay-double"` the preset uses a 3 mm free seam, a 1 mm contour and 2 mm rear air. Set `doors.insetsMm` with any of `left`, `right`, `bottom`, `top` to override individual contour offsets. `gapMm` controls rear air independently. A magnetic opening can require more air than the preset provides.
* A drawing can supply `centerSpec: {basis: "drawing", customSpecMaxMm: 3}` or a single `openingSpec.left` with its own limit. The limit never propagates to a different check. Without an explicit basis the conservative 2 mm project limit still applies. For adjacent hinge sides on a common partition, declare `halfOverlay: {series: "110-C5-R1"}` on each applicable door set. Their physical minima add up across the actual clear space. See [workshop standards](workshop-standards.md) for the 22 mm example and engineering tables.
* Specify `cabinet.finish` by `body` and `door`. The `ldsp` policy uses a 1 mm band on applicable exposed front edges. Vertical panels follow height, shelves follow width, expressed in panel-local axes. `enamel` records four painted edges with zero tape deduction. Raw `mdf` leaves its finish open. For a `wetZone` supply `moistureRated`, `sealedCuts` and `steamProtected`. Missing evidence stays open and denied protection blocks the affected unit.

### Twelve shop profile groups

The synthetic [craft example](../fixtures/craft.mjs) shows all twelve together. The shop owns its actual values. Keep existing flat limits consistent with any duplicate grouped settings. Material-specific `grainByMaterial` and the flat `grain` remain available.

| Group | Parameters and scope |
| --- | --- |
| `sheetSizeMm` | `[length, width]` or `{lengthMm, widthMm}` for stock |
| `kerfMm` | Saw kerf |
| `trimMm` | Stock edge trim |
| `minEdgeBandablePartMm` | Minimum incoming short side |
| `stockPolicy` | `allowedCoreThicknessesMm`, `bodyMaterial` and `doorMaterial` (`particleboard` or `mdf`), `bodyFinish`, `doorFinish`, `densityKgM3`, `extraMassKg` per door |
| `reveals` | `nicheGapMm`, `centerGapMm`, `perimeterGapMm`, `centerSpecMaxMm` and per-side `openingSpecMaxMm` |
| `edgePolicy` | `bodyBandMm`, `doorBandMm`, `wetZone` |
| `machiningPolicy` | `minWebMm`, `driftMm`, `tipMm` and `minWallMm` keyed by material |
| `shelfPolicy` | `sideGapMm`, `minRemovableShelfSideGapMm`, `maxUnsupportedShelfSpanMm` keyed by thickness and optional `beam` |
| `jointPreferences` | Candidate `kind` of `concealed`, `through` or `demountable` |
| `hingePreferences` | Advisory `table` of `clip-110` or `sensys-110` |
| `openingPreferences` | `kind` of `handle`, `magnet-adhesive`, `magnet-screw` or `buffer` and optional rear `gapMm` |

Use `doorHardware[]` on the measured input for a calculated door schedule. Bind `identity` to a leaf, then give `hingeCount`, `tbMm` and `mdMm`. Optional `ejector` carries `type`, the strike centre `centerMm` in project XYZ on the back of the leaf and its `widthMm` and `heightMm`. The example places the axis in the bottom panel. The mechanism depth and native attachment remain open. A calculated row cannot duplicate a mounted assembly on that leaf. Declare supplementary purchases in `accessories[]` with `assemblyId`, `scope` (`body` or `door`), `article`, `name` and positive integer `qty`. Include screws and covers explicitly. Never enter machining as merchandise.

### Workshop Canon v2

| Input | Planning and release limits |
| --- | --- |
| `options.veneer` or `options.veneerByPanel[identity]` | Set `faceVisibility: {front:true, back:false}` for local +Z only. Reverse both booleans for local -Z. Give the finished dimension, 16.5 mm for one face or 17 for two on a 16 mm core. Only `veneerHiddenFacesApproved:true` permits a hidden face. Supply veneer `material` and a matching `edgeMaterial` when the edge article differs. Shelves use four veneer edges unless explicitly profiled or enamelled. Existing thickness-only recipes keep their own rules. |
| Workshop or Italian preset, `cabinet.mounting` | `kind: "floor"` proposes Integrato-Z from 25 mm bottom thickness, otherwise Integrato with 12–25 mm adjustment. `seat: "upright-end"` requires at least 18 mm of upright core. `kitchenUse: "base"` defaults to floor. |
| `kind: "wall-upper"` or `"wall-lower"` | Select `hanger` as LIBRA (default), LIBRA H1 through LIBRA H11 or CAMAR. `kitchenUse: "wall"` defaults to wall-upper. Use `backMaterial` DVP, LHDF or MDF and `cabinet.back` with 3 or 4 mm stock. The 4 or 5 mm groove is 8 mm deep. Both the groove and rear face start 16 mm from the rear edge. The entire rear strip including the groove stays clear of frame drilling pending calibration. |
| Side-hinged doors | Use 110° guidance at 16, 18, 19, 22 and 24 mm. Confirm reveal and swing at 22–24. The named drilling patterns below retain their narrower limits. At 32 or 33 mm require `thick-door-95` with separate calibration and no standard load chart. |
| Niche `fillers` in the same presets | Specify each required side. A missing width on that side defaults to 50 mm. Outside 50–60 mm supply a nonempty `justification`. A niche without strips retains its original gap policy. |
| `assemblyAccess.stage` and local `surfaces` | With covered heads and confirmed tool access, `pre-assembled` proposes KON without inside cups. `in-niche` forbids external screws. Specify accessible cup surfaces and real coverage. MINIFIX or RASTEX requires explicit cam dimensions for calculated drilling. Optional `cupFace` must be a least-visible accessible local face. Only 100–150 mm bodies with matching narrow contact permit 25 mm end offsets without dowels. Otherwise keep 30–60 mm, 32 mm pitch and 2 mm spare end depth for calculated paired dowels. |

### Pinned calibration studies

`Prepare-MeasuredDraft.mjs --input <measured.json> --veneer-by-panel <layers.json>` accepts a nonempty local, single-link UTF-8 JSON map outside Git. Key it by panel identity, including individual drawer parts. Use the visibility and material fields above. The map conflicts with `--veneer` and `--veneer-material`. Keep `--order` intent self-contained. In calibration and diagnostic scopes, check the exact core and total gauge, local back offset (0 or 0.5 mm), finished plane entry and XML coordinates relative to the shifted core. Retain the existing shop limits for production.

* Pin `FLIPPER` with `diagnosticStud: "2574 50"` and `housingArticle: "2574 23"` for brown or `"2574 20"` for clear. Use 1 mm clearance per side. The smooth study accepts 16, 18, 19, 22, 25 and 33 mm shelves plus veneered 16.5/17 mm packs. The seat stays 6.5 mm from the carrier, with Ø15 × 12 from below and Ø5 × 13 at +7 mm. Never substitute 2574 36. For `2 16230 10 BL` on a bottom use explicit front and rear insets. Check Ø5 × 11.5 and Ø8 × 30 at the finished seam midpoint. Material suitability remains a separate decision.
* On 32–33 mm leaves pin `71B9550` and one `plateArticle` per leaf. The bounded two-site study accepts heights 396–856 mm and widths up to 600 mm. Check Ø35 × 12.5 at 6.5 mm inboard of the inner side face and Ø2 × 10 pilots at 16 mm inboard, ±22.5 mm vertically. From the side front subtract the model gap from 37 mm for `173L6100` (±16 mm vertically), or from 20 and 52 mm for `175H3100` (same level). The 71B3550 retains its own cup depth. Neither 110° chart applies to thick doors. The 33 mm sample exceeds the inspected caption and needs independent approval.
* Set `runner: "blum-tandem-560f"`, nominal 550, and pin `560F5500B` on the drawer bottom. The internal box starts at the front datum without an added facade. Require usable depth ≥553 mm, 17–19 mm sides, inside width LW − 49 and length NL − 10. The trial uses drawer bottom elevation of the side walls as the box origin. Expect two Ø2 × 10 pilots per carrier at +39 mm and 37/261 mm inward. The [closed export](archive/native-results.md#veneer-and-tandem-calibration) places three direct `Объект` members of type `Сборка` under a `Сборка` tag of type `Блок` with code 550H2700.03. Require one 560F5500B TANDEM MP ZN pair and one T51.1700.04KUPP lock of each hand. Only these locks use material T51.1700.04 with the matching object name, unit `_` or `шт` and model unit `шт`. Reject unmatched quantities or detached members.

### Workshop package 2

Use the synthetic [wardrobe](../fixtures/compact-rd.mjs) or [partition rack](../fixtures/partition-rack.mjs). For either example use `standard-rf`. Read the full `compliance.craftEngineering` result for door loads, bore walls, the pair audit in `machining`, shelf results in `shelves` and unresolved evidence. Hard issues also enter the design verdict and the affected zone.

**Calculated drilling.** To place actual design axes, extend a `doorHardware` item with `hingeArticle` (`71B3550`, `71T3550`, `70T3550.TL`), `plateArticle` (`173L6100` or `175H3100`) and either `endOffsetMm` or increasing `levelsMm` from the leaf bottom. Provide 2–5 hinges. A row with `tbMm: 4`, `mdMm: 0` requires 15 mm actual overlay on the outer carrier. These named full-overlay arms cannot substitute for a half-overlay arm. The calculated layout accepts finished thicknesses 16, 18, 19 and 22 mm. Check the [173L6100 plate datum](#173l6100-plate-datum) before binding a catalog fragment.

For a bottom-mounted pusher supply `ejector.article`, `depthMm`, `centerMm` and `type`. A buffer has no magnetic plate dimensions. Both magnetic types require the actual plate rectangle. The current planning cases use 50 or 70 mm for `K-PUSH TECH`, 76 mm for `TIP-ON` or 50 mm for its short magnet. Check the exact variant, minimum travel and fitting instructions before authorizing any physical work.

**Shelves and joints.** Use optional lists in `measured.workshopHardware`.

* Each `shelves[]` entry owns one shelf by `identity` and specifies `article`, `frontInsetMm` and `rearInsetMm`. Use `2574 36` with zero side gap or `2574 50` with 1 mm per side for the [measured collar](#shelf-support-evidence). Only the latter accepts `reserve: {below: 1, above: 2, pitchMm: 32, minEdgeMm: 15}`. The example gives four levels including the installed one. Allowed totals are 3–5 at 30 or 32 mm pitch. Each level must clear the carrier margins, adjacent parts, hinge and machining. The optional edge distance is measured to the axis. Only the installed level receives cups and purchased parts.
* `joints[]` names the horizontal `identity`, its vertical `receiverId`, the `article` and `offsetsMm` from the front of their common seam. A `KON 7x50` entry requires one `dowelOffsetsMm` position per screw. Supply `sideVisibility[]` by side `identity` with `exposure` of `visible`, `open`, `wall`, `niche` or `adjacent`. Omitted exposure blocks a through screw. A finite wall must extend beyond the bore even after deducting survey uncertainty. Confirm concealment on site.
* For `VB`, `RAFIX` or `MINIFIX`, specify the exact `cam` dimensions in mm using `studDiameterMm`, `studDepthMm`, `pocketDiameterMm`, `pocketDepthMm`, `setbackMm` and, for MINIFIX only, `edgeDiameterMm`. The open pocket or the edge drilling must connect to the intended stud. Do not copy dimensions between fittings.

The recipe stores calculated sites separately in `craft.layout.sites` and the level schedule in `craft.layout.rows`. A bore has a panel identity, finished entry point `at`, signed inward `axis`, diameter `d`, travel `t` and drill mode. These entries never increment the native hole count. A change to a site, schedule or pair report must survive recompilation. Preparation and native readback reject calculated layouts. The `catalogCalibrationRequired` flag remains set even when design checks pass.

**Finite returns and hinges.** Optional `roomEnvelope.revealDepthMm` keys `left`, `right`, `top` and `bottom` are positive distances from the project rear along installation depth. An omitted face retains its full extent. An independent site ceiling still applies. Use `measured.kinematics.hingeKinematics[]` per side-hung door. Set `identity`, `table` (`clip-110` or `sensys-110`), `tbMm` and `edgeRadiusMm`. The R1 factory chart returns only listed combinations. See `recipe.hingeClearances` for available F, minimum F, reserve and controlling object. Missing values are null.

For measured pin coordinates add `linkage: {fixedMm: [[u1,v1],[u2,v2]], doorMm: [[u3,v3],[u4,v4]]}`. The origin is the hinge-side rear corner of the closed leaf. Positive u runs towards the handle, positive v outwards. Corresponding points form the two links. The solver follows one continuous circle-intersection branch and rejects singular or unreachable motion. Without pivots, `catalog-envelope` uses the front edge with a lateral F × sin(angle) allowance. Outside the chart it retains a diagnostic pivot. Both the catalogue estimate and unmeasured hardware remain unverified. No input changes the native animation into a measured mechanism.

**Shelf loading.** Enable `standard-rf` to use [beam calculations](../scripts/shelf-deflection.mjs). Under `shopProfile.shelfPolicy` supply e.g. `beam: {loadKgM2: 30, modulusMPa: {particleboard: 2500}, fixedShelfIds: []}`. Supply the body material in `stockPolicy.bodyMaterial`. The load is total uniformly distributed service mass including the shelf. Only explicitly named restrained shelves keep full width when the removable shelves have a fitting gap. A removable support contradicts fixity. Check `deflectionMm`, `criticalSpanMm`, `simplySupportedMm`, `basis` and `unverified`. Missing loads remain open. The shop span limits and separate measured deflection checks still apply.

### Workshop audit replay

Explicit `machiningPolicy`, manual fittings and calculated sites trigger drilling and calibration checks even without a preset. With an unknown substrate, an explicit material wall table uses the strictest supplied value and records `BORE_MATERIAL_UNVERIFIED`. Readback checks actual rays and residual walls. Only one proven mating edge may be open. The reveal check conservatively covers the complete exit footprint in world coordinates.

Use the same hinge family for load, overlay and opening. Preserve the measured motion survey, effective inputs and full report together. Recompile older recipes from the measured input and original options when required evidence is absent. Imported recipes retain the same warnings as measured requests. In `workshop.hardware` keep `source` (`native`, `calculated` or `accessory`) and assembly scope with the article.

From the repository root after build, generate the five synthetic comparisons outside Git.

```powershell
$out = Join-Path $env:TEMP ('audit-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $out
node --input-type=module -e "import {compactAuditCases} from './fixtures/compact-audit.mjs';import {generateMeasuredDrawingsDirectory as draw} from './scripts/Generate-MeasuredDrawings.mjs';for(const [id,o] of Object.entries(compactAuditCases())) { const r=draw({...o,titleBlock:{orderNumber:'A3-'+id.toUpperCase()},outDir:process.argv[1]+'/'+id,includePdf:true});console.log(id,r.ok,o.recipe.verdict.status,r.verification.issues); }" "$out"
```

Compare sheet 4 of `blocked` with `control`. Require both red K-PUSH marks and the wall conflict rows only in the blocked case. There must be no workshop export for that case. Inspect sheet 3 of `sink` and `reverse` for clear 400 × 350 mm openings and of `tiers` for the upper 4 mm gap and separate left and right position 13 rows.

### Reproduce the A3 review

Run in PowerShell from the repository root with the usual dependencies installed.

```powershell
npm run build
$out = Join-Path $env:TEMP ('rd-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $out
node --input-type=module -e "import {craftExample} from './fixtures/craft.mjs'; import {writeFileSync} from 'node:fs'; for (const [k,v] of Object.entries(craftExample())) writeFileSync(process.argv[1]+'/'+k+'.json',JSON.stringify(v))" "$out"
node scripts/Generate-MeasuredDrawings.mjs --input "$out/measured.json" --shop-profile "$out/shopProfile.json" --out "$out/compact" --layout compact-rd --paper A3 --pdf
```

`compact-rd` supports straight installations on landscape A3. The detailed A3/A4 album remains the default. The short album contains the revision and 100 mm print check, stock and purchases, six assembly views including both sections, and body positions with a local hardware selection. Do not add the selection to the order twice. Long tables continue onto additional sheets. Use the detailed album for machining cards and cutting layouts. Both layouts choose a vertical cut through an available actuator and leaf, then favour real panel coverage. The installation drawing distinguishes interpolated sections and omits wall trimming instructions in the absence of fillers.

In the example, verify 906 × 1186 × 303 mm clear space, a 900 × 1180 mm carcass, two 447.5 × 1178 × 22 mm fronts, 3 mm rear air and sections through the intended material. The explicit 740 kg/m³ and 0.25 kg per leaf give approximately 8.83 kg and a recommendation of three hinges per leaf. All dimensions, stock, hardware and quantities are synthetic.

For package 2 repeat the same command sequence in fresh directories with `compactRdExample` from `./fixtures/compact-rd.mjs` and `partitionRack` from `./fixtures/partition-rack.mjs` in place of `craftExample`. Expect four landscape sheets each. Check the separate planned hole count on the cover, finite ends and F on sheet 3, then the Y and Z columns against the dashed axes on sheet 4. In the rack, `partitionRack({staggerMm: 0})` blocks twelve collisions and retains diagnostic drawings without a purchasing export.

## C1 lighting and wardrobe equipment

[The combined wardrobe](../fixtures/wardrobe.mjs) and [mechanical profiles](../fixtures/wardrobe-rail.mjs) are executable examples with synthetic articles. The three 800 mm cases share a 2480 × 2450 × 668 mm elevation with two reserved gaps. One top has a rear groove, two lower channels, one upper channel and a through entry. The opposed pair leaves 18 − 7 − 7 = 4 mm locally. Three 200 mm strips draw a calculated 7.2 W on one declared 24 V supply with a 12 W usable limit. The other bays exercise short clothes and a descending rail.

### Machining identity and acceptance

New `grooves[]` entries carry a stable `opId` and a `role` of `rear`, `led`, `gola`, `countertop`, `dishwasher` or `cable-entry`. Only rear machining can account for a back intersecting the carcass. Preserve historical roleless recipes and their original mark format. Compare edits by panel and operation identity. Native cut details can arrive in a different order. Consume each matching cut and XML row once. New multi-operation marks encode role, axis, side, centre, ends, width, depth and operation ID. A single zero XML dimension fails. In strict verification a zero pair needs corresponding FreeForm evidence and validated mesh coverage.

Readback checks both stock faces outside the union of openings, each pocket floor exactly once, longitudinal walls and only the required closed ends. A triangle covering an existing patch twice cannot replace a gap. Interior surfaces in a void and extra cuts fail. Reject crossing slots on the same face. Where opposing projections overlap, retain `thickness − lowDepth − highDepth >= max(4, shopProfile.minWebMm)` in mm. Omit the profile minimum to use the 4 mm floor. Disjoint projections do not share a depth budget.

### Cabinet lighting

Supply both `cabinet.ledChannels` and `cabinet.ledDrivers`. Use distinct channel `opId` values and driver `id` values. Dimensions use the final panel basis in mm, including section shelves.

- `panelId` identifies the actual host. `face` is `low` or `high` along its local normal. `axis` is 0 for local X or 1 for local Y. `startMm` and `endMm` are longitudinal coordinates, `centerMm` is transverse. Supply `widthMm`, `depthMm` (at least 2 mm), `endMode` (`stopped`, `open-start`, `open-end` or `open-both`), `profileRef`, `stripRef` and `driverId`. Open ends must reach their declared edges. Check the remaining substrate after `clipPanel` and the separation from back grooves, Gola, through cuts, cups, bores and fitting bodies, including blind drilling from the opposite face.
- `stripRef` supplies `article`, `sourceRef`, `voltageV` and `wattsPerM`. Each driver has `article`, `sourceRef`, `positionMm`, `sizeMm`, `serviceClearanceMm` and `ventilationRef` with `sourceRef` and `clearanceMm`. Its `electricalProfileRef` supplies `sourceRef`, `voltageV`, `ratedW`, `maxUtilization`, `socketMm` and `plugSizeMm`. Voltage must match. Sum all strip loads before applying the declared supply limit. Check the reserved ventilation, access to the plug and forward withdrawal of the supply with the doors open. Match surveyed socket geometry when supplied.
- Positions are minimum corners. Positions, sizes, clearances and `cable.routeMm` vertices use XYZ triples in cabinet coordinates, right, up and forward from the rear. Give `cable.exit` as `start` or `end`, `cableDiameterMm`, `connectorSizeMm`, `minBendRadiusMm` and `entryRef`. Use a string reference for surface routing or an object with `article`, `panelId`, `axis`, `centerMm`, `startMm`, `endMm` and `widthMm` for a through aperture. The route must actually traverse that opening.
- Route the connector centre in 2–32 vertices with orthogonal legs. Start over the chosen end, offset outside the face by half the largest connector or cable dimension. End the same distance outside the driver, normal to a face. Allow tangent length on both legs of each bend. The clearance check encloses the full connector and its diagonal at turns. Length accounts for the circular bends. The conservative sweep can reject a tight passage.

Curves, mitres, face coverings, backs and moving panels are excluded as channel hosts. A declared ventilation volume does not establish thermal performance. Wiring, power limits, actual routing and access require independent product and site review.

### Clothing bays and motion

Declare `wardrobeRails` on the cabinet or its individual sections. Give each rail an `id`, `kind` (`fixed` or `pantograph`), `use` (`long-clothing` or `short-clothing`), adjacent `lowerPanelId` and `upperPanelId`, `axisYmm` above the module base, `frontInsetMm` from the carcass front and `designLoadKg`.

- `productRef` contains `article`, `sourceRef`, `kind`, `profileHeightMm`, `profileDepthMm`, `minWidthMm`, `maxWidthMm`, `minLoadKg` and `maxLoadKg`. Both limits are inclusive. `supportRefs` contains two articles with source references and `widthMm`, `heightMm` and `depthMm`. Use those same dimension keys for `hangingEnvelope`. Cut length is the finished opening between structural sides or partitions less both supports.
- Only a pantograph takes `motionProfileRef`. Bind `productArticle` to the actual product and give `sourceRef`, `armLengthMm`, `armWidthMm`, `armDepthMm`, `sweepDeg`, `handleLengthMm` and `handleDiameterMm`. The compliance calculation derives the mechanism from validated evidence. An external `hasPantograph` flag cannot grant the height exception.
- The ГОСТ 13025.1-85 checks use the top of the profile, finished lower and upper faces and the smallest depth from the back to the closed doors. Height uses the lowest measured floor less survey tolerance. With no survey the design datum is Y = 0. Check motion separately against the high floor. Open the bay's doors first and keep them at the resolved stops. Check the housings, both rotating arms, moving rail, pull and hanging load continuously against fixed and moving obstacles, lighting and room limits. The clothes remain vertical throughout travel. Delivery uses unloaded equipment.

### Editing, output and replay

`bazis_plan_cabinet` records equipment intent for measured compilation. `bazis_plan_measured_project` resolves it against final panels on the main run and both returns (`+Z`, `-Z`, `+X`, `-X`). In `bazis_edit_measured_project` use `setLedChannels`, `setLedDrivers` or `setWardrobeRails` with `moduleId` and the corresponding array key or `null`. Rails may also target a `sectionId`. Section edits rebind surviving shelf references. After changing `clearHeights` or `removableShelfSideGapMm`, include adjusted cable coordinates in the same edit if the connection moved. A stale endpoint fails. Variants report equipment separately.

Inspect sheets 7–8 for supply and cable routing, 12–14 for the three clothing bays and 18–19 for cutters and local webs. The A3 and A4 `workshop.json` files must agree, including `machining`, `ledProfiles`, `ledStrips`, `ledDrivers`, `cables`, `wardrobeRails` and `pantographs`. Keep calculated equipment separate from `hardware`. Without verified catalog components these are unconfirmed items. No connector or door lift is fabricated. No engineering, production, blank or attachment approval follows.

After build, set `$out` to a new private output directory outside Git and generate both albums.

```powershell
node --input-type=module -e "import {wardrobeExample} from './fixtures/wardrobe.mjs'; import {planMeasured} from './scripts/measured-design.mjs'; import {compileMeasuredDraftRecipe} from './scripts/measured-draft-plan.mjs'; import {generateMeasuredDrawingsDirectory} from './scripts/Generate-MeasuredDrawings.mjs'; const {design,options}=wardrobeExample(); const {recipe,kinematics}=compileMeasuredDraftRecipe(planMeasured(design,options),options); for(const paperFormat of ['A3','A4']) { const r=generateMeasuredDrawingsDirectory({recipe,kinematics,shopProfile:options.shopProfile,paperFormat,outDir:process.argv[1]+'/'+paperFormat,includePdf:true}); if (!r.ok) throw Error('Invalid drawings'); }" "$out"
```

## Room, installation and delivery

Use [the complete synthetic input](../fixtures/installation.mjs) for a reproducible survey, route, profile and four independent layouts. All lengths are mm on a 0.001 mm grid. Both top-level objects are optional. The earlier `site`, dimension-chain, shop and motion checks remain in force. A missing survey does not certify site fit. All four approvals remain false.

### Measured room

`roomEnvelope` uses the **installed world frame** of the recipe. Y increases upward. Section X increases along wing A. Depth into the room is world Z for `+Z`, or project depth minus world Z for `-Z`. For a corner the project depth is the length of B. Enter world coordinates even for a rotated return. Apply this minimal example to a straight 600 mm wide cabinet with its floor at Y = 0.

```json
{
  "commonDatum": true, "source": "synthetic survey",
  "toleranceMm": 1, "scribeReserveMm": 4,
  "leftAngleDeg": 88.5, "rightAngleDeg": 90,
  "sections": [
    {"yMm":0,    "leftMm":-25, "widthMm":650},
    {"yMm":1200, "leftMm":-20, "widthMm":645},
    {"yMm":2450, "leftMm":-23, "widthMm":648}
  ],
  "levels": [
    {"xMm":0,   "zMm":0,   "floorYMm":-1, "ceilingYMm":2455},
    {"xMm":600, "zMm":500, "floorYMm":-6, "ceilingYMm":2449}
  ],
  "zones": [
    {"id":"E1","kind":"socket","minMm":[650,1060,0],"maxMm":[730,1140,12],
     "plugAxis":"+Z","plugProjectionMm":53}
  ]
}
```

* Confirm a common datum. Give at least three strictly increasing sections on the rear wall of A. Both edges matter. Interpolate left X and left X plus width independently between readings. No extrapolation beyond the measured heights. At depth `d` the signed outward shift of each side is `d × tan((angleDeg − 90) × π / 180)`. An acute angle narrows the space. Check the endpoints and every intervening section at both extremes of each installed panel. A non-square inside corner blocks a flush orthogonal return. It does not rotate the native cabinets or invent a mitre.
* Give at least two distinct floor/ceiling stations. The entire surveyed footprint uses the highest floor plus tolerance and the lowest ceiling minus tolerance. Existing common-datum site and measured motion ceilings can further reduce headroom. The sample floor is referenced to its conservative high point. No assumption about adjustable feet or irregularities between readings.
* `zones` is an explicit array, possibly empty. Use filled world-aligned XYZ boxes for `sill`, `radiator`, `riser`, `pipe`, `socket`, `service`, `rail` or `other`. A socket needs the full plug projection and one of ±X, ±Y, ±Z. Enlarge each face by the survey tolerance. Reserve the complete service path, including the hand, tool or removable device. A rail is treated as fixed. Floor and ceiling obstacles use the same coordinates. Static checks use finished panel envelopes, Gola and kitchen keepouts. The motion solver receives the expanded boxes in its own frame. See both `recipe.roomEnvelope.issues` (static) and `verdict.issues` (including moving fronts and drawers). Conservative boxes cannot certify passage through an opening in a panel.
* Set `cabinet.shadowGap` for the minimum visible top seam and `cabinet.liftOffClearanceMm` for the required upward translation. Use the actual mounting instructions. With a room survey, `kitchenUse:"wall"` or a specified seam requires an explicit removal stroke. Both independent minima must fit above the installed parts, including stops from other modules, a fixed strip or a service zone. A missing value is a blocking question. Replan with the confirmed input.
* A side `fillers` entry in a surveyed run is a scribe blank. For each end and intermediate Y, the map gives the nominal width to keep and the cut from the wall edge at **both** faces. The required width must stay above tolerance and fit the stock with tolerance and `scribeReserveMm` left over. Check the smallest remaining strip and the largest demand separately. A filler at the distant end of B needs a separate survey of that wall. The present three-wall model blocks it. The installer must verify actual finished surfaces and transfer marks before cutting.

### Delivery and erection

For opening and removal, measure the walls through the highest point of travel. The solver checks each side at the relevant elevations and depths on both wings. A missing section above a moving part blocks clearance. Removal includes the signed handle projection and physical Gola profiles. A module's own ventilation reserve moves with it. Other modules and surveyed service zones remain fixed. An obstruction in the Gola insertion space or grip blocks the affected variant even if it clears the metal.

The recipe retains `ceilingSourcesYMm` for the common-datum site, measured motion, optional compiler cap and tolerance-adjusted room. A direct MCP measured request may supply top-level `kinematics.ceilingYMm` as a tighter cap. The lowest available elevation binds motion, removal, delivery and the verdict. Recompile older surveyed recipes from their original measurements if they lack the source record. Reusing a handle or importing a recipe cannot override these inputs.

Supply `deliveryAndErection` with clear dimensions after handles, rails and obstructions along the route. The clearance is a total allowance on each axis, also applied to raising and standing height. Omit a turn or elevator only when it is outside the declared route.

```json
{
  "minCeilingMm":2450, "clearanceMm":5,
  "doors":[{"widthMm":890,"heightMm":2100}],
  "turns":[{"entryWidthMm":1000,"exitWidthMm":1100,"widthMm":2600,"depthMm":2550,"heightMm":2500}],
  "elevator":{"door":{"widthMm":900,"heightMm":2100},"widthMm":1100,"depthMm":2500,"heightMm":2300}
}
```

Check every loose panel before attaching handles, then each cabinet including installed fronts, backs and declared pulls. Worktops, fillers, shared plinths and corner accessories travel separately. A dishwasher opening contributes a front. Bent stock needs other transport evidence. One permutation (transverse, vertical, longitudinal) must work for all straight approaches, doors, cabin and turns. A 90° turn needs a clear rectangular landing for a centred rotation with both horizontal spans at least the plan diagonal plus allowance. This is a sufficient path test. Other manoeuvres, packaging, hand space and obstacles outside the declared clear route require a separate review.

The free height is the minimum of the direct assembly-zone height and available ceiling elevations above the high floor. For height H compare H² + D² and H² + W² against the square of the free height less allowance in integer micrometres. Compare before rounding. The album rounds required diagonals upward. A failed whole-module route with passing parts requires disassembled transport. Keep this separate from the lift decision.

| Verdict | Decision under the stated assumptions |
| --- | --- |
| `lift-ok` | At least one tested plane has sufficient height. Check which one and verify the remaining floor sweep. |
| `assemble-upright-required` | Neither diagonal fits. Standing height fits. Confirm tools, fastening sequence and access for upright assembly. |
| `split-or-replan-required` | A loose part lacks a proven route or a cabinet cannot stand with the required reserve. Revise the plan or route before preparation. |

Both reports travel with the compiled recipe. Admission checks reconstruct them from installed parts and survey data. The [installation sheets](../scripts/measured-drawings-verify.mjs) reconcile displayed rows with installed designations, signed dimensions and blockers. The drawing CLI retains diagnostic albums on blocked designs and withholds `workshop.json`. A successful album contains both reports when requested. No approval or dispatch follows from a drawing.

### Physical variant comparison

Use `bazis_compare_measured_variants` in either stdio profile. Supply one `measured` and its compiler options or a session `draftHandle` with optional `revision` and `measuredSha256`. Add 2–5 uniquely named variants. Each uses the same [edit operations](#editing-by-handle) from the same starting state. An empty list means the original. For the example fixture, the additional field can be

```json
{"variants":[
  {"id":"base","operations":[]},
  {"id":"shelves","operations":[{"op":"addShelf","moduleId":"tower/full"}]}
]}
```

No writes or new handles. Changing a wall span, a named reserve, a measured niche or its location yields `different-site`. Invalid edits retain an explanation and null metrics. Blocked variants retain diagnostic quantities. Read each row's `ok`, motion conflicts, room issues, delivery warnings, shop warnings and missing inputs. Check shelf count, function and kit coverage before selecting a variant. No ranking, tariffs or monetary fields.

Storage is rectangular clear volume in litres. Deduct partitions, shelves, plinth, roof, captured backs and setbacks. Count only drawer interiors in occupied bays and include separate empty shelf bays. Appliance bays and ventilation shafts contribute no storage. Ambiguous cutout, curved or mitred modules are listed as excluded. This estimate does not include hardware displacement or rate a usable load. The workshop schedule supplies board blanks, ordered gross finish layers, edge length, L/C Gola and hardware kits with separate member patterns. Sheet count and utilization require explicit `shopProfile.sheetSizeMm`, `trimMm` and `kerfMm`. Utilization divides all blank area by the full area of all sheets. A missing profile leaves utilization null.

An explicit zero allowance is valid. Incomplete stock inputs leave the sheet list empty and the total null in the workshop schedule. Areas are summed in integer square micrometres before rounding the reported total. Variant rows retain the first 16 issues and report `omittedIssues`. The complete verdict supplies `missing` codes and `openQuestions` with measurement fields, units and affected modules.

Compact measured replies, comparisons and handled measured tool errors include `structuredContent` alongside the same text JSON. Existing full plans and rendered albums keep their text transport. Compact measurement questions add `inputField`, `unit` and `prompt` beside the evidence path and affected ID. Treat the enclosing handle, revision and digest as the question's snapshot. Never apply an answer to another draft. A fresh measurement needs a fresh plan.

## Modern kitchen construction

Use [the dimensioned corner example](../fixtures/modern-kitchen.mjs) for the complete measured input. All dimensions are millimetres, areas are square millimetres. These synthetic choices carry no appliance or fitting certification. Generate both variants without any CAD session, choosing fresh output directories.

```powershell
node --input-type=module -e "import {modernKitchen} from './fixtures/modern-kitchen.mjs'; import {writeFileSync} from 'node:fs'; writeFileSync(process.argv[1],JSON.stringify(modernKitchen()),{flag:'wx'})" "$out/kitchen.json"
node scripts/Generate-MeasuredDrawings.mjs --input "$out/kitchen.json" --paper A3 --pdf --out "$out/kitchen-A3"
node scripts/Generate-MeasuredDrawings.mjs --input "$out/kitchen.json" --paper A4 --pdf --out "$out/kitchen-A4"
```

Set `$out` to an existing private directory before running these commands. For the second variant substitute `modernKitchen(450)` and new output names. The opening widths are explicit. Neither variant needs an invented catalog pin.

### Worktop rails

Omit `cabinet.top` for the existing solid roof. With rails, declare both members.

```json
{"top":{"mode":"rails","front":{"depthMm":75,"thicknessMm":16,"insetMm":26},
        "rear":{"orientation":"horizontal","depthMm":75,"thicknessMm":16}}}
```

The front inset starts at the carcass front plane. The rear sits flush at the back. Replace the rear member with `{"orientation":"vertical","heightMm":90,"thicknessMm":16}` for an upright. Horizontal members expose the front edge, the upright exposes its bottom. An upright reduces usable depth and cannot capture an inset or grooved back. A captured back needs a horizontal rear member at the carcass gauge and a matching roof drop. Leave at least 4 mm of stock in front of the groove after banding. Shared partitions need bearing on both members.

Use `rail-front`, `rail-rear` or `rail-upright` in joint references. Locate bores on the actual common seam. A pinned TARGET J10 needs the verified horizontal 16 mm seat. PAD remains a bottom connector. Drilling alone cannot prove clearance of a fitting body. A worktop cut over rails machines one board. The full window must clear the rails even at zero extra clearance. `clearanceBelowMm` extends below the horizontal bearing plane. Existing paired cuts through a solid roof and worktop retain both operations.

### Gola

```json
{"gola":{"minWebMm":40,
  "top":{"heightMm":55,"depthMm":24,"wallMm":2,"notchHeightMm":56,"notchDepthMm":25,"frontDropMm":30},
  "middle":[{"heightMm":70,"depthMm":24,"wallMm":2,"notchHeightMm":72,"notchDepthMm":25,"centerYmm":450,"frontGapMm":36}]}}
```

Choose L at the head, one or more C channels, or both. Y starts at the module base. The L drop is measured from the top of the carcass. Its channel needs unobstructed space, including the rail setback. The C gap is centred on the declared Y. The example leaves the lower front ending at 432 and the upper starting at 468. Door heights follow the drop. Declare finished overlay drawer fronts explicitly in every column. A middle channel alone can retain a solid roof.

Keep the grip open across the full width from the outer facade plane through the machining recess. A drawer facade must overlap its front wall vertically. For an offset mounting, declare `front.adapter` on the Gola overlay drawer with `article`, `facadeYmm` and `wallYmm`. Both elevations start at the module base and must lie strictly inside the corresponding parts. These are mounting datums only. Confirm the actual adapter, drilling, clearance and load separately.

Each side and partition receives its own open through `AddCut` in the local panel frame. Read the card offsets from the illustrated finished (0,0), taking account of the plinth, shortened partition and reflected front. The signed operation binds the removed rectangle and trajectory. The mesh check requires the remaining reveal walls and an open mouth. Keep the specified web behind, below and between openings and above a middle notch. This geometric minimum does not certify load capacity. The full notch is reserved for installation. Profile webs and lips participate in installed motion checks, including a rotated return. Verify runner boxes, bores, mounting points and recovered metal separately. Profile lengths are net. Confirm mounting, end caps, cutting allowances, finishing of cut edges and actual grip with the supplier. No profile catalog article is assumed.

### Dishwasher span

Use a floor run of width 450 or 600 with `shelfCount: 0`, its own worktop and an under-sides plinth declaration. Specify `cabinet.dishwasher` on this empty opening.

```json
{"openingWidthMm":600,"minHeightMm":815,"minDepthMm":550,"pivotHeightMm":180,
 "pivotInsetMm":36,"clearanceMm":2,"plinthDropMm":24,
 "facade":{"thicknessMm":18,"gapMm":2,"sideGapMm":2,"topGapMm":2,"bottomGapMm":2}}
```

Both immediate supporting bases need aligned worktops and matching recessed under-sides plinths. A support cannot carry two spans or an appliance shaft. A single physical worktop and a single plinth carry `sharedAssemblyIds` for the three modules. The stock owner is the left support unless the right support owns the corner. Machining on the far support includes the offset to the actual blank edge. The opening owns only its applied, finished facade. Its side gaps start at the opening, the bottom gap at normal plinth height and the top gap at the worktop underside. The pivot is measured from the floor and inward from the carcass front. The fixed-axis sweep covers 0–90 degrees, the floor, remaining plinth and neighbours. The clearance check includes the larger of the surveyed handle projection and the wing projection. Supply zero drop only if the sweep clears. A positive drop cuts the plinth from the top across the opening. Sliding hinges, real fixing points, service hoses and worktop load capacity require separate evidence.

The equipment envelope extends down to the floor behind the rear plane of the plinth. Keep panels, external obstacles, drill paths and hardware clear. The installation sheet and `workshop.json` give `pivotHeightMm` from the floor and `pivotInsetMm` inward from the carcass front. A lower pivot alone does not identify a dishwasher. The sweep carries an explicit `dishwasher` flag. The report lists equipment bays without a door model under `unverifiedApplianceDoors`.

### Ventilated towers and bases

Declare `cabinet.applianceStack.bays` from bottom to top. Each row supplies `kind` (oven, microwave, fridge or open), clear `heightMm`, full inner `widthMm` and required `depthMm`. The bottom supports the first row. The other fixed supports use `shelfThicknessMm` or the carcass thickness, with `shelfCount = bays.length - 1`. The sum of plinth, bottom, clear heights, all supports and roof must close exactly. Open rows may have individual backs via `openBackThicknessMm`. Appliance rows remain open behind. Use a separate module for drawers, doors or regular shelving.

Provide `shaftDepthMm`, `inletHeightMm` and `minVentAreaMm2`. The bottom, fixed shelves and roof stop at the shaft. A worktop over a base requires `outletDepthMm` equal to the shaft depth and no rear overhang or cutouts. Check both the clear width times the inlet height and the clear width times the shaft depth. The example gives 22,720 and 28,400 mm² against an input of 20,000 mm². The shaft cross-section is `shaftAreaMm2`. Above it the reserved height is the minimum area divided by the clear width, rounded up to the next micrometre. In the installed layout `outletAreaMm2` sums the exposed areas on the four sides and top of that cavity. A flush ceiling closes the top. Touching panels and measured obstacles deduct their union on each face. Any obstruction inside the cavity or remaining free area below the specified minimum blocks admission. An unknown ceiling leaves site clearance unverified. Verify grille free area, air path, heat limits, shelf loads and appliance clearances against the selected model. Foreign panels, fitting positions, drilling, runner boxes and recovered meshes must stay out of the clean openings and ventilation route.

### Edits and evidence

Use `bazis_edit_measured_project` with the existing revision or draft handle and `moduleId`. Operations `setTop`, `setGola`, `setDishwasher` and `setApplianceStack` take the corresponding lower-camel-case field or `null` to remove it. Removing an existing stack removes its supports. Clearing an absent stack preserves ordinary shelves. Changes to rails and plinths rebalance only explicit `clearHeights` and preserve automatic spacing. Combine dependent changes such as a run resize and dishwasher width in one request. Recompilation checks the final assembly. `diff.construction` also records changes with no panel delta, such as channel wall thickness. See [edit and strict XML examples](../tests/modern-kitchen.test.mjs).

The closed XML comparison first checks recipe geometry and then verifies panel stock, numbered edges, operations and drilling. Explicit zero width/depth for a signed FreeForm export still requires the expected sign, count and path length. The initial kitchen evidence is synthetic. For actual reloads and a witnessed XML export follow the [separate resident gate](archive/workshop-replays.md#grouped-kitchen-verification).

New rear grooves carry `rearGrooveIdentity` set to `local-v1` on the recipe. The sign includes the prefix, axis, centre, interval and entry face in panel coordinates. Older recipes retain their original marks and cannot establish the same coordinate evidence from XML alone. Readback needs both broad faces of each rectangular panel (`faceVertices` for uncut stock, `bevelVertices` for machined stock). A legacy snapshot lacking these triangles cannot establish face coverage. Review it with its original revision.

## Site survey

Use a private JSON file shaped like [the synthetic example](../fixtures/site-fit.mjs). The supported case is one straight cabinet with two outward side-hinged leaves. A site assessment never changes the recipe.

```powershell
node scripts/Check-SiteFit.mjs --recipe recipe.json --survey survey.json
node scripts/Generate-MeasuredDrawings.mjs --recipe recipe.json --site-survey survey.json --paper A3 --layout compact-rd --pdf --out overview
node scripts/Generate-MeasuredDrawings.mjs --recipe recipe.json --site-survey survey.json --paper A3 --layout detailed --pdf --out details
```

Record entry, middle and rear planes. Read widths from top to bottom and heights from left to right. For the four corner check use top and bottom widths, left and right heights, then the diagonals from top left and top right. Use millimetres. Omit unobserved samples with empty arrays and use `null` for unknown allowances. Supply signed left and bottom coordinates on a common datum before intersecting spans. Only finished depths tied to the stone face can support a flush-depth check.

Measured walls use `distanceMm` from the corresponding cabinet side. Scenarios use `offsetMm` from the entry edge with a centred cabinet. Both take `side`, `id` and a signed `projectionMm` forward from the installed face. Keep guessed returns in `scenarios`. Use `holdAnglesDeg` for intermediate poses on the current path. Changing the hinge or stop requires a fresh axis check. Door sweeps and shelf tilt are geometric bounds. Check actual clip access, catches, fixing travel, delivery route and clearances separately.

The site command prints the assessment and exits 1 when blocked. The drawing command reports layout and site status separately. The optional A3 inset needs clear space on the last compact stock sheet or one detailed section. Changing the survey changes the issue digest. The catalogue review reports projected areas and model coverage only. Its physical-fit flag stays false.

## Workshop drawings

With the local dependencies installed, generate a fresh offline set for the exact recipe. Omit optional files that do not exist. Choose either `--recipe` for compiled data or `--input` for measured JSON. Only the latter compiles `--panel-materials`, `--joinery` and `--animate`. Both accept `--no-panel-sheets`, `--no-dxf` and `--layout detailed|compact-rd`. Read the project verdict and the separate sheet verification result before using the set.

```powershell
node scripts/Generate-MeasuredDrawings.mjs --recipe recipe.json --receipt receipt.json --shop-profile shop-profile.json --title-block title.json --paper A3 --out drawings-r01
```

The installed CLI writes a vector `album.pdf` with bookmarks and embedded Cyrillic subsets in the same exclusive staging transaction as the SVG, DXF, HTML and report. Use `--pdf` to require the PDF runtime, or `--no-pdf` to omit PDF. A bare source-only copy without the packages still emits HTML by default. A conversion error or missing glyph stops PDF publication. No executable browser, external fonts or network service are used. Select the paper size in the viewer and print at actual size.

Read the [workshop guide with standards and evidence](workshop-standards.md). Set `cabinet.kitchenUse` to `base` or `wall` only for declared domestic kitchen storage in the main work zone, with Y measured from the floor. Omit for equipment niches or other uses. Inspect `compliance.kitchenMeasurements`, `gostWarnings`, `gostIssues`, `shopIssues` and `unverified` separately. The full measured-input MCP drawing call returns compliance. A saved recipe alone does not reconstruct that survey report.

On a successful CLI check, `drawings-report.json` declares a byte-bound UTF-8 `workshop.json` (version 1). Blocked issues retain diagnostic sheets only. Do not edit the issued directory. The file has the same order and project reference across paper sizes. All four approval fields are false.

| Table | Interpretation |
| --- | --- |
| `golaProfiles`, `applianceBays`, `ventilation` | Net profile runs, clear openings, both dishwasher pivot datums, inlet, shaft and exposed discharge areas. Shared boards occur once in panel stock. Appliances and profiles carry no inferred purchase article. |
| `panels` | One row per instance. `mark` such as М01.02 identifies module 01 and part 02 within this issue. Explicit custom designations are retained. Use `identity` and the original `designation` for cross-revision reconciliation. The receipt's `position` may repeat. Dimensions are in original local axes. |
| `banding`, `edges`, `boards` | Edge per mark with material, width, thickness, length and deduction flag, then purchase groups. L1/L2 are bottom/top and W1/W2 left/right before any card rotation. `blankMm` deducts only clipped edges. Stock area is summed before rounding. |
| `finish` | Per material including code, face, layer ordinal from the core, thickness and texture. `grossAreaM2` counts each finished rectangular face per layer, before openings, without edges, allowances or losses. Codes 0, 1, 2 mean Y, X and undirected in the original stock axes. Check the finish sample and veneer matching separately. |
| `hardware`, `memberPatterns` | Kit counts and aggregated lookup patterns including member multiplicity. Resolve the supplier SKU before purchasing. A pattern can identify part of a kit. |
| `sheets`, `total` | Numbered stock sheets and aggregate blank area divided by full sheet area, expressed as a percentage. No offcut credit. Without a sheet profile the list is empty and total is null. |

Use the numbered index to locate an installed module. Its local front, side, plan, opening schedule and visible positions refer to the same part numbers as the specification. For a long module schedule the specification carries the complete inventory. The last column gives the detail sheet. Without a receipt numbers follow recipe order. Multiple positions can share a machining profile. Follow each position, designation and installed name separately in the specification. A shared card names both hands or uses a common heading for more than two names. A complete application table appears beside the part when it fits above the drilling schedule. Otherwise read the separate rows in the specification. A supplied date prints verbatim. Missing dates remain blank (dash), so identical releases do not depend on the clock.

- **Projection conventions.** Filled axonometric faces show panel envelopes and worktop windows. The open view omits fronts. These are explanatory views, without actual fitting solids, full solid intersections or curved surface reconstruction. Leaders identify selected visible parts. Up to four distinct X stations on the primary wing show material crossed by the plane. Section hatching stops at through openings. A corner adds the second wing's elevation and section. Worktop opening offsets start at the upper left of the plan. Section levels start at the bottom.
- **Coordinate tables.** Bore numbers lead to X and Y from the finished lower left corner on the illustrated Z+ view. Z runs from the finished Z− face, including the back layers. Raw bore geometry in the BOM remains core-relative. Read entry and depth separately. Never mirror the table when reading the back face. Confirm the actual machine setup before translating coordinates.
- **Detail cards.** Start at the marked datum in the axes printed on the card. A rotated card also rotates its edge codes, bore coordinates and grain indication. Use the entry side and depth in the numbered table. Grain follows the supplied material override, then the stock convention. Read each Z face relative to the part, never the room. A full-size machining section, when space permits, illustrates one operation. The schedule retains the rest. Check all four bridges at a sink, both mating panels, groove face, bevel hand, coating and clipping allowance.
- **Stock.** A map requires explicit sheet size, kerf and trim. Each numbered blank has a row with article position, oriented width and height, upper-left X/Y offsets and rotation. Very narrow parts may only carry a register entry. Any directed blank requires the stock X arrow, even if a neutral blank came first. Specification groups print the article separately from the material name. Utilization and the remaining fraction each round once from the exact areas. At half hundredths the displayed percentages can sum to 100.01%. The remainder includes trim and kerf. This is a proposed guillotine layout. Allowances, yield on real stock, offcut reuse and machine instructions require shop review.
- **Printing.** Print the self-contained HTML at 100%, matching landscape A3 or A4 with no fit-to-page or browser headers. Measure the 100 mm cover rule. Each technical view has its own scale. Do not take manufacturing dimensions from the measured length of a line. Roboto is embedded once in the installed HTML build. Individual SVG files allow local font substitution. Tables fit the complete cell string within its column. Check unusually long article names at print size.
- **DXF.** CLI sheets are ASCII AC1009 with one drawing unit per paper millimetre, Y up, semantic layers, explicit dash overrides and fitted TEXT endpoints. They represent the plotted sheet, including table and title block. Faces are closed outline segments. An importer must support Unicode escapes (`\U+XXXX`) and a Cyrillic font. Verify its appearance and scale in the target CAD. The in-memory MCP DXF string keeps Unicode. Neither format authorizes machine cutting.

An independent [verification pass](testing.md#workshop-drawings) checks the recipe against the actual sheet model before rendering. The [synthetic reviews](#workshop-audit-replay) include visual checks of rendered sheets. Each proposed release still needs visual acceptance, physical print and workshop sign-off. See [native drawing boundaries](capability-audit.md#drawings-and-script-api-9).

### Sheet stock

Example synthetic stock profile for `bazis_generate_measured_drawings` or CLI `--shop-profile`

```json
{"sheetSizeMm":[2800,2070],"kerfMm":4,"trimMm":10}
```
Dimensions are millimetres. Length is the sheet grain axis. The offline convention maps panel orientation 0 to local Y, 1 to X and 2 to free rotation. Set `grainByMaterial` keyed by exact material to `x`, `y` or `none` for explicit shop overrides. Confirm the convention with the workshop. The [cut planner](../scripts/measured-cutting.mjs) requires all three inputs. Without sheet size, kerf or per-side trim there is no cutting map. The planner sorts blanks by decreasing area, uses guillotine Best Short Side Fit across free rectangles and legal orientations, and chooses the split retaining the larger continuous remnant. Set `"grain":"none"` for a solid finish. Per-material overrides take precedence. Each map reports sheet number, material, quantity, utilisation, waste, kerf and trim. The unoccupied share includes trim, kerf and reusable remnants. The estimate assumes rectangular blanks without bending allowances. SVG and DXF sheets are scaled drawings. No saw program or optimality certificate is generated.

## Wall units and lift-up fronts

Use the same bottom-up `levels` on each run. A `reserve` contributes height without stock. Each run must still close at the project height. Set `level.depth` to the installed depth of a tier in mm. It must fit the wing, including any overlay back, stand-off and front. All modules in that tier share its rear wall and depth check. A shallower cabinet above a gap can also omit the level depth and retain the unused setback. An explicit front measurement must close. For a niche, retain the installed wing envelope.

This synthetic example has a flush grip. Plan it first at 110° with no stops to see the conflicts, then replay the stops below. Limits depend on the geometry.

```json
{
  "source":"Synthetic elevation","width":800,"height":2500,"depth":600,
  "site":{"source":"Common floor","height":2540,"commonDatum":true,"minGap":0,"maxGap":50},
  "runs":[{"id":"center","width":800,"levels":[
    {"id":"base","height":880,"cabinet":{"depthMm":560,"panelThicknessMm":16,
      "shelfCount":1,"doors":"overlay-double16","countertop":{"thicknessMm":38,"frontMm":40}}},
    {"id":"gap","height":600,"reserve":true},
    {"id":"upper","height":600,"depth":338,"cabinet":{"depthMm":320,"panelThicknessMm":16,
      "shelfCount":1,"doors":{"mode":"overlay-lift","thicknessMm":16}}},
    {"id":"attic","height":420,"depth":338,"cabinet":{"depthMm":320,"panelThicknessMm":16,
      "shelfCount":0,"doors":{"mode":"overlay-lift","thicknessMm":16}}}
  ]}],
  "kinematics":{"nativeAnimation":true,"doorMaxAngleDeg":110,"handleProjectionMm":0,
    "doorLimiters":{"center/upper/door-top":90,"center/attic/door-top":95}}
}
```

Use `doors.mode = "overlay-lift"` on a cabinet or a particular section. A single leaf covers its actual overlay span, including its share of partition thickness. Keep a perimeter reveal and four finished edges. A centre gap, missing edge finish, overlapping drawer front, extra hinge or uncalibrated mounting on the lift is rejected. The role is `door`, the hinge side is `top`, and the ID is `door-top` or `door-top-<section>`. The dashed triangle points to the top edge on front views, including the local elevation on wing B. There is no horizontal swing arc. The closed XML check uses stock-local lengths, clipped blanks and the [numbered slots](#scope-of-the-measured-xml-and-catalog-checks) of all four edge bands.

### Corner tiers

Keep the [base joint](#two-walls-at-90-degrees). Add a gap and upper levels to both inner runs. By default the upper end stays above the base end. Choose at most one special treatment per inner level.

- With `cornerFillerMm` on **both** levels, their bottom and top elevations must match. Each starts at the opposite upper carcass face plus its own exposed strip width. A's strip continues across B's strip thickness. For a single 1,220 mm wall per wing, two 320 mm carcasses with 60 mm strips allow 840 mm on each wall. Their installed depths are 338 mm. Module widths must sum to the resulting span.
- With `cornerInsetMm` on one level, measure its start directly from the inside wall intersection. For example 95 mm leaves 1,125 mm on a single 1,220 mm run. The opposite level can be reserved. No filler is inserted. Physical overlap and motion checks still apply.

These treatments require an upper inner cabinet with a free meeting side and no plinth, worktop or niche. Other runs retain their outside datums. A wing resize leaves explicitly dimensioned tiers at their own depth. Changing the upper depth moves the perpendicular joint and updates its inner unit and last section. Resizing the width of an upper unit with its own return consumes or releases its strip or inset. Recheck the actual wall lengths and every clearance after editing.

### Motion and limits

For a lift, the pivot is the finished top outer edge before adding the handle. A local +X axis uses a negative angle on the +Z primary frame and a positive angle on −Z. Both endpoints rotate with the return. The signed cross product with the downward direction must point out of the cabinet. With animation enabled the worker writes an explicit axis and angle on a `doorLift` rotation. The [API 9 reference](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html) documents the salon type and animation fields. The [two mirrored corners](archive/native-results.md#accepted-live-scenarios-6-models-104-panels-113-bands-6-through-cutouts-27-fittings-96-bores-12-animated-blocks) on `d1b0c3e` included whole and section lift fronts with native animation. Gas spring force, real travel, brackets, wall fixings and drilling remain open. No lift catalog or mounting points are supplied.

Supply `site.height` with `commonDatum:true` or an absolute `kinematics.ceilingYMm` measured from the project floor. The lower applicable limit wins. Missing ceiling evidence or a closed cabinet above that bound blocks a measured lift. The site gap check remains separate. Set `kinematics.handleProjectionMm` to the full outward projection. Omission gives zero extra envelope. On corners the larger of this value and the respective `corner.handleMm` is used for each front. A full-face projection can constrain opening earlier than a localized grip.

Use `kinematics.obstacles` for lights and cornices. Each item needs a unique `id` and finite `minMm` and `maxMm` XYZ triples. Linear projects use the legacy transfer frame with outward −Z and the rear wall at project depth. Corner obstacles use world coordinates. `kinematics.liftSweeps` reports extrema in that same frame and the signed minimum ceiling clearance. The compact response shows `summary.lifts.minCeilingClearanceMm`.

Any pair involving a lift uses continuous arc bounds, including the entire stroke of a drawer or the independently moving adjacent leaf. The solver projects rotating corners onto separating axes and subdivides uncertain intervals to 0.001°. An unresolved interval blocks clearance. `firstConflictAngleDeg` bounds the first obstruction in this model. `maxSafeDoorLimiterDeg` applies to the identified lift while the other mover retains its range. A common stop is reported separately for a door pair. Zero means no usable whole-degree stop. Recompile the whole project with selected limits. Real multi-link travel may follow another path.

### Editing by handle

Pass the latest `draftHandle` and revision to `bazis_edit_measured_project`. For the example above the following operations leave overall height unchanged. The compiler recalculates the swept area at the new depth and the remaining ceiling clearance.

```json
[
  {"op":"resizeLevel","levelId":"center/gap","height":620},
  {"op":"resizeLevel","levelId":"center/upper","height":580,"depth":358},
  {"op":"setDoorLimiter","doorId":"center/attic/door-top","angleDeg":94}
]
```

Use `setDoors` with `moduleId`, optional `sectionId`, and `doors` to switch a front. Remove a retired stop in the same batch using `setDoorLimiter` with `angleDeg:null`. Bind any new identity when using a complete material map. Resize corresponding levels together for multi-run closure. Keep the returned revision for drawings and closed XML review. Handles are scoped to the current server process.

## Two walls at 90 degrees

Use the regular measured project for wing A and add `corner` for wing B. Omit the object for a linear project. The input below is synthetic. Dimensions and offsets are millimetres. Run IDs must be unique across the two walls. The same `run/level[/unit/id]/panel` keys drive edits, materials, drilling and readback.

```json
{
  "source": "synthetic right angle",
  "width": 1220, "depth": 578, "height": 720,
  "runs": [{"id":"a","width":600,"levels":[{"id":"base","height":720,
    "cabinet":{"panelThicknessMm":16,"depthMm":560,"shelfCount":1,"doors":"overlay-double16"}}]}],
  "corner": {
    "turn": "left", "width": 1220, "depth": 578,
    "fillerMm": {"A":60,"B":60}, "handleMm": {"A":0,"B":0}, "clearanceMm": 2,
    "runs": [{"id":"b","width":600,"levels":[{"id":"base","height":720,
      "cabinet":{"panelThicknessMm":16,"depthMm":560,"shelfCount":1,"doors":"overlay-double16"}}]}]
  },
  "kinematics": {"doorLimiters":{"a/base/door-left":50,"b/base/door-right":50}}
}
```

Each input `width` measures the whole wall from the common inner corner. Each `depth` measures the installed depth of its row. Run widths exclude the dead corner and the generated joint. Wall A equals the sum of A runs plus the distance from wall B to its carcass front plus `fillerMm.A`. Swap A and B for the other chain. Here both walls close at 600 + 560 + 60 = 1220. An overlay back or rear overhang changes the carcass plane. The two explicit `corner/A` and `corner/B` checks must close at micrometre precision. Shallow upper cabinets retain their rear datum. The recipe occupies X from zero to A width and Z from zero to B width.

| Turn | Wall B | B front | A anchor | B anchor |
| --- | --- | --- | --- | --- |
| `left` | X = 0 | +X | first | last |
| `right` | X = A width | −X | last | first |

Choose `frontFacing` in the existing options. With `+Z`, wall A is at Z = 0. With `-Z`, wall A is at Z = B width. The wall intersection is `recipe.corner.datumMm`. Rows follow local increasing X before the turn. Each base anchor is the adjoining module on the lowest level. Use the same base height, plinth height and worktop thickness on the two anchors. Leave the inner side free of niche gaps, side fillers and manual top extensions. Further levels, units and runs retain their usual identities. Legacy manual XYZ fittings are ambiguous across this joint. Use pinned `hardwareBindings` and `joinery` instead.

The two `corner-filler` panels meet at the carcass front planes. A runs through by B's strip thickness. A pair of `corner-plinth` returns follows the actual recesses and thicknesses. Each visible filler must cover the opposing front projection including gap, the declared pull projection and the positive clearance. Declare zero explicitly for a flush grip. The check includes upper fronts sharing that return. Separate [upper joints](#corner-tiers) use their own opposing face and projection. The example's 50° limit is specific to those dimensions and the sampled rigid pivots. Remove the two limits to see the conflict. A blocked verdict prevents preparation. With `kinematics.enforce` the compiler throws immediately. For corners use world millimetres for fixed obstacles. Preserve the original linear obstacle convention on straight orders.

For a kitchen, add e.g. `"countertop":{"thicknessMm":38,"frontMm":40}` to **both** base cabinets and set both installed depths to 600. A runs to the return wall, B stops at A's leading edge. Each top must reach its own rear wall. The vertical `corner-support` spans the seam from below and stays clear of the recessed plinth. Enter cutout X from the original top's local left edge before automatic extension. The paired roof cut, opening clearance, band distance, overlap and support checks remain active. Structural capacity, material spans, fixing method, waterproofing and site fit need workshop evidence.

Edit a return with `{"op":"resize","moduleId":"b/base","width":640,"depth":610,"scope":"wing"}`. Width changes the selected module. Wing depth changes the row by the depth delta except for explicitly dimensioned tiers. Use `{"op":"setCornerFiller","wing":"B","widthMm":72}` for the exposed return strip. Both wall lengths are recomputed, so compare revised lengths with the survey before accepting an edit. Recheck limits after any resize. The handles and limits remain explicit.

In the recipe, `wing`, `frontFacing` and B's signed `quarterTurn` describe the placement. Panel axes, world bounds, grooves, fitting sites and bore vectors use that placement. B uses `frontAxis: 0` for its world X front plane in the historical `frontPlaneZ` field. Local contours, band indices, box sizes and machining dimensions remain panel-relative. The overview plan checks the two footprints, cuts and door arcs. Module views use cabinet axes. The overall elevation and sections describe A. XML verification projects world holes back into stock coordinates.

### Orthogonal opening envelopes

The standalone analyzer accepts a world `frontFacing` of `-Z` (legacy default), `+Z`, `-X` or `+X` per mover. A left pivot is at minimum world width (X on Z fronts, Z on X fronts). A nonnegative `handleProjectionMm` reserves the whole front, moving with it about the original pivot. Attached drawer parts share the selected stroke. For side-hinged motion the XZ broad phase runs after testing Y overlap. Independent drawer strokes use the complete swept rectangles. For side-hung pairs and side-hung doors against drawers, an explicit hinge model on a participating door triggers continuous bounds. Otherwise these comparisons use the configured grid and exact endpoints. Pairs involving a lift use the [continuous bounds](#motion-and-limits). An explicit direction also enables a whole-degree limiter against fixed obstacles. A zero limit has no usable opening. Recheck the entire layout with the proposed limits. A sampled clearance does not certify a physical hinge or a localized handle.

## Large measured orders

The compiler accepts up to 64 assemblies, 1,024 physical panels, 1,024 panel-relative bindings and 2,048 resolved fittings including manual sites and joinery. An order observation accepts up to 1,024 catalog pins. Per-site checks, byte limits and allocation guards still apply. A 24-unit synthetic layout with three six-part drawers per body and inset backs needs 552 panels.

Motion analysis bounds moving pairs and the obstacle scan separately at 100,000 each. All moving pairs plus reachable fixed pairs must also fit within 100,000. Conservative XZ bounds enclose the actual pivot and far corners. The 50,000 sample and 5,000,000 comparison budgets include fractional endpoints and limiter work. A dense cluster can still be rejected. Sampling provides no continuous-clearance guarantee.

Each fitting readback validates all vertices before reusing its mesh bounds. Panel, tolerance and bore checks precede rejection. Clipping and finite-cylinder tests still decide contact. XML matching indexes bores by owner and quantity groups by exact fields, then checks lengths within the original tolerance and restores XML order for one-to-one matching. Candidate and published reloads remain independent checks.

## Measured planning and editing decisions

The preview uses a rear datum (+Z toward the viewer). New CLI, MCP and compiler outputs default to +Z. Use explicit `frontFacing: "-Z"` or `--front-minus-z` for the older transfer frame. Existing recipes without a frame retain their historical -Z interpretation. Explicit fitting inputs stay in the transfer frame, mirrored once during +Z compilation.

Read `verdict.zones` (planned, reserved, previewOnly, unresolved) and `verdict.issues` before using a draft. Survey conflicts and motion conflicts block preparation. A partial layout requires `--allow-partial` or MCP `allowPartial: true`, stays partial with `ok: false`, and includes only planned assemblies. An intentionally reserved zone is not a missing module. A successful layout does not approve any manufacturing or installation decision.

See [edit operations](#editing-a-project) for depth scope, opening heights and changes to a complete material map.

Use `sheetSizeMm` with `trimMm` per edge and explicit grain to check clipped blank fit before cutting. The module drawing dimensions use actual panel bounds and distinguish niche clearance. Blank allowances, stock and orientation still need shop confirmation.

After `npm run build`, run `node scripts/Inspect-Measured.mjs INPUT NEW_PRIVATE_DIR [SHOP_PROFILE_JSON]`. Keep `plan.json`, `transfer-review.json`, `compliance-report.json` and offline `review.html` outside Git. This writes no native model. Check `verdict.issues`, `ok`, `complianceOk` and open questions even when the process exits 0. Without a shop profile the applicable [GOST checks](gost-rules.md) still run and the report records `SHOP_PROFILE_NOT_CONFIGURED`.

This input uses millimetres with up to three decimal places. The lower cabinet compiles. The upper bay is a preview, so the overall result is partial with `ok: false`.

~~~json
{"source":"synthetic elevation","width":900,"height":1200,"depth":400,"runs":[
  {"id":"a","width":900,"levels":[
    {"id":"low","height":600,"cabinet":{"panelThicknessMm":16,"depthMm":370,"shelfCount":1}},
    {"id":"high","height":600,"bays":[{"id":"one","x":40,"y":40,"width":820,"height":520}]}
  ]}
]}
~~~

Runs advance from the left. Levels rise from the nominal base. Bay coordinates start at the lower left of each level. IDs are unique among siblings. Each run closes to total height and the run widths close to total width. Specify `reserve: true` for a reserved level. Omitting all treatments leaves an unresolved volume.

Clear rectangles in each row share bottom and height. Complementary horizontal strips span the width and vertical strips stop at them. They are conceptual envelopes. Cabinet levels reuse planCabinet for open carcasses. Preview Z increases toward the viewer from the rear, reflecting planner Z using panel extent. Any depth difference remains in front. Never feed preview coordinates directly to the worker or the front-origin overlay screen.

`source` records the basis for manual review. Resolve survey datums, spans, joins, hardware, finishes, allowances and approval separately.

### Built-in cabinets

A measured level or unit reserves the **installed envelope**. For a 1000 × 900 × 620 mm space use this `cabinet` object.

```json
{
  "panelThicknessMm": 16, "shelfCount": 0, "depthMm": 560,
  "niche": {
    "widthMm": 1000, "depthMm": 620, "leftGapMm": 2, "rightGapMm": 3,
    "frontGapMm": 5, "rearGapMm": 5
  },
  "fillers": [
    {"side": "left", "widthMm": 45},
    {"side": "right", "widthMm": 30, "setbackMm": 8}
  ],
  "countertop": {
    "thicknessMm": 38, "leftMm": 20, "rightMm": 40, "frontMm": 35, "rearMm": 15,
    "cutouts": [
      {"id": "sink", "xMm": 150, "frontMm": 110, "widthMm": 400, "depthMm": 350, "clearanceBelowMm": 150}
    ]
  }
}
```

The measured compiler subtracts the larger of filler width and worktop projection on each side, plus explicit wall gaps. Here the carcass is 910 × 862 × 560 mm. The lower-level `planCabinet` API takes these **carcass** dimensions directly. Overhangs are relative to carcass edges. Front and rear projection include the larger of the actual panel projection and the worktop overhang. Omitted projections and gaps are zero. Optional filler thickness defaults to the carcass thickness. Setback is measured inward from the carcass front. Dimensions for these installation fields are integer millimetres.

The `niche` constraint reports the outermost panels on each side in `wallPanels`. Width and depth must close exactly. The module sheet measures the physical panel bounds (610 mm deep here) and reports the 620 mm niche and 5 mm clearances separately. Compliance checks usable `sheetSizeMm` after per-edge trim before cutting. This models a rectangular niche with parallel walls. It does not measure wall bow, plumbing, skirting, strength or actual site fit.

A rectangular cutout starts at `xMm` from the worktop left and `frontMm` from its front. With a full roof the cut passes through both the worktop and the roof. For a rail top see [worktop rails](#worktop-rails). Keep it inside the roof, clear of the sides, partitions, other slots and front edge finish. Specify `clearanceBelowMm` for the required unobstructed depth below the roof. Omission checks the opening only. A complete sink or appliance body needs separate clearance and engineering review. Cut panels require an unveneered rectangular substrate without mitres. The XML comparison expects a free-form operation, its encoded position and size, name, length and explicit section dimensions. The [six-model run](archive/native-results.md#grouped-empty-seed-resident-host-live-acceptance--xml-calibration-d1b0c3e--xml-193ab1a--2026-12-26) confirmed the paired 400 × 350 mm opening on the 38 mm worktop and 16 mm roof. The following XML comparison used `193ab1a`.

Use `setFillers`, `setCountertop` and `setNiche` with `moduleId` and `fillers`, `countertop` and `niche` respectively. Pass null to remove the feature. Editing keeps the outer envelope fixed, adjusts the last section width and recomputes affected shelf heights and carcass depth. Supply a matching niche when resizing a reserved space. The editor cannot alter site measurements silently.

### Section fronts

`sections[*].doors` accepts the structured `overlay-single-left`, `overlay-single-right` and `overlay-double` specifications. Give each section a stable ID. A single leaf in section `a` with its left edge hinged has panel ID `door-left-a`. Outer edges use the carcass boundary. Interior edges use the partition centreline with each leaf's perimeter gap deducted. Overlay fronts share thickness and stand-off. Inset drawers remain inside the opening. Enable `animateOpenings`, supply `frontEdgeBand` for four clipped edges, and inspect motion conflicts in the verdict. For nonstandard mounts supply pinned composite fittings with explicit carrier, mounting position, article patterns and world bores. Plate direction, bore overlap and groove clearance are checked. Half-overlay hardware suitability still needs catalog and native evidence.

### Editing a project

Call `bazis_edit_measured_project` with a `draftHandle` or with the original `measured` and compile options, plus an ordered `operations` array. Start with a single 900 × 800 × 480 mm run `r`, one full-height level `base` and `cabinet: {panelThicknessMm: 16, depthMm: 480, shelfCount: 0}`. This example produces 502 mm and 450 mm clear openings with one shelf each. The left opening receives a door.

```json
[
  {"op":"resize","moduleId":"r/base","width":1000,"height":800,"depth":480},
  {"op":"addSection","moduleId":"r/base","existingId":"left","section":{"id":"right","openingWidthMm":450,"shelfCount":1}},
  {"op":"addShelf","moduleId":"r/base","sectionId":"left"},
  {"op":"setDoors","moduleId":"r/base","sectionId":"left","doors":{"mode":"overlay-single-left","thicknessMm":16}},
  {"op":"setEdge","edge":{"thicknessMm":1}}
]
```

- Target `run/level` or `run/level/unit/id`. Width changes the run and its last affected opening. Height changes the shared level. Resize all affected runs in one batch to maintain total height. A depth resize changes only its target module by default. For a depth change across a straight project use `scope: "project"`. Use `scope: "wing"` on a corner. Tiers with independent depths keep them.
- `addShelf` and `removeShelf` change the count and redistribute affected clear heights equally to 0.001 mm. Height edits preserve explicit lower openings and adjust the upper one. Automatically spaced shelves remain automatic. Repeating the same height yields an empty diff. Adding a section takes width from the last one. `removeSection` returns the opening and partition to a neighbour.
- `addDrawer` takes `drawer`, `removeDrawer` takes `drawerId`. Set `doors`, `back`, `plinth` or `edge` to a specification or null with the matching set operation. `setMaterial` accepts `material` and optional full `panelId`. Complete material maps must match final identities and thicknesses. A new shelf can receive its own material within the same batch. Explicit `addFitting` and `removeFitting` use `fitting` and `id`. Stale anchors fail validation.
- Use `addHardwareBinding` with `binding` or `removeHardwareBinding` with `id`. A named `manualSites` override preserves the pin and bore pattern. A fully manual fitting can replace a removed group.
- Reuse the returned `measured` and `options` for subsequent edits. Inspect `ok`, `constraints`, `compliance`, `kinematics` and `diff`. The diff groups panels, holes, grooves and hardware by added, removed, changed and unchanged. Hole and groove identities include the local operation index. The editor never writes files or updates an open model.

## Compact MCP results

Set `compact: true` on `bazis_plan_measured_project`, `bazis_edit_measured_project` or `bazis_generate_measured_drawings`. Omission and `false` preserve the full response. Drawings still verify the full pack and reject requests for SVG, DXF or HTML content in compact mode.

Both plan and edit return a session-local `draftHandle`, a numeric `revision` and `measuredSha256` for the UTF-8 JSON serialization of the measured input. A direct plan or edit starts at revision 1. An edit through a handle increments its parent's revision and leaves the parent intact. Changing compiler options alone can leave the measured digest unchanged. Treat the handle as the identity of the complete snapshot. Repeating an identical request with the same project ID can reuse the same handle.

Pass the handle alone or include both returned guards to detect a mix-up. For example, substitute the latest handle and module identity in this edit request.

```json
{"draftHandle":"draft-00000000000000000000000000000000","operations":[{"op":"addShelf","moduleId":"r/base"}],"compact":true}
```

Use the returned handle on the next edit, on drawings with optional rendering settings, on XML verification with `xmlText` and optional receipt, or on preparation with fresh authorization and `emptySeed: true` and any required catalog manifest. Do not mix a handle with `measured`, `recipe` or compiler overrides. Direct payloads remain supported. Preparation checks the selected start document, fresh destination and every compliance gate. No handle authorizes disk access.

Each server keeps at most 32 snapshots totalling 64 MiB of serialized survey and compiler inputs in memory. It evicts least recently used entries. The handle retains no lab grant, receipt or XML. Save the full input and options privately across restarts. Replan on `UNKNOWN_DRAFT`. On `DRAFT_MISMATCH` check the returned version and digest before continuing.

Read `ok`, the design `verdict` and, for drawings, `summary.verification.ok` separately. A supplied historical recipe may lack the verdict. It stays null with an open question. A recipe cannot recover the original survey. `summary.diff` counts changed, added, removed and unchanged items. `openQuestions` covers pending zones, assumptions, missing checks and provisional stock. `discrepancies` points to conflicts by source path and available identity or dimension.

Each list returns at most eight records of up to 512 UTF-8 bytes. Check `truncated` and `omitted` before relying on the list. Request the same input in full mode for details. Compact tool errors display up to 512 UTF-16 code units and mark truncation. Schema validation reports up to ten paths and reasons within 1,536 code units before any compact display limit. All four approval flags stay false.

## Measurement checks

Optional level checks contain an id, axis (width, height or depth) and terms. Each term supplies id, length in mm, count, source and an explicit assumed boolean. Positive residuals are unallocated. Negative residuals exceed the available dimension. Even exact arithmetic with assumed inputs remains provisional. Checks report alternatives independently and never authorize construction.

Optional site fields are height, commonDatum, minGap, maxGap and source. An unknown datum suppresses subtraction. A common datum allows comparison to the inclusive range. Optional cabinet.front requires thickness, gap and source. The two dimensions must exactly consume the remaining depth. This reserves space without mounting hardware.

Use `cabinet.clearHeights` for bottom-to-top openings. Supply one more opening than shelves. Clear heights, horizontal panels and any plinth must close the carcass height exactly. The measured path supports fractional openings on the 0.001 mm grid. Check the resulting `layout.placements` separately from the nominal integer cabinet plan. Legacy worker placement and actual native readback need their own evidence.

## Lower assemblies and transfer review

A level may instead specify modules, ordered left to right with a unique id and positive width. They inherit the level height and must exactly fill its width. Each can hold a cabinet, bays, a reserve or an unresolved zone, plus independent checks. No nested modules. Use bays for conceptual envelopes when panel construction is uncertain. Keep unassigned space explicit.

The private `transfer-review.json` includes planned cabinet assemblies and their parts, including fronts and drawers where present. Conceptual bays have no assembly. Each panel is expressed in local front-origin coordinates with positive Z into the body. The comparison removes the laboratory block offset and checks both bounds of each axis against nominal cabinet probe placements by unique ID. Deltas are measured minus nominal in mm. Zero differences do not verify native geometry, contour, finishes, stock, drilling or permission. Both paths use the same underlying cabinet planner. This diagnostic detects placement changes and frame errors, and cannot independently certify the builder. Never use the report as a worker grant.

## Measured placements

Each transfer entry retains nominal probe deltas and includes `layout` with `blockOriginMm` and `placements` in the project frame (positive Z inward from the front envelope). Owner origins are local. Bounds and front planes are global. Explicit openings drive shelves from above, checked against the elevation from below. The lab fixture translation is removed. Native build readiness stays false until a separately authorized operation verifies the actual model.

## Universal native carcass draft (`Prepare-MeasuredDraft.mjs`)

Each arrangement records phase, mode, restored count and verification in `numberingEvidence`. Bind UID to semantic identity within each document, restore only cleared panel designations and confirm ArtPos survives every check. Compare each reload with the previous verified snapshot under the [donor reload rule](status.md#donor-reloads). Require byte identity between corresponding candidate and published steps. The receipt inspection is the final published check. The legacy `designationsRestoredCount` covers `allObjects` alone.

After `npm run build`, use the [standalone command](operator-guide.md#32-standalone-single-draft-package-manual-script-launch) with a private input and empty seed. The [preparation CLI](../scripts/measured-draft-args.mjs) generates a syntax-checked API 9 script.

| Purpose | Arguments for an empty-seed draft |
| --- | --- |
| Source | `--input INPUT.json --empty-seed "$env:BAZIS_EMPTY_SEED"`. Add `--shop-profile SHOP_PROFILE.json` for a private `ProductionProfile`. |
| Material | Choose `--material NAME` or `--panel-materials MAP.json`. Use `--material-catalog MATERIALS.json` for catalog checks. |
| Finish | Choose `--band MM --band-material NAME` or `--no-band`. For a face layer, use `--veneer MM --veneer-material NAME`. |
| Hardware and joinery | `--catalog-manifest CATALOG.json` pins fitting files. `--joinery JOINTS.json` supplies the joint plan. |
| Geometry and motion | `--removable-shelf-side-gap MM`, `--group-by-geometry`, `--animate`. Choose `--front-plus-z` (default) or `--front-minus-z`. |
| Grant and diagnostics | `--expires-minutes 60` is the default. `--allow-partial` and `--allow-compliance-warnings` are separate explicit exceptions with the limits below. |

### Empty start document

Use an existing private empty `.b3d` or create one once with **Файл → Создать → Модель → Сохранить** in BAZIS 2026.12.3. The default destination is a new direct child of the private lab. With `--empty-seed`, an explicit `--out` must be a canonical absolute path there named `measured-<32hex>`.

For [one real order](operator-guide.md#one-real-order), prepare the host and add `--resident` to the draft command. [Run-ResidentBatch.mjs](../scripts/Run-ResidentBatch.mjs) accepts **1–8 distinct prepared IDs**. An empty-seed host accepts measured drafts only. The [grouped acceptance generator](operator-guide.md#prepare-once-then-run-and-review) builds a specific set of controls from the available pins. Its scenario count is independent of the dispatch limit. Do not repeat accepted runs.

The `emptySeed` record carries `bytes` and `sha256`. The source path stays out of generated grants. The host has `AnchorMode: "empty-seed"` and the same pin in `AnchorFile`. The external controller compares both pins and reconstructs both scripts on the authorized revision. Each measured receipt binds the grant digest, checkout and seed. A failed restoration ends the attempt. The reviewer requires the same clean checkout, the original start copy and complete publication evidence. An API 9 count check is essential because `BZ85` alone does not describe the object tree.

- The empty mode checks the current filename, private directory, binary header, hash, size and zero roots before building. A hidden object or a frame blocks entry. It preserves fresh native UIDs even if their numbers match old test objects. Only legacy `fixture` grants verify and remove the exact synthetic roots. A package may never carry both pins.
- Compiles all assemblies in `plan.transfer` via pure zero-dependency `scripts/measured-draft-plan.mjs`: supports fractional `clearHeights`, the same removable shelf deduction as MCP (`standard-rf` uses the resolved `shelfPolicy.sideGapMm` unless `--removable-shelf-side-gap MM` explicitly overrides each side, including zero, with `--shelf-gap` retained as an alias), optional two-sided face veneers (`--veneer`, with core substrate validation via `resolveVeneeredThickness` and core Z offset), front edge banding (`AddButt`), global inter-assembly AABB collision rejection and automatic GOST + shop `ProductionProfile` checks.
- A compliance failure requires an explicit `--allow-compliance-warnings` override. `manifest.json` records `complianceOverride` and `complianceOk`. `compliance-report.json` retains the findings. Neither this override nor `--allow-partial` can waive a design conflict, failed motion check or missing catalog calibration.
- Bundles self-contained `bridge/measured-draft-runtime.js` + embedded validators into `Build-MeasuredDraft.js` (syntax-checked via `vm.Script`) alongside `Start-MeasuredDraft.b3d`, `plan.json`, `recipe.json`, `compliance-report.json` and `manifest.json`.
- When executed in BAZIS Script API 9 on `Start-MeasuredDraft.b3d`, the runtime verifies the private start model, constructs every assembly block and panel, checks zero unexpected calculated drilling, runs native `ArrangeObjects` while preserving `UID -> Designation`, commits, saves `candidate.b3d`, independently reloads `candidate.b3d`, publishes `export/<projectId>.b3d` exclusively, reloads the published file, reloads and verifies the original start copy and writes `receipt.json` (`MeasuredDraftReopened`).
- Always keeps `engineeringApproved: false`, `productionApproved: false`, `manufacturingBlankSizesVerified: false` and `attachmentVerified: false`. One diagnostic single-assembly run passed at `c1e5df2` ([scope](archive/native-results.md#measured-draft-2026-12-21)). See [accepted assemblies, hardware and solid mitres](status.md#universal-measured-draft-acceptance-matrix-bazis-2026123--script-api-9) for later evidence. Veneered mitres and shop blank allowances remain open.

## Independent shelf, rear and hinged overlay door dimensions

For a plain cabinet the front thickness, rear air, carcass `depthMm` and any overlay back must close the installed depth. A recessed upper tier may use less than the wing depth. An explicit `front` must agree with `doors`. Panel thicknesses are positive integers up to 100 mm, subject to stricter rules for the selected construction. The shop profile checks the resulting cores.

* `shelfThicknessMm` defaults to `panelThicknessMm`.
* `back` takes `mode` and `thicknessMm`. Use `overlay`, `inset` or the [grooved construction](#general-curved-panels-workshop-material-catalog--hardware-compatibility-stage-71) with its own machining dimensions. Legacy `"overlay6"` remains supported. An inset back fits between rails and sides, flush at the rear, reducing shelf depth by its thickness without grooves or machining allowances. Backs receive no automatic veneer or edge bands.
* `doors` takes `thicknessMm` and a mode of `overlay-single-left`, `overlay-single-right`, `overlay-double` or `overlay-lift`. Legacy `"overlay-double16"` retains its fixed geometry. Door veneer defaults to the body veneer unless `doorVeneer` overrides it. With banding enabled the door gets left, right, bottom and top bands. Lift fronts require all four.
* Keep `gapMm` (depth) separate from `perimeterGapMm` and the pair-only `centerGapMm`. Single doors reject a centre gap. The default per-side limit is 2 mm under ГОСТ 16371-2014 clause 5.2.2. The full free seam has a separate conservative 2 mm project limit unless a specific basis applies, including the [3 mm preset](#cabinet-and-door-dimensions).

## Optional rigid and composite (`TFurnAsm`) catalog fittings

Bind each catalog ID to a private SHA-256 pin. Compare `FindDatumMode` before mounting and distinguish `face`, `faceFace`, `faceButt`, `faceEdge`, `parallelFaces` and `box`.

- Rigid catalog fittings (`.f3d`) require a physical mesh for supports and normally for connectors. Rigid dowels and connectors explicitly marked `drilling-only` with zero triangles can report `physicalMeshVerified: false`.
- Composite catalog assemblies (`.fr3d` or `.f3d`, `assembly: "composite"`, `o.List === true`) support `kind: "hinge"` (requiring `faceFace` datum and mating `[side, door]` panels) and the `connector`, `runner`, `shelfSupport` and `ejector` kinds.
- Walk up to 64 unique-UID non-panel subtree members (128 for runners), verify word-boundary `requiredMemberPatterns` (e.g. `71B3550`, `173L6100`), register every leaf fastener carrier with `NewHoleDrilling`, check all calculated bores 1-to-1 and test leaf meshes against all foreign panels. Compare native bounds with both raw and `ToGlobal` vertex frames, rejecting ambiguity. Recheck all members, carriers, calculated bores and fitting identities after both native reloads.

Rigid `faceFace` shelf supports (C3 at `f2842a8`) and mixed composite `.fr3d` BLUM `71B3550` + `173L6100` hinges + 4-edge banded overlay doors + rigid D5 supports (D1 at `ce8a8eb`) are live-verified on BAZIS 2026.12.3 for their tested scopes. Veneered door/hinge combinations, shop blank allowances and engineering approval remain separate gates.

Use the top-level optional `fittings` array. The executable synthetic [site examples](../fixtures/measured-fittings.mjs) use fixture-specific IDs. For measured input, substitute the complete panel identities from the layout (run/level/panel). The separate local manifest is an array of `{catalogId, filename}` with one canonical absolute local `.f3d` or `.fr3d` filename per distinct catalog ID. Keep both inputs and every output outside Git. Only the private grant contains catalog filenames. Pin bytes at preparation, before any native edit, before mount and after mount.

- Each site supplies unique `id`, `catalogId`, lowercase `sha256`, `kind` (`shelfSupport`, `connector`, `dowel`, `hinge`, `runner`, `ejector`), optional `assembly` (`"rigid"` default or `"composite"`), optional `requiredMemberPatterns` (counts must equal one on rigid fittings), `meshPolicy`, `datumMode`, `panelIds` in recipe order (`[side, shelf]` for supports, `[side, door]` for hinges), `position` and `bores`. Position and bore vectors use world millimetres in the transfer frame, `+Z` into the cabinet. No catalog paths in sites.
- Per the [API 9 reference](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html), `face` uses `panel1` and explicit `rotationAngle`, `faceButt` and `faceFace` use `panel1` and `panel2` (for `faceFace` shelf supports, live API 9 passes `panel1 = shelf, panel2 = receiving side`; for `faceFace` hinges, `panel1 = side, panel2 = door`), and `box` uses positive `boxSize`. All require a matching native datum. Rigid sites require one rigid fastener root (`!o.List && ObjectIsFastener`); composite sites require one non-panel list root (`o.List`) with unique UIDs across the subtree and zero panel descendants. Proxy profiles or extra roots fail closed.
- Each bore has `panelId`, entry `at`, cardinal inward unit `axis`, positive diameter `d` and depth `t`, and integer `drillMode`. A rigid joint starts with the primary bore on the first panel. Both mating panels need bores except that a rigid shelf support may drill only the side and an ejector requires a bore on the body. Dowel bores must oppose one another on the same axis. Reject intersecting envelopes unless the specific joint permits communicating bores. Preserve one definition per calculated bore. The [limits](#large-measured-orders) are 2,048 resolved sites, 32 bores per site and 500,000 fitting triangles per snapshot.
- The shelf is second in `panelIds`, even when `faceFace` reverses the native mount arguments. Its actual lateral gap constrains the collar. For a round support, measure the largest radius relative to the native X-axis bore inside the shelf footprint. Require the upper generator to meet the underside within 0.001 mm and reject overrun. Where the mesh has no top contact vertex, require rim samples surrounding the axis. Keep the collar outside the footprint. Test triangles against all panels, allowing only the declared cylindrical bores. Mesh frame selection requires exactly one vertex interpretation contained by the native bounds. No acceptance from bounds alone. The receipt inspection contains fitting definitions, geometry, calculated bores and placement verdicts. A drilling-only result cannot establish physical fit.
- For an unverified asset or placement, use BAZIS to verify native local definition transformation, calculated world coordinates, datum and owner behavior, mesh frame, contact, numbering and both reloads. No strength or series-wide approval follows from one passing variant.

### Mesh precision

`meshPanelCollisions` uses `toleranceMm` in the panel argument, finite from 0 to 0.001 mm, default zero. Apply it only to radial and axial limits and clipped polygons confined to one stock boundary. Native raw components must all round-trip through float32 before the measured fitting verifier uses 0.0001 mm for receivers and the supported shelf. Other panels keep zero tolerance. No adjustment of planned bore position, measured diameter, transformation, saved mesh or rotation angle. Both frame and drilling checks remain mandatory.

## 45-degree mitre bevels and opening kinematics (Stage 2 — E1c live accepted for solid MDF)

The [offline audit](engineering-audit.md) includes fixed panel envelopes in the sweep frame. Obstacle IDs must be unique across moving parts and obstacles. The front and box of a drawer move together. Separate drawer strokes along depth use swept intervals, including the case of one closed drawer. Curved solids, cutouts and physical hinge paths need separate evidence.

- Optional top-level `mitreCuts` array specifies per-panel 45° bevel cuts (`{panelId, axis: 0|1, max, high, name?, sign?, mirrorGroup?}`). `compileMeasuredDraftRecipe` rejects rear-panel cuts, duplicate edges, cuts wider than panel stock, and banded bevel edges (automatically omitting the automatic front band when the front edge is mitre-bevelled).
- Two panels sharing a `mirrorGroup` must share identical finished dimensions with opposite `high` bevel sides; the compiler automatically assigns distinct `frontFace` (`0` vs `1`) and distinct cut signs (`M45L` / `M45H`) so `ArrangeObjects` preserves separate `ArtPos` values (`verifyMirroredBevelSeparation`).
- In `bridge/measured-draft-runtime.js`, `panelOperations.AddCut(panel, panelOperations.cutType.freeForm, name, sign)` executes **after** `AddPlastic` over the full finished Z envelope `[-coreOffsetZMm, finishedThicknessMm - coreOffsetZMm]` with a `1 mm` CNC cutter overrun past stock faces along the exact 45° plane. Readback verifies `Cuts.Count`, `cutDetails` and actual panel local triangle vertices via `verifyMitreBevelMesh` across both native reloads so uncut corners fail closed. Live acceptance `E1c` passed on unveneered `16 mm` MDF at `612fc25` (`ArtPos` `4` vs `3`, zero uncut corners); combining `AddPlastic(0.5 mm) + AddCut(45°)` remains blocked by a confirmed BAZIS 2026.12.3 native tessellator quirk (`UNCUT_BEVEL_CORNER` `t - 0.5 mm` on one sharp-tip veneer end-cap triangle, observed on `E1` and `E1b` without waiver).
- `analyzeOpeningKinematics` checks a hinged door against a fixed obstruction over the continuous arc. `firstConflictAngleDeg` retains a sampled witness when available. The fixed-obstacle limiter uses the full swept interval. For simultaneous motion see [orthogonal opening envelopes](#orthogonal-opening-envelopes). Zero means no positive whole-degree limiter was found. `simplifiedPivotModel` stays true unless there is at least one normalized side-hung door and all such doors use the four-bar trajectory. `nativeKinematicsVerified` remains false. A known ceiling also limits all static panel tops.
- Both planning and analysis accept `stepDeg` from 0.001 to 15° (default 2°) and `travelStepMm` from 0.001 to 50 mm (default 5 mm). The exact endpoint is evaluated. The [analysis budgets](#large-measured-orders) cover 50,000 sampled states, 100,000 potential pairs and 5,000,000 comparisons including limiter searches. Requests over budget fail. The analyzer never increases step sizes to force a result.
- Each `doorLimiters` key must match a door identity. The maximum is 1° to 180° and a limiter must be at least 1° and no greater than the maximum. The recipe stores its effective `openingAngleDeg` regardless of animation. Without a limiter the door uses `doorMaxAngleDeg` or 110°. `enforce: true` raises at compilation on conflict. Otherwise planning exposes the negative verdict for diagnosis. Preparation refuses colliding drafts in either case. Prepared designs include `kinematics-report.json` and `manifest.kinematicsOk`.

## Parametric drawers, composite `MOVENTO` runners and strict blind-bore joinery (Stage 3 — E2 live accepted)

- Each entry in `cabinet.drawers` or `cabinet.sections[].drawers` requires a unique `id` within the cabinet, `runner` (`"blum-movento-760h"` or `"blum-tandem-560h"`), `nominalLengthMm`, `boxBottomYmm`, `boxHeightMm`, `sideThicknessMm`, `frontBackThicknessMm`, `bottomThicknessMm` and `bottomRecessMm`. `boxFrontZmm` and `minDepthReserveMm` are optional. An optional `front` specifies `mode` (`"overlay"` or `"inset"`), `bottomYmm`, `thicknessMm` and `heightMm` with optional `gapMm` and `perimeterGapMm`. The planner generates two `drawer-side` panels, one each of `drawer-front`, `drawer-back` and `drawer-bottom`, plus a `drawer-facade` when `front` is supplied, using exact BLUM `SKW = innerWidth - 42 mm` and `SKL = NL - 10 mm` clearances, with `drawer-front` and `drawer-back` resting atop `drawer-bottom` so the full `bottomRecessMm` underside recess remains open for rails and `T51.7601` locks.
- `planCabinet` derives finished and core rows, edge lengths and strip widths from each physical part. Drawer boxes are unbanded. Facades have four edge strips when banding is enabled. Countertop strips use the actual top thickness. Quantities describe physical panels. These are draft sizes and still require factory allowances and review.
- Both stock dimensions must remain positive after all `clipPanel` deductions. A closed bore must fit its entire transverse section inside the remaining substrate. Entry is still measured from the finished plane. The declared open-edge pocket has its own checks.
- Measured transfers carry the planner's role after independent placement comparison. Recipes associate drawer parts with `drawerId`, section parts with `sectionId` where applicable, and hinged leaves with `hingeSide`. ID prefixes have no ownership meaning. Exact drawer slots prevent an ID such as `d` from claiming `d-two`. A drawer sharing the name of a physical panel uses the dedicated `drawer/<id>` motion name. Duplicate physical panel identities are rejected.
- Overlay drawer fronts close the measured front depth envelope identically to overlay doors (`measuredFrontOffsetUm`) and receive 4-edge banding and `doorVeneer`. The 2 mm overlay reveal is a project limit. For inset fronts, `compliance.insetDrawerGaps` lists the actual side gaps and, for an identifiable opening, the lower and upper gaps. The default limit is 1.5 mm per side. Review open bays under `unverified` as described in the [workshop checks](workshop-standards.md). All cabinet drawers are automatically exported into `analyzeOpeningKinematics` for door-vs-drawer clash detection.
- Composite `box`-mode catalog fittings (`kind: "runner"`, `assembly: "composite"`, `datumMode: "box"`, `panelIds` of 2..7 panels, positive `boxSize`, optional `rotate180Y: true` to orient native `-Z`-depth catalog runners into the `+Z`-inward transfer frame) support `{ pattern, count }` article assertions (e.g. `760H3500S` × 1 and `T51.7601` × 2), up to 128 unique-UID subtree members including up to 4 nested native `ObjectIsLimits` elastic bounding frames, explicit `mounted.Orient` / `mounted.Position` placement after `MountFurniture(info, { boxSize, position, furnOwner })`, and strict blind-bore residual verification (`drillMode === 2` rejects `t >= panelThickness - 0.001 mm` breakthrough) across `ArrangeObjects` and both native reloads. Live acceptance `E2` passed at `1efb190` with a real local `.fr3d` BLUM `MOVENTO L=350 TIP-ON BLUMOTION 40 кг` runner (`toleranceMm: 0`, `physicalMeshVerified: true`).

## Panel-relative hardware bindings

Place `hardwareBindings` on the measured project. Use the same input for planning, editing and preparation. The example uses dummy pins for offline tests only. A real mount requires a locally matched catalog entry and its verified SHA-256. Keep those data private.

```json
{
  "source": "synthetic",
  "width": 900, "height": 800, "depth": 450,
  "runs": [{"id":"one","width":900,"levels":[{"id":"body","height":800,
    "cabinet":{"panelThicknessMm":16,"depthMm":432,"shelfCount":1,
      "doors":{"mode":"overlay-double","thicknessMm":16}}}]}],
  "hardwareBindings": [
    {"id":"left","article":"71B3550","panelId":"one/body/door-left","catalogId":"hinge",
     "sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},
    {"id":"right","article":"71B3550","panelId":"one/body/door-right","catalogId":"hinge",
     "sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},
    {"id":"support","article":"FLIPPER","panelId":"one/body/shelf-1","catalogId":"flipper",
     "sha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}
  ]
}
```

With `{"op":"resize","moduleId":"one/body","width":920}`, the right plate moves from X 884 to 904, the cup from 877.5 to 897.5 and the pilots from 868 to 888. Two right supports move with the wall. The left group stays put. Resizing height moves the upper hinges and automatically spaced shelves. Explicit lower clear heights retain their datums. All points use finished world bounds in either orientation.

| Pinned profile | Supported draft geometry | Resolution |
| --- | --- | --- |
| 71B3550 + 173L6100 | Door height 396–856 mm, thickness 16 or 18 mm | Sprung, two sites |
| 70T3550 + 173L6100 | Door height 857–2100 mm, thickness 22 mm, explicit local calibration | Unsprung, three sites through 1500 mm and four above |
| FLIPPER 2574 20 + 2574 36 | Flat 16 or 18 mm shelf with zero side gap, 16 or 18 mm adjacent sides or shared partitions | Four supports with front and rear insets of 37 mm by default. Override with `frontInsetMm` and `rearInsetMm` |

71B retains its 16 mm outer side, 14 mm overlay and 2 mm standoff. 70T accepts 16 or 18 mm outer sides and 14–16 mm actual overlay. Both profiles limit leaf width to 600 mm. `endOffsetMm` defaults to 98 mm from each end, minimum 60 mm. Divide the span between end axes evenly, keep at least 80 mm between adjacent axes even after manual edits and both plate pilots inside the carrier. Use `-middle` for one intermediate hinge or `-middle-1` and `-middle-2` in ascending order for two. The height bands govern draft placement. Check the actual finished mass separately against the [load chart](workshop-standards.md). A section leaf hung on a partition fails with a half-overlay diagnostic. See the [native experiments](archive/native-results.md) and [Blum 70T3550.TLMB identification](https://shop-ua.blum.com/catalog/clip-zavisy/70t3550-tlmbv50ni). The early catalog summary lacks the complete 70T cup and pilot coordinates. Use the calibrated file for the selected mount.

### Shelf support evidence

The [zero-gap diagnostic](archive/native-results.md#zero-seat-and-support-calibration) on `75b5301` and [C3](archive/native-results.md#outward-motion-and-carrier-referenced-pockets) on `a62efeb` supplied the local holes, carrier poses, transformed holes, calculated operations and meshes for these checks. Only the tested variants have these dimensions.

| Variant | Side bore from shelf underside | Physical evidence |
| --- | --- | --- |
| 2574 20 + 2574 36 | +7 mm, Ø5 × 9 | Existing zero-gap binding. Keep this article distinct. |
| 2574 20 + smooth 2574 50 | +7 mm, Ø5 × 13, definition mode 0 and calculated mode 2 | The whole `faceFace` assembly stays on the carrier. The underside pocket runs along +Y, Ø15 × 12. Check both member ranges, the housing envelope, pin rings and Ø9 × 1 collar. |
| Nickel D5 with collar | −2.5 mm, Ø5 × 9, mode 2 | Measure the Ø5 × 8 shaft, Ø7 × 1 collar and Ø5 × 8 bearing. Projection 9 mm, bearing radius 2.5 mm. The pinned shelf gap is 1.25 mm per side. A 0.5 mm gap collides. |

For the smooth stud use `carrierInner ± 6.5 mm` along the local width axis, toward the opening. The centre is `6.5 − sideGapMm` from the finished shelf end. Only the edge facing the carrier may open, by exactly `1 + sideGapMm`. At 1 mm clearance that gives 5.5 mm setback and 2 mm opening. Check the actual gap separately on each side. A larger gap is outside the calibrated range. A smaller gap blocks dispatch to keep the full collar clear. Zero gap also gives a positive mesh intersection. Diagnostic reconstruction remains available. Full readback rejects hits recorded in `shelfPocket`. These checks leave C publication, both reloads and closed XML pending.

Optional pinned `reserveLevels: [-30,30]` or `[-32,32]` requires room for the full shelf at each level. The eight axes in `FLIPPER_RESERVE_NOT_DRILLED` inherit the installed article's actual depth. They add no purchases, native drill definitions or XML expectations. Check intersections before moving the shelf. Keep these distinct from calculated `workshopHardware` levels. Apply the [residual wall and point checks](workshop-standards.md) to installed machining.

For a 70T binding, specify `calibration` with `cupOffsetMm` and `pilotOffsetMm` measured inward from the inner wall face, `pilotPitchMm` and `platePitchMm` in the pinned profile. Alternatively pass `calibrateFromFittingId` to `addHardwareBinding` and remove the old manual sites in the same edit batch. The editor extracts offsets from the original recipe, checks all five bores, mounting pair and catalog pin, then stores the relative calibration. Only use independently verified previous mounts. A recipe alone cannot authenticate a catalog file or demonstrate native acceptance.

For MD = 0 the cup centre from the finished door edge is FA + `cupOffsetMm`. Subtract 17.5 mm to get TB. With FA = 11 + TB − MD, overlays of 14, 15 and 16 mm correspond to TB 3, 4 and 5 mm. All three require a 6.5 mm inner-face cup offset and 16 mm pilot offset. Keep the actual calibration of the pinned fragment. A different old offset can still be diagnosed on the legacy 16/14/2 configuration. Changing the recipe cannot move a hole inside a catalog fragment.

Use `removeHardwareBinding` by group ID and `addHardwareBinding` with a `binding` object to replace a group. To move one site, list the full generated ID in `manualSites` and supply the matching manual `fittings` entry in the original −Z transfer frame. Hinge end suffixes are `-bottom` and `-top`. Support suffixes combine hand and edge, such as `-right-front`. A named override preserves the pin and drilling pattern, allowing a translation along the mounting line. Absolute overrides stay fixed and can invalidate a subsequent edit. Remove the binding and use explicit fittings for other patterns. The worker checks the declared template and independent native readback before publishing.

### 173L6100 plate datum

Measure both screw axes inward from the finished front edge of the side panel. The calculated layout uses the [Blum 37/32 pattern](https://publications.blum.com/2024/catalogue/en/153/) at 37 mm setback and ±16 mm from hinge height. The local composite fragments place their pilots 37 mm behind the door rear. At the observed 2 mm air gap this gives **35 mm from the side front**. The [71B3550 mount](archive/cabinet-native-transfer.md#stage-6a-observed-evidence-5700b6f) had rear Z −2 and pilots at +35. The [70T3550 mount](archive/native-results.md#full-hardware-stage-73-bathroom-cabinet--closed-xml-16e67ba) had rear Z 198 and pilots at 161.

Set `gapMm: 3` on the doors and on **each** 70T and 956A1002 binding alongside `calibration`. Binding omission means 2 mm. Both check the signed distance from the finished carrier front to the door rear. For front sign `s` (+1 for +Z, −1 for −Z), `pilotZ = sideFrontZ − s × (37 − gapMm)`. The [live 3 mm cabinet](archive/native-results.md#tall-two-door-cabinet) on `ba1e51a` confirmed **34 mm from the side front**. The calculated system row stays at 37 mm. The engineer still needs to resolve the offset. Keep `HINGE_PLATE_SETBACK_OFFSET` (−2 or −3 mm) separate from the overlay deviation. Compare both pilots on readback. Never copy calculated pilots into a pinned override.

### Additional calibrated bindings

Every group requires `id`, `panelId`, `catalogId`, `sha256` and the exact `article`. Use the identity of the finished panel in the correct assembly. Two groups of the same kind cannot own the same panel. A hinge and a magnetic kit may share a door only when their mechanisms are compatible. A single file digest cannot denote different articles through catalog aliases. The synthetic [magnetic and connector](../fixtures/measured-magnetic.mjs) and [runner](../fixtures/measured-runner-binding.mjs) inputs illustrate field shapes. Never take their dummy pins or unverified offsets as shop settings.

**Magnetic TIP-ON.** Bind `956A1002` to the door and set `bodyPanelId` to the 16 mm bottom, or to the 16 mm closing side opposite the hinge if the door actually covers that location. The composite includes `955.1008`. A 2 mm gap clips the Ø10 × 76 mm definition to a blind 74 mm bore normal to the front. The [Stage 7.3 evidence](archive/native-results.md) covers the bottom. Side placement needs separate local calibration and native acceptance. A sprung or unidentified hinge on a magnetic door fails even when a declaration contradicts the pinned article.

At 3 mm legacy air the binding uses `definitionStandoffMm: 3`. The [live cabinet](archive/native-results.md#tall-two-door-cabinet) confirmed Ø10 × 73 in the bottom and zero lateral overhang. Its historical 0.25 mm bottom margin does not resolve a 1 mm mesh intrusion. The 2 mm legacy geometry fails the adhesive strike's 2.6 mm minimum. Without an observed plate centre and bounds, engineering returns `STRIKE_PLATE_DATUM_UNVERIFIED` with null margins. Never substitute the kit origin. See the [synthetic paired-door replay](../tests/tall-magnetic-draft.test.mjs).

The following `calibration` fields are mandatory in millimetres. The bottom uses the free door edge as its reference along X. The side uses the upper door edge along Y.

| Field | Measurement |
| --- | --- |
| `doorInsetMm` | Distance from that edge toward the door interior to the mounting line |
| `boreFromInnerMm` | Bore centre from the carrier's inner face into its thickness. The bottom requires 9 mm. A side requires the actual measured offset with room for the bore radius |
| `mountFromInnerMm` | Catalog mounting datum measured into the same carrier |
| `mountFromDoorRearMm` | Distance from the rear of the door toward the carrier, 0–2 mm even for a 3 mm gap |

**Carcass connectors.** Bind article `2 16230 10 BL` to `bottom` or `TARGETJ10/P16/M6` to `top`. Specify both `frontInsetMm` and `rearInsetMm` from opposite ends of the common seam. Each group calls the [joinery compiler](../scripts/measured-joinery.mjs) for the left and right sides, with four stable hand/edge suffixes. The two faces must mate, all members must be 16 mm and the front site must stay ahead of the rear site. PAD drills Ø5 × 11.5 into the side and Ø8 × 30 into the mating end. TARGET J10 drills Ø8 × 13 into the side, Ø10 × 40 into the end and Ø10 × 8 into the inner face 20 mm from the joint. Both use the archived rigid drilling-only profiles. Full blind depth, spacing and groove checks still apply.

**MOVENTO.** Target the declared drawer bottom. Each box requires one `760H3500S` or `760H4000S` and two `T51.7601` locks. The five 16 mm box parts and both 16 mm carriers must agree with the drawer and section identities. The opening may be bounded by a partition. Inside width is clear width minus 42 mm and length is nominal minus 10 mm. The runner uses the opening width and rotates 180° about Y in the −Z frame. The independent facade checks cover owner, thickness, frame and both corners. The facade stays outside the mating inventory for mesh checks.

| Article | Admitted depth and front configuration | Drilling |
| --- | --- | --- |
| `760H3500S` | E2, 380 mm body with an 18 mm overlay, 2 mm gap, 2 mm perimeter, 12 mm bottom recess | Four blind Ø2 × 10 side bores. Supply actual local offsets. The eight-hole synthetic fixture cannot establish them |
| `760H4000S` | Package 1, 480 mm body with a 16 mm inset front and 1.5 mm perimeter, or an explicitly calibrated 19 mm overlay and gap closing to 500 mm installed | Four blind Ø2 × 10 side bores, 39 mm up and 37 / 293 mm inward from the mounting origin |

Provide all ten `calibration` measurements for this exact file. `bodyDepthMm`, `drawerHeightMm` and `bottomRecessMm` pin the body and drawer. `boxHeightMm` and `boxDepthMm` describe the native mounting box. `offsetYmm` is upward from the drawer side bottom and `offsetInwardMm` inward from its front. `boreYmm`, `frontBoreMm` and `rearBoreMm` locate drilling from the mounting origin. Width changes move the corresponding carrier and bores. Height changes move sites only with their datums. A different body depth requires an independently calibrated replacement in the same edit. The usable depth accounts for the back, groove and reserve. The [archive](archive/native-results.md) does not establish interchangeability at intermediate depths.

**Migration and overrides.** For 956A1002 or MOVENTO, remove the old explicit fitting and use `addHardwareBinding` with `calibrateFromFittingId` in one edit. Leave `binding.calibration` absent. The original mount must reproduce the pinned profile, mounting geometry and drilling. The new kit or runner uses the group ID directly. A named manual TIP-ON may translate along the mounting line and a named connector along the seam. Preserve the pin, orientation and drilling. To place a runner manually, remove the group and supply the complete explicit fitting. An extra carrier-only pair cannot prove ownership of another drawer. Manual placements remain fixed and may invalidate resizing.

These checks establish offline consistency. Neither supplied offsets nor a previous recipe demonstrate the contents of a licensed catalog file. Keep independent native readback, save and reload, publication, final reload, closed XML and engineering review.

## Scope of the measured XML and catalog checks

Match the main material thickness to the uncoated core independently of total panel thickness. Require a rectangular blank for the supported rectangular plans. An identified group representative keeps its own display name (or source name when unnamed). Other congruent parts can share its row without acquiring that name. Human-readable board captions on paper do not replace source identifiers in the workshop file or XML.

Count a fitting only when the main material and the object agree on the article, name and own quantity. Apply the parent multiplier once. Require pieces (`шт`). An empty `ЕдИзм` may use `ЕдИзмСМодели`. A conflicting declaration or placeholder fails. Check the complete variant and its multiplicity against readback when supplied. A pinned donor has two independently required codes. Never turn a failed material check into an anonymous allowance.

For the tested `D5-collar` binding the verifier replays all four pinned sites and the independent receipt before crediting a single leaf. Both object and main material must identify `Полкодержатель D5 никель` with code `16`. The material record, piece unit, own counts and parent multiplier must agree. One representative `bazis-mcp.measured.identity` consumes the entire group once. An assembly parent must identify the same module. Numeric code alone has no alias. A mixed anonymous allowance is restricted to the corresponding readback identity and name. The standalone check relies on the supplied recipe for its catalog pin. Verify package provenance separately. See [C4 evidence](archive/native-results.md#c4-shelf-supports).

The length index and detailed stock checks include both endpoints of the ±1 µm interval. Preserve finer parsed values when comparing them. Ordinary legacy grooves allow ±50 µm per dimension. Through cuts and C1 signed operations retain ±1 µm checks on reported geometry. The machining totals count mitres and multiply grouped groove quantities by panel multiplicity. A signed C1 operation still requires its own row with quantity one.

Supplied numbering receipts must cover each project panel identity once. XML and drawings both check this constraint. A pinned core or edge article requires a matching code. Free-form mitres require matching sign, name and multiplicity. Their positive length and two zero profile dimensions provide declaration evidence only. XML does not certify the mitre geometry. Drawing stock rows retain article codes and band widths. The edge codes and drilling coordinates on rotated detail sheets follow the drawn axes.

The measured reader accepts one product and only `Объект`, `Блок` and `Сборка` rows inside each `СписокЭлементов`. The row tag and `ТипОбъекта` are distinct. An omitted product count is reported as `null`. Each row requires a positive integer count and retains its zero-based path, own count and ancestor multiplier. Duplicate fields, misplaced rows and document type declarations fail. An absent through-bore depth is allowed. Blank or malformed depths and missing zero coordinates fail. Ordered `Пласть` layers in `ОблицовкаПласти1/2` are compared per panel and side, including their material, declared article, gauge and specified texture.

For rectangular stock the measured XML comparison uses the following local sides.

| XML group | Local side | Coordinate |
| --- | --- | --- |
| `СписокКромок1` | `left` | X = 0 |
| `СписокКромок2` | `right` | X = finished length |
| `СписокКромок3` | `top` | Y = finished width |
| `СписокКромок4` | `bottom` | Y = 0 |

For `front`, subtract the block and panel origins from `frontPlaneZ` along the front axis (world Z, or X on a quarter turn). The signed component of `localX` or `localY` projects this offset onto the stock. It must identify exactly one endpoint. A facing label alone cannot select a slot. Each strip must match the slot, material, article, dimensions and clipping in the same panel assignment. A displaced strip emits `BAND_SLOT_MISMATCH` with the panel identity, XML path, edge and expected and actual slots.

With numbered strips, `edgeSideStatus` is `verified` for a complete panel match and `mismatch` otherwise. A missing slot in a numbered inventory fails. Legacy synthetic inventories without any slot fields retain all other comparisons and report `unmapped`. No bands on either side gives `not-applicable`. These results cover the XML comparison only.

`hardwareInventory` distinguishes expected, auxiliary and unexpected quantities. Unknown or excess articles block the comparison. A rigid item without a pinned article consumes one explicit quantity allowance and leaves `hardwareIdentityStatus: "quantity-only"`. Structural containers, drilling markers and the scoped MOVENTO zero-width companion remain visible. Strict zero-width mode still blocks that companion.

A coded wrapper of type `Блок`, `Сборка` or `Фрагмент` requires children, a blank position, no `ОсновнойМатериал` tag (even an empty tag disqualifies it) and a code distinct from the expected members. It becomes an auxiliary `container` only after a descendant in its own subtree consumes a positive quantity from `requiredMemberPatterns`. A sibling, service row, excess or quantity-only match cannot qualify it. The wrapper contributes no article quantity. Every child is checked independently and foreign rows still cause `UNEXPECTED_HARDWARE`.

An unambiguous draft catalog lookup may succeed by name. Only `matchLevel: "exact"` verifies material names, explicit gauges and articles across every core, face and edge. `name-only` and `partial` return provisional reasons, `failed` blocks the check. Keep the check tied to its evidence. The [six closed exports](archive/native-results.md#closed-xml-diagnostic-on-d1b0c3e-offline-fix-e754d19-and-strict-verification-193ab1a) from `d1b0c3e` passed standalone strict verification on `193ab1a` after parser calibration. The [single cabinet](archive/native-results.md#tall-two-door-cabinet) on `ba1e51a` passed strict batch review on that same revision. Neither result revalidates all historical exports or establishes exact material matches for a new project.

## Production XML verification (`Verify-MeasuredXml.mjs`, Stage 4 — D1.xml, E2.xml & F1.xml verified)

Run `node scripts/Verify-MeasuredXml.mjs --recipe RECIPE.json --xml EXPORT.xml [--receipt RECEIPT.json] [--strict-zero-width]` to cross-check a genuine BAZIS specification XML export against a compiled measured-draft recipe (and optional live receipt `ArtPos`).

The dependency-free verifier `scripts/measured-xml-verify.mjs` enforces an exact 1-to-1 panel bijection (expanding grouped `Количество > 1` rows), verifies finished and clipped unbanded cut dimensions, thicknesses, base materials, edge bands (`СписокКромок1..4`), veneers, exact local bore coordinates/directions/diameters/depths/types (`Глухое`/`Сквозное`), hardware article totals, unpinned rigid quantities and foreign rows, and fails closed on `auditSpecificationXml` double-counting (`POSSIBLE_DOUBLE_COUNTING`) while surfacing zero-width catalog profiles (`zeroWidthProfiles`) transparently.

When `recipe.numbering.comparePanelNames === false` (`--group-by-geometry`), identical cut panels match by complete geometry/finish/bore profile without requiring identical representative names while preserving every geometric and machining check.

The earlier verifier was checked against genuine BAZIS 2026.12.3 exports `D1.xml` (`8/8` panels, `13/13` bands, `24/24` bores), `E2.xml` (`11/11` panels, `8/8` bands, `4/4` bores, `1` vendor sync shaft flagged) and `F1.xml` (`26/26` panels, `26/26` bands, `36/36` bores, `2` vendor sync shafts flagged, `0` issues). All four approval flags remain `false`.

### Private XML reports

For a prepared batch with one witnessed closed XML per reopened B3D, use the matching checkout and run

```powershell
node scripts/Review-MeasuredBatch.mjs "<package-1>" "<package-2>" --require-xml --strict-zero-width
```

The CLI verifies the candidate and published bytes, receipt, independent evidence and applicable resident record. After comparison and stable package checks it retains the full comparator report, including negative verdicts, hardware inventory, numbered edge slots and zero-width findings. No second `Verify-MeasuredXml.mjs` invocation is needed.

Each distinct package parent gets a new sibling `xml-review-<UUID>` directory. Resolve `xmlReport.directory` beside the one-based input `xmlReport.besidePackage` and open `xmlReport.file`, for example `xml-02.json` for input two. For one common destination, pass `--xml-reports "<new-absolute-directory>"`. This implies required XML and returns `xmlReport.explicit: true`. Choose an existing private local parent supporting hard links outside Git and package trees. Links, junctions, existing destinations and overwrites are rejected. Staged and published bytes, file link count and directory identity are checked. Packages remain read-only.

Exit 1 blocks success. A published mismatch is evidence of failure. Missing, ambiguous, unsupported or unparseable XML, failed readback and unstable inputs yield no report. A publication error gives `stage: "xml-report"`. Treat partial files and unconfirmed outputs as incomplete. Do not retry the native job. The strict flag alone preserves the earlier read-only CLI behaviour. The programmatic API writes only with `xmlReports: true` or an explicit destination. Use the standalone verifier for separately supplied data.

## Signed native rotation

Set the salon type first. Capture the resulting defaults for diagnosis, then write both axis endpoints, signed angle, zero shift and duration. The [API 9 contract](capability-audit.md#native-animation) defines a directed axis. It does not infer the cabinet front. The [A and B observations](archive/native-results.md#zero-seat-and-support-calibration) distinguish local Z from world Z.

| Primary front | Left about +Y | Right about +Y | Lift about +X |
| --- | --- | --- | --- |
| +Z | negative | positive | negative |
| −Z | positive | negative | positive |

For a side hinge use the hinged vertical edge, from bottom to top. The rear edge works through 90°. Beyond 90° use the outer edge for the entire stroke so the thickness cannot swing behind the closed rear plane. With that pivot the outward coordinate of a vertex is `u sin θ + v cos θ`, where u is its distance across the leaf and v lies between −thickness and zero. For 0–180° the result is never below −thickness.

For an animated simple pivot, `kinematics.sidePivots` records the animation and installed edges and world XZ coordinates. Only the signed installation shift may separate them. The projected swing uses the installed edge. Applying a limiter through 90° can change the pivot, so verify that shorter path too. Explicit four-bar or catalog trajectories keep their own physical reference. Display rotation alone cannot certify travel or adjacent clearance.

Both endpoints are relative to the assembly origin. A return rotates them once about Y. At inspection the runtime checks the native transform with `ToGlobal`. Admission and readback independently test `dot(cross(unit(end − start), freeEdge − axisMidpoint), rotatedFront) × sign(angle) > 0`. Readback uses observed panel bounds. Reversing both the axis and the angle also fails the separate signed endpoint check. The lift keeps its upper outer hinge. Confirm actual playback before closing for XML.

## Native BAZIS interactive opening animation, `+Z` face-forward orientation, geometry grouping & 8-hour TTL (Stage 6)

- **Native BAZIS `+Z` face-forward orientation (`--front-plus-z`, default in `Prepare-MeasuredDraft.mjs`; `--front-minus-z` for legacy transfer orientation):** transforms the compiled recipe into BAZIS-Mebelshchik's native world frame (`+X` right, `+Y` up, `+Z` front toward viewer, rear at `Z = 0`, front at `Z = depth`), keeping `left` modules on the left and `right` modules on the right, placing doors/fronts facing the default BAZIS 3D isometric camera, setting explicit hinge axes for **outward travel toward `+Z`**, sliding drawers along **`[0, 0, +nominalLengthMm]`**, and mounting native BLUM `MOVENTO` `.fr3d` runners unrotated (`rotate180Y: false`) while preserving exact micrometre bounds, front-edge banding (`maxZ`) and kinematics enforcement.
- **`--animate` / `kinematics.nativeAnimation: true`:** wraps each cabinet drawer (`Ящик <id>`, `objectData.salonType.box`, slide vector `[0, 0, ±nominalLengthMm]`) and each hinged door (`Дверь левая` / `Дверь правая`, `doorLeft` / `doorRight`, `DoorAngle` synced directly from `kinematics.doorLimiters` or `doorMaxAngleDeg`) in a 1-level-nested `TAnimBlock3D` (`TFurnBlock`) inside its assembly with `Position = [0, 0, 0]` so all panel world bounds, `MountFurniture` fits and `NewHoleDrilling` bore associations stay identical. Records BAZIS's auto-assigned `animationDefaults` in `receipt.json` before applying angle/slide overrides, checks `HasAnimation()` before reading `Animation` (preventing API 9 lazy-creation side effects during readback), and verifies all animated blocks across `ArrangeObjects` and both native reloads. Live `F2` (`3c0626a`, legacy `-Z` front) proved `TAnimBlock3D` persistence, `350 mm` drawer slide, and grouped numbering (`comparePanelNames: false`), and confirmed BAZIS's native `SalonType` assumes `+Z`-front (and that exporting XML while doors are open in Animation mode drops door hinge bores — always close animated doors before production XML export). Live `F2b` confirmed `+Z` face-forward animation and closed XML at `4c5f2a0`. Strict zero-width mode still reports two profiles. Fittings remain stationary during playback.
- **`--group-by-geometry` (`recipe.numbering = { comparePanelNames: false }`):** configures `ArrangeObjects` with `opts.comparePanelNames = false` while keeping finish, cut, `frontFace`, hole, thickness and material comparisons strictly enabled, allowing identical parts to share a position. Record any actual export warnings separately.
- **`--expires-minutes <1..480>` (standalone only above 60):** extends the locally prepared draft grant TTL ceiling from 60 minutes to 8 hours (default stays 60 minutes).

## Stage 7 reference review

Use the [current diagnostic review](order-review.md) for a short panel and joint inventory, including when some observations are unavailable. For measured packages see [three-way comparison](order-review.md#read-the-changes) and [release freshness](order-revision.md). The earlier explicit UID-pair comparison below remains available.

The private report also checks measured hole groups for 8×30 dowels, KON 7×50, Rastex 9059487, FLIPPER 2574 20, hinge 71B3550 and the magnetic 956A1002 group. Positions and axes are compared in the world frame. An unclassified carrier remains unverified. These patterns describe observed variants only. A shorter bore may reflect clipping or finishing. Investigate the complete joint before changing native machining.

In the per-panel material map an optional `layers` array specifies core-outward order on each face. Each layer has `side` (0 or 1), `thicknessMm`, `material` and `textureOrientation` (0, 1 or 2). The map must declare the residual core thickness. The sum must close on the finished panel dimension. Do not combine with global veneers, rear finishing or bevels on that panel. The [panel lab](archive/native-results.md#synthetic-panel-lab-accepted--2026-12-25) and Stage 7.3 desk verified specific 33 mm stacks. Other layer sequences need native evidence. XML thickness lists alone cannot validate layer sequence or manufacturing method.

Use `back.perimeterInsetMm` for uniform overlay reveals strictly smaller than the carcass thickness. Keep door `gapMm` (depth clearance) separate from perimeter and centre gaps. Optional `--panel-materials JSON` replaces the single material override with a complete map keyed by panel identity. Each value has `coreMm` and `material` (exact native name). This does not verify database availability or create enamel edge operations.

Run `node scripts/Review-OrderReference.mjs [--bindings JSON] COPY.b3d REPORT.json NEW.json [OTHER.b3d OTHER_REPORT.json PAIRS.json]` on private files. Each report must match its model digest. An issue or difference exits 1 after writing evidence. A failed input check aborts. The optional pairs array maps every expected panel UID to its actual UID using objects with `expected` and `actual` fields. Both models must share world coordinates. The comparison covers bounds and calculated bore identity by carrier name, entry, direction, diameter, depth and mode within 0.001 mm for lengths. It cannot certify attachment, shape, finish or machining. Carrier definitions are screened for missing or ambiguous coaxial readback. Inspect exceptions including clipped, multi-body and intentionally unused definitions before changing anything.

Bindings are explicit UID selections for the first report only. Use axis-aligned +Z geometry. Each array entry has a type and the following fields.

- `magnetic-tip-on` uses ejector, hinge, front and body. Review [spring selection](https://d2.blum.com/services/BEC003/cme83198_ep_dok_bau_%24sen_%24aof_%24v3.pdf#page=48) and [TIP-ON planning](https://d2.blum.com/services/BEC003/iak0148-id20148_at_dok_bau_%24sen-sg_%24aof_%24v7.pdf). A reported gap is geometric only.
- `movento-400` uses runner, leftWall, leftSide, rightSide and rightWall for 760H4000B. [BLUM 760H planning](https://d2.blum.com/services/BEC003/me13029704_td_dok_bau_%24sen_%24aof_%24v1.pdf#page=5) gives side length NL − 10, maximum finished side 16 and inner width LW − 42 (+0/−1.5 mm).

Existing API 9 reports with only a bent flag need a new read of [TFurnPanel.BentContour and BentDirection](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html). Inspect the generated read-only script on saved copies only. Never infer the bending radius from a bounding box. Keep layered MDF, veneer and zero-thickness finishing markers in the private evidence. Native bending, gluing and fabrication allowances require separate confirmation.

## Synthetic panel lab

The [four-panel diagnostic](archive/native-results.md#synthetic-panel-lab-accepted--2026-12-25) passed at `1308d6d` on a pinned fixture. Do not repeat it solely to change the seed. For a new acceptance case the empty-seed preparation syntax is `node scripts/Prepare-MeasuredDraft.mjs --panel-lab --empty-seed "$env:BAZIS_EMPTY_SEED" --expires-minutes 480`. The private empty copy, exclusive attempt marker, candidate save, independent reloads and anchor restoration apply. This diagnostic groups a 300 mm developed bend at R600, a corner fillet R60, a 33 mm double-core stack with two 0.5 mm faces and a 1 mm leather surrogate. All material names are synthetic. Curve checks cover directed segments, mesh inventory, rim and envelope samples. They do not prove full surface equivalence or production readiness.

## Carcass joinery compiler and connector verification (Stage 7.4)

- Pure zero-dependency `scripts/measured-joinery.mjs` (`validateJoinerySpec`, `compileCarcassJoinery`) compiles explicit top-level `joinery` arrays (in measured-design JSON or via `--joinery <JSON>` on `Prepare-MeasuredDraft.mjs`) into pinned `fittings[]` across mating receiver↔edge carcass seams (`side-left`/`side-right` × `bottom`/`top`/`shelf-*`) in both `+Z` and `-Z` front orientations, without inventing offsets, clearances or catalog pins.
- Supports all live-probed API 9 carcass connector representations:
  - **Rigid drilling-only connectors & dowels** (`meshPolicy: "drilling-only"`, `vertices.length === 0`, `frame === "none"`, `physicalMeshVerified: false`, e.g. Italiana Ferramenta `PAD` `2 16230 10 BL`, `TARGET J10` `TARGETJ10/P16/M6`, `KON 7×50`, `Шкант 8×30`); composite assemblies still forbid `drilling-only`.
  - **Through-bore thickness enforcement:** `(calculatedDrillMode ?? drillMode) === 1` requires `t` equal to the exact panel thickness along the bore axis (mirror of blind-bore `t < thickness - 0.001 mm`). In `Verify-MeasuredXml.mjs`, `Сквозное` bores accept BAZIS's optional omitted `<Глубина>` while rejecting wrong explicit through depths and always requiring finite depths on `Глухое` bores.
  - **Perpendicular same-connector bore intersections:** permits orthogonal cam-housing and bolt bores belonging to the same `connector` fitting (e.g. `TARGET J10` `Ø10×40` + `Ø10×8`, `Rastex 15/15 D` `Ø8×34` + `Ø15×13`) while strictly rejecting parallel same-connector overlaps and all cross-fitting overlaps.
  - **Multi-axis rigid physical connectors** (e.g. corner bracket `3147`) and **rigid `requiredMemberPatterns`** (verified both in native BAZIS readback on `item.name` and in `measured-xml-verify.mjs` against exported XML hardware quantities, supporting `/` in article codes such as `TARGETJ10/P16/M6`).
- API 9 boundary observed live on BAZIS 2026.12.3: `fastenerOperations.CreateFurnitureInfo(filename)` loads `.f3d`/`.fr3d` catalog files from disk and rejects bare parametric `Fasteners.config` entry names (`FindDatumMode() === 0`); parametric fasteners must be provided as pinned local `.f3d`/`.fr3d` files (or separate calibrated donor flows) before mounting. The [joined carcass](archive/native-results.md#joined-carcass-stage-74-bathroom-cabinet--strict-closed-xml-3be2367) passed both reloads and strict closed XML with PAD and TARGET J10 on `3be2367`. The [single order](archive/native-results.md#tall-two-door-cabinet) on `ba1e51a` used TARGET J10 at both top and bottom. Other connector patterns require their own evidence. All four approval flags remain `false`.

## Batch review

Run `node scripts/Review-MeasuredBatch.mjs DIR [DIR ...]` before and after an authorized run. The reviewer takes 1–32 private package directories on the same checkout. It never starts BAZIS or reissues grants.

1. A prepared result means only that the local inputs matched. For standalone packages only, open the generated `Start-MeasuredDraft.b3d` and execute `Build-MeasuredDraft.js` once in the dedicated session. Keep other documents untouched.
2. A `--resident` grant requires Resident Host. Keep the script copy solely for verification. A cancelled or failed claim consumes the resident package even if the draft attempt has not begun.
3. A reopened result requires direct readback, both digests, numbering and restoration. For [strict review](#private-xml-reports), supply one witnessed closed XML per eligible directory and use `--require-xml --strict-zero-width`. Panel lab and curved panels are excluded from production XML verification.

Stop on missing evidence, failure or an uncertain attempt. Retain all markers and inspect the same job.

## General curved panels, workshop material catalog & hardware compatibility (Stage 7.1)

- **General `panelCurves` in measured recipes:** following live acceptance of `--panel-lab` (`1308d6d`, 2026-12-25), optional top-level `panelCurves: [{ panelId, kind: "bend" | "round", radiusMm, ccw?, direction? }]` compiles curved/fillet panels into any measured draft (supporting both CW `ccw: false` and CCW `ccw: true` bends, arbitrary right-handed panel bases/assembly offsets, and `isRoundCommitTransition` commit-grid verification for uniform quarter-circle prisms). Curved panels exclude face veneers/layers, edge bands, mitre cuts and rear panels. The [Stage 7.3 desk](archive/native-results.md#stage-73-radius-desk-33-mm-stacks--r1330-curve--movento-l400-16e67ba) passed native reloads on `16e67ba`. Its XML retained developed dimensions and omitted R1330. Production XML verification still rejects curved panels.
- **Private workshop material catalog (`--material-catalog`):** run `node scripts/Export-WorkshopCatalog.mjs (--fdb FILE.fdb | --xml FILE.xml) --out PRIVATE_CATALOG.json` outside Git to extract a read-only material catalog (`sourceMode: "fdb-text-scan"` or `"xml-export"`, `sheetLimitsConfirmed: false`). Passing `--material-catalog PRIVATE_CATALOG.json` to `Prepare-MeasuredDraft.mjs` validates every panel core, face layer and edge band against the catalog (`UNRESOLVED_MATERIAL`, `MATERIAL_ARTICLE_MISMATCH`, `MATERIAL_THICKNESS_MISMATCH`, `MATERIAL_KIND_MISMATCH`, `ENAMEL_EDGE_MARKER_UNVERIFIED`). A failed check stops preparation before script generation. Check `materialCatalogVerified` separately, since provisional matches may still produce a draft.
- **Composite shelf supports, door ejectors & compatibility gate:** `measured-fittings.mjs` supports `assembly: "composite"` on `kind: "shelfSupport"` (two-panel mating bores at the calibrated pin height) and `kind: "ejector"` (`mechanism: "magnetic" | "buffer"`, `datumMode: "face" | "faceButt" | "faceFace" | "faceEdge"`), and up to `7` mating panels on `kind: "runner"` (`2` cabinet sides + all `5` drawer box panels). Individual bore entries support explicit opt-in `edgeOpen: true` (for keyhole/open-edge pockets like `FLIPPER 2574 20` `Ø15 × 12` centred `6.5 mm` from the [carrier face](#shelf-support-evidence) with entry and tip inside the panel and the rim crossing exactly one lateral edge), `calculatedDrillMode: 1 | 2` when native `drillMode === 0` (`auto`) resolves to through (`1`) or blind (`2`) in `NewHoleDrilling` and XML, and `definitionStandoffMm` on `ejector` bores when the catalog hole definition starts at the door rear face across the exact actuation air gap (`TIP-ON 956A1002 + 955.1008`: `76 mm` definition clipped across `2 mm` gap to `74 mm` calculated/XML bore). `requiredMemberPatterns` supports single internal spaces for manufacturer article codes (`2574 20`, `2574 36`).
- **Door compatibility.** `validateFittingLayout` and `compileMeasuredDraftRecipe` check each hinge on the same door as a magnetic ejector. Each must have evidence of an unsprung mechanism. The project recognizes the complete article tokens `71B3550` and `71T3550` (sprung), `70T3550`, `70T3550.TL` and `70T3550.TLMB` (unsprung), and `956A1002` (magnetic). Buffers conflict with unsprung hinges. Recognition alone does not authorize a mount. The [native calibration check](../scripts/measured-fittings.mjs) still blocks `71T3550` and `70T3550.TL`. A contradictory `mechanism` fails even if the other fitting is absent. Other hinge variants need an explicit `unsprung` declaration for a magnetic pair. The existing conservative `71B` family check still treats unlabelled variants as sprung. Check the actual article before declaring a custom mechanism. This offline check cannot establish attachment, load or half-overlay suitability.
  See [Blum hinge variants](https://d2.blum.com/services/BEC003/kla0034-ep-237_ep_dok_bau_%24ses_%24aof_%24v3.pdf#page=13), [Blum magnetic TIP-ON](https://publications.blum.com/2026/price-lists/bvn/vi/42/) and the [local catalog observation](archive/native-results.md#read-only-local-catalog-hardware-inspection-inspect-catalogjs).
- **Dimensional limits.** Door ejectors require at least `1.5 mm` of front actuation clearance. `MOVENTO 760H` drawers reject finished box sides over `16 mm`.
- **Read-only native catalog inspector (`Prepare-CatalogInspect.mjs`):** run `node scripts/Prepare-CatalogInspect.mjs --items PRIVATE_ITEMS.json --empty-seed "$env:BAZIS_EMPTY_SEED" [--expires-minutes 480]` to probe 1..16 pinned local `.f3d`/`.fr3d` catalog files against a right-handed `+Z` disposable in-memory panel rig (`side-left`, `side-right`, `bottom`, `shelf`, `top`, `door`, supporting `face`, `faceFace`, `faceButt`, `faceEdge` and `box` probes) started from a private `Start-CatalogInspect.b3d` copy in a fresh `catalog-<32hex>` directory (never commits or saves any `.b3d`, restores and verifies anchor unchanged, emits `catalog-inspect.json` with live `FindDatumMode()`, `rigBounds`, subtree member names, triangle counts, hole definitions and calculated bores).
- **Plinth, grooved rear panel, inter-module parallel joinery & shared-carcass partitions (`cabinet.plinth`, `cabinet.back.mode: "grooved"`, `cabinet.sections`, `joinery[].jointType: "parallel"`):**
  - `cabinet.plinth` adds an explicit recessed kickboard (`heightMm`, `frontInsetMm`, optional `thicknessMm`, `sideMode: "between-sides" | "under-sides"`), elevates `bottom`, `back`, `doors`, `drawers` and `clearHeights` closure above the plinth, and verifies elevation across `cabinet-plan.ts`, `measured-transfer.mjs` and `verifyCarcassOptions`.
  - `cabinet.back` with `mode: "grooved"` seats the rear panel (`3..16 mm`) inside 4-side rectangular grooves (`rearOffsetMm >= 4`, `grooveDepthMm >= 2`, remaining panel wall `>= 4 mm`, `clearanceMm < grooveDepthMm`), trims shelves, partitions and drawer depth to `usableDepth`, permits back overlap strictly inside declared groove boxes only, blocks any fitting bore intersecting a groove, emits native `AddCut(freeForm)` 4-segment grooves verified by `verifyGrooveMesh`, and parses/verifies `<СписокПазов><Паз>` in production XML (`Verify-MeasuredXml.mjs` / `measured-xml-verify.mjs`).
  - `cabinet.sections` unlocks 2–4 shared-partition openings inside one measured cabinet with optional per-section `clearHeights` and per-section `drawers` (animated when `--animate` is passed), compatible with `plinth`, structured `back`/`doors`, `removableShelfSideGapMm`, GOST shelf span checks and `shelfSupport` fittings (`section-<id>-shelf-<j>`).
  - `scripts/measured-joinery.mjs` adds `jointType: "parallel"` (`datumMode: "face" | "parallelFaces"`, `yOffsetsFromBottomMm|TopMm × zOffsetsFromFrontMm|RearMm`, `fromFace: "mating" | "opposite"`) for abutting inter-module side walls and generalizes perpendicular seams to Z-normal plinth panels (`seamOffsetsFromStartMm|EndMm`). Grooved back `AddCut` and plinths have scoped native evidence. The observed `parallelFaces` enum value of 5 does not validate an installed inter-module tie. Its bores, fit and XML remain pending.

## Universal MCP pipeline and Resident Host routing (Package 2 / Stage 7.2)

The [MCP server](../src/mcp-server.ts) registers eight tools in the `measured` profile. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.

- `bazis_compare_measured_variants` compares [physical variants](#physical-variant-comparison). `bazis_check_order_revision` checks [release evidence](order-revision.md), and `bazis_review_order` provides [diagnostic review](order-review.md).
- `bazis_edit_measured_project` and `bazis_generate_measured_drawings` edit intent and generate preliminary drawings in memory.
- `bazis_plan_measured_project` (`readOnlyHint: true`): runs `planMeasured` + `compileMeasuredDraftRecipe` (including `joinery`, `plinth`, `back.mode: "grooved"`, `sections`, `shopProfile`, `kinematics`) + optional in-memory `materialCatalog` validation without filesystem access.
- `bazis_verify_measured_xml` (`readOnlyHint: true`): parses UTF-8 BAZIS specification XML (`parseMeasuredBazisXml`) and runs `verifyMeasuredXmlAgainstRecipe` (including `<СписокПазов><Паз>` grooves, bores, bands, hardware counts, duplicates and optional strict zero-width profiles).
- `bazis_prepare_measured_draft` requires `authorizeLocalLabWrite: true`. Select `emptySeed: true` for the server-local `BAZIS_EMPTY_SEED`. The caller cannot pass a seed path. Choose sheet and edge materials explicitly. `resident: true` binds the result to the resident route. Legacy fixture intake remains available when `emptySeed` is omitted.

Resident execution uses the same validators throughout the request.

- `scripts/measured-draft-bundle.mjs` exports `bundleMeasuredDraftLibrary(sources)` (embedded into `host.js` via `scripts/local-preparation.mjs` + `scripts/product-worker-bundle.mjs` and verified through `verifyResidentSource` / TypeScript AST formatting checks) and supports `resident: true` (`measured-grant.json`, `revision`, `grantSha256`, `expiresMinutes <= 60`, `--resident` in `scripts/Prepare-MeasuredDraft.mjs`).
- `bridge/measured-draft-runtime.js` enforces the `Symbol.for('bazis-mcp.resident-host')` execution context guard and 60-minute resident TTL bound.
- `bridge/resident-host.js`, `scripts/measured-resident-artifact.mjs`, `scripts/Run-ResidentSession.mjs`, `scripts/resident-batch.mjs` and `scripts/Run-ResidentBatch.mjs` dispatch `measured-<32hex>` requests (`{ measuredId, hostScriptSha256, grantSha256, startBefore }`) through compiled-in `runMeasuredDraftBuild`, verify `receipt.json` + candidate/published `.b3d` bytes + anchor restoration + independent readback acceptance (`host-measured-acceptance.json`), and block reuse after uncertain dispatch.

The original host passed two measured packages at `de4fe79` without XML. The empty-seed host restored the anchor after six drafts on `d1b0c3e` and after one draft on `ba1e51a`. The [XML results](#scope-of-the-measured-xml-and-catalog-checks) have distinct revision scopes. Review requires both the draft start-document recovery and the external host anchor receipt. See the [operator guide](operator-guide.md#33-resident-host-batch-workflow-stage-72--single-manual-anchor-launch) for prerequisites and failure handling.
