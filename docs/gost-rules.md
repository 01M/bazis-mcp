# GOST and shop ProductionProfile checks

[gost-rules.mjs](../scripts/gost-rules.mjs) evaluates selected dimensions offline. The [rule tests](../tests/gost-rules.test.mjs) include examples and seeded properties, with targeted mutation coverage. For measurement datums, exceptions and source references see the [workshop guide](workshop-standards.md).

Choose the input that matches the evidence available.

- For a measured project run `node scripts/Inspect-Measured.mjs INPUT NEW_PRIVATE_DIR [SHOP_PROFILE_JSON]` after build. [Measured compliance](../scripts/measured-compliance.mjs) derives opening, kitchen and wardrobe dimensions. Read `compliance-report.json` with the design verdict in `transfer-review.json`. A zero process exit can accompany a blocked design.
- For individual checks use `bazis_check_production_rules` in the [full MCP profile](../src/mcp-server.ts). Supply [`project` and optional `shopProfile` and `mirroredBevels`](../src/production-rules.ts). The [bevel verifier](../scripts/panel-finish-geometry.mjs) checks mirrored 45-degree `ArtPos` pairs separately.

Review `standardsChecked`, `shopRulesChecked`, `gostIssues`, `shopIssues`, `gostWarnings` and `unverified` separately. Blocking findings determine `ok`. In direct MCP checks, `mirroredBevelIssues` also count. A missing profile gives `SHOP_PROFILE_NOT_CONFIGURED`. A partial profile evaluates only the supplied limits. A request without standard checks gives `NO_GOST_CHECKS_SUPPLIED`.

The direct report returns `productionApproved: false` and `engineeringApproved: false`. These offline checks cannot certify physical tests, native geometry, blanks or attachment. All four [project approvals](status.md) stay false.

## Covered standards and verified clauses

| Standard | Clause / table | Implemented check |
| --- | --- | --- |
| **ГОСТ 16371-2014** | п. 5.2.1, табл. 1 | Overall product dimension tolerances: `<= 2000` -> `±4 мм`, `<= 3150` -> `±5 мм`, `<= 5000` -> `±8 мм`, `<= 8000` -> `±12 мм` (`gost16371DimensionToleranceMm`, `checkOverallDimension`). Values above 8000 mm fail. Omitting `actualMm` checks only the nominal range, leaving `deviationMm` null and `OVERALL_DIMENSIONS_NOT_MEASURED` open. |
| **ГОСТ 16371-2014** | п. 5.2.2 | Per-side opening gaps default to `<= 2.0 мм` for doors and `<= 1.5 мм` for inset drawers. Supply `basis` with `customSpecMaxMm` for the specific check. A `free-seam` is measured at full width. Its 2 mm comparison is advisory under the standard and serves as a conservative project limit without another basis. Only this seam admits `standard-rf` with a 3 mm limit. A permitted overrun of the default still produces `DEFAULT_GOST_GAP_EXCEEDED`. Negative clearances fail. Physical hinge minima and niche reserves are separate checks. |
| **ГОСТ 16371-2014** | п. 5.2.3 | Panel warpage limits by category (`door`, `tabletop`, `panel`) and finished dimensions (`checkWarpageLimit`). A side `<= 300 мм` is unregulated. Regulated panels at 600 mm trigger `REVIEW_WARPAGE_BOUNDARY`. Missing `measuredMm` leaves `WARPAGE_NOT_MEASURED` open. |
| **ГОСТ 16371-2014** | п. 5.2.8, табл. 2 | Use full shelf length for `spanMm` in `checkGlassShelfThickness`. Minimum glass thickness is 4 mm through 500 mm, 5 mm through 650 mm and 6 mm through 900 mm (5 mm with intermediate supports). Above 900 mm the check fails. |
| **ГОСТ 16371-2014 / ГОСТ 19882** | Freely supported shelves | Maximum static-load shelf deflection `<= 5.0 мм` per `1000 мм` length (`checkShelfDeflection`). Supply `measuredDeflectionMm` from measurement or calculation. This comparator has no FEM solver. The separate [beam model](../scripts/shelf-deflection.mjs) warns above L/300 and blocks above L/250 under [declared project assumptions](measured-design.md#workshop-package-2). |
| **ГОСТ 13025.1-85** | табл. 1–4, табл. 6, одежда | Use clear internal dimensions with `checkStorageCompartment`. See the [functional dimensions](#functional-dimensions) below. |
| **ЕСКД ГОСТ 2.302-68** | Ряды масштабов | `isStandardDrawingScale` accepts `1:1` and the implemented reduction and enlargement series, including `1:2.5` or `1:2,5`. It rejects `1:3` and `1:8`. |

### Functional dimensions

Direct `project.compartments` violations enter `gostIssues`. Dimensions are in mm. Omitted optional values provide no evidence.

| Compartment | Implemented checks |
| --- | --- |
| Long / short clothing | Depth ≥560, rail to bottom ≥1400 / 900. If supplied, rail to top shelf ≥50 and rail height ≤1900 without a pantograph. In a measured project the exception requires [validated pantograph motion](measured-design.md#clothing-bays-and-motion). |
| Bed / other linen | 400 × 460 or 300 × 400 respectively, either orientation. Clear height ≥170 when supplied. |
| Books | Depth 140–440 and clear height 180–390. Horizontal albums waive the height minimum. |
| Small / medium / large dishes | Minimum depth × clear height of 150 × 150, 220 × 200 or 280 × 250. Maximum height 390. |
| Cutlery / table linen drawers | Cutlery length ≥260 and height ≥50. Table linen length ≥360, depth ≥260 and height ≥75. |
| Hats | Depth ≥240. |
| Kitchen base / wall | Depth ≥460 / 270. Where supplied for a base, worktop height 850–900, plinth height ≥80 and setback ≥50. |

Measured `cabinet.kitchenUse` produces `kitchenMeasurements` with advisory findings in `gostWarnings`. Check unknown dimensions, worktop depth other than 600 mm and upper shelf height above 1900 mm for applicability. Keep appliance niches separate.

## Shop `ProductionProfile` rules (caller-supplied only)

`checkShopProductionProfile` uses explicit workshop constraints. Supply both `cutLengthMm` and `cutWidthMm` for clipped blanks. If omitted, the rule reads `lengthMm` and `widthMm` as the incoming blank. Keep private factory settings outside Git.

- `allowedCoreThicknessesMm` — flags non-standard core substrates (e.g., calibrated `15 мм` or `23 мм` under veneer) via `resolveVeneeredThickness`.
- `maxSheetLengthMm` / `maxSheetWidthMm` — supply both to compare the long and short sides against raw sheet bounds.
- `sheetSizeMm` — tests one blank after subtracting `trimMm` at both ends of both axes. Grain follows `grainByMaterial`, then `grain`, then panel `textureOrientation`. Missing grain leaves `SHEET_GRAIN_NOT_CONFIGURED` open. `kerfMm` separates adjacent blanks during layout.
- `minEdgeBandablePartMm` — checks the shorter incoming blank dimension for banded parts. Missing `edgeBanded` yields `BANDING_NOT_SPECIFIED`.
- `minRemovableShelfSideGapMm` — flags removable shelves without required side clearance for shelf supports.
- `maxUnsupportedShelfSpanMm` — maps core thickness to span, e.g. `{ "16": 800 }`. A missing thickness fails. Keys `16` and `16.0` represent the same thickness and cannot specify conflicting limits.

Use [measured planning](measured-design.md#twelve-shop-profile-groups) for the opt-in `standard-rf` profile, physical hinge minima, 3D drilling and groove clearance, and shelf beam checks. The direct MCP rules input accepts a flat profile and has no installed machining geometry.
