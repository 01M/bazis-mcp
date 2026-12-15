# Development handoff — 2026-12-15

Read [AGENTS.md](AGENTS.md), [status](docs/status.md), [Native First V2](docs/native-first-v2.md) and [roadmap A–E](docs/native-first-roadmap.md). Main is active; operator cabinet worktree is intentionally detached. Fetch and check out an exact CI-green revision; never switch main there, overwrite operator changes or force-push.

## Latest accepted evidence

- **74d2b60 / [CI #136](https://github.com/01M/bazis-mcp/actions/runs/49425047520): 190/190 tests, 24/24 mutations on Windows Node 22.14.0 and 26.** Historical generated regressions documented in [coverage ledger](docs/historical-property-coverage.md); not exhaustive proof of all defects.
- Native operator run on this exact revision: one new manually started resident host, two mixed hinged + MOVENTO layouts with same accepted source assets as earlier failed run, gaps 20/40 mm. Both verified, 29 panels and 358 calculated bores each, fixtureFree and positionsVerified true, independent source and artifact gates, distinct outputs. `McpCalibratedProjectVerified`, worker idle/remainingJobs=0, `ResidentSessionVerified`, anchorRestored=true.
- Explicit `calibrated-fine-v1`: original accuracy 0.02711263857781887 restored, verification accuracy 0.00903754619260629, originalAccuracyGeometryVerified=false. Accepted for this narrow policy/assets; not arbitrary mesh equivalence. See [native records](docs/resident-acceptance-2026-12-15.md) and [mesh resolution](docs/active-mesh-investigation.md). Do not repeat the six-mode or shaft probe or the two accepted layouts.
- Earlier 018d714 / CI #120: four resident sessions, eight successful jobs, four anchor restores (hinged 850/800 twice; MOVENTO 850/800; two hinged-only layouts); fifth mixed failure stopped that old host. Direct script-argument launch opened editor but did not execute; do not retry. Earlier clean depth and combined width/depth acceptance retained.
- Current host restored but liveness unknown. A ready marker is historical evidence, not liveness; hosts are revision-bound. `node scripts/SessionBrief.mjs` is read-only and available when local state matters. Do not resubmit failed/uncertain jobs or clear markers. No new operator action needed until next feature-sized native handoff.

## Next feature-sized work

1. **Semantic component architecture (A/B):** first [shared-carcass section increment](docs/shared-carcass-components.md) implemented in existing cabinet planner and bounded native draft adapter; CI #140 passed (193/193, 24/24 on both runtimes); native pending. Named 2–4 openings, shared partitions and per-section shelves, independent placement admission, unresolved contact faces. No actual internal fittings/bores or fixture-free output yet. Next use existing modern worker/publication lifecycle for fixture-free new construction and actual local catalog/scheme evidence for a new native joint operation. No parallel CAD or family framework.
2. Keep positive full native hinged/MOVENTO runtime simulations, elastic metadata and finish placement checks, and native specification/drawing export investigation moving alongside the component work. The accepted mixed path uses separate sections, not a shared carcass. Height still blocked by length-dependent full-height correctors. Repeated assets/3–4 sections and mixed beyond calibrated policy remain unaccepted natively. Never generalize the calibration without evidence.
3. Group next native acceptance only when it verifies new behavior. Exact revision CI first; independent plan/geometry/bores/finish/numbering/save/reload/source integrity and explicit quality evidence. Preserve previous accepted workflows. Engineering/manufacturing and documentation approvals remain false; no measured throughput gain yet.

## Source map

| Need | File(s) |
| --- | --- |
| Native composition / mesh | `bridge/project-composition.js`, `bridge/mesh-composition-probe.js`, `bridge/mesh-accuracy-probe.js` |
| Native adapters | `bridge/build-reference-movento.js`, `bridge/hinged-product.js` |
| Independent planning / library | `scripts/reference-plan.mjs`, `scripts/local-project-definition.mjs`, `scripts/local-preparation.mjs` |
| Worker / resident controller | `bridge/product-worker.js`, `bridge/resident-host.js`, `scripts/Run-ResidentSession.mjs`, `scripts/resident-source-evidence.mjs`, `scripts/worker-artifact-evidence.mjs` |
| MCP / contracts | `src/mcp-server.ts`, `src/bridge-client.ts`, `src/response-contract.ts`, `bridge/bazis-bridge.js` |
| Operator / compact state | `scripts/MoventoBatch.ps1`, `scripts/operator-common.ps1`, `scripts/SessionBrief.mjs` |
| XML | `scripts/Read-MoventoSpecification.ps1` |
| Tests | `tests/`, `test/`, `fixtures/native-project.mjs`, `fixtures/property.mjs`, `scripts/MutationIntegrity.mjs` |

Keep minimized and generated regressions, strict mutation checks, local scope and private evidence. Finish each increment with an atomic commit, exact CI, compact native evidence if needed and updated handoff.

CI #138 on 087a448 failed TypeScript compilation before tests (unchecked indexed shelf identities). Candidate correction checks the support IDs and extends generated boundary tests. Do not start new executable work on a red baseline: verify the exact validation-branch candidate's full CI before main integration. Native accepted checkpoint 74d2b60 remains unchanged.


Next candidate: clean shared-carcass geometry-only worker under existing project IDs and resident lifecycle, zero calculated holes and explicit attachmentVerified=false. Verify complete validation branch CI, then integrate exact SHA. Group two new native layouts; do not repeat mixed acceptance. Actual internal native joint schemes remain the next engineering capability, not part of this geometry-only candidate.
