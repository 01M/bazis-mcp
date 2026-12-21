# Development handoff — 2026-12-21

Active branch `main`. Measured draft c1e5df2 passed one live single-assembly API 9 run and [CI #212](https://github.com/01M/bazis-mcp/actions/runs/50763200635). Both attempts are consumed. See [status](docs/status.md). Do not rerun this case.

After the sparse body-info fix passes CI, screen local pinned assets and propose one grouped private validation per [design](docs/measured-design.md). Check rigid root and datum evidence per exact .f3d and independently specify bores. Confirm absent undrilled entries do not mask missing planned holes. Await owner confirmation before starting BAZIS. Exercise mixed shelf cores, both back modes, shelf contact, connector and zero-mesh dowel in separate identified sites. Stop on uncertainty. Retain both reloads, placement and bore evidence, publication and anchor results. Defer the offline receipt verifier and script formatting. No shop or engineering approval.

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--catalog-manifest CATALOG.json] [--veneer 0.5] [--shelf-gap 1.25]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

References: [measured design](docs/measured-design.md) and [docs index](docs/README.md).
