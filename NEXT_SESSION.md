# Development handoff — 2026-12-20

Owner approved [hybrid execution](docs/native-first-v2.md). Branch `validation/hybrid-carcasses`, `main` held at `81de390`. Commit `b3468fa` and follow-up pure verifier split (`mesh-collisions`, `xml-audit`, `catalog-fitting-check`, `panel-finish-geometry`, 77 targeted mutations) are local only; push `validation/hybrid-carcasses` and verify exact CI on Windows Node 22.14.0 and 26 before any integration.

Sanitized native API 9 findings are recorded in [native-api9-observations.md](docs/native-api9-observations.md). Pure geometry verifiers stay free of external dependencies so `MutationIntegrity.mjs` runs in the source-only sandbox.

Next concrete steps: (1) push and verify dual-runtime Windows CI on the candidate commit; (2) optionally run the prepared private V9 check in BAZIS and inspect its private receipt/XML; (3) encode verified workshop GOST rules in a dedicated deterministic profile module using explicit standard clauses (no guessed tolerances), then test the reusable pipeline on a second order item. See [status](docs/status.md).
