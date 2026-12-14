# Development handoff

Updated 2026-12-15. **Start here, then read [status](docs/status.md), [AGENTS](AGENTS.md), and the relevant code.** All of [Native First V2](docs/native-first-v2.md) and the [A–E roadmap](docs/native-first-roadmap.md) is required, not optional.

## Baseline and constraints

- Work on `main` by default (owner-approved migration from `feat/offline-cabinet-plan`). Latest native-accepted hinged resident implementation: `018d7148286bb24ac0711b05d993894af6dcf503`, [CI #120](https://github.com/01M/bazis-mcp/actions/runs/49406095564), both Windows runtimes passed including mutation gate. Documentation-only commits can follow it; CI #105 passed on the final former feature-branch revision. Check exact revision CI for new code. The pre-migration main is preserved at `archive/main-before-native-first-v2`; the former feature branch is retained for history only.
- Historical native acceptance: MOVENTO clean numbered width variants at b7855a3; hinged width at bb78da6; clean hinged seed Z at b961648; combined X/Z at 790840a. Do not rerun these merely to re-establish old primitives. Exact counts and scope: [status](docs/status.md).
- Current hardening and resident reuse are natively reaccepted for four hinged width jobs, two MOVENTO width jobs and two hinged-only row layouts. Mixed composition remains blocked/unverified. Private inputs, reference JSON, native XML, original B3D and clean seeds already exist; do not ask for duplicate exports. Detached worktree is intentional. Protect originals, no automatic retry after uncertain results. Approval flags stay false.

## Current implementation decisions

CI #101–104 verified the shared local preparation/operator helpers, direct single-width MOVENTO planning, common native scratch-job lifecycle and candidate publication with completion reports. Existing commands, report formats and authorization scopes remain; native revalidation is pending. Reuse these implementations instead of adding parallel mechanisms. Separate geometry, independent validation and genuinely different legacy lab behavior remain justified; do not reduce LOC by weakening evidence or removing accepted functionality. See [testing](docs/testing.md) for the revision history and regression scope.

## Current capability increment

The hardcoded hinged + MOVENTO pair is replaced by a versioned local project definition: two explicitly authorized layouts, 2–4 ordered independent sections each, up to 8 registered immutable assets, repeated instances and chosen gap. Default v1 preparation remains compatible. Native runtime chooses its base independently of logical order and rechecks every installed component immediately after each import and transfer; no profile waiver. Source registration rejects failure reports and inconsistent inventories; operator checks section identity, source file hashes and exact placement. This is a bounded row layout, not shared carcass or new fitting design. CI #108 passed the layout increment; CI #109 passed the read-only local library discovery and independent multi-section artifact regressions (121 tests and 19/19 mutations per runtime). Fresh native acceptance is required; the MOVENTO profile discrepancy remains unresolved.

## Resident session acceptance

Native acceptance 2026-12-15: revision `018d7148286bb24ac0711b05d993894af6dcf503`, [CI #120](https://github.com/01M/bazis-mcp/actions/runs/49406095564) passed on both Windows runtimes. BAZIS 2026.12.3/API 9, one manually launched private resident host, two consecutive independent hinged sessions at 850 and 800 mm. Each of four jobs reported verified, fixtureFree and positionsVerified true, with 16 panels, 78 joinery, 184 calculated holes, 2 doors, 6 shelves and 12 hinges. Both workers returned idle, and both controllers emitted ResidentSessionVerified with anchorRestored true. No intervention between sessions. Engineering and manufacturing blank approval remain false. Direct application/script startup, cross-revision reuse, MOVENTO and mixed composition remain outside this acceptance.

The 340e20b editor-file comparison found only JSDoc CRLF/indentation differences. The fixed verifier passed the existing file read-only, then a newly prepared 018d714 host completed both sessions. Keep that running host and exact detached checkout for the next native tests; documentation-only commits do not require restarting it. Direct JS argument opened the editor and startup model picker but did not execute the host. Do not retry that assumption, bypass provenance, or claim headless launch. See [operator guide](docs/operator-guide.md).

Continuation on the same 018d714 resident host: MOVENTO widths 850/800 both verified (13 panels, 76 joinery and 174 calculated holes each); then two hinged-only version-2 row layouts [850,800] at gap 20 mm and [800,850] at gap 40 mm both verified (32 panels and 368 calculated holes each). Both workers returned idle, both sessions reported ResidentSessionVerified and anchorRestored true. Total: four sessions, eight successful jobs, all on the same native host. Mixed hinged+MOVENTO, repeated assets, 3–4 sections, shared carcasses and engineering/manufacturing approval remain unverified.

## Immediate implementation queue

1. Close the remaining test integrity gaps in [testing](docs/testing.md): exercise positive hinged and MOVENTO native-runtime control flow with stateful doubles (not just adapter stubs); bind composition source snapshots to independently registered plan/accepted evidence rather than solely fresh self-comparison; validate full elastic plane positions, weights and ranges against expectations; compare finish placement/identity and strengthen fault/mutation cases. Retain the 19-mutation gate and add targeted tests for new defect classes.
2. Resolve actual native MOVENTO profile discrepancy in mixed composition. Preserve strict geometry comparison; triangle fingerprinting is conservative and still needs native observation of API and coordinate-frame semantics. Diagnose the exact operation changing profile geometry and verify recovery without relying on history rollback across loads. No broad tolerance increase, hidden omission or guessed tessellation explanation.
3. Use the already-running 018d714 host for the next native acceptance: mixed hinged + MOVENTO composition with the two freshly accepted families, using explicit source directories. Preserve strict geometry checks and inspect the first precise failure. Do not repeat accepted hinged width/resident cycles. Keep the cabinet worktree detached on the host's exact revision; no checkout of main or new host for documentation-only changes. No manual report selection or automatic retries.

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

Mixed composition at 018d714 / CI #120 failed before publication, stage hinged-root-import, job accept-8169239a362142bba1e4ebf5eb3cd255, worker movento-worker-06d1bc9b7984489d934040301045e28b. Recovery reopened-base-verified; host correctly stopped reuse. Profile 2/1/1 is the TIP-ON BLUMOTION synchronization shaft, single circle radius 3.5 mm, depth 550 mm, unchanged contour/material/pose. Native mesh 44 triangles to 24, 3 surfaces both. Bounds 7 × 7 to 6.65339103765848 × 6.824495385272767 mm exactly match the axis-aligned bounding dimensions of a regular inscribed 7-gon with one vertex on +X (r*(1+cos(pi/7)), 2*r*cos(pi/14)); standard closed 12-gon and 7-gon prisms yield 44 and 24 triangles. Strong evidence of a tessellation change, not yet proof of all mesh vertices/topology or preservation of manufacturing semantics. Official API documents TObject3D.DS, TDesigner3D.ModelAccuracy (0.001–1), TFurnArticle.BuildAccuracy and TObject3D.Build. Probe temporary ModelAccuracy on isolated copies, restore setting, compare original exact mesh fingerprint, no save or publication. Do not waive strict mismatch. See https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html.
