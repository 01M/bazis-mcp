# Development handoff — 2026-12-25

**Stage 7.1 general curves, workshop material catalog binding, hardware compatibility gate & read-only catalog inspector integrated into `main` at `24df3a0` ([Windows CI](https://github.com/01M/bazis-mcp/actions/runs/51753688570): 487/487 tests, 0 skipped, 175/175 source-only mutations on Windows Node `22.14.0` and `26`).**

**Stage 7.1 synthetic `--panel-lab` accepted on BAZIS 2026.12.3 / API 9 (`1308d6d`, [Windows CI](https://github.com/01M/bazis-mcp/actions/runs/51014226890): 477/477 tests, 0 skipped, 163/163 source-only mutations).** `Review-MeasuredBatch.mjs` confirmed `allReopened: true`, `MeasuredDraftReopened`, `anchorRestored: true`, `9,735`-byte candidate/published `.b3d` exact match, verified R60 `64 → 48` (13 → 9 arc segment) commit retessellation with exact post-reload persistence (`roundCommit.after === receipt.inspection`), `R600` bent panel (`652` tris), `33 mm` double-core + dual-veneer stack, and `17 mm` leather surrogate across all four `ArrangeObjects` phases and both reloads. See [panel lab evidence](docs/archive/native-results.md#synthetic-panel-lab-accepted--2026-12-25). **Do not repeat `--panel-lab`.** All four approval flags remain `false`.

**Next concrete Stage 7.1 / 7.3 step:**
1. Run the prepared grouped native verification at `24df3a0`:
   - Read-only `Inspect-Catalog.js` on the 6 newly collected workshop `.f3d`/`.fr3d` catalog files (confirming live `FindDatumMode()`, member names, triangle counts and local hole definitions for composite shelf supports, unsprung 110° hinges, recessed push-to-open ejectors, `MOVENTO L=400` and door straightener without guessing).
   - First workshop-catalog-bound Stage 7.3 geometry + animation build (`02-bath` clearance variant with 9/9 workshop `.FDB` material names, `1 mm` overlay rear inset, `+Z` face-forward, `comparePanelNames: false`, 2 animated doors, closed XML verification via `Review-MeasuredBatch.mjs --require-xml`).
2. Using the verified `catalog-inspect.json` datums and bore coordinates, add full native hardware mounting (`FLIPPER`, unsprung `70T3550`, `TIP-ON`/`K-PUSH`, `MOVENTO L=400`) to complete full Stage 7.3 reference reconstructions (bathroom cabinet → radius desk → living-room cabinet) and then select an unseen order for independent timing.

Active branch `main` includes the first five live-verified stages (`cff4c89`, [CI #240](https://github.com/01M/bazis-mcp/actions/runs/50819244775): **454/454 tests, 0 skipped, 146/146 source-only mutations** on Windows Node `22.14.0` and `26`): Stage 1 doors & composite BLUM hinges (`ce8a8eb`), Stage 2 solid-MDF 45° mitre bevels & simultaneous opening kinematics (`612fc25`), Stage 3 parametric `MOVENTO` drawers & `box`-mode runners (`1efb190`), Stage 4 production XML verifier (`e0d052f`), and Stage 5 multi-module composite furniture with `plan.kinematics` enforcement & `500k` triangle budget (`cff4c89`). The first seven live BAZIS 2026.12.3 / API 9 measured-draft packages are accepted for their tested scopes — do not rerun A, B, C3, D1, E1c, E2 or F1c:

- **A (`c473d49`):** mixed `16/25 mm` veneered carcass + `10 mm` uncoated inset back (8 panels, 7 bands, 14 veneers).
- **B (`c473d49`):** two adjacent `16/25 mm` modules + `10 mm` overlay backs + front depth closure (12 panels, 10 bands, shared `ArtPos`, distinct `MD.01.*`/`MD.02.*` designations).
- **C3 (`f2842a8`):** 6 panels + 4 pinned rigid catalog `faceFace` shelf supports (`physicalMeshVerified: true`, `frame: local`, `toleranceMm: 0.0001`, collar `1.0 mm` inside `1.25 mm` gap, 4 side `Ø5 × 9 mm` bores, `anchorRestored: true`).
- **D1 (`ce8a8eb`):** Stage 1 closed double-door cabinet (`600 × 800 × 400 mm`, 8 panels, 13 bands including 4-edge door banding, 4 pinned `.fr3d` BLUM `71B3550 + 173L6100` hinges + 4 `.f3d` D5 supports, 24 bores, `ArtPos 1..8`, `D1.xml` production XML verified 100%).
- **E1c (`612fc25`):** Stage 2 solid `16 mm` MDF 45° mitre bevels (`600 × 800 × 380 mm`, 5 panels, 2 side front bands, front banding auto-skipped on bevelled `bottom`/`top`, distinct `FrontFace 0/1` and `ArtPos 4` vs `3`, `35,113` bytes, `anchorRestored: true`). Note: `AddPlastic(0.5 mm) + AddCut(45°)` remains a confirmed BAZIS 2026.12.3 tessellator boundary (`E1`/`E1b`, unwaived).
- **E2 (`1efb190`):** Stage 3 parametric `MOVENTO` drawer cabinet (`600 × 450 × 400 mm`, 11 panels including 5 drawer box panels + 4-edge banded `18 mm` overlay facade, 8 bands, 1 pinned real `.fr3d` BLUM `MOVENTO L=350 TIP-ON BLUMOTION 40 кг` with `rotate180Y: true`, 35 members, 2 elastic frames, `28,888` tris, `toleranceMm: 0`, 4 bores, `ArtPos 1..11`, `E2.xml` production XML verified 100%).
- **F1c (`cff4c89`):** Stage 5 multi-module credenza (`1226 × 800 × 400 mm`: hinged double-door module + `26 mm` divider + dual stacked `MOVENTO L=350` drawer & upper-shelf module, enforced `86°` door-vs-drawer kinematics, `26` panels, `26` bands `14,239 mm`, `14` real catalog fittings totaling `106,552` triangles, `36` calculated bores, `1,962,451`-byte `.b3d`, `F1.xml` production XML verified 100%: `26/26` panels, `26/26` bands, `36/36` bores, `0` issues).

See [status](docs/status.md) and [native results](docs/archive/native-results.md#measured-draft-grouped-run-2026-12-21).

Stage 7 code baseline `bbfdc68` passed [both Windows jobs](https://github.com/01M/bazis-mcp/actions/runs/50865600817). Recheck new bend evidence with `node scripts/Review-OrderReference.mjs COPY.b3d REPORT.json NEW.json`. Inspect the full issue list even on exit 1. Do not treat other drilling issues as an absent bend capture. All four approval flags remain `false`.
**Stage 6 accepted at `4c5f2a0`.** [F2b evidence](docs/archive/native-results.md#stage-6-f2b) covers +Z door and drawer animation and closed XML. Do not rerun F2b. Fittings stay stationary during playback. Strict mode flags two zero-width profiles. Export only with doors and drawers closed.

1. **Stage 7 — Real workshop material DB binding, confirmed `ProductionProfile` & real customer order trial:** bind real BAZIS material database names/codes, confirm shop blank allowances & sheet limits with the furniture engineer, build one representative real customer order end-to-end from measurements → `.b3d` → `.xml` → `Verify-MeasuredXml`, and measure elapsed time/rework.

Start with a private read-only material export and engineer-confirmed allowances and sheet limits. Run the offline layout check below with the private shop profile. Stop on unresolved material codes, missing shop rules or compliance issues before native preparation. Record commands, launches, elapsed time and rework from the first measurement review.

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--catalog-manifest CATALOG.json] [--veneer 0.5] [--shelf-gap 1.25] [--group-by-geometry] [--animate] [--front-plus-z|--front-minus-z] [--expires-minutes 480]`
- Production XML verifier: `node scripts/Verify-MeasuredXml.mjs --recipe RECIPE.json --xml EXPORT.xml [--receipt RECEIPT.json] [--strict-zero-width]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

References: [measured design](docs/measured-design.md) and [docs index](docs/README.md).
