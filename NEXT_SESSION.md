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


Native private probe at 5915241 / CI #152 (210/210 tests, 29/29 mutations) stopped at stage=donor with "Actual dowel has no physical mesh"; operator log confirms restored=true. No mounting or candidate save reached. Existing composition snapshot explicitly permits native fasteners with empty triangle inventory and nonempty drilling definitions. Correction preserves the pinned donor representation rather than requiring an invented solid: for this exact dowel name, native fastener identity, nonempty hole definitions, and full native mesh evidence (including an empty inventory if actually observed) are required. The exact observed representation is compared on import, clone, numbering, commit, save and reopen; transitions between drilling-only and solid, loss of a source mesh, or changes in mesh/material/hash/definition count fail closed. Exact local hole definitions, pose, bounds, datum and calculated body/bore association checks remain unchanged. Reports separate nativeMountVerified (semantic mount and drilling, pending) from physicalMeshVerified (false for any drilling-only donor). No claim of physical solid geometry, strength, BOM or production approval. Fresh private probe only after exact candidate CI; do not erase consumed markers or retry the failed script.


## Native bare-MDF16 dowel calibration accepted — 2026-12-15

Exact revision `cdbf840fba40d987d66f2c12fac008d2fea2a071`, [CI #155](https://github.com/01M/bazis-mcp/actions/runs/49437278307): 212/212 tests, 30/30 mutations, zero skipped on both Windows Node 22.14.0 and 26; validation branch passed before fast-forward.

Operator's complete private probe report confirms DowelCalibrationCompleted, policy bare-mdf16-dowel8x30-v1, restored=true, nativeMountVerified=true, physicalMeshVerified=false, published=false, engineeringApproved=false, manufacturingBlankSizesVerified=false. This accepts the native cloning, positioning and drilling primitive, not a joined product worker or production release. The private 39702-byte candidate was committed, saved and natively reopened before verified base restoration. Both donor objects have zero triangles/surfaces and two hole definitions. All 24 clones preserve the exact drilling-only representation, native name Шкант 8х30, datumMode 3, and local hole definitions; native GSize is [32,8,8] mm (the drilling envelope, not evidence that the nominal 30 mm dowel is a 32 mm physical solid). Do not use this object alone to certify physical shape, procurement identity or strength.

On the existing 1000×800×400 eight-panel carcass, all twelve edge-to-face panel pairs contain two dowels at the observed 72/296 mm seam offsets, preserving the measured ±0.25 mm transverse offsets. The actual inventory includes 24 blind 8 mm diameter × 10 mm face bores and 24 × 22 mm edge bores (mode 2); missing=[], extra=[]. Independent offline audit of the supplied report checked every fitting has exactly two distinct panel associations, one bore of each depth, all twelve pairs have exactly two fittings, all 48 conservative bore boxes remain inside their reported panels and none overlap on a common panel. Minimum transverse residual material in that bounding-box check is 3.75 mm; this is geometric clearance only, not a structural or manufacturing rule.

| Panel | Native calculated bores |
| --- | ---: |
| Left side | 8 |
| Right side | 6 |
| Bottom | 6 |
| Top | 6 |
| Partition | 10 |
| Left shelf 1 | 4 |
| Left shelf 2 | 4 |
| Right shelf 1 | 4 |
| Total | 48 |

Panel positions are nonempty and unique (1–8); all dowels share native article position 12. Do not equate numbering with a native BOM or purchasing verification. The supplied report, not a remotely opened B3D, is the evidence; raw paths, hashes and source IDs remain private.

Next: refactor the accepted mounting/readback primitive into the existing authorized section worker with independent artifact verification and native publication lifecycle. Keep geometry-only v3 behavior intact. Use explicit locally authorized joint policy, immutable pinned donor and calibration evidence; no blanket relaxation of strict thickness transfer or arbitrary 3D-mesh exemptions. Reject unresolved, unsupported or colliding contacts before native writes. Test different dimensions and asymmetric shelf heights with collision-negative cases; the fixed calibration's 72/296 sites are not a universally approved spacing rule. Group new native acceptance only for the integrated worker, not a repeat of the private probe. Real material/stock, other hardware, front/drawer composition, production documents and engineering approval remain open.


## Integrated calibrated shared-carcass worker (candidate)

Reuse the accepted cdbf840 private calibration candidate as a pinned bare-MDF16 native donor, not a new unverified transition from veneered stock. A local definition schemaVersion 2 has exactly specs (two distinct existing section specs), jointPolicy "calibrated-dowel8x30-v1", and calibrationDirectory (the explicitly chosen successful joint-probe directory under BazisMcpLab). Existing schemaVersion 1 remains geometry-only. The preparation command independently replays all 24 accepted fitting poses, 48 actual bores and eight panel contours from the full local calibration report, checks exact cdbf840 manifest provenance and candidate bytes, then copies the candidate and report into the local worker grant. No additional customer export or probe.

New MCP plan schemaVersion 4 binds calibrationId, jointPolicy, contacts, fittings and calculatedHoles; attachmentVerified=false until execution. All required edge-to-face contacts are derived from independently validated panel geometry; two measured seam sites 72/296 mm and the observed transverse offset are used only within this explicit calibrated diagnostic policy. Strict bare-to-bare transfer, complete circular bore clearance and combined volume checks reject short seams and colliding opposite-side bores before native writes. Runtime separately derives contacts, positions, bore envelope, expected native frame, inventory and conflicts. The existing native cabinet worker shares the actual accepted mounting/reading helper with the private probe. It verifies the pinned donor, creates new panels, imports and clones the selected native fittings, checks exact native hole definitions, bounds, pose, representation, calculated bore/body associations, numbering, commit, candidate and final reopen, and existing exclusive publication/recovery. The operator-side artifact checker independently recompiles from the hash-bound local calibration report, checks both B3D hashes and both native reports. New successful status: McpCalibratedSectionJointsVerified, attachmentVerified=true and physicalMeshVerified=false. This means verified native drilling-only objects, not physical solids, general strength, spacing approval, true shop materials, manufacturing blanks or production release. The v3 geometry-only worker remains unchanged in scope.

Tests exercise both native paths with independent line/box drilling calculation in the stateful API double, two distinct queue jobs, donor corruption, import representation changes, wrong association, omitted holes, numbering/save/reopen/report failures and recovery, generated geometry, collisions and exact response/artifact evidence. Two added targeted mutations cover the attachment gate and combined partition collision gate; source-only mutation tests import no compiled planner. Preliminary replay ran 24 test bodies using actual JS source and substitutes for Node modules and compiled planner; this is not full Windows CI. Exact validation branch CI and grouped real resident acceptance remain required before claiming integrated native success. Do not rerun the accepted private calibration.
