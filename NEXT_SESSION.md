# Development handoff — 2026-12-20

Owner approved [hybrid execution](docs/native-first-v2.md). Branch `validation/hybrid-carcasses`, `main` held at `81de390`. Commit `f464aea` passed [CI #202](https://github.com/01M/bazis-mcp/actions/runs/50657116530) on Windows Node 22.14.0 and 26 (384 tests, 77 mutations). Follow-up adds deterministic [GOST and shop ProductionProfile checks](docs/gost-rules.md) (`scripts/gost-rules.mjs`, 83 targeted mutations) and refreshed repository docs ([README.md](README.md), [docs/README.md](docs/README.md)).

Verify exact dual-runtime Windows CI on the new `validation/hybrid-carcasses` tip before any integration. All pure geometry and standards verifiers remain free of external dependencies so `MutationIntegrity.mjs` runs in the source-only sandbox.

Next concrete steps: (1) confirm local workshop `ProductionProfile` values (raw sheet bounds, stock core thicknesses, edge-bander minimum, shelf span rules) kept outside Git; (2) wire the pure verifiers and GOST checks into the reusable measured-order pipeline and validate on a second order item; (3) optionally run any pending private BAZIS draft check and keep production approval explicit. See [status](docs/status.md).
