# Development handoff — 2026-12-15

Read [AGENTS.md](AGENTS.md), [status](docs/status.md), [Native First V2](docs/native-first-v2.md) and [roadmap A–E](docs/native-first-roadmap.md). Main is active; operator cabinet worktree is intentionally detached. Fetch and check out an exact CI-green revision; never switch main there, overwrite operator changes or force-push.

## Latest accepted evidence

- **1cfab6e / [CI #143](https://github.com/01M/bazis-mcp/actions/runs/49429644110): 200/200 tests and 26/26 mutations on both Windows runtimes, zero skipped.** Validation branch passed before main integration. Native clean shared-carcass geometry accepted on exact SHA: 1000×800×400 (2 sections, 8 panels) and 1400×900×450 (4 sections, 12 panels), 0 calculated holes each, fixtureFree/positionsVerified=true, attachmentVerified=false, McpSectionDraftGeometryVerified, ResidentSessionVerified, anchorRestored=true. See [native record](docs/resident-acceptance-2026-12-15.md). Do not repeat either geometry-only layout.

- **74d2b60 / [CI #136](https://github.com/01M/bazis-mcp/actions/runs/49425047520): 190/190 tests, 24/24 mutations on Windows Node 22.14.0 and 26.** Historical generated regressions documented in [coverage ledger](docs/historical-property-coverage.md); not exhaustive proof of all defects.
- Native operator run on this exact revision: one new manually started resident host, two mixed hinged + MOVENTO layouts with same accepted source assets as earlier failed run, gaps 20/40 mm. Both verified, 29 panels and 358 calculated bores each, fixtureFree and positionsVerified true, independent source and artifact gates, distinct outputs. `McpCalibratedProjectVerified`, worker idle/remainingJobs=0, `ResidentSessionVerified`, anchorRestored=true.
- Explicit `calibrated-fine-v1`: original accuracy 0.02711263857781887 restored, verification accuracy 0.00903754619260629, originalAccuracyGeometryVerified=false. Accepted for this narrow policy/assets; not arbitrary mesh equivalence. See [native records](docs/resident-acceptance-2026-12-15.md) and [mesh resolution](docs/active-mesh-investigation.md). Do not repeat the six-mode or shaft probe or the two accepted layouts.
- Earlier 018d714 / CI #120: four resident sessions, eight successful jobs, four anchor restores (hinged 850/800 twice; MOVENTO 850/800; two hinged-only layouts); fifth mixed failure stopped that old host. Direct script-argument launch opened editor but did not execute; do not retry. Earlier clean depth and combined width/depth acceptance retained.
- Current host restored but liveness unknown. A ready marker is historical evidence, not liveness; hosts are revision-bound. `node scripts/SessionBrief.mjs` is read-only and available when local state matters. Do not resubmit failed/uncertain jobs or clear markers. No new operator action needed until next feature-sized native handoff.

## Next feature-sized work

1. **Actual native joint schemes (A/B/C):** shared carcass geometry is now natively accepted. Investigate existing native scheme/catalog APIs and local accepted reference fitting evidence, derive a bounded real panel-to-panel mounting contract and independent bore association. First target the actual four carcass corner joints and partition/shelf contact faces with verified hardware and realistic material thickness; explicit unsupported contacts remain unresolved. Never infer vendor coordinates or certify structural strength from native hole counts. Reuse section worker/publication and independent plan evidence; no parallel CAD or family framework. Group next native acceptance only for genuinely new mounting behavior. 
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


Integration rule: executable candidates pass both Windows CI jobs and mutation checks on a validation branch before fast-forward main with expected SHA. No new operator action until the next feature-sized native handoff. Historical failures #138 and fixes are documented in testing and property coverage; native checkpoint 1cfab6e is now accepted for geometry-only shared carcasses.

Next candidate: [reference joint evidence](docs/reference-joints.md), read-only discovery from accepted local hinged/MOVENTO plans and strict rigid transfer compiler. Verify candidate CI before integration. Then run `node scripts/Inspect-ReferenceJoints.mjs` once on the operator checkout; no new native launch or exports. Use measured compatibility and bore patterns to select the actual next native fitting route; no native mounting has yet been integrated.

CI #147 on validation/reference-joints failed module parsing (duplicate b declaration); correction also isolates synthetic JSON evidence. Six new test bodies and both targeted mutations replayed in strict V8 with a substitute harness before push. Await actual full Windows CI on correction SHA before main integration. Main remains e5a3252, CI #145, native clean checkpoint 1cfab6e.

Local reference joint report at f720953, CI #148 (206/206 tests, 28/28 mutations on both Windows runtimes): 78 hinged/76 MOVENTO fittings examined; 8/12 eligible, all Шкант 8х30 with 8 mm blind bores 10/22 mm. Zero exact bare 16 mm compatible occurrences; 16 eligible with 16.5 mm physical thickness/one veneer and 4 with 17 mm/two veneers. Actual source names, normalized patterns and counts only; no customer geometry committed. New candidate: one private native bare-MDF16 calibration on the already accepted eight-panel draft, 12 contacts × two donor dowels (observed seam offsets 72/296 mm), 48 expected bores. Existing strict transfer unchanged. Verify exact CI before one operator launch; no production publication. See [reference joints](docs/reference-joints.md).
CI #151 at 7d913df: 209/209 ordinary tests on both runtimes; mutation baseline blocked by compiled dependency absent from source-only sandbox. Correction separates pure dowel transfer tests from integration, preserves the original 29 mutation definitions/expected failures, adds actual sandbox subprocess regression. Exact correction CI must pass before integrating or asking operator to launch private calibration. Main remains f720953. No native calibration yet.
