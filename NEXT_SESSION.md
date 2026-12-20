# Development handoff — 2026-12-20

Active branch: `main` (universal measured-carcass native draft generator implemented on top of `1f492e4` — check exact latest green CI run on `main` before operator launch).

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--veneer 0.5] [--shelf-gap 1.25]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

Next concrete steps: (1) prepare one real non-trivial order item outside Git with a private `SHOP_PROFILE.json` via `Prepare-MeasuredDraft.mjs` and run the generated `Start-MeasuredDraft.b3d` + `Build-MeasuredDraft.js` once in live BAZIS 2026.12.3 to validate `receipt.json` and reopened `.b3d`; (2) or run the already-prepared private BAZIS V9 check and inspect its receipt/XML. See [status](docs/status.md), [measured design](docs/measured-design.md) and [docs index](docs/README.md).
