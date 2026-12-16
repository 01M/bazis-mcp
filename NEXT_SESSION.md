# Development handoff — 2026-12-15

**SWARM integration checkpoint:** `6ada135` / CI #181: 270/270 tests and 45/45 mutations on both Windows runtimes, integrated. `97e75d1` / CI #179: 267/267 and 43/43, integrated. CI #183 rejected the production-inspection candidate because the extended synthetic decorator evaluated an existing lazy `GSize` accessor before imported children were decorated. The combined replacement uses property existence instead of invoking the accessor; it retains all validation gates and includes bulk donor admission, explicit rear16 intent, and read-only resume diagnostics. Require exact dual-runtime CI before integration. No fresh native acceptance or manufacturing approval; next operator handoff should group rear/front extension acceptance and inspect exact MOVENTO donor compatibility before any native mount.

Read [AGENTS.md](AGENTS.md), [status](docs/status.md), [Native First V2](docs/native-first-v2.md) and [roadmap A–E](docs/native-first-roadmap.md). Main is active; operator cabinet worktree is intentionally detached. Fetch and check out an exact CI-green revision; never switch main there, overwrite operator changes or force-push.

## Current native checkpoint

## Independent audit hardening — 2026-12-16

Four reported observations on main 218c61c were reviewed in source. Resident dispatch previously retained a valid hour-long grant even after the 30-second readiness timeout; now each request has its own 30-second start deadline, checked before claim, after claim, after native model load and on bridge readiness. Controller failure reserves the exclusive claim marker if not already won, writes a host stop marker and preserves the request. An in-flight synchronous native operation cannot be preempted; it remains uncertain and no reuse or retry is authorized. The batch stop marker is now observed before idle dispatch as well as extension acceptance. Native execution of this race was not reproduced; synthetic tests exercise expiry, revocation, claim cancellation and expiry during load on both routes.

Blind mode now requires strictly positive residual beyond 0.001 mm numerical tolerance on the actual drilling axis, including edge drilling; no new shop safety allowance is certified. Production projection and final private extension check the same invariant independently. Article positions may group identical local part profiles and machining, but differing size/material/contour/finish or local drilling under one position is rejected by section production projection and private extension independent acceptance. Conservative local comparison does not infer rotation/mirror equivalence or certify native shop grouping. V5 MCP job status carries frontAttachmentVerified=true and motionClearanceVerified=false only after scoped native evidence; legacy exact source revisions can omit the fields but still require full historical readback. Test coverage and mutation targets added. Exact dual-runtime CI required before main integration. No native rerun, publication or manufacturing approval.

Next operator work after CI: use one previously accepted numbered schemaVersion 5 model to export real native XML and compare it with Read-MoventoSpecification.ps1 -SectionWorkerId -SectionJobId (no changes to original B3D). Confirm the two remaining rear/front combination cases separately in one fresh revision-bound host, not the already accepted primitives. No further MOVENTO source admission without resolving width/stock mismatch.


## Historical rear16 extension independently accepted — 2026-12-15

Operator transcript confirms `HistoricalPrivateSectionExtensionEvidenceVerified` under verifier d953d36 / [CI #186](https://github.com/01M/bazis-mcp/actions/runs/49468227514), 276/276 tests and 48/48 mutations on both Windows runtimes, zero skipped. Original native source revision d8659f6; no native repeat. Original candidate bytes, reconstructed grant and script, native receipt, rejection evidence, complete geometry and drilling readback checked by the historical verification route. 1040×850×420 common carcass plus 16 mm overlay rear: 9 panels, 80 calculated bores, 8 bands, 5966 mm band length, 0 veneers. Rear native size [1040,850,16], all nine article positions distinct (1–9). Private inspection packet produced successfully. This accepts the private rear extension and its inspection data for this one scope, not a published worker artifact, manufacturing blanks, native production documents or engineering approval. Original stopped host remains non-reusable; no old markers changed. Evidence is the operator transcript, not remote inspection of private B3D. Do not repeat this rear-only case or either accepted hinged common carcass. Next: prepare exactly two fresh private rear extensions on the already verified one-front and two-front v5 outputs; expected totals 10 panels/90 bores and 11 panels/100 bores, respectively. Execute both on one fresh d953d36 resident host, independently verify both packets, stop on uncertainty. Use the exact CI-green code revision even if a subsequent documentation-only main commit exists. MOVENTO width/stock mismatch remains separate.


## Native hinged common carcass accepted; rear contour discrepancy — 2026-12-15

Exact revision `d8659f653bf6f9fa64e0873526e7b6d0fbaa1c76`, CI #184: 274/274 tests, 47/47 mutations on both Windows runtimes. Operator ran one fresh resident host. Two schemaVersion 5 jobs fully verified through native mounting, numbering, save/reopen and independent artifact gates: 1040×850×420, one outer front, two hinges, 9 panels/58 bores; 1148×900×450, two outer fronts, four hinges, 10 panels/68 bores. Both fixtureFree/positionsVerified/attachmentVerified/frontAttachmentVerified=true, remainingJobs=0, anchorRestored=true. No motion clearance, physical dowel mesh, manufacturing or engineering approval. Do not repeat these jobs.

The first private rear16 extension returned SectionExtensionCompleted, restored=true, nativeMountVerified=true, 9 panels/80 bores; native save/reopen completed. Independent acceptance rejected the unbanded rear contour: actual left line [0,0] -> [0,850], nominal expected reverse. Host stopped as designed, no publication or host reuse. Offline diagnostic on the exact reconstructed grant isolated the first mismatch. This candidate corrects only the analytic comparison of the four unbanded rear rectangle edges, requiring a one-to-one exact endpoint pair (either direction); retains strict actual indexed snapshots across numbering and reload, all source/finish/bores checks, adds regression and exhaustive reversal permutations plus mutation. Full historical independent read-only replay is still required; no re-run or alteration of the failed native request. Explicit historical CLI mode reconstructs the original d8659f6 native source/grant and checks the original native receipt/rejection, never writes a replacement acceptance receipt. Remaining new native cases: rear on both accepted hinged common carcasses. MOVENTO screening found 0/56 compatible pairs (four donors, fourteen openings); donor clear widths 767/817 mm vs existing 280–552 mm; source support Egger MDF16 with one veneer vs bare LAB-MDF16. Width adaptation and material/interface compatibility remain separate unresolved gates. No native export or production approval.

## Active integrated package

See [integrated package](docs/integrated-development-package.md), third package. Baseline 04fec4d / CI #174: 254/254 tests, 39/39 mutations on both Windows runtimes. Private rear16 and exact MOVENTO native extension code plus readback-derived production packet are candidates pending full Windows CI and grouped real native acceptance. No operator action yet; private extension candidates are not published worker artifacts.

Fourth candidate: independent private section extension evidence and exact trusted preparation reconstruction. See [integrated package](docs/integrated-development-package.md). CI #177 on 97d56c0: 265/265 tests, 42/42 mutations on both Windows runtimes, integrated before this candidate. No new native evidence. Continue resident integration only after independent evidence candidate CI.

Fifth candidate: resident host executes explicit private extension grants and waits for independent receipt before reuse; existing mixed batch supports private extension IDs. No native run yet. See [integrated package](docs/integrated-development-package.md).

Sixth candidate: private extension production inspection and independent full hinge subtree / panel-frame binding; no manufacturing or native export approval. See [integrated package](docs/integrated-development-package.md).

Seventh candidate: unified historical section evidence, explicit rear16 intent, bulk donor/opening admission and compact extension resume evidence. No native run. See [integrated package](docs/integrated-development-package.md).

## Latest accepted evidence

- **1f49c68 / [CI #165](https://github.com/01M/bazis-mcp/actions/runs/49444762544): 227/227 tests, 33/33 mutations on both Windows runtimes, zero skipped.** Integrated schemaVersion 4 shared-carcass native acceptance on exact revision: 1040×850×420 (8 panels/12 contacts/24 dowels/48 bores) and 1400×900×450 (12/20/40/80). Both verified, fixtureFree/positionsVerified/attachmentVerified=true, physicalMeshVerified=false, distinct B3D outputs, remainingJobs=0, anchorRestored=true. Explicit prepared section route and numbering boundary accepted. See [native record](docs/resident-acceptance-2026-12-15.md). No repeat of these cases or private calibration.

- **1cfab6e / [CI #143](https://github.com/01M/bazis-mcp/actions/runs/49429644110): 200/200 tests and 26/26 mutations on both Windows runtimes, zero skipped.** Validation branch passed before main integration. Native clean shared-carcass geometry accepted on exact SHA: 1000×800×400 (2 sections, 8 panels) and 1400×900×450 (4 sections, 12 panels), 0 calculated holes each, fixtureFree/positionsVerified=true, attachmentVerified=false, McpSectionDraftGeometryVerified, ResidentSessionVerified, anchorRestored=true. See [native record](docs/resident-acceptance-2026-12-15.md). Do not repeat either geometry-only layout.

- **74d2b60 / [CI #136](https://github.com/01M/bazis-mcp/actions/runs/49425047520): 190/190 tests, 24/24 mutations on Windows Node 22.14.0 and 26.** Historical generated regressions documented in [coverage ledger](docs/historical-property-coverage.md); not exhaustive proof of all defects.
- Native operator run on this exact revision: one new manually started resident host, two mixed hinged + MOVENTO layouts with same accepted source assets as earlier failed run, gaps 20/40 mm. Both verified, 29 panels and 358 calculated bores each, fixtureFree and positionsVerified true, independent source and artifact gates, distinct outputs. `McpCalibratedProjectVerified`, worker idle/remainingJobs=0, `ResidentSessionVerified`, anchorRestored=true.
- Explicit `calibrated-fine-v1`: original accuracy 0.02711263857781887 restored, verification accuracy 0.00903754619260629, originalAccuracyGeometryVerified=false. Accepted for this narrow policy/assets; not arbitrary mesh equivalence. See [native records](docs/resident-acceptance-2026-12-15.md) and [mesh resolution](docs/active-mesh-investigation.md). Do not repeat the six-mode or shaft probe or the two accepted layouts.
- Earlier 018d714 / CI #120: four resident sessions, eight successful jobs, four anchor restores (hinged 850/800 twice; MOVENTO 850/800; two hinged-only layouts); fifth mixed failure stopped that old host. Direct script-argument launch opened editor but did not execute; do not retry. Earlier clean depth and combined width/depth acceptance retained.
- Current host restored but liveness unknown. A ready marker is historical evidence, not liveness; hosts are revision-bound. `node scripts/SessionBrief.mjs` is read-only and available when local state matters. Do not resubmit failed/uncertain jobs or clear markers. No new operator action needed until next feature-sized native handoff. The most recent joined worker consumed both jobs and restored its anchor; do not assume the previous host is reusable.

## Active integrated package

See [integrated package](docs/integrated-development-package.md). Foundation accepted at 94f2d50 (CI #171, 240/240, 36/36). New candidate includes native outer fronts through the existing worker, combined bore/numbering/mesh evidence, explicit v5 XML projection, and exact MOVENTO opening transfer admission. No new native result; do not request operator work until grouped acceptance is ready. Exact validation CI is mandatory.

## Next feature-sized work

1. **Native shared-carcass component interfaces (A/B):** calibrated dowel contacts are natively accepted through the MCP worker. Next derive explicit opening/hinged-front interfaces, actual native hinge mounting and clearance evidence using the existing accepted hinge calibration and immutable local assets; no invented vendor coordinates or parallel CAD. Keep the v3/v4 scope and strict collision checks. Also establish actual native specification/part-list and drawing export against accepted joined B3D; distinguish calculated geometry/bores from verified blanks and shop approval.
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


Integration rule: executable candidates pass both Windows CI jobs and mutation checks on a validation branch before fast-forward main with expected SHA. No force pushes, no repeat of accepted native experiments. Detailed historical failures, corrections and evidence are retained in [testing](docs/testing.md), [reference joints](docs/reference-joints.md), [historical coverage](docs/historical-property-coverage.md) and [native record](docs/resident-acceptance-2026-12-15.md).
