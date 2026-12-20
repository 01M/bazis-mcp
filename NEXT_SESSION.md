# Development handoff — 2026-12-20

Owner approved [hybrid execution](docs/native-first-v2.md). Branch `validation/hybrid-carcasses`, `main` held at `81de390`. Commit `74bcd83` passed [CI #203](https://github.com/01M/bazis-mcp/actions/runs/50662956512) on Windows Node 22.14.0 and 26 (392 tests, 83 mutations). Follow-up wires [gost-rules.mjs](scripts/gost-rules.mjs) into `Inspect-Measured.mjs` (`compliance-report.json`) and offline MCP tool `bazis_check_production_rules` (85 targeted mutations).

After exact dual-runtime Windows CI passes on the candidate commit, fast-forward `main` with expected-head lease (`81de390`) per owner direction. Keep private shop `ProductionProfile` files, customer PDFs, B3D outputs and tokens outside Git.

Next concrete steps: (1) integrate green `validation/hybrid-carcasses` into `main`; (2) run private BAZIS verification or test the full measured + compliance pipeline on a second real order item using a private shop profile JSON. See [status](docs/status.md).
