# Development handoff — 2026-12-21

Active branch `main` includes Stage 1 live-accepted doors & composite hinges (`ce8a8eb`, [CI #227](https://github.com/01M/bazis-mcp/actions/runs/50785238094)), Stage 2 45° mitre bevels & simultaneous opening kinematics (`18311af`, [CI #230](https://github.com/01M/bazis-mcp/actions/runs/50790625116): **443/443 tests, 0 skipped, 131/131 mutations**), and Stage 3 parametric drawers, composite `box`-mode `MOVENTO` runners & blind-bore joinery validation (offline CI verified). All four earlier live BAZIS 2026.12.3 / API 9 measured-draft packages are accepted for their tested scopes — do not rerun A, B, C3 or D1:

- **A (`c473d49`):** mixed `16/25 mm` veneered carcass + `10 mm` uncoated inset back (8 panels, 7 bands, 14 veneers).
- **B (`c473d49`):** two adjacent `16/25 mm` modules + `10 mm` overlay backs + front depth closure (12 panels, 10 bands, shared `ArtPos`, distinct `MD.01.*`/`MD.02.*` designations).
- **C3 (`f2842a8`):** 6 panels + 4 pinned rigid catalog `faceFace` shelf supports (`physicalMeshVerified: true`, `frame: local`, `toleranceMm: 0.0001`, collar `1.0 mm` inside `1.25 mm` gap, 4 side `Ø5 × 9 mm` bores, zero bores on shelf/back, both reloads identical, disk SHA-256 matched, `anchorRestored: true`).
- **D1 (`ce8a8eb`):** Stage 1 closed double-door cabinet (`600 × 800 × 400 mm`, `16/25/18 mm` panels, `10 mm` inset back, two `297 × 796 × 18 mm` overlay doors with ГОСТ 16371-2014 `2 mm` gaps and 4-edge banding, 8 panels, 13 bands, 4 pinned composite `.fr3d` BLUM `71B3550 + 173L6100` hinges + 4 pinned rigid `.f3d` D5 supports in the same model, 24 calculated bores, distinct mirrored `ArtPos` `1..8`, 4/4 `ArrangeObjects` phases, both reloads identical, disk SHA-256 matched, `anchorRestored: true`).

See [status](docs/status.md) and [native results](docs/archive/native-results.md#measured-draft-grouped-run-2026-12-21).

Next concrete actions (all four approval flags remain `false`):
1. **Grouped live BAZIS 2026.12.3 acceptance (Stage 2 + Stage 3):** prepare and run one grouped private package covering (a) two mirrored veneered panels with 45° mitre bevels (`AddCut` after `AddPlastic`, `verifyMitreBevelMesh` + `verifyMirroredBevelSeparation` distinct `ArtPos`), and (b) a parametric drawer carcass with real local pinned `.fr3d` BLUM `MOVENTO L=350` composite `box`-mode runners (`760H3500S` + `2×T51.7601`, `ObjectIsLimits` frame, multi-panel calculated bores).
2. **Stage 4 — Genuine production XML export audit & workshop profile sign-off:** export real XML from accepted `D1` (and Stage 2/3 outputs), run `scripts/xml-audit.mjs` against expected panels/bores/veneers/bevels, and confirm real workshop `ProductionProfile` rules with the furniture engineer.

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--catalog-manifest CATALOG.json] [--veneer 0.5] [--shelf-gap 1.25]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

References: [measured design](docs/measured-design.md) and [docs index](docs/README.md).
