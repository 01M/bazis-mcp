# GOST and shop ProductionProfile checks

Pure deterministic offline checks implemented in [gost-rules.mjs](../scripts/gost-rules.mjs) with unit tests, seeded properties and targeted mutations in [gost-rules.test.mjs](../tests/gost-rules.test.mjs).

They are also wired into two consumer entrypoints without duplicating rule logic:

- `node scripts/Inspect-Measured.mjs INPUT NEW_PRIVATE_DIR [SHOP_PROFILE_JSON]` via [measured-compliance.mjs](../scripts/measured-compliance.mjs), writing `compliance-report.json` alongside the measured plan and transfer review.
- Offline MCP tool `bazis_check_production_rules` ([production-rules.ts](../src/production-rules.ts), [mcp-server.ts](../src/mcp-server.ts)), which also optionally checks mirrored 45-degree bevel `ArtPos` pairs via [panel-finish-geometry.mjs](../scripts/panel-finish-geometry.mjs).

National standard rules are strictly separated from workshop-specific `ProductionProfile` rules. Unknown shop rules remain explicitly unverified (`SHOP_PROFILE_NOT_CONFIGURED`) rather than silently passing with guessed defaults. Offline rule checks never certify physical lab tests, native BAZIS geometry or manufacturing approval (`productionApproved: false`, `engineeringApproved: false`).

## Covered standards and verified clauses

| Standard | Clause / table | Implemented check |
| --- | --- | --- |
| **ГОСТ 16371-2014** | п. 5.2.1, табл. 1 | Overall product dimension tolerances: `<= 2000` -> `±4 мм`, `<= 3150` -> `±5 мм`, `<= 5000` -> `±8 мм`, `<= 8000` -> `±12 мм` (`gost16371DimensionToleranceMm`, `checkOverallDimension`). Values `> 8000 мм` fail closed as outside table range. |
| **ГОСТ 16371-2014** | п. 5.2.2 | Per-side opening gaps default to `<= 2.0 мм` for doors and `<= 1.5 мм` for inset drawers. A documented `customSpecMaxMm` applies only to its own check. A free meeting seam has its own full width and an advisory comparison with 2 mm. The opt-in `standard-rf` limit of 3 mm applies only to that seam. Negative clearances fail. Physical hinge minima and niche reserves are separate checks. |
| **ГОСТ 16371-2014** | п. 5.2.3 | Panel warpage limits by category (`door`, `tabletop`, `panel`) and finished dimensions; panels with any side `<= 300 мм` are flagged as unregulated (`checkWarpageLimit`). |
| **ГОСТ 16371-2014** | п. 5.2.8, табл. 2 | Minimum glass shelf thickness by span (`<= 500` -> `4 мм`, `<= 650` -> `5 мм`, `<= 900` -> `6 мм`, or `5 мм` with intermediate supports; `> 900` fails closed) (`checkGlassShelfThickness`). |
| **ГОСТ 16371-2014 / ГОСТ 19882** | Freely supported shelves | Maximum static-load shelf deflection `<= 5.0 мм` per `1000 мм` length (`checkShelfDeflection`). Evaluates externally measured or calculated deflection only; no built-in FEM solver. |
| **ГОСТ 13025.1-85** | табл. 1–4, табл. 6, одежда | Clear internal functional dimensions (`checkStorageCompartment`): long/short hanging-rail compartments (`depth >= 560`, rail-to-bottom `>= 1400 / 900`, rail-to-top-shelf `>= 50`, rail height `<= 1900` without pantograph), bed/other linen (`400×460` / `460×400` / `400×300`, shelf height `>= 170`), books (`depth 140–440`, height `180–390`), dishes (small/medium/large), cutlery/table-linen drawers, hat compartments (`depth >= 240`), kitchen base (`depth >= 460`, worktop `850–900`, plinth setback `>= 50`) and wall (`depth >= 270`) cabinets. |
| **ЕСКД ГОСТ 2.302-68** | Ряды масштабов | Standard drawing scales (`1:1`, official reduction and enlargement series; rejects non-standard scales such as `1:3` or `1:8`) (`isStandardDrawingScale`). |

## Shop `ProductionProfile` rules (caller-supplied only)

`checkShopProductionProfile` accepts explicit workshop constraints without hardcoding private factory settings in Git:

- `allowedCoreThicknessesMm` — flags non-standard core substrates (e.g., calibrated `15 мм` or `23 мм` under veneer) via `resolveVeneeredThickness`.
- `maxSheetLengthMm` / `maxSheetWidthMm` — flags panels larger than raw board sheet stock.
- `minEdgeBandablePartMm` — flags banded parts smaller than edge-bander machine minimum.
- `minRemovableShelfSideGapMm` — flags removable shelves without required side clearance for shelf supports.
- `maxUnsupportedShelfSpanMm` — explicit thickness-to-span lookup table (e.g. `{ "16": 800 }`); unconfigured thicknesses fail explicitly rather than defaulting.
