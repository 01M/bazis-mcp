# Development handoff

Updated 2026-12-14. **Start here, then read [status](docs/status.md), [AGENTS](AGENTS.md), and the relevant code.** All of [Native First V2](docs/native-first-v2.md) and the [A–E roadmap](docs/native-first-roadmap.md) is required, not optional.

## Baseline and constraints

- Work on `main` by default (owner-approved migration from `feat/offline-cabinet-plan`). Latest verified implementation: `9f2b825686003acff85d2b229acccdc03a62340f`, [CI #115](https://github.com/01M/bazis-mcp/actions/runs/49383589086), 130/130 tests and 19/19 targeted mutations on each Windows Node version. Documentation-only commits can follow it; CI #105 passed on the final former feature-branch revision. Check exact revision CI for new code. The pre-migration main is preserved at `archive/main-before-native-first-v2`; the former feature branch is retained for history only.
- Historical native acceptance: MOVENTO clean numbered width variants at b7855a3; hinged width at bb78da6; clean hinged seed Z at b961648; combined X/Z at 790840a. Do not rerun these merely to re-establish old primitives. Exact counts and scope: [status](docs/status.md).
- Current hardening is CI-verified, **not natively reaccepted**. Composition is still blocked. Private inputs, reference JSON, native XML, original B3D and clean seeds already exist; do not ask for duplicate exports. Detached worktree is intentional. Protect originals, no automatic retry after uncertain results. Approval flags stay false.

## Current implementation decisions

CI #101–104 verified the shared local preparation/operator helpers, direct single-width MOVENTO planning, common native scratch-job lifecycle and candidate publication with completion reports. Existing commands, report formats and authorization scopes remain; native revalidation is pending. Reuse these implementations instead of adding parallel mechanisms. Separate geometry, independent validation and genuinely different legacy lab behavior remain justified; do not reduce LOC by weakening evidence or removing accepted functionality. See [testing](docs/testing.md) for the revision history and regression scope.

## Current capability increment

The hardcoded hinged + MOVENTO pair is replaced by a versioned local project definition: two explicitly authorized layouts, 2–4 ordered independent sections each, up to 8 registered immutable assets, repeated instances and chosen gap. Default v1 preparation remains compatible. Native runtime chooses its base independently of logical order and rechecks every installed component immediately after each import and transfer; no profile waiver. Source registration rejects failure reports and inconsistent inventories; operator checks section identity, source file hashes and exact placement. This is a bounded row layout, not shared carcass or new fitting design. CI #108 passed the layout increment; CI #109 passed the read-only local library discovery and independent multi-section artifact regressions (121 tests and 19/19 mutations per runtime). Fresh native acceptance is required; the MOVENTO profile discrepancy remains unresolved.

## Unattended session increment

A revision-bound resident host is implemented for a dedicated private anchor model. A same-revision host can be reused; the local Run command can attempt a fresh process via the documented vendor debugger's noDebug script argument when no ready host exists. Native observation at 6ffa811: direct JS argument opened BAZIS 2026.12.3 and host.js in the editor, but the startup model picker remained open and no ready handshake arrived. A subsequent launch was correctly denied because BAZIS was already running. No job ran. Direct startup is now opt-in via -Launch only; test resident reuse independently of startup. A manual initial launch is the fallback; subsequent `MoventoBatch.ps1 -Action Run -Worker` prepares a fresh grant, publishes one local data-only request, starts the existing typed MCP worker, performs acceptance and closes it, restoring the private anchor on verified healthy shutdown. No arbitrary script execution or automatic retries. The controller emits compact terminal evidence and records resident-result.json automatically; no manual report selection. CI #113–115 passed; actual direct launch and persistent native context/ContinueExecution/reload lifecycle need live verification. Do not infer headless, automatic cross-revision restart or zero initial setup. See [operator guide](docs/operator-guide.md).

## Immediate implementation queue

1. Close the remaining test integrity gaps in [testing](docs/testing.md): exercise positive hinged and MOVENTO native-runtime control flow with stateful doubles (not just adapter stubs); bind composition source snapshots to independently registered plan/accepted evidence rather than solely fresh self-comparison; validate full elastic plane positions, weights and ranges against expectations; compare finish placement/identity and strengthen fault/mutation cases. Retain the 19-mutation gate and add targeted tests for new defect classes.
2. Resolve actual native MOVENTO profile discrepancy in mixed composition. Preserve strict geometry comparison; triangle fingerprinting is conservative and still needs native observation of API and coordinate-frame semantics. Diagnose the exact operation changing profile geometry and verify recovery without relying on history rollback across loads. No broad tolerance increase, hidden omission or guessed tessellation explanation.
3. Group the fresh native acceptance on the exact CI-passed code into a meaningful run, using existing private seeds. Confirm candidate reload, final output reload, native geometry, source bytes, durable job/provenance evidence, numbering and recovery. Collect compact failure reports rather than routine screenshots. First prove the resident workflow with a known hinged case and two consecutive authorized sessions, without manual per-session launches. Use a single local `Run` command per session (the agent may execute it); separate this from the known mixed-composition blocker. Do not require the user to collect reports manually. Use the explicit private anchor and one manual host launch for this next native test; direct startup already failed. Do not retry the same CLI assumption or change global BAZIS autostart settings. The cabinet worktree must remain detached: use git fetch origin and git checkout --detach origin/main, not git switch main (main is occupied by the other worktree).
4. Continue roadmap A/B beyond the implemented bounded local layout/library slice: reusable semantic component contracts for internal geometry and connections, safe height adaptation (length-dependent correctors), native parametric section/joint schemes, variable internal layout and shared carcass. Do not split hinged/MOVENTO into new incompatible frameworks. Investigate actual native specification/drawing export and production profile in parallel; no production claim before engineer review.

## Native blocker detail

At ac2afda, even retaining MOVENTO as the base native document did not prevent the profile cross-section size discrepancy after hinged owner transfer. Earlier import direction failed as well. User saw an empty model; old history rollback was not verified. Recovery now attempts a hash-verified independent copy, but this behavior still requires native acceptance. The experimental envelope exception at 701d9d8 was removed. Strict geometry comparisons remain; analytic bounds and mesh evidence diagnose, never silently authorize a mismatch. See [status](docs/status.md) and [transfer history](docs/cabinet-native-transfer.md).

## Source map

| Area | Source |
| --- | --- |
| MCP / response contracts | `src/mcp-server.ts`, `src/bridge-client.ts`, `src/response-contract.ts`, `bridge/bazis-bridge.js` |
| Offline drafts | `src/cabinet-plan.ts`, `src/drawer-plan.ts` |
| Reference compilation / independent geometry | `scripts/reference-plan.mjs`, `bridge/inspect-order-reference.js` |
| Native adapters | `bridge/build-reference-movento.js`, `bridge/hinged-product.js`, `bridge/project-composition.js`, `bridge/cabinet-runtime.js` |
| Worker / provenance | `bridge/product-worker.js` (shared scratch lifecycle), `scripts/product-worker-bundle.mjs`, `scripts/worker-artifact-evidence.mjs` |
| Local preparation / acceptance | `scripts/local-preparation.mjs`, `scripts/operator-common.ps1`, `scripts/MoventoBatch.ps1`, `scripts/Prepare-HingedSeed.mjs`, `scripts/Prepare-HingedWorker.mjs`, `scripts/Prepare-MoventoBatch.mjs`, `scripts/Prepare-ProjectWorker.mjs`, `scripts/Run-ProductWorkerAcceptance.mjs` |
| XML | `scripts/Read-MoventoSpecification.ps1` |
| Regression / mutation | `tests/`, `test/`, `fixtures/native-project.mjs`, `scripts/MutationIntegrity.mjs`, `.github/workflows/ci.yml` |

Complete a functional increment with tests, exact revision CI, minimal operator actions and a compact update to this file and [status](docs/status.md). Preserve detailed historical evidence in its appropriate document; do not turn this handoff into another chronological log.
