# Development handoff — 2026-12-21

Active branch `main` includes Stage 1 live-accepted doors & composite hinges (`ce8a8eb`, [CI #227](https://github.com/01M/bazis-mcp/actions/runs/50785238094)), Stage 2 45° mitre bevels & simultaneous opening kinematics (`18311af`, [CI #230](https://github.com/01M/bazis-mcp/actions/runs/50790625116)), and Stage 3 live-accepted parametric `MOVENTO` drawers & composite `box`-mode runners (`1efb190`, [CI #234](https://github.com/01M/bazis-mcp/actions/runs/50795166612): **448/448 tests, 0 skipped, 138/138 mutations**). All five live BAZIS 2026.12.3 / API 9 measured-draft packages are accepted for their tested scopes — do not rerun A, B, C3, D1 or E2:

- **A (`c473d49`):** mixed `16/25 mm` veneered carcass + `10 mm` uncoated inset back (8 panels, 7 bands, 14 veneers).
- **B (`c473d49`):** two adjacent `16/25 mm` modules + `10 mm` overlay backs + front depth closure (12 panels, 10 bands, shared `ArtPos`, distinct `MD.01.*`/`MD.02.*` designations).
- **C3 (`f2842a8`):** 6 panels + 4 pinned rigid catalog `faceFace` shelf supports (`physicalMeshVerified: true`, `frame: local`, `toleranceMm: 0.0001`, collar `1.0 mm` inside `1.25 mm` gap, 4 side `Ø5 × 9 mm` bores, zero bores on shelf/back, both reloads identical, disk SHA-256 matched, `anchorRestored: true`).
- **D1 (`ce8a8eb`):** Stage 1 closed double-door cabinet (`600 × 800 × 400 mm`, 8 panels, 13 bands including 4-edge door banding, 4 pinned composite `.fr3d` BLUM `71B3550 + 173L6100` hinges + 4 pinned rigid `.f3d` D5 supports, 24 calculated bores, distinct mirrored `ArtPos` `1..8`, `anchorRestored: true`).
- **E2 (`1efb190`):** Stage 3 parametric `MOVENTO` drawer cabinet (`600 × 450 × 400 mm`, 11 panels including 5 drawer box panels + 4-edge banded `18 mm` overlay facade, 8 bands `3668 mm`, 1 pinned real local `.fr3d` BLUM `MOVENTO L=350 TIP-ON BLUMOTION 40 кг` with `rotate180Y: true`, 35 members, 2 elastic frames, `28,888` tris, `toleranceMm: 0`, `physicalMeshVerified: true`, 4 calculated `Ø2 × 10 mm` bores, `ArtPos` `1..11`, both reloads identical, disk SHA-256 matched, `anchorRestored: true`).

See [status](docs/status.md) and [native results](docs/archive/native-results.md#measured-draft-grouped-run-2026-12-21).

Next concrete actions (all four approval flags remain `false`):
1. **Live BAZIS acceptance of `E1b` (Stage 2 — 45° mitre bevels + double veneer + mirrored `ArtPos`):** verify `1 mm` CNC cutter overrun eliminates the `0.5 mm` sharp-tip veneer grazing corner observed on `E1`.
2. **Stage 4 — Genuine production XML export audit & workshop profile sign-off:** export real XML from accepted `D1` and `E2` (and `E1b`), audit with `scripts/xml-audit.mjs` against expected panels/bores/veneers/bevels, and confirm real workshop `ProductionProfile` rules with the furniture engineer.

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--catalog-manifest CATALOG.json] [--veneer 0.5] [--shelf-gap 1.25]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

References: [measured design](docs/measured-design.md) and [docs index](docs/README.md).
