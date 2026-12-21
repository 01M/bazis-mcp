# Development handoff — 2026-12-21

Active branch `main`. Measured draft c1e5df2 passed one live single-assembly API 9 run and [CI #212](https://github.com/01M/bazis-mcp/actions/runs/50763200635). Both attempts are consumed. See [status](docs/status.md). Do not rerun this case.

Next proposed task: add offline receipt verification for the existing private bundle, including model digests, numbering evidence and explicit script byte drift reporting. Preserve strict SHA checks. Multi-assembly native acceptance, fittings, shop validation and engineering review remain open.

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--veneer 0.5] [--shelf-gap 1.25]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

References: [measured design](docs/measured-design.md) and [docs index](docs/README.md).
