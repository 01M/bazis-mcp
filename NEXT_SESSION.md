# Development handoff — 2026-12-21

Active branch `main` includes Stage 1 live-accepted doors & composite hinges (`ce8a8eb`), Stage 2 live-accepted solid-MDF 45° mitre bevels & opening kinematics (`612fc25`, [CI #236](https://github.com/01M/bazis-mcp/actions/runs/50800427684): 448/448 tests, 139/139 mutations), Stage 3 live-accepted parametric `MOVENTO` drawers & composite `box`-mode runners (`1efb190`), and Stage 4 production XML verification (`scripts/measured-xml-verify.mjs`, `scripts/Verify-MeasuredXml.mjs`, verified on genuine BAZIS 2026.12.3 `D1.xml` & `E2.xml`). All six live BAZIS 2026.12.3 / API 9 measured-draft packages are accepted for their tested scopes — do not rerun A, B, C3, D1, E1c or E2:

- **A (`c473d49`):** mixed `16/25 mm` veneered carcass + `10 mm` uncoated inset back (8 panels, 7 bands, 14 veneers).
- **B (`c473d49`):** two adjacent `16/25 mm` modules + `10 mm` overlay backs + front depth closure (12 panels, 10 bands, shared `ArtPos`, distinct `MD.01.*`/`MD.02.*` designations).
- **C3 (`f2842a8`):** 6 panels + 4 pinned rigid catalog `faceFace` shelf supports (`physicalMeshVerified: true`, `frame: local`, `toleranceMm: 0.0001`, collar `1.0 mm` inside `1.25 mm` gap, 4 side `Ø5 × 9 mm` bores, `anchorRestored: true`).
- **D1 (`ce8a8eb`):** Stage 1 closed double-door cabinet (`600 × 800 × 400 mm`, 8 panels, 13 bands including 4-edge door banding, 4 pinned `.fr3d` BLUM `71B3550 + 173L6100` hinges + 4 `.f3d` D5 supports, 24 bores, `ArtPos 1..8`, `D1.xml` production XML verified 100%).
- **E1c (`612fc25`):** Stage 2 solid `16 mm` MDF 45° mitre bevels (`600 × 800 × 380 mm`, 5 panels, 2 side front bands, front banding auto-skipped on bevelled `bottom`/`top`, distinct `FrontFace 0/1` and `ArtPos 4` vs `3`, `35,113` bytes, `anchorRestored: true`). Note: `AddPlastic(0.5 mm) + AddCut(45°)` remains a confirmed BAZIS 2026.12.3 tessellator boundary (`E1`/`E1b`, unwaived).
- **E2 (`1efb190`):** Stage 3 parametric `MOVENTO` drawer cabinet (`600 × 450 × 400 mm`, 11 panels including 5 drawer box panels + 4-edge banded `18 mm` overlay facade, 8 bands, 1 pinned real `.fr3d` BLUM `MOVENTO L=350 TIP-ON BLUMOTION 40 кг` with `rotate180Y: true`, 35 members, 2 elastic frames, `28,888` tris, `toleranceMm: 0`, 4 bores, `ArtPos 1..11`, `E2.xml` production XML verified 100%).

See [status](docs/status.md) and [native results](docs/archive/native-results.md#measured-draft-grouped-run-2026-12-21).

Next concrete actions (all four approval flags remain `false`):
1. **Stage 5 — Full multi-module real order composition & workshop sign-off:** combine doors + drawers + shelves + opening kinematics (86° hinge limiter) into one realistic multi-module order built from real customer measurements with confirmed workshop `ProductionProfile` and real local material DB names, verify its `.b3d` + exported `.xml`, and review with the furniture engineer.
2. **Stage 6 — Readable 2D production drawings / CNC / material DB binding:** investigate clean BAZIS drawing presets (avoiding overcrowded callouts) and shop-confirmed blank allowances.

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--catalog-manifest CATALOG.json] [--veneer 0.5] [--shelf-gap 1.25]`
- Production XML verifier: `node scripts/Verify-MeasuredXml.mjs --recipe RECIPE.json --xml EXPORT.xml [--receipt RECEIPT.json] [--strict-zero-width]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

References: [measured design](docs/measured-design.md) and [docs index](docs/README.md).
