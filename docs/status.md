# Current implementation and evidence

## Measured draft numbering — 2026-12-21

c1e5df2 ([CI #211](https://github.com/01M/bazis-mcp/actions/runs/50762594699), [main #212](https://github.com/01M/bazis-mcp/actions/runs/50763200635), Windows Node 22.14.0 and 26 each 410 passed, zero skipped, 90/90 mutations). BAZIS 2026.12.3/API 9 verified one single-assembly draft with double-sided veneer and removable shelves. Finished bounds, numbering restoration, ArtPos persistence, candidate and published reloads and anchor recovery passed. The post-run script differed in formatting from the pinned bundle. See [evidence and limitations](archive/native-results.md#measured-draft-2026-12-21).

## Hybrid execution

Owner decision recorded in [Native First V2](native-first-v2.md). `main` reached `1f492e4` ([CI #206](https://github.com/01M/bazis-mcp/actions/runs/50669206539): **398/398 tests, 0 skipped, 85/85 targeted mutations** on both Windows Node 22.14.0 and 26). Included milestones: measured elevation/transfer (`da6fd6e`, `a832156`), sanitized [API 9 observations](native-api9-observations.md) (`b3468fa`), isolated pure mesh/fitting/mitre-veneer verifiers (`f464aea`), deterministic [GOST and shop ProductionProfile checks](gost-rules.md) (`74bcd83`), wiring into `Inspect-Measured.mjs` plus offline MCP tool `bazis_check_production_rules` (`edd0e4b`), and repository hygiene (`1f492e4`: removed 23 obsolete `validation/*` branches, consolidated `test/` into `tests/`, archived historical logs into `docs/archive/`).

Universal measured-carcass native draft increment (`scripts/measured-draft-plan.mjs`, `scripts/measured-draft-bundle.mjs`, `bridge/measured-draft-runtime.js`, `scripts/Prepare-MeasuredDraft.mjs`): compiles any `planMeasured` layout (fractional shelves, optional removable shelf side gap, optional two-sided veneers, front edge bands, inter-assembly collision check, GOST + shop `ProductionProfile` gate) into a self-contained, syntax-checked BAZIS Script API 9 draft bundle with pinned synthetic fixture guard, `UID -> Designation` restoration across `ArrangeObjects`, independent candidate + published native reloads and anchor restoration. Covered offline by stateful synthetic API 9 tests, seeded properties (`measured-draft-recipe`, `measured-draft-native`) and 5 targeted source-only mutations (total 90). Multi-assembly native acceptance, hardware mounting, shop blank allowances and engineering approval remain open (`engineeringApproved: false`, `productionApproved: false`, `manufacturingBlankSizesVerified: false`, `attachmentVerified: false`).

## Lower assembly review

Constraint revision a679b8f passed CI #199 with 358 tests and 70 mutations on each Windows runtime. The follow-up supports side-by-side modules and [offline panel placement comparison](measured-design.md). Fractional shelf differences remain visible. No new native evidence. The existing lab probe stock and joint assumptions do not establish compatibility with arbitrary review cabinets.

## Measured constraints checkpoint

[Order workflow](order-workflow.md) stages 1–3 are under way. Offline evidence includes datum-aware gap checks, signed dimensional residuals, front depth closure and fractional shelf placement. The first private elevation still has unresolved lower zones. No native build or engineering approval.

## 2026-12-18 validation checkpoint

Main held at 81de390 (CI #194). The validation line includes de54322 (#195) and 8abb3a2 (#196, 303 tests and 69 mutations per Windows runtime). It restores the offline P1 controller, pinned XML intake and veneer-aware comparison from local 00d3d90 without publishing local branch history. See [P1 scope](../scripts/p1-resident/xml-export-intake.md), [overlay screen](drawer-overlay.md), [measured design](measured-design.md). CI #197 passed Node 26 but exposed different Windows device identifiers on Node 22.14. After the fix, local Node 26 passed 353 tests and 70 mutations, and Node 22.14 passed all 42 P1 tests. Follow-up 3a53c4c passed CI #198 with 353 tests and 70 mutations on each Windows runtime.

Private P2 independent reload and bound XML comparison passed for 14 panels, 160 bores, 32 bands and five veneers. Three negative controls retained privately. Material IDs, blank allowances, travel, physical fixing and production approval remain open. No new native run. See [native specification](native-specification.md) for the separate on-demand export result.

## Earlier checkpoints and evidence by revision

Dated next steps below are historical. Use NEXT_SESSION for active work.
Updated 2026-12-15. Latest native-accepted calibrated mixed revision: [74d2b60](https://github.com/01M/bazis-mcp/commit/74d2b60b776c9625315653e5bf46bc59c7f55a30), [CI #136](https://github.com/01M/bazis-mcp/actions/runs/49425047520), 190/190 tests and 24/24 mutations on each Windows runtime. Two mixed layouts verified and anchor restored. Earlier native-accepted resident revision (hinged/MOVENTO width, two hinged-only layouts): [018d714](https://github.com/01M/bazis-mcp/commit/018d7148286bb24ac0711b05d993894af6dcf503), CI #120 passed. Historical code baseline: [9f2b825](https://github.com/01M/bazis-mcp/commit/9f2b825686003acff85d2b229acccdc03a62340f), [CI #115](https://github.com/01M/bazis-mcp/actions/runs/49383589086): **130/130 tests and 19/19 targeted mutations detected on each of Windows Node 22.14.0 and 26**. CI does not contain BAZIS. Subsequent documentation-only revisions do not establish new native behavior. Check the exact code revision before preparing a worker.

**Branch policy:** the owner approved moving development to `main` by fast-forward, preserving all 89 former feature-branch commits. The former `main` (`28b1e92`) is retained as `archive/main-before-native-first-v2`; `feat/offline-cabinet-plan` is a historical reference, not a second development line. CI #105 passed on the pre-migration feature tip (`75e8f1b`). Branch consolidation does not change any native or production acceptance status.

This file is the canonical status table; [NEXT_SESSION](../NEXT_SESSION.md) is the action-oriented handoff. [Roadmap](native-first-roadmap.md) is the required future scope. Historical evidence is not invalidated by new implementation, but it does not certify new code.

## Evidence vocabulary

| Status | Meaning |
| --- | --- |
| Native accepted (historical) | Operator reported successful native checks at a specific earlier revision; see the linked evidence. |
| Offline compared | Independent calculation or file comparison performed without the native engine. |
| Implemented / CI verified | Current code exists and automated tests passed; not a new native acceptance. |
| Native blocked | A real native run failed or necessary native evidence is missing; no accepted output claim. |
| Documented / planned | Vendor API or intended feature; availability/behavior not established in our native scope. |
| Production approved | Requires actual engineering/manufacturing review; no current product has this status. |

## Accepted native baseline

Environment: BAZIS-Mebelshchik 2026.12.3, Script API 9, embedded Node 22.14.0. Operator evidence and its limits are in [native results](archive/native-results.md) and [transfer history](archive/cabinet-native-transfer.md).

| Milestone | Native acceptance / evidence | Scope |
| --- | --- | --- |
| Protocol v3 and desktop Codex | 27752b7 and subsequent native read tests | Single script-owning saved document, read-only lifecycle; context is structural |
| Scoped synthetic MCP create/save | d9d030f, CI #12 | Positive compound creation and independent reopen |
| Integrated synthetic furniture | 61f9e73, CI #41/#42 | 77 objects, 10 panels including fixture, 14 bands, 4 hinges, 36 calculated holes |
| MOVENTO original-size module | 0a75219, CI #60/#61 | 13 panels, 40 bands, 16 veneers, 76 joinery objects, 174 calculated holes |
| MOVENTO elastic width and native reload | 1dd6abd, CI #65 | 900 mm; actual native elastic path, no manual reopen for this run |
| MOVENTO template batch | 8f0a3e6, CI #68 | 850/800 from 900 mm template |
| Persistent typed product worker | 25bc2ae, CI #71 | Two separate native stdio MCP jobs, idle afterward, duplicate ID status |
| Clean MOVENTO output | 6e8804a, CI #73 | 875/825 mm, fixture-free |
| Native XML (Stage 12) | Real private export after manual Fix Positions | Independent offline match 13 panels and 174 local bores; 40 bands and 16 veneers by count; uncoated dimensions present |
| Numbered MOVENTO clean reuse | b7855a3, CI #78 | 850/800 from 875 mm clean template, native positioning and reload |
| Hinged width | bb78da6, CI #81 | 850/800 mm, intact embedded source subtree transfer |
| Hinged clean seed depth | b961648, CI #85 | 800 × 360 and 800 × 340 mm width/depth, seed depth 398.5 mm |
| Hinged combined width/depth | 790840a, CI #86 | 780 × 360 and 760 × 340 mm, from 800 mm seed |
| Calibrated mixed composition | 74d2b60, CI #136 | Two hinged + MOVENTO layouts at gaps 20/40, 29 panels and 358 bores each, source and artifact gates, original accuracy and anchor restored; conditional mesh verification |

The MOVENTO counts refer to the tested construction, not a universal rule. Each accepted hinged variant retains 16 panels, two doors, six shelves, 12 hinge objects, 78 native fastener objects and 184 calculated bores. These are native object/boring inventories, not procurement quantities. The hinged clean-seed route does not need the full historical B3D on each job. Fresh catalog installation is not proven by embedded hardware reuse.

## Current code, not fresh native acceptance

- One serial worker with locally authorized fixed family and dimension range, or fixed prepared project IDs. Product grant: one hour and up to eight jobs; project grant: two prepared layouts and two jobs. Actual native tests covered two jobs at a time, not maximum endurance.
- Default version-1 project layout combines two independently complete modules with a non-contact 20 or 40 mm gap (29 panels, 358 bores for the historical pair). Version-2 local definitions authorize two different ordered rows of 2–4 registered independent sections, including repeated assets, chosen gap 10–100 mm and up to 8 immutable source assets. Implementation passed CI #109; two hinged-only layouts accepted at 018d714, two mixed layouts accepted at 74d2b60 under explicit calibrated policy; broader/repeated native layouts pending; this is not a shared carcass, joint scheme or general FurnitureProject implementation. Every installed component is checked after each import and transfer.
- Independent hinged width/depth validation includes axis-aligned rectangular contours, hierarchy, volume intersections, world/local bounds and bore centreline checks. Historical archive offline comparison covered 184 bores at the four accepted X/Z variants; this is not a new native run, nor edge-distance or load validation.
- All worker families share the same scratch-job lifecycle: current-document identity and input checks, unique scratch directory, location record, native load and verified output transition. They also share candidate native reload, exclusive publication, final reload/readback and completion reports. If native reload or completion-report writing fails inside publication, attempt recovery and remove only the hash-matching unverified output. Cleanup/recovery can fail; an output may also remain after a later queue/evidence failure. A file's presence alone does not establish acceptance.
- Local preparation and operator helpers are consolidated without changing entrypoints. A single MOVENTO job evaluates only its requested width; batch preparation retains its 2–8 distinct-width requirement and uses the same independent absolute/incremental oracle.
- Prepared worker provenance records clean tracked Git revision, normalized bundled-source fingerprint and generated script SHA-256. Operator acceptance checks script, durable status records, local plan, output bytes and manifests. Trusted local evidence, not cryptographic attestation of native execution.
- MOVENTO evidence v2 includes full observed wall contours/axes/finish details and local bore position/direction. Older accepted template evidence is compared through its historical projection after fresh native validation, not retrospectively upgraded.
- Composition additionally fingerprints native triangle vertices, surface material, triangle winding and multiplicity. API availability, raw coordinate frame and tessellation stability require native observation; this is not proof of solid equivalence. No geometry tolerance waiver.
- XML reader now requires local XYZ/direction as well as bore mode/diameter/depth and checks material code and finish counts. Actual export from the new numbered output and new reader against real XML are pending.

## Active native blockers

| Blocker | What is known | What is needed |
| --- | --- | --- |
| Mixed composition beyond calibrated scope | Two layouts verified at 74d2b60, with exact mesh verification at 0.00903754619260629 and original setting restored. | Original-setting geometry equivalence, additional assets/order and 3–4 mixed sections remain unverified. [Investigation and resolution](archive/active-mesh-investigation.md). No waiver. |
| Height adaptation | Reference's length-dependent front straighteners span candidate Y planes. | Real compatible replacement or verified parameterized mount, correct hole and hinge placement; no uniform stretch. |
| New geometry and common carcass | Bounded existing templates and ordered row layouts only; two hinged-only row layouts and two calibrated mixed layouts accepted natively; broader layouts pending. | Native component contracts, joints, configurable internal layout, true combined product. |
| Manufacturing | Genuine XML available historically; uncoated dimensions present; drawing flags and positions observed. | Actual numbered export, stock allowance, material DB binding, finish placement, procurement, drawings and approved shop rules. |
| Test coverage | 24/24 targeted mutations and 190/190 tests on both Windows runtimes (CI #136); generated historical defect properties, composition lifecycle and adapter routing exercised synthetically. | Positive full hinged/MOVENTO runtime simulations, stronger source-oracle binding, elastic plane readback, additional mutation/fault tests, grouped native acceptance. |

The earlier experimental profile-envelope exception at 701d9d8 is **superseded**. Analytic comparison is diagnostic only; the strict comparison rejects differences. An equal contour or envelope alone cannot establish equal internal geometry. Calibrated two-section mixed native composition is accepted at 74d2b60, without a mesh waiver or original-setting equivalence claim.

## Engineering approval

`EngineeringApproved=false`, `ManufacturingBlankSizesVerified=false`. Material database binding, procurement, finish placement, motion/clearance/load, production documentation and factory sign-off are not complete. A verified B3D is a checked draft, not a machine-ready manufacturing release.

See [testing](testing.md) for exact gates, [native acceptance](archive/native-acceptance.md) for required fresh evidence, and [roadmap](native-first-roadmap.md) for all remaining scope.

CI #108 passed (119/119 tests) for bounded version-2 row layouts; CI #109 passed (121/121 tests) with local library discovery and operator artifact regressions. Both detect 19/19 targeted mutations on each runtime. Library discovery uses the same eligibility checks as registration, reports nominal dimensions and distinguishes durable worker status from historical native reload evidence. No new native or production acceptance.

Resident host increment: a revision-bound dedicated private script accepts locally prepared data-only requests, runs the existing acceptance automatically and returns to the verified anchor only with an independent two-job receipt. CI #113–120 passed on the relevant increments. Native reuse accepted at 018d714 for four sessions/eight jobs; failed fifth session stopped host and recovered base; no unattended headless or automatic cross-revision claim. Faulted/uncertain sessions are not retried. The controller writes compact failure or success evidence.

Automatic startup candidate: vendor debugger source shows direct script argument without inspector in noDebug mode. Local Run can try a fresh dedicated process with exact executable/script and revision handshake; native guard permits only a new empty unnamed document or the private anchor. Existing running processes are not terminated or automated. No native startup success has been observed yet.

2026-12-15 operator observation at 6ffa811 / CI #116: direct script argument launched BAZIS 2026.12.3 and opened host.js in the script editor; the recent-file/model picker remained visible. No host-ready handshake within the startup timeout. A second attempt was denied because the executable was running. No worker jobs were submitted. Direct startup is not accepted; explicit opt-in only. Test the resident host with one manual launch on the private anchor before investigating further startup automation. The cabinet worktree is detached because main is checked out in the primary worktree.

Manual resident startup at 6ffa811 failed at Host manifest differs before the host attempt marker/worker jobs. Operator independently confirmed host.js raw SHA-256 differs from preparation. Exact byte transformation has not yet been measured. New preparation records the trusted LF/CRLF UTF-8 representations with/without BOM; native startup and resident controller check those exact digests. Native verification pending; no claims that arbitrary editor changes are benign.

Operator reconstructed the exact original host.js (SHA-256 verified); normalized original length 198477 versus editor length 204713, first difference on line 1: assignment/arrow spacing and indentation. The editor performs whole-source formatting, not only BOM/EOL conversion. Replaced the insufficient raw-variant gate for manually launched private anchors with independent external syntax/token comparison of a clean-checkout reconstruction, then exact digest binding before the first native job. No actual source verification or resident reuse in BAZIS has passed yet.

Manual host startup at 340e20b / CI #119 reached ready. Run stopped at verify-host-source before publishing a request or submitting a job. Full paired AST traversal of the actual editor file and hash-verified original reported exactly two differences, both JSDocComment leaves at editor lines 211 and 578 with CRLF and extra indentation. No other node/token difference was reported. The verifier now normalizes only CRLF and indentation before leading stars in JSDoc, preserving its text and all executable token/structure checks. No native job acceptance yet.

Native acceptance 2026-12-15: revision `018d7148286bb24ac0711b05d993894af6dcf503`, [CI #120](https://github.com/01M/bazis-mcp/actions/runs/49406095564) passed on both Windows runtimes. BAZIS 2026.12.3/API 9, one manually launched private resident host, two consecutive independent hinged sessions at 850 and 800 mm. Each of four jobs reported verified, fixtureFree and positionsVerified true, with 16 panels, 78 joinery, 184 calculated holes, 2 doors, 6 shelves and 12 hinges. Both workers returned idle, and both controllers emitted ResidentSessionVerified with anchorRestored true. No intervention between sessions. Engineering and manufacturing blank approval remain false. Direct application/script startup, cross-revision reuse, MOVENTO and mixed composition remain outside this acceptance.

Continuation on the same 018d714 resident host: MOVENTO widths 850/800 both verified (13 panels, 76 joinery and 174 calculated holes each); then two hinged-only version-2 row layouts [850,800] at gap 20 mm and [800,850] at gap 40 mm both verified (32 panels and 368 calculated holes each). Both workers returned idle, both sessions reported ResidentSessionVerified and anchorRestored true. Total: four sessions, eight successful jobs, all on the same native host. Mixed hinged+MOVENTO, repeated assets, 3–4 sections, shared carcasses and engineering/manufacturing approval remain unverified.

Mixed composition at 018d714 / CI #120 failed before publication, stage hinged-root-import, job accept-8169239a362142bba1e4ebf5eb3cd255, worker movento-worker-06d1bc9b7984489d934040301045e28b. Recovery reopened-base-verified; host correctly stopped reuse. Profile 2/1/1 is the TIP-ON BLUMOTION synchronization shaft, single circle radius 3.5 mm, depth 550 mm, unchanged contour/material/pose. Native mesh 44 triangles to 24, 3 surfaces both. Bounds 7 × 7 to 6.65339103765848 × 6.824495385272767 mm exactly match the axis-aligned bounding dimensions of a regular inscribed 7-gon with one vertex on +X (r*(1+cos(pi/7)), 2*r*cos(pi/14)); standard closed 12-gon and 7-gon prisms yield 44 and 24 triangles. Strong evidence of a tessellation change, not yet proof of all mesh vertices/topology or preservation of manufacturing semantics. Official API documents TObject3D.DS, TDesigner3D.ModelAccuracy (0.001–1), TFurnArticle.BuildAccuracy and TObject3D.Build. Probe temporary ModelAccuracy on isolated copies, restore setting, compare original exact mesh fingerprint, no save or publication. Do not waive strict mismatch. See https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html.

Native coarse accuracy probe 83d1367 / CI #123: ProbeCompleted, restored true. Initial ModelAccuracy 0.02711263857781887, BuildAccuracy 0.7. Exact source fingerprint eab016b5ea0c607eae2b98f332feb8f4fbb575f5563d27e49654e9f28e141f11, 44 triangles; transfer did not change it. Requested accuracy -> triangles before/after import: unchanged 44/24; 0.1 20/8; 0.12 16/8; 0.05 28/16; 0.2 12/8; 0.3 8/12. Build() after import did not change any of those results. Radius 3.5 mm, depth 550 mm, center unchanged. No exact mesh match after import or Build. Restored source copy and setting matched original. This establishes that ModelAccuracy affects tessellation, but not a safe production correction. The next one-shot probe uses finer relative settings and records the mesh after restoring original accuracy within the still-combined scratch model, plus a post-import setting change on the baseline. Do not treat mesh count or equal bounds alone as equivalence. No output publication, no composition validator changes.

Fine probe 784ed0e / CI #124 passed: baseline before/import/post-adjust/restore triangles 44/24/44/24. At original ModelAccuracy/3 (~0.0090375462), before/import/restore 76/44/24, ExactImport=true (full original mesh fingerprint). Other tested finer values did not match exactly. Original private source reopened and setting restored. The post-adjust 44 count alone does not establish exact hash (operator compact report did not include it). No safe setting-only solution demonstrated: restoring original accuracy within the imported model changes the mesh again. Next diagnostic --full compares complete native snapshots for both families under root vs direct-owner imports and accuracy changes before/after; only saves a strictly matched private candidate, checks numbering/reload/restored accuracy and never publishes an accepted artifact. No change to production validator or permission to waive any mesh mismatch.

Current checkpoint: CI #125 passed on 20b4cca; no native full-model probe report received. The resident host from 018d714 is stopped, not reusable. See [active investigation](archive/active-mesh-investigation.md) and [NEXT_SESSION](../NEXT_SESSION.md). Earlier dated paragraphs above preserve observations at their original revisions, not current instructions.

Independent composition source gate: registered local assets now carry the accepted plan and native reload inspection inside the private grant. Before any import, the native snapshot must match semantic identities, expected panel material/contours/axes/edge/veneer placement, rigid fittings, original calculated bore associations, root/elastic evidence and (MOVENTO) accepted runner geometry. This is additive to strict full snapshot comparisons and publication gates; it does not certify mesh equivalence or resolve the pending mixed probe. Synthetic regression cases cover both families and a consistent initial-source corruption; mutation gate adds bypass-source-oracle. No B3D changes or fresh native acceptance yet.

Full 20b4cca probe now completed: three exact whole-component matches through private native save/reopen at 0.00903754619260629. All three differ on restored accuracy 0.02711263857781887 (first mismatch MOVENTO shaft mesh 44 -> 24). Original sources and original setting restored. See [active investigation](archive/active-mesh-investigation.md). Mixed production worker acceptance still pending; CI #129 (1e7f060) passed 144 tests and 20/20 mutations on each runtime. Earlier 'full probe pending' statements are historical.

### Calibrated mixed composition implementation (native acceptance pending)

Explicit locally authorized `-CalibratedFine` project workflow, strict fine-accuracy snapshot gates, original-setting restoration/reload, scoped quality report and MCP job evidence. Existing ordinary project behavior is unchanged. Only two mixed sections at the experimentally calibrated original accuracy are eligible. Original-setting representation and production are not certified. New synthetic tests and mutation gates require exact CI; no new native evidence yet.

Historical property regression work: CI #134 on 4e37053 passed on Windows Node 22.14 and 26 with 177 tests confirmed on Node 22.14 and 22/22 targeted mutations on both. The third increment addresses the remaining identified offline repair families in [historical property coverage](historical-property-coverage.md); exact new CI pending. No new native evidence, no production approval.

## Calibrated mixed composition accepted — 2026-12-15

Operator PowerShell transcript at revision `74d2b60b776c9625315653e5bf46bc59c7f55a30`, [CI #136](https://github.com/01M/bazis-mcp/actions/runs/49425047520): 190/190 tests and 24/24 targeted mutations on each Windows runtime. One new manually started resident host ran a locally authorized `-CalibratedFine` session with the same accepted hinged and MOVENTO source assets as the earlier failed composition. Both distinct layouts passed the real stdio MCP worker and independent artifact gates.

| Layout | Gap (mm) | Panels | Calculated bores | Result |
| --- | ---: | ---: | ---: | --- |
| hinged + MOVENTO | 20 | 29 | 358 | verified |
| hinged + MOVENTO | 40 | 29 | 358 | verified |

Both jobs: fixtureFree=true, positionsVerified=true, diagnostic=null; distinct saved and reopened outputs; geometryQuality.policy=calibrated-fine-v1, originalAccuracy=0.02711263857781887, verificationAccuracy=0.00903754619260629, originalAccuracyRestored=true, originalAccuracyGeometryVerified=false. Worker returned idle with remainingJobs=0; controller emitted McpCalibratedProjectVerified (verifiedJobs=2) and ResidentSessionVerified (anchorRestored=true). Full independent source gate and strict calibrated snapshot/publication/reload evidence were required by this implementation. The transcript is operator evidence, not independent remote inspection of private B3D files. Private output identifiers/hashes remain local.

The prior mixed import blocker is resolved for this explicit two-section calibrated policy and tested assets. It is not universal accuracy-independent acceptance, reversed order, 3–4 mixed sections, shared carcass, fresh joint installation or factory approval. engineeringApproved=false, manufacturingBlankSizesVerified=false. Do not repeat the shaft diagnostic or these two layouts merely to advance the roadmap. Proceed to semantic role/opening contracts and a genuinely new native component operation, with independent validation. The new host was restored; its present liveness is unknown and revision-bound.

### First shared-carcass component increment (native acceptance pending)

Existing offline cabinet planner and bounded synthetic native cabinet path now support 2–4 named open sections, exact clear widths, single shared partitions and per-section shelf counts/insets, with explicit opening bounds and unresolved internal contact faces. Independent native admission validates section geometry, basis and band length. The legacy fixture and outer synthetic drilling carriers remain in this bounded path; no actual new shelf/partition fitting, internal bores, fixture-free output or manufacturing approval. See [component increment](shared-carcass-components.md). Exact CI and native acceptance pending.


Clean section draft worker candidate: version-three project IDs, explicit geometry-only/no attachments/no drilling policy, synthetic fixture isolation, native numbering and shared publication; independent artifact verifies detailed panel/contour/finish evidence. Native acceptance pending. See [component increment](shared-carcass-components.md).

## Clean shared-carcass geometry accepted — 2026-12-15

Operator PowerShell transcript at exact revision `1cfab6eb079f7991fd8906a4c76d72eb878b81e5`, [CI #143](https://github.com/01M/bazis-mcp/actions/runs/49429644110) passed 200/200 tests, 26/26 mutations, zero skipped on Windows Node 22.14.0 and 26. The candidate passed the validation-branch gate before fast-forward to main.

One new resident host, two locally authorized version-three project drafts through the real stdio MCP worker. No accepted ready-made cabinet geometry was imported; the pinned synthetic starting file served only as a disposable fixture, removed before construction.

| Carcass dimensions W×H×D (mm) | Section clear widths (mm) | Shelf counts | Shelf front insets (mm) | Partitions | Panels | Calculated holes |
| --- | --- | --- | --- | ---: | ---: | ---: |
| 1000×800×400 | 400, 552 | 2, 1 | 20, 0 | 1 | 8 | 0 |
| 1400×900×450 | 280, 300, 340, 400 | 0, 1, 2, 2 | 0, 0, 20, 35 | 3 | 12 | 0 |

Both use synthetic MDF16 and 1 mm front band. Both jobs emitted state=verified, fixtureFree=true, positionsVerified=true, attachmentVerified=false, diagnostic=null; distinct B3D outputs (38121 and 36115 bytes), saved and reopened via independent artifact gates. Worker idle, remainingJobs=0. Controller emitted McpSectionDraftGeometryVerified (verifiedJobs=2) and ResidentSessionVerified (anchorRestored=true). This is operator transcript evidence, not remote inspection of private B3D files. No output IDs, private source paths or hashes required in tracked documentation.

Accepted scope: new common carcass geometry, stable panel identities, shared partitions, independently sized shelves (including empty section), native contour/edge evidence, native numbering and candidate/final reload, absence of unintended calculated holes, exact independent artifact checks and anchor recovery on success. The second case reaches the current eight-internal-panel limit. No actual fastening, internal joint drilling, real shop material/blank-size approval, finished cabinet, structural validation or production release. attachmentVerified=false, engineeringApproved=false, manufacturingBlankSizesVerified=false remain mandatory.

Do not repeat either layout simply to re-establish baseline. Next new capability is actual native joint/catalog mounting and independent bore association for the shared carcass, using confirmed local catalog evidence and existing trusted native operations, not synthetic drilling carriers or guessed vendor coordinates.

Reference joint evidence candidate uses immutable accepted component registry; no new native writes. Complete single-fitting two-body contact/bore evidence, rigid rotation/transfer, rejection of mismatched core/physical thickness or veneer count and unrelated-panel intersection. Local donor eligibility and fresh native mounting pending; new carcass worker is still geometry-only. [Details](reference-joints.md).

Local reference-joint discovery at f720953 / CI #148 passed 206/206 tests and 28/28 mutations. 20 actual dowels from 154 inspected objects, none exactly unveneered 16 mm; all 8 mm bores with observed 10/22 depths. New bounded private native calibration candidate preserves native shape and observed bore dimensions; no published joined construction or new native evidence yet. See [reference joints](reference-joints.md).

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

Tests exercise both native paths with independent line/box drilling calculation in the stateful API double, two distinct queue jobs, donor corruption, import representation changes, wrong association, omitted holes, numbering/save/reopen/report failures and recovery, generated geometry, collisions and exact response/artifact evidence. Two added targeted mutations cover the attachment gate and combined partition collision gate; source-only mutation tests import no compiled planner. Preliminary replay ran 24 test bodies using actual JS source and substitutes for Node modules and compiled planner; this is not full Windows CI. This candidate has since passed CI #165 and grouped native acceptance on 1f49c68; see the accepted evidence below. Do not rerun the accepted private calibration.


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

## Fourth package: independent private extension evidence

The private extension is not a new published worker route. Preparation now reconstructs the exact historical accepted job, calibration and admitted donor via a shared resolver; records the source IDs and explicit definition, revision, expiry and generated script digest. The new read-only `node scripts/Verify-SectionExtension.mjs <extension-probe-id>` reconstructs the trusted script, tolerates only verified editor formatting, verifies original and scratch input bytes, exclusive markers and candidate B3D digest, and compares source, combined, numbering, native reopen and restored snapshots. A separate semantic projection validates final panel identities and actual carrier/body associations, world/local drilling and known rear geometry. It refuses approval flags and produces only private evidence, never worker publication. Synthetic rear regressions and mutation target added; exact Windows CI and real native verification pending. Historical pre-change private manifests are intentionally not upgraded. Remaining: integrate extensions into the existing resident worker and independent publication path; actual MOVENTO compatibility and production export still unresolved.

## Sixth package: private production inspection and historical hinge binding

Independent verification now checks the full accepted base inventory, parent ownership, panel contour indexing/local frame and native hinge subtree against historical accepted evidence. Consistent corruption across native extension reports cannot replace the accepted hinge mesh. The extension inspection command accepts `--packet`: verified actual native parts, material names/codes when present, native size, contour, edge placements/lengths, veneers, production flags, numbered identities and carrier/body-local drilling, tied to exact base/candidate/readback/grant digests. Native export and blank sizes, material DB, BOM, drawings and machining release are not certified. Separate private packet does not enter the published worker registry. Synthetic full rear-on-hinged-base regression and targeted mutation added; native acceptance still pending.

## Native hinged common carcass accepted; rear contour discrepancy — 2026-12-15

Exact revision `d8659f653bf6f9fa64e0873526e7b6d0fbaa1c76`, CI #184: 274/274 tests, 47/47 mutations on both Windows runtimes. Operator ran one fresh resident host. Two schemaVersion 5 jobs fully verified through native mounting, numbering, save/reopen and independent artifact gates: 1040×850×420, one outer front, two hinges, 9 panels/58 bores; 1148×900×450, two outer fronts, four hinges, 10 panels/68 bores. Both fixtureFree/positionsVerified/attachmentVerified/frontAttachmentVerified=true, remainingJobs=0, anchorRestored=true. No motion clearance, physical dowel mesh, manufacturing or engineering approval. Do not repeat these jobs.

The first private rear16 extension returned SectionExtensionCompleted, restored=true, nativeMountVerified=true, 9 panels/80 bores; native save/reopen completed. Independent acceptance rejected the unbanded rear contour: actual left line [0,0] -> [0,850], nominal expected reverse. Host stopped as designed, no publication or host reuse. Offline diagnostic on the exact reconstructed grant isolated the first mismatch. This candidate corrects only the analytic comparison of the four unbanded rear rectangle edges, requiring a one-to-one exact endpoint pair (either direction); retains strict actual indexed snapshots across numbering and reload, all source/finish/bores checks, adds regression and exhaustive reversal permutations plus mutation. Full historical independent read-only replay is still required; no re-run or alteration of the failed native request. Explicit historical CLI mode reconstructs the original d8659f6 native source/grant and checks the original native receipt/rejection, never writes a replacement acceptance receipt. Remaining new native cases: rear on both accepted hinged common carcasses. MOVENTO screening found 0/56 compatible pairs (four donors, fourteen openings); donor clear widths 767/817 mm vs existing 280–552 mm; source support Egger MDF16 with one veneer vs bare LAB-MDF16. Width adaptation and material/interface compatibility remain separate unresolved gates. No native export or production approval.

## Historical rear16 extension independently accepted — 2026-12-15

Operator transcript confirms `HistoricalPrivateSectionExtensionEvidenceVerified` under verifier d953d36 / [CI #186](https://github.com/01M/bazis-mcp/actions/runs/49468227514), 276/276 tests and 48/48 mutations on both Windows runtimes, zero skipped. Original native source revision d8659f6; no native repeat. Original candidate bytes, reconstructed grant and script, native receipt, rejection evidence, complete geometry and drilling readback checked by the historical verification route. 1040×850×420 common carcass plus 16 mm overlay rear: 9 panels, 80 calculated bores, 8 bands, 5966 mm band length, 0 veneers. Rear native size [1040,850,16], all nine article positions distinct (1–9). Private inspection packet produced successfully. This accepts the private rear extension and its inspection data for this one scope, not a published worker artifact, manufacturing blanks, native production documents or engineering approval. Original stopped host remains non-reusable; no old markers changed. Evidence is the operator transcript, not remote inspection of private B3D. Do not repeat this rear-only case or either accepted hinged common carcass. Next: prepare exactly two fresh private rear extensions on the already verified one-front and two-front v5 outputs; expected totals 10 panels/90 bores and 11 panels/100 bores, respectively. Execute both on one fresh d953d36 resident host, independently verify both packets, stop on uncertainty. Use the exact CI-green code revision even if a subsequent documentation-only main commit exists. MOVENTO width/stock mismatch remains separate.

## Independent audit hardening — 2026-12-16

Four reported observations on main 218c61c were reviewed in source. Resident dispatch previously retained a valid hour-long grant even after the 30-second readiness timeout; now each request has its own 30-second start deadline, checked before claim, after claim, after native model load and on bridge readiness. Controller failure reserves the exclusive claim marker if not already won, writes a host stop marker and preserves the request. An in-flight synchronous native operation cannot be preempted; it remains uncertain and no reuse or retry is authorized. The batch stop marker is now observed before idle dispatch as well as extension acceptance. Native execution of this race was not reproduced; synthetic tests exercise expiry, revocation, claim cancellation and expiry during load on both routes.

Blind mode now requires strictly positive residual beyond 0.001 mm numerical tolerance on the actual drilling axis, including edge drilling; no new shop safety allowance is certified. Production projection and final private extension check the same invariant independently. Article positions may group identical local part profiles and machining, but differing size/material/contour/finish or local drilling under one position is rejected by section production projection and private extension independent acceptance. Conservative local comparison does not infer rotation/mirror equivalence or certify native shop grouping. V5 MCP job status carries frontAttachmentVerified=true and motionClearanceVerified=false only after scoped native evidence; legacy exact source revisions can omit the fields but still require full historical readback. Test coverage and mutation targets added. Exact dual-runtime CI required before main integration. No native rerun, publication or manufacturing approval.

Next operator work after CI: use one previously accepted numbered schemaVersion 5 model to export real native XML and compare it with Read-MoventoSpecification.ps1 -SectionWorkerId -SectionJobId (no changes to original B3D). Confirm the two remaining rear/front combination cases separately in one fresh revision-bound host, not the already accepted primitives. No further MOVENTO source admission without resolving width/stock mismatch.

## Second independent audit — integration blocked on 318099b (2026-12-16)

CI #189 passed 282 tests and 54 targeted mutations per runtime, but was not sufficient: the strict TypeScript job response omitted the newly returned v5 front fields. Candidate follow-up extends only the strict paired verified project status, exercises actual queue -> authenticated native-script HTTP bridge -> TypeScript client -> real MCP stdio tools (both status aliases and idempotent resubmission; native build is stubbed). Neither v4 nor an incomplete job can claim partial or contradictory front evidence.

Resident startup now requires an exclusive controller-ready acknowledgement bound to the exact worker/revision/start deadline, before any RPC dispatch. Missing acknowledgement expires; controller stop is observed while active; revocation closes HTTP listener without successful reuse callback and queued native execution checks admission again. Native synchronous work already entered is not preemptible. Host/source-only tests cover delayed ready, acknowledgement timeout, revocation after acknowledgement and deferred job cancellation; actual HTTP closure tested offline. No live BAZIS race reproduced.

Hinged-seed blind bore verification independently requires residual >0.001 mm along the actual ray (face, edge, angled), while through mode remains separate. Current independent section artifact acceptance now also invokes local production projection/group validation. Historical d8659f6 rear script reconstruction reads the exact committed historical planner only for explicit read-only historical mode, never admits an old grant; new planner still validates current evidence.

Section XML comparator requires explicit matching native panel position, recognized representative name, quantity, material, geometry, drilling and finish counts. A grouped row may use one representative name across verified identical local manufacturing profiles, including different internal IDs. Tests use synthetic direct grouped rows and ancestor quantities, reject mismatched/missing position and different expected positions. NativePanelPositionsMatched is scoped to panels; full numbering, actual XML behavior, material DB, blank sizes and production approvals remain unverified. First native step is one genuine XML export from a disposable copy of an already accepted v5 model, no rebuild. Exact candidate CI and review required before main; no native handoff yet.

## Third independent audit — integration blocked on daff574 (2026-12-16)

CI #190 was green (287/287 tests and 58/58 mutations per runtime), including real HTTP/MCP v5 with a synthetic native builder. The subsequent independent review found a near-unit direction counterexample in legacy hinged-seed, first observation of a stale controller ACK, missing revocation recheck after anchor restoration, and XML scope/multiplicity and row-order weaknesses. This candidate normalizes the accepted direction for both blind tip and exit distance calculations without altering observed source data; adds signed/angled near-unit regressions and mutation. Resident first host ACK observation must itself precede the deadline; the same already-admitted ACK may remain valid past the deadline. Recheck revocation after native restoration and immediately before worker/extension completion. Tests cover late published ACK with earlier timestamp, timely ACK continuing after deadline, and revocation during anchor restore. No claim of live BAZIS race reproduction.

The XML reader now requires explicit product quantity 1, exactly one product, and panel rows within the same recursive native item hierarchy used for inventory. Reject unexpected outside panels and unsupported nonempty edge lists (including drawing/СМЧертеж lists). Reserve individual identities before grouped quantities; prefer matching machining/finish/name; test mixed row orders, direct grouped rows and ancestor quantities. Missing native product quantity is deliberately unsupported rather than assumed to be one; actual export schema remains to be confirmed. Native numbering export, blank dimensions, finish placement, production documents and engineering approvals remain unverified.

Next native step after review and exact Windows CI: inspect the two already accepted v5 production packets and their ArtPos groups. Choose one existing verified cabinet, preferably with duplicate positions of equivalent parts if available. If neither has a repeat ArtPos, clearly scope the one real XML comparison to geometry, materials, quantities, drilling and observed positions, not proof of grouped row semantics. Use a disposable B3D copy, no rebuild, no renumbering of the accepted model, no old host reuse. The remaining rear/front combinations and parameterized MOVENTO are separate later gates.

## First real v5 native XML — export grouping differs from model numbering (2026-12-16)

Operator reports actual XML export from disposable copy of previously accepted two-front v5: 10 panels / 68 bores; exact 2fd01d2 comparator returned NeedsReview, 8/10 matched. Native export grouped two identical shelves under new position 20 with quantity 2, whereas their model positions were 8 and 9. Operator independently compared local machining. No private model/XML bytes, hashes or paths committed. This is operator-reported native evidence, not a remote inspection or production approval. CI #191 had 290/290 tests and 62/62 mutations on each runtime.

Candidate correction: project complete verified local model manufacturing profiles (material, size, contour, texture/face, native band parameters and placement, zero veneers, full local drilling). The section XML reader uses named representative identity, optional stable designation and measured XML material/dimensions/finish counts/complete local bore bijection, not equality of ArtPos. It reserves all unique representatives, finds a full one-to-one allocation of remaining equivalent model parts to group quantities, tests alternate row/part allocations for ambiguity, and requires pairwise profile equivalence within each group/export position. No arbitrary first match or reuse. Report original model positions separately from XML position, actual renumbered quantity, grouped rows, and scoped mapping/profile flags. XML contour geometry, edge/veneer material and exact placement, full numbering, blank allowances, material DB, hardware procurement and engineering approval are explicitly not verified. Legacy MOVENTO route retained.

Synthetic regression 8+9 -> 20 x2 plus negative profile/finish/machining/ambiguity/reuse/quantity tests and seeded order/renumber checks; Windows XML adapter regression verifies changed model positions and output reporting. Next step: exact CI-green candidate on the already saved private XML; no native rebuild, renumber or repeated export. Do not integrate main pending owner review.

## Measured geometry extension

Separate finished shelf thickness and explicit inset/overlay backs implemented offline. The c1e5df2 native result remains limited to uniform panels without a back. New geometry, catalog fittings, engineering and shop acceptance remain pending.

## Measured catalog cycle

Geometry d6fffd7 passed [validation #214](https://github.com/01M/bazis-mcp/actions/runs/50766075763) and [main #215](https://github.com/01M/bazis-mcp/actions/runs/50766635771) on both Windows runtimes, 414 tests each, no skips, 95/95 mutations. Rigid catalog mounting and bore/mesh readback implemented with synthetic coverage. See [constraints and outstanding native gates](measured-design.md#optional-rigid-and-composite-tfurnasm-catalog-fittings). No live run for either new cycle.

## Sparse calculated body evidence

Measured fittings a091868 passed [validation #216](https://github.com/01M/bazis-mcp/actions/runs/50768153221) and [main #217](https://github.com/01M/bazis-mcp/actions/runs/50768763689) with 423 tests, zero skips and 104/104 mutations on both Windows runtimes. The follow-up permits absent body entries while retaining strict hole inventory and association checks. Synthetic evidence only. Confirm the undrilled shelf and back alongside the drilled side in the grouped native run.

## Round shelf support precision

82eadf5 passed [validation #218](https://github.com/01M/bazis-mcp/actions/runs/50770576945) and [main #219](https://github.com/01M/bazis-mcp/actions/runs/50771040389) on Windows Node 22.14.0 and 26 with 424 tests, zero skips and 105/105 mutations. Precision revision c473d49 passed [validation #220](https://github.com/01M/bazis-mcp/actions/runs/50773339424) and [main #221](https://github.com/01M/bazis-mcp/actions/runs/50773926364) with 428 tests, zero skips and 112/112 mutations.

## Live grouped measured draft A/B acceptance and C diagnostic — 2026-12-21

BAZIS 2026.12.3 / Script API 9 executed the three prepared `c473d49` packages (A, B, C) against the pinned synthetic fixture. See [native results](archive/native-results.md#measured-draft-grouped-run-2026-12-21):

- **Package A (native accepted for tested scope):** single-assembly mixed-thickness veneered carcass (`16 mm` + `2×0.5 mm` body, three `25 mm` + `2×0.5 mm` removable shelves with `1.25 mm` side gap, `10 mm` uncoated inset back — 8 panels, 7 bands, 14 veneers, 0 calculated holes). Passed all 4 numbering phases, candidate and published reloads, disk SHA-256 verification and anchor restoration (`MeasuredDraftReopened`).
- **Package B (native accepted for tested scope):** two adjacent `16/25 mm` modules with `10 mm` overlay backs and front-depth closure (`20 + 370 + 10 = 400 mm`, 12 panels, 10 bands, 0 calculated holes). Shared `ArtPos` across identical parts of both modules while preserving distinct `MD.01.*`/`MD.02.*` designations through both reloads and anchor restoration (`MeasuredDraftReopened`).
- **Package C / C2 / C3 (native accepted for tested scope on `f2842a8`):** C2 diagnostic (`c3e8629`, [CI #222](https://github.com/01M/bazis-mcp/actions/runs/50776285166)) proved exact live `datumMode` enum values (`face = 1`, `faceFace = 2`, `faceButt = 3`, `box = 6`) and that `faceFace` shelf supports take `panel1 = shelf, panel2 = receiving side`. Fixed at `f2842a8` ([CI #224](https://github.com/01M/bazis-mcp/actions/runs/50779661651): 429 tests, 0 skipped, 114/114 mutations). Live **C3** run returned `MeasuredDraftReopened` with `anchorRestored: true`: 6 panels, 5 bands, 4 pinned rigid catalog shelf supports (`resolvedDatumMode: faceFace`, `physicalMeshVerified: true`, `frame: local`, `toleranceMm: 0.0001`, collar `1.0 mm` inside `1.25 mm` shelf gap, support upper generator flush with shelf underside, zero foreign panel intrusion), 4 calculated `Ø5 × 9 mm` side bores (`drillMode: 2`), zero bores on shelf and back (sparse `FindBodyInfo` verified), all 4 `ArrangeObjects` phases verified, both native reloads identical and disk B3D SHA-256 matched `receipt.json`.

Two-panel connectors/dowels, mitre cuts, fronts/kinematics, shop blank allowances, material DB binding and engineering sign-off remain open (`engineeringApproved: false`, `productionApproved: false`, `manufacturingBlankSizesVerified: false`, `attachmentVerified: false`).

## Hinged overlay doors and composite `TFurnAsm` catalog fittings (offline verified)

Extended the universal measured-draft generator (`src/cabinet-plan.ts`, `scripts/measured-transfer.mjs`, `scripts/measured-design.mjs`, `scripts/measured-draft-plan.mjs`, `scripts/measured-fittings.mjs`, `scripts/measured-draft-bundle.mjs`, `bridge/measured-draft-runtime.js`) with:
- Structured hinged overlay doors (`overlay-single-left`, `overlay-single-right`, `overlay-double`, plus backward-compatible `overlay-double16`), exact front-depth closure with `back` and `front`, 4-edge door banding (`left`, `right`, `bottom`, `top` in `AddButt` and independent readback), optional separate `doorVeneer`, and automatic ГОСТ 16371-2014 clause 5.2.2 opening gap compliance (`<= 2.0 mm`).
- Composite `TFurnAsm` catalog assemblies (`assembly: "composite"`, `.fr3d`/`.f3d` SHA-256 catalog pins, `kind: "hinge"` on `faceFace` `[side, door]` plus composite `connector`), recursive unique-UID non-panel subtree traversal, word-boundary `requiredMemberPatterns` verification (e.g. `71B3550`, `173L6100`), multi-carrier `NewHoleDrilling` registration and 1-to-1 calculated bore matching, foreign-panel mesh collision checks, and full reload/diagnostic checks (437 tests, 123 targeted mutations locally; live BAZIS API 9 acceptance pending).

All four approval flags remain `false` until the corresponding live native, shop and engineering sign-offs pass.
