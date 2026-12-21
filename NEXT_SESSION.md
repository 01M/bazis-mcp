# Development handoff — 2026-12-21

Active branch `main`: Stage 1 ("Closed working cabinet" — structured hinged overlay doors + composite `TFurnAsm` catalog fittings in the universal measured-draft generator) implemented and verified offline (**437/437 tests, 0 skipped, 123/123 source-only mutations**). Live BAZIS 2026.12.3 / API 9 grouped acceptance for A, B and C3 passed on `c473d49`/`f2842a8` — do not rerun A, B or C3:

- **A (`c473d49`):** mixed `16/25 mm` veneered carcass + `10 mm` uncoated inset back (8 panels, 7 bands, 14 veneers).
- **B (`c473d49`):** two adjacent `16/25 mm` modules + `10 mm` overlay backs + front depth closure (12 panels, 10 bands, shared `ArtPos`, distinct `MD.01.*`/`MD.02.*` designations).
- **C3 (`f2842a8`):** 6 panels + 4 pinned rigid catalog `faceFace` shelf supports (`physicalMeshVerified: true`, `frame: local`, `toleranceMm: 0.0001`, collar `1.0 mm` inside `1.25 mm` gap, 4 side `Ø5 × 9 mm` bores, zero bores on shelf/back, both reloads identical, disk SHA-256 matched, `anchorRestored: true`).

See [status](docs/status.md) and [native results](docs/archive/native-results.md#measured-draft-grouped-run-2026-12-21).

Next concrete options (all four approval flags remain `false`):
1. **Grouped live BAZIS test for Stage 1 (hinged cabinet):** prepare a single private package combining a veneered cabinet, 4-edge banded overlay door(s), real local BLUM `.fr3d` composite hinges (`71B3550` + `173L6100`) and pinned D5 supports to verify live API 9 composite mounting, 4-edge door banding, multi-carrier drilling, `ArrangeObjects` and both reloads.
2. **Stage 2 — 45° mitre bevels + veneer & door-swing/drawer-travel collision checks:** add native 45° mitre cuts (`AddCut`) with `verifyMitreBevelMesh` + `verifyMirroredBevelSeparation`, plus simultaneous door-swing / drawer-travel clash checking.
3. **Shop profile confirmation & native XML export check:** confirm real workshop `ProductionProfile` rules with the furniture engineer and validate native specification XML export (`scripts/xml-audit.mjs`) on an accepted measured draft.

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--catalog-manifest CATALOG.json] [--veneer 0.5] [--shelf-gap 1.25]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

References: [measured design](docs/measured-design.md) and [docs index](docs/README.md).
