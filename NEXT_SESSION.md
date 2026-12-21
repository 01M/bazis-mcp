# Development handoff — 2026-12-21

Active branch `main`. Live BAZIS 2026.12.3 / API 9 grouped run on `c473d49` accepted **A** (mixed `16/25 mm` veneered carcass + `10 mm` uncoated inset back: 8 panels, 7 bands, 14 veneers) and **B** (two adjacent `16/25 mm` modules + `10 mm` overlay backs + front depth closure: 12 panels, 10 bands, shared `ArtPos`, distinct `MD.01.*`/`MD.02.*` designations) with both reloads, disk SHA-256 match and restored anchor. Do not rerun A or B. See [status](docs/status.md) and [native results](docs/archive/native-results.md#measured-draft-grouped-run-2026-12-21).

Package **C** (four pinned rigid catalog shelf supports) mounted all four supports (`!List`, `FindDatumMode() === 2`), resolved mesh frames and passed sparse `FindBodyInfo` on undrilled shelf/back, then failed closed at `pre-numbering-readback` (`native hole mismatch`) with verified anchor recovery and no publication. The runtime now writes compact native fitting/bore diagnostics (`datumModes`, `observedFittings`, `calculatedBores`, `expectedFittings`, no vertex dumps) into `failure.json`.

Next concrete step: run one fresh private diagnostic **C2** package from the updated CI-green `main` to capture the exact observed native `datumModes`, hole `at/axis/d/t/drillMode` and `pose` of the mounted shelf support, then fix the exact mismatch (never guess blindly). Defer D until a verified rigid two-panel connector or pinned catalog dowel is available. All four approval flags remain `false`.

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--catalog-manifest CATALOG.json] [--veneer 0.5] [--shelf-gap 1.25]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

References: [measured design](docs/measured-design.md) and [docs index](docs/README.md).
