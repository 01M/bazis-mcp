# Testing and evidence integrity

## Automated gates

```powershell
npm test
npm run test:mutations
```

The first command compiles strict TypeScript and runs Node test suites; the second runs `scripts/MutationIntegrity.mjs` against a temporary copy. CI uses Windows Node 22.14.0 and 26, with both commands mandatory in [.github/workflows/ci.yml](../.github/workflows/ci.yml). CI never launches licensed BAZIS. Synthetic tokens, temporary directories and OS-assigned test ports are used; no customer geometry or real local bridge access.

Each Windows job starts the mutation runner alongside the full suite after dependency installation. The workflow waits for both exit codes and fails if either command fails. Only the full suite builds and uses `dist`. The mutation runner runs each complete target file once before editing and checks that every named regression passed exactly once in TAP. Each individual mutant runs its assigned test in a fresh process with an anchored, escaped name filter. A skipped, missing or ambiguous regression cannot establish the expected failure. To inspect CI, check both command exits, the full suite totals and the mutation summary in each job.

Code baseline [9f2b825](https://github.com/01M/bazis-mcp/commit/9f2b825686003acff85d2b229acccdc03a62340f), [CI #115](https://github.com/01M/bazis-mcp/actions/runs/49383589086): 130/130 tests on each runtime, 19/19 targeted mutations killed. Both jobs succeeded. A later documentation revision does not constitute a native retest.

## Preparation regression

The shared local preparation helper is exercised against real temporary files for canonical paths, bounded reads, link rejection where required, exclusive model/script publication, correct adapter bundle selection and session evidence. All historical preparer entrypoints remain. No actual BAZIS model is used by these tests. Windows operator regression checks parse the dependent PowerShell commands and exercise common local report selection, optional exact source hash, manifest selection and invariant dimension formatting.

## What the suites establish

| Area | Test coverage and limit |
| --- | --- |
| Offline geometry | Cabinet and TANDEM drafts, reference-derived MOVENTO and hinged plans, incremental vs absolute width oracle, depth/combined cases, bounds/contours/rigid pose/bore invariants. Bounded geometry, not universal design or load approval. |
| Transport | Synthetic native bridge in VM, real HTTP client and MCP stdio against a mock bridge; strict contracts, context, lifecycle, authorization, error handling. |
| Native worker queue | Exact dimensions/recipe, duplicate ID and scope, valid evidence, durable status, expiry, failure. |
| Native adapter dispatch | Actual adapters share the scratch-job lifecycle and run with a synthetic filesystem and stubbed native runtimes. Two sequential jobs per family, distinct outputs, location and status evidence, wrong current document, changed source bytes, missing output and invalid inspection are tested. Full positive hinged/MOVENTO runtime behavior still lacks a stateful end-to-end harness. |
| Mixed composition | Actual composition function exercised against stateful synthetic objects, ownership, translation, drilling, numbering, serialization, candidate/final reload, failure recovery. Same-envelope mesh changes and raw vertex/material fingerprint tested. This is not a CAD/BAZIS mesh simulator. |
| Publication / provenance | Real temporary filesystem tests of the common candidate publication, including candidate/final reload and completion-report failures, exclusive publication and hash-checked cleanup; script revision/fingerprint, durable record and artifact evidence tests. |
| XML | Synthetic XML with local bore coordinates/direction, mode, diameter, blind depth, material code and finish counts; DTD disabled. Real historical XML evidence is separate. |
| Mutation gate | Specific historical surviving defects must trigger the named behavioral test, not a syntax error or unrelated suite failure. |

Relevant paths: `tests/reference-plan.test.mjs`, `tests/hinged-depth.test.mjs`, `tests/product-worker.test.mjs`, `tests/native-worker-adapters.test.mjs`, `tests/project-composition.test.mjs`, `fixtures/native-project.mjs`, `tests/native-publication.test.mjs`, `tests/worker-artifact-evidence.test.mjs`, `tests/native-specification.test.mjs`, `tests/production-positions.test.mjs`, and transport/contract suites.

## Targeted mutation catalogue

The audit of 701d9d8 found 19 surviving targeted mutations and 11 malformed inputs/states. The current mutation catalogue is in [MutationIntegrity.mjs](../scripts/MutationIntegrity.mjs). It requires a green baseline, exact unique mutation targets and the expected named failing test. The temporary source is restored; missing/ambiguous targets or a survived mutation fail CI. Review mutations when code changes; do not simply remove failing targets.

| Defect class | Cases |
| --- | --- |
| Composition | no-op, skip import, skip reload, skip recovery, skip comparisons, skip drilling, skip numbering |
| Worker | disabled project adapter, disabled product adapter, dropped depth, dropped recipe, dropped durable status |
| Depth oracle | stale bounds, corrupted rigid basis, drill mode, drill dimensions, opening width |
| Other | hinged runtime no-op (negative preflight), disabled position comparisons |

19/19 is detection of this finite set, not a global mutation score or proof that all faults are covered. The hinged no-op mutation is detected via a negative entry check; it does not prove a successful native hinged path.

## Integrity changes since the audit

| Revision / CI | Evidence |
| --- | --- |
| 59aa8d9 / #92 | Strict verified result gate, independent depth checks, no profile-envelope waiver, stronger XML and position checks |
| 0ebf403 / #93 | Stateful composition harness and private candidate publication |
| 27ef3dd / #94 failed | New test infrastructure bugs (incomplete fixture and recursive Node discovery), corrected without removing gates |
| 89b96d6 / #95 | Adapter tests and 19/19 mutation gate pass |
| 94707d2 / #96 | Prepared source/script provenance and durable artifact checks |
| 4aaf1b3 / #97 | Stronger hinged geometry, MOVENTO evidence v2, local XML drilling |
| cab88ff / #98 | Candidate publication and recovery for all worker families |
| e2d085c / #99 | Native triangle evidence and same-envelope mesh regression |
| 505b3df / #101 | Shared local preparation, bundle/session assembly and native worker file checks |
| ee42a44 / #102 | Shared PowerShell preparation and report selection, regression tests |
| 616015a / #103 | One candidate publication including completion reports; direct single-width planner equivalent to the batch oracle |
| 972531c / #104 | Shared scratch-job lifecycle; two sequential jobs per family and rejection of changed input/current context |

The earlier experimental analytic profile-envelope acceptance at 701d9d8 was explicitly removed; diagnostic comparison does not imply equality.

## What a successful worker result must demonstrate

Authorization and immutable input → independent plan → live native inspection → numbering/check → history commit → private candidate save → candidate native reopen and semantic checks → exclusive publication → final native reopen and checks → completion reports → adapter output/source/context checks → durable verified state. Operator acceptance independently reads actual model bytes and matching local plan/reports; verifies prepared script hash, revision and implementation fingerprint. Reports are not a cryptographic attestation and cannot independently prove unobserved native geometry. A missing report, failed publication, mismatched source, unverified recovery or unknown outcome cannot become accepted just because a file exists. All worker families use the same publication gate; report failure inside it triggers attempted recovery and hash-checked output cleanup. Later adapter or durable queue-record failures can leave a file, but cannot produce an accepted job. No claim of atomic multi-file publication or guaranteed recovery.

Provenance is from a trusted local operator, not remote authentication of the script. Legacy standalone lab saves have separate manual reopen semantics; see [mutation design](mutation-design.md). The latest native tests are not performed by CI; [native acceptance](archive/native-acceptance.md) describes the next grouped gate.

## Remaining integrity work

- Positive full native runtime simulations for hinged and MOVENTO, including real control flow, fresh native output checks and operation failure paths; current adapter tests stub those two runtimes.
- Source-oracle binding for mixed composition (independently registered plan and accepted native evidence, not only initial live snapshot), including complete component hierarchy and machining.
- Full elastic-plane positions/weights/ranges/readback validation, finish placement and material identity; expand fault and mutation suites as coverage grows.
- Actual API 9 mesh fingerprint availability and coordinate frame/tessellation behavior, real profile discrepancy root cause, and native recovery. No tolerance waiver.
- Fresh native acceptance for hardened implementations, actual numbered XML export and manufacturing/engineering evidence. See [status](status.md) and [roadmap](native-first-roadmap.md).

Do not treat passing tests, a matching SHA, count or screenshot as manufacturing approval. Engineering and blank sizes remain unapproved.

CI #108 passed on both runtimes (119/119 tests, 19/19 targeted mutations). Version-2 row composition tests exercise 2–4 sections, repeated assets, both base-family choices and exact per-instance placement on the stateful double. CI #109 passed (121/121 tests and 19/19 targeted mutations on both runtimes). Additional local registry and operator artifact regressions cover actual temporary source files, failure records, source digests, repeated section identity and per-section inventory/gap. Native validation remains pending.

CI #115 passed (130/130 tests, 19/19 original targeted mutations on each runtime). Resident host regressions exercise two local sessions in one host, anchor restoration, changed grant/script/model, stale revision, consumed grant, wrong native context, missing independent receipt and uncertain worker outcome. Windows launcher tests use a mocked process to verify exact script argument and refusal of existing processes or modified code; no actual BAZIS launch in CI. The controller gathers compact local failure diagnostics without resubmission.

Native acceptance 2026-12-15: revision `018d7148286bb24ac0711b05d993894af6dcf503`, [CI #120](https://github.com/01M/bazis-mcp/actions/runs/49406095564) passed on both Windows runtimes. BAZIS 2026.12.3/API 9, one manually launched private resident host, two consecutive independent hinged sessions at 850 and 800 mm. Each of four jobs reported verified, fixtureFree and positionsVerified true, with 16 panels, 78 joinery, 184 calculated holes, 2 doors, 6 shelves and 12 hinges. Both workers returned idle, and both controllers emitted ResidentSessionVerified with anchorRestored true. No intervention between sessions. Engineering and manufacturing blank approval remain false. Direct application/script startup, cross-revision reuse, MOVENTO and mixed composition remain outside this acceptance.

Session-resume tooling: CI compiles both complete generated diagnostic bundles and verifies their selected entrypoint without executing native code; tests read-only summary on isolated local records, preserving actual numeric accuracy and explicit unknown liveness. These checks do not prove native probe behavior. Use existing full-probe report before another operator launch.

Independent composition source gate: registered local assets now carry the accepted plan and native reload inspection inside the private grant. Before any import, the native snapshot must match semantic identities, expected panel material/contours/axes/edge/veneer placement, rigid fittings, original calculated bore associations, root/elastic evidence and (MOVENTO) accepted runner geometry. This is additive to strict full snapshot comparisons and publication gates; it does not certify mesh equivalence or resolve the pending mixed probe. Synthetic regression cases cover both families and a consistent initial-source corruption; mutation gate adds bypass-source-oracle. No B3D changes or fresh native acceptance yet.

## Historical defect properties

See [historical property coverage](historical-property-coverage.md). Keep minimized fixed regressions and mutation gates. Each new bug fix must add a generated invariant where the defect can be modeled offline, or explicitly record the native-only reproducer, evidence gap and planned native acceptance. Replay with `$env:BAZIS_PROPERTY_SEED='12648430'; npm test`. This runner is deterministic and dependency-free; it does not shrink failing cases automatically. CI is not evidence of licensed native BAZIS behavior.

CI #133 on aced869 passed 167 tests and 22 targeted mutations on Windows Node 22.14 and 26. The next increment adds generated resident sequences, artifact bytes, source association, catalog matching, exact depth admission, calibrated lifecycle, PowerShell XML and locale checks. Exact new revision CI is required; no fresh native BAZIS evidence.

CI #134 on 4e37053 passed 177 tests (Node 22.14 log), both Windows runtimes and 22/22 targeted mutations. Third increment covers one-shot lab sequences, local registry/report selection, catalog fallback, XML mutations, numbering settings, adapter dispatch and mutation-runner integrity. Two new catalog mutation targets exercise the generated invariants directly. New exact CI is required; native acceptance remains separate.

The generated startup and prepared cabinet route tests exercise the real local gates with simulated processes/fixtures only. They do not establish native direct startup compatibility.

CI #136 on 74d2b60: 190/190 tests and 24/24 targeted mutations on both Windows runtimes, no skipped tests. The operator selection property now compares cardinality before content and reports the failing fixture/seed. Actual native calibrated mixed acceptance on the same revision passed two layouts; see [native record](archive/resident-acceptance-2026-12-15.md). This is separate evidence, not CI execution of BAZIS.

Shared-carcass section increment adds fixed exact 1000 mm example, generated non-overlap/contact/section geometry properties, real MCP stdio planning and independent native placement admission property. Native cabinet path not freshly accepted; verify exact CI before local handoff.

CI #138 (087a448) failed at the TypeScript build on both runtimes: five indexed shelf ID reads were possibly undefined under noUncheckedIndexedAccess. The correction validates both support identities explicitly and extends the generated section property to bind every opening to existing floor/ceiling panel identities and exact Y faces. Strict compiler settings remain unchanged. Candidate must pass full Windows matrix (including mutation integrity) on a validation branch before main integration. From this increment, all executable changes use this pre-integration gate rather than discovering failures on main.


CI #140 on e2d2b91 passed 193/193 and 24/24. Clean draft worker changes add explicit no-attachment plan/response, generated admission and detailed artifact checks. Full candidate validation branch CI required before main; no native evidence yet.

Stateful clean-section runtime double creates real adapter objects and bands, removes pinned fixture projection, runs numbering, native calculation, commit, save, candidate and published reload with distinct mock wrappers; fault matrix checks fail-closed recovery. Two new targeted mutations disable numbering and unexpected-drilling checks. Independent artifact property uses real compiled plan and actual adapter readback from the double. These are not real BAZIS runs.

CI #143 on 1cfab6e: 200/200 tests, 26/26 targeted mutations, zero skipped on both Windows runtimes. Validation branch passed before main integration. Native clean section geometry accepted on the same revision: two layouts, 8 and 12 panels, 2 and 4 sections, no fixtures or calculated holes, numbering and independent publication/reload passed, anchor restored. See [native record](archive/resident-acceptance-2026-12-15.md). This is separate native evidence, not CI execution of BAZIS. Actual joint schemes and engineering approval remain open.

Reference joint evidence tests: synthetic accepted MOVENTO report with actual-style fitting pose, two body bores, opposite-side/partition rotation, corrupted report rejection, generated thickness/contact/clearance/identity invariants and targeted mutation checks. Candidate CI pending; synthetic data do not establish which donor fittings exist locally or native mounting.

Generated joint-set conflict checks include opposite-side holes on a single shared partition; they distinguish separated sites from intersecting blind machining volumes. No automatic hardware selection or spacing rule is implied.

CI #147 (8782eef) failed on both runtimes before the new module's tests could load: duplicate binding `b` in transferReferenceJoint. Fix names the fitting bounds distinctly. Pre-integration pure-JS replay also exposed an aliasing defect in the synthetic source: the test accidentally shared the same point array between fitting pose and calculated bore records, unlike separate serialized local reports. Fixture now round-trips JSON to eliminate cross-record aliases. All six new test bodies, including 224 generated cases, and both new mutation targets passed a strict V8 replay using the actual source and a substitute assertion/clone harness (not Node's complete test runner or Windows CI). Exact full Windows CI still required before main integration.

CI #148 on f720953 passed 206/206 and 28/28 both Windows runtimes. Actual read-only local donor evidence confirms 20 eligible observed dowels, zero exact bare-16 mm matches. New calibration tests distinguish strict transfer from explicit hypothesis, generated rotations, exact eight-panel contacts and bundle syntax; one new targeted article gate mutation. Existing geometry worker lifecycle remains tested. No BAZIS native calibration yet.
CI #151 on 7d913df passed all 209 ordinary tests on both Windows runtimes, but mutation baseline failed before any mutations: `tests/dowel-calibration.test.mjs` statically imported the compiled cabinet planner through the integration test. The mutation sandbox intentionally copies only bridge/scripts/tests/fixtures, not dist or node_modules. The correction separates the two pure transfer tests into `tests/dowel-calibration-transfer.test.mjs` and retains the native fixture/bundle integration test in the original file. The article mutation still targets exactly the same named assertion; all previous cases remain. A new regression launches the pure target under Node in an actual source-only temporary copy using the same directory contract as the runner, verifies both tests pass and verifies the registered mutation target. This checks the actual environment, not just substitute JS execution. Full exact candidate CI pending.


Native private probe at 5915241 / CI #152 (210/210 tests, 29/29 mutations) stopped at stage=donor with "Actual dowel has no physical mesh"; operator log confirms restored=true. No mounting or candidate save reached. Existing composition snapshot explicitly permits native fasteners with empty triangle inventory and nonempty drilling definitions. Correction preserves the pinned donor representation rather than requiring an invented solid: for this exact dowel name, native fastener identity, nonempty hole definitions, and full native mesh evidence (including an empty inventory if actually observed) are required. The exact observed representation is compared on import, clone, numbering, commit, save and reopen; transitions between drilling-only and solid, loss of a source mesh, or changes in mesh/material/hash/definition count fail closed. Exact local hole definitions, pose, bounds, datum and calculated body/bore association checks remain unchanged. Reports separate nativeMountVerified (semantic mount and drilling, pending) from physicalMeshVerified (false for any drilling-only donor). No claim of physical solid geometry, strength, BOM or production approval. Fresh private probe only after exact candidate CI; do not erase consumed markers or retry the failed script.
The regression tests actual native representation helper with existing mesh fingerprint code, zero/nonzero triangle fixtures, generated cases, and a new targeted mutation that disables representation comparison. Candidate CI pending.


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

Tests exercise both native paths with independent line/box drilling calculation in the stateful API double, two distinct queue jobs, donor corruption, import representation changes, wrong association, omitted holes, numbering/save/reopen/report failures and recovery, generated geometry, collisions and exact response/artifact evidence. Two added targeted mutations cover the attachment gate and combined partition collision gate; source-only mutation tests import no compiled planner. Preliminary replay ran 24 test bodies using actual JS source and substitutes for Node modules and compiled planner; this is not full Windows CI. This candidate has since passed CI #165 and grouped native acceptance on 1f49c68; see the accepted evidence below. Do not rerun the accepted private calibration.


## Integrated worker numbering boundary — native failure and correction (2026-12-15)

CI #159 on 0c9397f passed 223/223 tests and 32/32 mutations on Windows Node 22.14.0 and 26. First new joined native job (1040×850×420, 8 panels, 24 dowels, 48 bores) reached post-numbering readback, then failed "Mounted panel geometry or finish differs." No output was published; recovery reopened-base-verified, resident host stopped, second job not started. The failure occurred after successful pre-numbering mount/readback and after the post-numbering bore comparison, but the original failure report omitted the first differing panel field. Do not claim the exact changed field from that report.

Official BAZIS Script API documents ArtPos and Designation as distinct properties and the native arranger assigns both positions and designations. Vendor update 2023-10-30 explicitly documents clearing user designations when hierarchical numbering is disabled (https://bazissoft.ru/updates/sys/2023/2023-10-30?amp=true). Designation change is a plausible explanation, not a confirmed observation in the failed job. The prior gate excluded only ArtPos even during allObjects. New gate permits only ArtPos and Designation to change at the explicit native arrange(allObjects) boundary; shape, local/global geometry, finish, face/texture metadata, identities and all bores remain checked. Store full before/after panel evidence and independently verify the transition on the operator side. Freeze the post-numbering snapshot and require it unchanged during arrange(check), commit, save, candidate and final reopen. Outside the numbering operation designation changes remain failures. Record first differing field, panel identity, expected/actual value and stage in private failure report and compact field/component diagnostic. No production settings modified, no native geometry tolerance loosened. Test clearing/assigning designations, forbidden texture/face changes, mount/check/reopen designation corruption, generated dimensions, artifact transition corruption, and targeted mutation of the finish gate. Full correction CI and fresh native acceptance pending; do not reuse failed host or job. Existing successful private calibration is unchanged.


## Explicit section route guard (2026-12-15)

CI #162 at 9f75e83 passed 226/226 tests and 33/33 mutations, both Windows versions. Subsequent operator attempt requested SectionDraftDefinition but returned schemaVersion 1 mixed component plan, 29 panels/358 bores, instead of schemaVersion 4. It failed at the already known uncalibrated mixed import triangle mismatch. No joined numbering evidence from that attempt; recovery reopened-base-verified, not-published, host stopped. An explicitly bound empty string previously bypassed the truthiness check in MoventoBatch.ps1 and selected the default composition. The exact variable value in the operator shell was not captured; this is a demonstrated route defect, not proof of the particular shell state. Reject null/empty/whitespace definition parameters before preparation; require an existing section file, schema and intended plan version; bind the exact raw definition SHA-256 to prepared session metadata and check the returned route and plan identities in Prepare and again in recursive Run before controller invocation. Default composition remains available when deliberately invoked without a definition. Real PowerShell regression with stub Node/build actions exercises missing parameters, wrong route/hash/version and correct geometry/joined intent. No native mount, numbering or mesh rule changed. Exact CI required before main; fresh host and fresh session only, recreate the definition explicitly rather than rely on an earlier shell variable. Do not repeat calibration or retry the failed mixed job.


## Integrated shared-carcass joints accepted — 2026-12-15

Exact operator revision `1f49c68f30fc9bed55a5a3bcbf6425b3029d28dc`, [CI #165](https://github.com/01M/bazis-mcp/actions/runs/49444762544): 227/227 tests, 33/33 mutations, zero skipped on Windows Node 22.14.0 and 26. The exact candidate passed validation-branch CI before fast-forward to main.

Operator independently selected the existing successful private calibration by candidate SHA-256, recreated the schemaVersion 2 definition, prepared a worker with two schemaVersion 4 plans, checked their inventories, then started one new resident host and invoked Run-ResidentSession.mjs with the prepared worker directory. Both jobs verified:

| Dimensions W×H×D (mm) | Clear section widths (mm) | Shelf counts | Shelf front insets (mm) | Panels | Contacts | Dowels | Calculated bores |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| 1040×850×420 | 440, 552 | 2, 1 | 20, 0 | 8 | 12 | 24 | 48 |
| 1400×900×450 | 280, 300, 340, 400 | 0, 1, 2, 2 | 0, 0, 20, 35 | 12 | 20 | 40 | 80 |
| Total | | | | 20 | 32 | 64 | 128 |

Both jobs: state=verified, diagnostic=null, fixtureFree=true, positionsVerified=true, attachmentVerified=true, physicalMeshVerified=false. Distinct published B3D artifacts (39859 and 37999 bytes). The controller emitted McpCalibratedSectionJointsVerified (verifiedJobs=2, worker idle, remainingJobs=0) and ResidentSessionVerified (anchorRestored=true). EngineeringApproved and manufacturingBlankSizesVerified remain false. Evidence is the supplied operator transcript of the accepted runtime and independent artifact gates, not remote inspection of the private B3D or individual bore coordinates. No private output paths, IDs or hashes are committed.

Accepted scope: explicit calibrated-dowel8x30-v1, synthetic bare MDF16 with 1 mm front band, two measured seam sites 72/296 mm per full contact, actual drilling-only native fittings, 8 mm blind bores at 10/22 mm depth, two distinct new layouts including the current eight-internal-panel limit. Independent source admission, collision checks, native mounting/bores, explicit numbering transition, save/reload and publication passed. The numbering-boundary fix is now accepted for this scope; the exact property that caused the earlier failure is still unknown. Correct section selection and direct prepared-worker execution are natively evidenced; the empty-argument and wrong-route rejection branches are covered by the real PowerShell CI regression, not by this successful native run. Do not retry either failed job, reuse consumed hosts, or repeat the accepted calibration/geometry/joined cases merely to confirm the baseline.

This is not a production release: no physical solid mesh for the dowels, strength or universal spacing rule, real shop material/blank-size approval, actual native production documents, doors or drawer modules integrated into the common carcass, or measured throughput gain. Next incremental work: define native opening/interface contracts for front and drawer components on the accepted shared carcass, starting with grounded hinged-front mounting evidence and explicit collision/clearance constraints. In parallel establish actual native specification/part-list and drawing export evidence against the saved joined artifacts before claiming shop readiness. Do not invent vendor mounting coordinates, treat synthetic material as shop stock, or create a parallel family framework. Exact CI first, then one grouped native acceptance for new behavior only.


## Integrated development package

See [current package and outstanding native gates](integrated-development-package.md). Component intent, source screening, joined XML comparison and batch orchestration are candidates pending exact validation and actual new native evidence. No operator acceptance requested at this intermediate point.


### Integrated package: native outer fronts and drawer transfer

See [current integrated package](integrated-development-package.md). Candidate v5 native front path and MOVENTO transfer admission are implemented but not natively accepted. CI #171 accepted the preceding offline foundation. Actual drawer mounting, rear wall mounting, licensed native production export and shop approval remain pending. No repeat of existing accepted native cases.


### Integrated extension and production inspection package

See [third integrated package](integrated-development-package.md). Private rear16 and exact MOVENTO extension candidates require real native acceptance. The v4/v5 verified artifact inspection packet (`Read-SectionSpecificationEvidence.mjs --packet`, with explicit worker and job IDs) contains finished geometry, native edge placement and local drilling, not approved blank sizes, native production documents or a CNC program. Baseline CI #174: 254 tests / 39 mutations. Candidate full Windows CI remains pending. No new manual acceptance requested.
