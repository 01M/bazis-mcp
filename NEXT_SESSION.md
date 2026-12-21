# Development handoff — 2026-12-21

Active branch `main` (latest code revision `f2842a8`, [CI #224](https://github.com/01M/bazis-mcp/actions/runs/50779661651): **429/429 tests, 0 skipped, 114/114 mutations** on Windows Node 22.14.0 and 26). All three live BAZIS 2026.12.3 / API 9 grouped scenarios are accepted for their tested scopes — do not rerun A, B or C3:

- **A (`c473d49`):** mixed `16/25 mm` veneered carcass + `10 mm` uncoated inset back (8 panels, 7 bands, 14 veneers).
- **B (`c473d49`):** two adjacent `16/25 mm` modules + `10 mm` overlay backs + front depth closure (12 panels, 10 bands, shared `ArtPos`, distinct `MD.01.*`/`MD.02.*` designations).
- **C3 (`f2842a8`):** 6 panels + 4 pinned rigid catalog `faceFace` shelf supports (`physicalMeshVerified: true`, `frame: local`, `toleranceMm: 0.0001`, collar `1.0 mm` inside `1.25 mm` gap, 4 side `Ø5 × 9 mm` bores, zero bores on shelf/back, both reloads identical, disk SHA-256 matched, `anchorRestored: true`).

See [status](docs/status.md) and [native results](docs/archive/native-results.md#measured-draft-grouped-run-2026-12-21).

Next concrete options (all four approval flags remain `false`):
1. **Two-panel carcass joinery / composite catalog assemblies:** extend `measured-draft-runtime.js` to support composite `TFurnAsm` catalog fittings (`o.List === true`) or verified two-panel connectors/dowels (reusing calibrated joinery or verified local catalog fragments).
2. **Mitre bevels + veneer (`Б2`):** add native 45° mitre bevel cuts (`AddCut`) with `verifyMitreBevelMesh` and mirrored `ArtPos` separation (`verifyMirroredBevelSeparation`) to the universal measured draft pipeline.
3. **Shop profile confirmation & native XML export check:** confirm real workshop `ProductionProfile` rules with the furniture engineer and validate native specification XML export on an accepted measured draft.

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--catalog-manifest CATALOG.json] [--veneer 0.5] [--shelf-gap 1.25]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

References: [measured design](docs/measured-design.md) and [docs index](docs/README.md).
