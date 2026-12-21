# Development handoff — 2026-12-21

Active branch `main` (latest code revision `ce8a8eb`, [CI #227](https://github.com/01M/bazis-mcp/actions/runs/50785238094): **437/437 tests, 0 skipped, 123/123 source-only mutations** on Windows Node `22.14.0` and `26`). All four live BAZIS 2026.12.3 / API 9 measured-draft packages are accepted for their tested scopes — do not rerun A, B, C3 or D1:

- **A (`c473d49`):** mixed `16/25 mm` veneered carcass + `10 mm` uncoated inset back (8 panels, 7 bands, 14 veneers).
- **B (`c473d49`):** two adjacent `16/25 mm` modules + `10 mm` overlay backs + front depth closure (12 panels, 10 bands, shared `ArtPos`, distinct `MD.01.*`/`MD.02.*` designations).
- **C3 (`f2842a8`):** 6 panels + 4 pinned rigid catalog `faceFace` shelf supports (`physicalMeshVerified: true`, `frame: local`, `toleranceMm: 0.0001`, collar `1.0 mm` inside `1.25 mm` gap, 4 side `Ø5 × 9 mm` bores, zero bores on shelf/back, both reloads identical, disk SHA-256 matched, `anchorRestored: true`).
- **D1 (`ce8a8eb`):** Stage 1 closed double-door cabinet (`600 × 800 × 400 mm`, `16/25/18 mm` panels, `10 mm` inset back, two `297 × 796 × 18 mm` overlay doors with ГОСТ 16371-2014 `2 mm` gaps and 4-edge banding, 8 panels, 13 bands, 4 pinned composite `.fr3d` BLUM `71B3550 + 173L6100` hinges + 4 pinned rigid `.f3d` D5 supports in the same model, 24 calculated bores, distinct mirrored `ArtPos` `1..8`, 4/4 `ArrangeObjects` phases, both reloads identical, disk SHA-256 matched, `anchorRestored: true`).

See [status](docs/status.md) and [native results](docs/archive/native-results.md#measured-draft-grouped-run-2026-12-21).

Next concrete options (all four approval flags remain `false`):
1. **Stage 2 — 45° mitre bevels + veneer & simultaneous door/drawer kinematics:** add native 45° mitre cuts (`AddCut`) with `verifyMitreBevelMesh` + mirrored `ArtPos` separation (`verifyMirroredBevelSeparation`), plus multi-door / door-vs-drawer opening-arc collision checks (including 86° hinge limiter checks).
2. **Two-panel carcass joinery & drawers (`MOVENTO` / `VC01FNL` / dowels):** add verified two-panel carcass joinery and parametric drawer boxes to the universal measured-draft generator.
3. **Production XML & shop profile sign-off:** export genuine specification XML from `D1` (or `C3`), audit it with `scripts/xml-audit.mjs`, and confirm real workshop `ProductionProfile` rules with the furniture engineer.

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--catalog-manifest CATALOG.json] [--veneer 0.5] [--shelf-gap 1.25]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

References: [measured design](docs/measured-design.md) and [docs index](docs/README.md).
