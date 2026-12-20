# Development handoff — 2026-12-20

Active branch: `main` (fast-forwarded to `edd0e4b`, [CI #204](https://github.com/01M/bazis-mcp/actions/runs/50664896527) / [CI #205](https://github.com/01M/bazis-mcp/actions/runs/50665308106): **398/398 tests, 85/85 mutations** on Windows Node 22.14.0 and 26). Repository hygiene follow-up cleaned 23 obsolete `validation/*` branches, consolidated `test/` into `tests/`, archived historical logs into `docs/archive/` and updated [AGENTS.md](AGENTS.md) so temporary validation branches are deleted right after fast-forward.

Use `node scripts/Inspect-Measured.mjs INPUT NEW_PRIVATE_DIR [SHOP_PROFILE_JSON]` after `npm run build` for offline measured layouts + `compliance-report.json`, or call offline MCP tool `bazis_check_production_rules` for GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile` checks. Keep all private shop profiles, customer PDFs, B3D outputs and tokens outside Git.

Next concrete steps: (1) optionally run the prepared private BAZIS V9 check and inspect its private receipt/XML; (2) run a second real order item through the measured + GOST/shop compliance pipeline using a private `SHOP_PROFILE_JSON` and validate native BAZIS draft output. See [status](docs/status.md) and [docs index](docs/README.md).
