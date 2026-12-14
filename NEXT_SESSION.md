# Development handoff

Updated 2026-12-14. **Start here, then read [status](docs/status.md), [AGENTS](AGENTS.md), and the relevant code.** All of [Native First V2](docs/native-first-v2.md) and the [A–E roadmap](docs/native-first-roadmap.md) is required, not optional.

## Baseline and constraints

- Work on `feat/offline-cabinet-plan`, not main. Latest verified implementation: `e2d085c8e73c54a19df85def3807dbf35d85f2a2`, [CI #99](https://github.com/01M/bazis-mcp/actions/runs/49238971511), 110 tests and 19/19 targeted mutations on each Windows Node version. Documentation-only commits can follow it; check exact revision CI for new code.
- Historical native acceptance: MOVENTO clean numbered width variants at b7855a3; hinged width at bb78da6; clean hinged seed Z at b961648; combined X/Z at 790840a. Do not rerun these merely to re-establish old primitives. Exact counts and scope: [status](docs/status.md).
- Current hardening is CI-verified, **not natively reaccepted**. Composition is still blocked. Private inputs, reference JSON, native XML, original B3D and clean seeds already exist; do not ask for duplicate exports. Detached worktree is intentional. Protect originals, no automatic retry after uncertain results. Approval flags stay false.

## Current maintenance

Shared local preparation, PowerShell operator helpers and native worker file-integrity helpers are consolidated without removing existing commands or changing accepted feature scope. This is a code reduction increment, not a new native acceptance. Verify exact revision CI and preserve the existing integrity/native blockers.

## Simplification decisions

CI #102 passed the shared preparer/operator refactors. All three native worker families now use one candidate-publication operation including durable completion reports, with cleanup on report failure. Single MOVENTO jobs use the single-width oracle without inventing a second dimension; legacy batches retain their distinct-width contract. Do not remove independent plan vs native checks, private input/output checks or accepted diagnostic workflows just to reduce LOC. CI #103 passed the publication/planning simplification. Native worker adapters share the scratch-document lifecycle, while separate geometry and scope rules remain. Native revalidation is still pending.

## Immediate implementation queue

1. Close the remaining test integrity gaps in [testing](docs/testing.md): exercise positive hinged and MOVENTO native-runtime control flow with stateful doubles (not just adapter stubs); bind composition source snapshots to independently registered plan/accepted evidence rather than solely fresh self-comparison; validate full elastic plane positions, weights and ranges against expectations; compare finish placement/identity and strengthen fault/mutation cases. Retain the 19-mutation gate and add targeted tests for new defect classes.
2. Resolve actual native MOVENTO profile discrepancy in mixed composition. Preserve strict geometry comparison; triangle fingerprinting is conservative and still needs native observation of API and coordinate-frame semantics. Diagnose the exact operation changing profile geometry and verify recovery without relying on history rollback across loads. No broad tolerance increase, hidden omission or guessed tessellation explanation.
3. Group the fresh native acceptance on the exact CI-passed code into a meaningful run, using existing private seeds. Confirm candidate reload, final output reload, native geometry, source bytes, durable job/provenance evidence, numbering and recovery. Collect compact failure reports rather than routine screenshots. **No manual launch requested at this checkpoint**; first finish the software work and specify the native run.
4. Continue roadmap A/B with reusable component contract and library, safe height adaptation (length-dependent correctors), native parametric section/joint schemes, variable internal layout and shared carcass. Do not split hinged/MOVENTO into new incompatible frameworks. Investigate actual native specification/drawing export and production profile in parallel; no production claim before engineer review.

## Native blocker detail

At ac2afda, even retaining MOVENTO as the base native document did not prevent the profile cross-section size discrepancy after hinged owner transfer. Earlier import direction failed as well. User saw an empty model; old history rollback was not verified. Recovery now attempts a hash-verified independent copy, but this behavior still requires native acceptance. The experimental envelope exception at 701d9d8 was removed. Strict geometry comparisons remain; analytic bounds and mesh evidence diagnose, never silently authorize a mismatch. See [status](docs/status.md) and [transfer history](docs/cabinet-native-transfer.md).

## Source map

| Area | Source |
| --- | --- |
| MCP / response contracts | `src/mcp-server.ts`, `src/bridge-client.ts`, `src/response-contract.ts`, `bridge/bazis-bridge.js` |
| Offline drafts | `src/cabinet-plan.ts`, `src/drawer-plan.ts` |
| Reference compilation / independent geometry | `scripts/reference-plan.mjs`, `bridge/inspect-order-reference.js` |
| Native adapters | `bridge/build-reference-movento.js`, `bridge/hinged-product.js`, `bridge/project-composition.js`, `bridge/cabinet-runtime.js` |
| Worker / provenance | `bridge/product-worker.js`, `scripts/product-worker-bundle.mjs`, `scripts/worker-artifact-evidence.mjs` |
| Local preparation / acceptance | `scripts/MoventoBatch.ps1`, `scripts/Prepare-HingedSeed.mjs`, `scripts/Prepare-HingedWorker.mjs`, `scripts/Prepare-MoventoBatch.mjs`, `scripts/Prepare-ProjectWorker.mjs`, `scripts/Run-ProductWorkerAcceptance.mjs` |
| XML | `scripts/Read-MoventoSpecification.ps1` |
| Regression / mutation | `tests/`, `test/`, `fixtures/native-project.mjs`, `scripts/MutationIntegrity.mjs`, `.github/workflows/ci.yml` |

Complete a functional increment with tests, exact revision CI, minimal operator actions and a compact update to this file and [status](docs/status.md). Preserve detailed historical evidence in its appropriate document; do not turn this handoff into another chronological log.
