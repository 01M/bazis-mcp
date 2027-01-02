# Current implementation and evidence

**Stage 9 — native donor transfer and closed XML accepted.** [Package 3](../NEXT_SESSION.md) · [Open decisions](#active-native--shop-blockers) · [CI](#verified-offline-revisions) · [A–E roadmap](native-first-roadmap.md) · [December history](archive/status-history-2026-12.md)

## Veneer and hardware calibration

After the 11 read-only fragment inspections on `c49a7b4a`, the operator verified [both calibration drafts](archive/native-results.md#veneer-and-tandem-calibration) in one 53.53 s resident batch on `a7ad7874` (BAZIS 2026.12.3 / API 9). Independent readback, both reloads, anchor restoration and host shutdown passed.

The [verifier change](#sharded-windows-validation) passed standalone strict replay of both unchanged closed exports with 5/5 and 14/14 panels, 16/16 and 32/32 bores, 8/8 bands with verified sides and no unexpected hardware or zero-width profiles. No new BAZIS run or receipt verification took place. Keep [these bindings](measured-design.md#pinned-calibration-studies) scoped to the tested configurations. The 33 mm profile exceeds the hinge caption's 32 mm rating. Confirm application, veneer balance, reveal, load, swing, stock and drilling separately. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.

## Workshop Canon v2

[Planning rules](measured-design.md#workshop-canon-v2) and [seeded checks](historical-property-coverage.md#workshop-canon-v2) cover both 16.5 mm veneer faces, support and hanger selection, narrow frames, thick doors, niche fillers and fastener visibility. Synthetic reload and XML evidence only. No new native session or catalog pin. Keep veneer balance, actual edge stock, installation clearance, hanger capacity, drilling trials and thick-door swing open. No change to the four approval flags.

## Single-input order cycle

The [local order workflow](order-workflow.md#one-input-for-the-whole-order) uses one intent for the preview, separately authorized empty-seed preparation and strict post-export issue. A synthetic four-panel frame with 16 fitting sites and 32 bores reached a checked nine-sheet A3 album and a current passport. A 49-panel installation retained unresolved contacts even with passing design and drawing checks. [Timings and limits](testing.md#synthetic-order-timings) concern offline processing only. No new BAZIS session, site verification, shop decision or production approval. The closed donor observations below remain unchanged.

## Sharded Windows validation

Resolve `Verify explicit veneer orientation and native TANDEM lock materials in closed XML` by sole parent `a7ad78746f1fbcc5bbef48d7f4abe3f798db59d5`. Prefer [Integrate-Validation.mjs](testing.md#verifying-a-candidate). For independent review run `node scripts/Verify-CiRun.mjs --sha <sha> --wait --catalog`. Require one successful validation attempt with all sixteen Windows jobs, no skipped tests and [all 2,859 catalogue IDs](historical-property-coverage.md#closed-calibration-xml) killed exactly once per runtime across its six mutation shards. Record both test totals and `durationSec`. Advance main by fast-forward only from the stated parent. Run `node scripts/Verify-CiRun.mjs --sha <sha> --wait --check-main` and check for `reuse` of that validation. A full fallback requires verification of the full matrix. See [automated gates](testing.md#automated-gates).

## Donor reloads

**Closed on `5957770a`.** The [measured cabinet](archive/native-results.md#measured-donor-cabinet) passed in BAZIS 2026.12.3 / API 9 with nine named panels, two outward-opening leaves, 32 installations, four linked pairs and 80/80 holes. Numbering recorded `donorNumberingChanges: 8`. Both reloads passed with `donorReloadChanges: 16` across four phases, byte-identical corresponding snapshots, restored anchor and clean stop. Strict review rejected the open-door export at 62/80. Closing both leaves and stopping playback yielded 80/80 with zero warnings and zero errors. The earlier [reload diagnostic](archive/native-results.md#donor-reload-diagnostic) remains historical.

**Engineering review remains open.** Final survey, attachment, blank sizes and physical trials remain with the designer. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`. Preserve this closed package without rerunning it.

**Offline correction.** After a successful positioned readback, only matching raw and transformed rigid donor through depths may move within 1e-9 mm of both the previous depth and the single matching bore. All calculated holes, article positions and other fields remain exact. The two loads must agree byte for byte, as must both checks. Review walks backward from the final check through each recorded digest and projection, any round commit and then numbering. All four approvals remain false.

**Previous CI baseline.** On `5957770a` both Windows jobs killed all [2,730 named mutations](historical-property-coverage.md#donor-reloads) in the same attempt. [Validation and main](#verified-offline-revisions) used the same revision. The elapsed validation time was 634 seconds.

## Donor numbering

**Earlier transfer.** The [diagnostic transfer](archive/native-results.md#donor-numbering-diagnostic) on `30b5985` reached verified numbering and readback after 16 donor clones, 16 catalogue installations, four linked pairs and 80 calculated holes. The comparison stopped before commit. The anchor reopened successfully. See [subsequent evidence](#donor-reloads).

**Offline correction.** After both readbacks, only a rigid donor connector's through depth may change by at most 1e-9 mm. Local and transformed values must agree exactly and the calculated depth must agree within 1e-12 mm. A calculated depth may move only with its matching definition and within the same 1e-9 mm bound. The receipt binds the changes to the first unnumbered snapshot. Review reconstructs it and replays the check. No later phase uses this tolerance. All four approvals remain false.

**Revision check.** Resolve `Verify donor through-hole depth refinements during measured numbering` with sole parent `33a5691`. On the same validation attempt inspect the exact candidate SHA, both Windows logs (Node 22.14.0 and 26), the full test totals, zero skips, all [2,710 named mutations](historical-property-coverage.md#donor-numbering) killed and both exits zero. Advance only from that parent. Require `CI mode = reuse` on main for the identical SHA and validation run.

## Package 2D

**Site review.** [Survey calculations](measured-design.md#site-survey) keep missing readings, inconsistent diagonals and unknown fixing travel open. A hypothetical return may obstruct a door even when cabinet-only motion passes. A straight extraction deficit requires a separate removal trial. A drawing can pass print checks while installation remains blocked.

**Hardware evidence.** The measured batch now reports how much of a housing is represented inside a pocket and the projected plate area affected by candidate edge radii. A partial catalogue shape cannot establish seating or adhesion. Actual clipping, removal, wall attachment, delivery, shelf load, finish and shop approval are outstanding. Engineering, production, manufacturing blank sizes and attachment flags remain false. No new native acceptance.

**Revision check.** Resolve `Check surveyed niches, hardware coverage and printed assembly details` with sole parent `3edc289`. Inspect raw Windows Node 22.14.0 and 26 logs from the same validation attempt. Require the exact candidate, no skips, all [old and new controls](historical-property-coverage.md#package-2d) killed and both exits zero. Advance only from that parent. Verify `CI mode = reuse` on main for the identical SHA and run.

## Package 2C

**Offline preflight.** [Measured XML](measured-design.md#scope-of-the-measured-xml-and-catalog-checks) checks panel cores, rectangular outlines and the named representative of each manufacturing group. Material articles, piece counts and units are checked independently of fitting totals. Four unchanged measured exports passed in standalone strict mode. The [reference](#package-2b) retains its own review path. Neither result establishes a new native transfer.

**Compatibility limit.** Three older MOVENTO exports use handed lock codes, a shorter main-material code and a placeholder unit. Strict comparison now refuses these rows. Preserve the historical observations and XML. Resolve the export convention separately before relying on that family for a fresh order. Only an explicitly pinned donor may have different object and material codes.

**Motion and drawings.** The simple swing and plan arc follow the validated animation edge in the installed frame. Physical hinge travel and site obstacles remain unverified. Synthetic tests cover paired sections and attachment axes, compact and detailed A3 sheets, eight machining cards including mirrored 18-bore sides, and strict rejection of damaged labels. Staging failures retain both causes. Native link and reload diagnostics carry local identity evidence. No print, shop or live acceptance follows from the offline checks.

**Revision check.** Resolve `Verify measured XML, align swing axes and issue checked A3 drilling albums` with sole parent `93fed23`. On the same validation attempt check the exact SHA, Windows Node 22.14.0 and 26, no skips, all [previous and new mutation IDs](historical-property-coverage.md#package-2c) killed and both exits zero. Advance only from the stated parent. Require the main gate to report `CI mode = reuse` for that SHA and run.

## Package 2B

**Accepted reference on `904e37f`.** BAZIS 2026.12.3 mounted 16 rigid fasteners and drilled 32 holes on eight panels. All four panel pairs returned the expected links. Both reloads, independent readback, anchor restoration and clean stop passed. The operator witnessed zero export warnings, no inside cups and no separate countersink. [Closed review](joinery-probe.md#closed-end-first-reference) matches the unchanged XML with four congruent pairs and separate object and material codes. The 20 mm end hole gives `dowelBottomClearanceMm: 0`. See [native evidence](archive/native-results.md#end-first-reference).

**Offline transfer.** The [measured donor](measured-design.md#pinned-joinery-donor) uses a pinned model without selection dialogs. Synthetic coverage includes the module tree, both hands, numbering, links, reloads, strict XML and four A3 sheets. No complete native donor order or production approval follows from the reference. All four flags remain false.

**Revision check.** Resolve `Clone pinned joinery donors into measured assemblies and verify closed exports` with sole parent `904e37f`. Inspect raw logs on one full validation attempt for Windows Node 22.14.0 and 26, 1,322 passes each, no skips, [all 2,490 named mutations](historical-property-coverage.md#package-2b) killed and both exits zero. Advance main only from the stated parent. Confirm `CI mode = reuse` identifies that validation run and the identical SHA.

## Joinery panel order

**Native diagnostic on `24a6e61`.** BAZIS 2026.12.3 API 9 mounted all eight screws and eight dowels. Exact names, datum 3, zero triangles and [local hole definitions](native-api9-observations.md#порядок-панелей-facebutt) were observed. Passing the side first produced eight 128 mm through holes along ±Y and no carrier links on any pair. The check stopped at `D187L/side-left` before commit. The empty anchor was restored, `cleanStop: false`, no retry.

**Correction.** The [standalone mount](joinery-probe.md#facebutt-panel-order) takes the end panel first. Plans, link queries and review retain the side first. The [closed reference](#package-2b) confirms ±X drilling on the tested stock. Zero dowel clearance leaves the +2 mm shop allowance open.

**Revision check.** Resolve `Mount standalone faceButt fasteners with the end panel first` with sole parent `24a6e61`. Inspect the full validation logs for Windows Node 22.14.0 and 26 in one attempt. Require 1,300 passes each, no skips, [all 2,340 mutation IDs](historical-property-coverage.md#joinery-panel-order) killed and both exits zero. Fast-forward only from that parent and verify that `CI mode = reuse` identifies that validation run and the identical SHA on main.

## Joinery selection

**Native diagnostic on `79ab49b`.** In BAZIS 2026.12.3 the split loader ran the pinned body, built eight panels, restored the active material and recorded both dialog selections. The [observed screw and pin](native-api9-observations.md#выбор-евровинта-и-шканта) matched their exact labels and resolved to `faceButt`. The old controller rejected the pin's stored zero before mounting. The failure record confirms `anchorRestored: true`, `cleanStop: false` and no retry. Offline source verification passed. Preserve this attempt.

**Offline change.** [Selection checks](joinery-probe.md#selection-and-mounted-datums) now require the exact type for each card. Only the dowel may store zero in the parameters or mounted tree. A fresh, separately authorized reference must establish mounted names, local definitions, drilling, panel links, both reloads and witnessed closed XML. The 20 mm end depth still leaves zero bottom clearance. All four approvals remain false.

**Revision check.** Resolve `Validate joinery screw and pin types against resolved faceButt selections` with sole parent `79ab49b`. Inspect the two Windows logs (Node 22.14.0 and 26) on one full validation attempt. Require 1,298 passes each, no skips, all 2,315 previous mutation IDs and [25 additions](historical-property-coverage.md#joinery-selection) killed, both exits zero. Fast-forward only from that parent. Require `CI mode = reuse` on main with the identical SHA and validation run.

## Joinery editor formatting

**Native diagnostic on `260e866`.** BAZIS 2026.12.3 reformatted the generated reference script on Run. The old raw entry hash check failed outside the diagnostic handler, before either selection dialog. No `failure.json` was recorded. An offline reconstruction matched the original manifest and the editor-saved file passed the existing AST comparison despite BOM, spacing and mixed line endings. Preserve the attempt. Selection, mounting and drilling remain unverified.

**Offline change.** `Pin joinery probe bodies and verify editor entrypoints by syntax tree` has sole parent `260e866`. The [standalone loader](joinery-probe.md#editor-and-source-verification) executes a pinned sibling body. Node reviews both entrypoints and the controller records early refusals. The resident host precedent does not establish a native pass for this probe.

**Revision check.** Resolve this parent and subject to one SHA. In one full validation attempt inspect both Windows logs (Node 22.14.0 and 26). Require 1,291 tests each, zero skips, all 2,302 prior mutation IDs and [13 new kills](historical-property-coverage.md#joinery-editor-formatting), both exits zero. Fast-forward only from that parent and verify that `CI mode = reuse` identifies that validation run and SHA on main.

## Parametric joinery cards

**Offline scope.** `Bind witnessed joinery cards to exact dowel drilling and head evidence` has sole parent `e274747`. The [standalone probe](joinery-probe.md) now checks a witnessed generic 7×50 or marked KON 7×50 IB with an 8×30 dowel. The exact declared 20 or 22 mm end depth applies through edited XML. A 32-bore reference can record witnessed absence of a separate countersink. The 20 mm case reports zero bottom clearance. The shop allowance is +2 mm. No live selection, mount, seating or shop acceptance is established by this change.

**Revision check.** Resolve this subject and parent to a single SHA. Inspect both Windows logs (Node 22.14.0 and 26) in one full validation attempt for 1,285 tests each, zero skips, all 2,281 previous mutation IDs plus [21 new controls](historical-property-coverage.md#parametric-joinery-cards) killed and both exits zero. Advance main only from that parent and verify `CI mode = reuse` names that validation run and SHA.

## Package 2A

**Offline scope.** `Add measured display names and a one-shot joinery calibration probe` has sole parent `0aa7d5d`. [Optional names](operator-guide.md#display-names) reach native panel and block creation, numbering readback, grouped XML review and A3 captions. The [standalone probe](operator-guide.md#standalone-joinery-probe) isolates the two dialog selections, eight synthetic MDF panels, 16 placements, independent drilling and saved readback from the resident host. The [review](joinery-probe.md) requires witnessed exports of the reference, pinned file transfer and edited copy. Pilot depths 36 and 37 mm remain diagnostic failures against the 35 mm card. Native acceptance and production approval remain open.

**Verification.** Resolve that subject and parent to one SHA. On the validation push require full CI, Windows Node 22.14.0 and 26 on one attempt, zero skips, the previous 2,149 distinct mutation IDs plus [132 new controls](historical-property-coverage.md#package-2a), and zero exits for tests and mutations. Require the main gate to name the same SHA and validation run with `CI mode = reuse`. Preserve the accepted A, B3 and C4 observations below.

## Workshop canon v1

**Offline implementation.** [Door planes](measured-design.md#workshop-canon-v1) separate conditional CAD positioning from installed depth, opening, adjacent inserts and drawings. [Workshop checks](workshop-standards.md) cover plate contact, pilot datums, shelf supports, edges, calculated joints, hinge placement, drawers, site measurements and revision evidence. See the [regression matrix](historical-property-coverage.md#workshop-canon-v1). All four approvals remain false.

**[Native results on `a62efeb`](archive/native-results.md#outward-motion-and-carrier-referenced-pockets).** B3 passed before C3 stopped the batch. BAZIS 2026.12.3 ran the [compact empty host](operator-guide.md#compact-empty-host) and its separate plan via `vm.Script`. The operator reported under one second each for opening the editor and starting the host.

| Case | Evidence on that revision | Next gate |
| --- | --- | --- |
| [A · +Z](archive/native-results.md#zero-seat-and-support-calibration) on `75b5301` | Accepted live, both leaves opened out and closed. Model seat 0 mm, working air 3 mm, 37 mm pilots and 76 mm bottom drilling. Strict closed XML matched 32/32 bores with zero export warnings. | Preserve the accepted case. No rerun. |
| B3 · −Z with 250 mm open insert on `a62efeb` | Accepted live. Both reloads passed, `anchorRestored: true`. Operator witnessed outward opening. Model seat 0 mm, working air 3 mm, 37 mm pilots and 76 mm bottom drilling. Strict closed XML matched 16/16 bores with zero export warnings. | Preserve B3. No rerun. |
| C3 · supports on `a62efeb` | Diagnostic stop before commit. The pocket was 6.5 mm from the carrier and 5.5 mm from the shelf end. The old expectation missed by 1 mm. Draft recovery reported `reopened-anchor-verified`, host status `host-failed`. | Retain this attempt separately from C4. |
| [C4 · supports](archive/native-results.md#c4-shelf-supports) on `c3c0552` | Two native reloads, independent readback, 6 panels, 12 edges, 12 bores, 1,280 triangles, 0 unexplained intersections, anchor restored and clean stop. Original strict XML review rejected the grouped nickel D5 row. | Standalone strict replay on the revision below passed the unchanged export. No rerun. |

**C3 offline replay.** All eight supports and 12 bores matched. Clipping 1,280 triangles against the six recipe panels found zero unexplained intersections. The [regressions](historical-property-coverage.md#smooth-flipper-carrier-datum) retain a zero-gap negative control.

**Standalone XML replay.** The revision titled `Verify grouped D5 supports and bind required contacts to planned panels` with sole parent `c3c0552` passed `Verify-MeasuredXml.mjs --strict-zero-width` on the original C4 export. 6/6 panels, 12/12 edges with verified sides, 12/12 bores, 4/4 each of 2574 20, 2574 50 and D5, zero unexpected rows and zero issues. A, B3 and the earlier tall pair also passed. The historical receipt and original rejection remain unchanged.

**Offline contact checks.** [Full-order preparation](measured-design.md#required-carcass-contacts) now requires the actual frame joints, suitable visibility and tool access. In the [synthetic regression](../tests/tall-magnetic-draft.test.mjs), removing four joints leaves 48 bound bores. All four contacts still block preparation. Adding the 32 calculated bores gives 80 in the machining check and zero calibrated KON joints. The lift enamel, glass stock and common hinge clearances have [offline controls](historical-property-coverage.md#carcass-contacts-and-grouped-supports).

**Revision check.** Find the exact SHA above by parent and subject. Inspect both Windows jobs on the same attempt for zero skips, the 2,083 previous mutation IDs and 66 additions, and both exit codes 0. Advance main only from that parent and check `CI mode = reuse` against the same validation run.

## Tall magnetic bindings

**Live pass, 2026-12-27.** On `ba1e51a` one empty-seed Resident Host job in BAZIS 2026.12.3 built the [1106 × 1205 × 220 mm two-door cabinet](archive/native-results.md#tall-two-door-cabinet) and reloaded it twice in 48 s. Independent readback, anchor restoration, clean stop and strict closed XML review passed. The operator observed both leaves open and close and zero export warnings. The live model has 9 panels, 24 fittings and 72 native bores. The separate [synthetic replay](historical-property-coverage.md#tall-magnetic-bindings) has 68 bores.

**Engineering review open.** Top view confirmed ΔZ = 3 mm and ΔX = 2 mm (3.606 mm diagonal). Both 955.1008 strikes have zero overhang and 0.25 mm lower margin. Bottom drilling measures 73 mm. Resolve strike contact (`outerMeshZ = 199`, `rearZ = 198` mm) and [173L6100 pilots](measured-design.md#173l6100-plate-datum) 34 mm from the front edge against the 37 mm system row at 3 mm air. Review smooth FLIPPER 2574 50 in place of 2574 36, spare rows, loads, attachment, blanks and final site measurements. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.

## Admission and evidence scope

The [resident controller](../scripts/resident-batch.mjs) accepts **1–8 distinct prepared IDs**. The [single-order route](operator-guide.md#one-real-order) and [grouped preparation](operator-guide.md#grouped-acceptance-for-bazis-2026123) use the same controller. Keep each package on its prepared revision. A restored draft alone cannot prove host recovery.

| Live empty-seed run | Native result | Closed XML evidence |
| --- | --- | --- |
| [Six models](archive/native-results.md#grouped-empty-seed-resident-host-live-acceptance--xml-calibration-d1b0c3e--xml-193ab1a--2026-12-26) · `d1b0c3e` | All six models reopened in 2 min 45 s. Independent readback, restored zero-root anchor, clean shutdown and pre-XML review passed. | The original batch XML review rejected container rows. Parser changes at `e754d19` enabled **standalone** strict verification on `193ab1a`. All six witnessed exports passed, including edge slots in four directions. No cross-revision batch review. |
| [One cabinet](archive/native-results.md#tall-two-door-cabinet) · `ba1e51a` | `ResidentMeasuredDraftVerified` with both reloads, independent readback, restored anchor and clean shutdown | **Same-revision** `Review-MeasuredBatch.mjs --require-xml --strict-zero-width` passed. No issues, zero-width profiles or unexpected hardware rows. |
| [Measured donor cabinet](archive/native-results.md#measured-donor-cabinet) · `5957770a` | Numbering, candidate and published reloads, restored anchor and clean shutdown | **Same-revision** strict review passed with both leaves closed and playback stopped. The saved model was unchanged across export. |

## Verified offline revisions

| Revision | Windows validation (Node 22.14.0 and 26, each) | Main push |
| --- | --- | --- |
| `ba1e51a` · tall CLIP doors, explicit magnetic gaps and spare rows | [52145728895](https://github.com/01M/bazis-mcp/actions/runs/52145728895) · 1193/1193 tests, 0 skips, 1968/1968 mutations killed, both exits 0 | [52146662063](https://github.com/01M/bazis-mcp/actions/runs/52146662063) · `reuse` |
| `1381f02` · single-run evidence | Markdown diff only, code unchanged from `ba1e51a` | [52158096472](https://github.com/01M/bazis-mcp/actions/runs/52158096472) · `docs` |
| `2dba9db` · workshop canon v1 | [52376750972](https://github.com/01M/bazis-mcp/actions/runs/52376750972) · 1219/1219 tests, 0 skips, 2019/2019 mutations killed, both exits 0 | [52378553551](https://github.com/01M/bazis-mcp/actions/runs/52378553551) · `reuse` |
| `75b5301` · zero-seat cup and strike | [52487485317](https://github.com/01M/bazis-mcp/actions/runs/52487485317) · 1222/1222 tests, 0 skips, 2040/2040 mutations killed, both exits 0 | [52489046244](https://github.com/01M/bazis-mcp/actions/runs/52489046244) · `reuse` |
| `a62efeb` · outward motion, shelf supports and split host | [52494653505](https://github.com/01M/bazis-mcp/actions/runs/52494653505) · 1231/1231 tests, 0 skips, 2071/2071 mutations killed, both exits 0 | [52496192088](https://github.com/01M/bazis-mcp/actions/runs/52496192088) · `reuse` |
| `c3c0552` · smooth pocket carrier datum | [52500570828](https://github.com/01M/bazis-mcp/actions/runs/52500570828) · 1234/1234 tests, 0 skips, 2083/2083 mutations killed, both exits 0 | [52502130498](https://github.com/01M/bazis-mcp/actions/runs/52502130498) · `reuse` |
| `0aa7d5d` · grouped supports and required contacts | [52518982216](https://github.com/01M/bazis-mcp/actions/runs/52518982216) · 1248/1248 tests, 0 skips, 2149/2149 mutations killed, both exits 0 | [52520111334](https://github.com/01M/bazis-mcp/actions/runs/52520111334) · `reuse` |
| `79ab49b` · split joinery loader | [52618596002](https://github.com/01M/bazis-mcp/actions/runs/52618596002) · 1291/1291 tests, 0 skips, 2315/2315 mutations killed, both exits 0 | [52620132744](https://github.com/01M/bazis-mcp/actions/runs/52620132744) · `reuse` |
| `904e37f` · end-first mounting | [52627687514](https://github.com/01M/bazis-mcp/actions/runs/52627687514) · 1300/1300 tests, 0 skips, 2340/2340 mutations killed, both exits 0 | [52629588577](https://github.com/01M/bazis-mcp/actions/runs/52629588577) · `reuse` |
| `93fed23` · pinned donor transfer | [52634144474](https://github.com/01M/bazis-mcp/actions/runs/52634144474) · 1322/1322 tests, 0 skips, 2490/2490 mutations killed, both exits 0 | [52635711157](https://github.com/01M/bazis-mcp/actions/runs/52635711157) · `reuse` |
| `5957770a` · donor reloads | [53186144772](https://github.com/01M/bazis-mcp/actions/runs/53186144772) · 1399/1399 tests, 0 skips, 2730/2730 mutations killed, both exits 0 | [53187502659](https://github.com/01M/bazis-mcp/actions/runs/53187502659) · `reuse` |
| `e9229bd9` · sixteen Windows jobs | [53211014685](https://github.com/01M/bazis-mcp/actions/runs/53211014685) · attempt 1, 116 s, 1416/1416 tests, 0 skips, 2772/2772 mutations killed | [53211287353](https://github.com/01M/bazis-mcp/actions/runs/53211287353) · `reuse` |

For each push, match the commit SHA and branch to the successful [CI gate](../scripts/ci-gate.mjs) log. `CI mode = docs` checks a regular Markdown-only diff. `reuse` on `main` identifies the exact successful validation run. For `full` verify [all sixteen Windows jobs](#sharded-windows-validation). Older two-job records describe their own revisions. See [earlier SHA and CI records](archive/status-history-2026-12.md#verified-offline-revisions).

| Offline scope | Limits of the evidence |
| --- | --- |
| [Modern kitchens](measured-design.md#modern-kitchen-construction) and [LED and wardrobe equipment](measured-design.md#c1-lighting-and-wardrobe-equipment) | Gola, tops, appliances, combined machining, drivers and rails need native and workshop checks on the selected variants. Earlier corner runs cover their own assemblies. |
| [Room, delivery, erection and CPQ](measured-design.md#room-installation-and-delivery) | Comparison uses physical metrics. Verify real clearances, handling, attachment and site conditions. |
| [Workshop defaults and hardware](workshop-standards.md) · [drawing replays](archive/workshop-replays.md) | `standard-rf` is opt-in. 3D drilling, four-bar motion, shelf loads and four-sheet A3 `compact-rd` checks use supplied or synthetic data. Confirm calibration, physical print and shop limits. |

## Universal Measured Draft acceptance matrix (BAZIS 2026.12.3 / Script API 9)

[Stage logs and CI history](archive/status-history-2026-12.md) · [Detailed native observations](archive/native-results.md)

| Stage / Package | Exact SHA & CI | Live native BAZIS scope accepted | Closed XML |
| --- | --- | --- | --- |
| Baseline draft & numbering | `c1e5df2`, [CI #212](https://github.com/01M/bazis-mcp/actions/runs/50763200635) | Dual veneer, removable shelves (`1.25 mm` gap), 4-phase `ArrangeObjects` `UID -> Designation` restore | N/A |
| Grouped A/B & rigid C3 | `c473d49`, `f2842a8` ([CI #224](https://github.com/01M/bazis-mcp/actions/runs/50779661651)) | Mixed `16/25 mm` thicknesses, `inset`/`overlay` backs, multi-module `ArtPos`, rigid D5 `faceFace` collar/mesh & sparse `FindBodyInfo` | N/A |
| Stage 1 — Doors & composite hinges (`D1`) | `ce8a8eb`, [CI #227](https://github.com/01M/bazis-mcp/actions/runs/50785238094) | Hinged overlay doors, 4-edge banding, composite `.fr3d` `BLUM 71B3550 + 173L6100` + D5 (`24` bores) | ✅ (`D1.xml`) |
| Stage 2 — 45° mitre bevels (`E1c`) & kinematics | `18311af`, `612fc25` ([CI #236](https://github.com/01M/bazis-mcp/actions/runs/50800427684)) | Solid `16 mm` 45° `AddCut` bevels, mirrored `FrontFace` & `ArtPos`; veneered sharp-tip kernel boundary kept unwaived (`E1/E1b`) | N/A |
| Stage 3 — Drawers & composite `MOVENTO` (`E2`) | `1efb190`, [CI #234](https://github.com/01M/bazis-mcp/actions/runs/50795166612) | Parametric `SKW/SKL` drawer box + overlay facade + composite `box` `MOVENTO L=350` (`28,888` tris, `4` bores) | ✅ (`E2.xml`) |
| Stage 4 — Strict XML verification | `cff4c89` / `Verify-MeasuredXml.mjs` | 1-to-1 panel, clipped cut size, edge band, local bore, hardware article & zero-width profile verification | ✅ (`D1`, `E2`) |
| Stage 5 — Multi-module composite (`F1c`) | `cff4c89`, [CI #240](https://github.com/01M/bazis-mcp/actions/runs/50819244775) | `26` panels, `14` fittings (`106,552` tris), `86°` door-vs-drawer kinematics limiter, `36` bores | ✅ (`F1.xml`) |
| Stage 6 — `+Z` front & `TAnimBlock3D` (`F2b`) | `4c5f2a0`, [CI #242](https://github.com/01M/bazis-mcp/actions/runs/50855651427) | Native `+Z` face-forward orientation, outward door swing (`110°`/`86°`) & `+350 mm` drawer travel | ✅ (`F2b`) |
| Stage 7.1 / 7.3 — Catalog `.FDB`, curves & full hardware | `24df3a0`, `16e67ba` ([CI](https://github.com/01M/bazis-mcp/actions/runs/51760025678)) | Workshop `.FDB` binding, `70T3550`, `FLIPPER`, `TIP-ON`, `MOVENTO L=400`, bent `R1330` panel (`652` tris) | ✅ (`bath`, `desk`) |
| Stage 7.4 — Carcass joinery | `3be2367`, [CI](https://github.com/01M/bazis-mcp/actions/runs/51813078533) | `measured-joinery.mjs`, `PAD` + `TARGET J10` (`24` fittings, `68` bores, through-bore XML) | ✅ (`bath-joined`) |
| Package 1 — Plinth, 4-side grooved rear, partitions | `a8080b1`, `de4fe79` ([CI](https://github.com/01M/bazis-mcp/actions/runs/51826212834)) | `100 mm` plinth, 4× `AddCut(freeForm)` `П4x8` + `verifyGrooveMesh`, `partition-1`, `40` bores, `<СписокПазов>` `<Тип>0</Тип>` | ✅ (`export.xml`) |
| Package 2 / Stage 7.2 — MCP & Resident Host batch | `9832e03`, `de4fe79` ([CI](https://github.com/01M/bazis-mcp/actions/runs/51822113257)) | `25` MCP tools at that revision, single-launch AST-verified `host.js`, 2 sequential `--resident` drafts (`2 mm` PVC + `under-sides` plinth + `2× MOVENTO`), `anchorRestored: true`, clean `stop.json` | Not exported (`xmlChecked: false`) |
| Grouped empty-seed Resident batch (6 models) & calibrated XML | `d1b0c3e` ([CI](https://github.com/01M/bazis-mcp/actions/runs/51997295678)) · XML `193ab1a` ([CI](https://github.com/01M/bazis-mcp/actions/runs/52006073363)) | Zero-root `empty-seed` anchor (`1,961` B), `6/6` reopened (`104` panels, `96` bores, `6` paired `400×350` through cuts, resized `71B`/`70T`/`FLIPPER`/`TIP-ON`/`MOVENTO 400`/`PAD`/`TARGET`, both `90°` corners, upper `doorLift` fronts), `anchorRestored: true`, clean `stop.json` | ✅ `6/6` standalone `Verify-MeasuredXml --strict-zero-width` (`edgeSideStatus: "verified"`, `0` issues) |

## Evidence vocabulary

| Status | Meaning |
| --- | --- |
| Native accepted | Operator reported successful native BAZIS 2026.12.3 checks at a specific revision; see the linked evidence. |
| Offline compared | Independent calculation or file comparison performed without the native engine. |
| Implemented / CI verified | Implementation at the specified revision passed Windows CI (`Node 22.14.0` & `26`, tests + source-only mutations). Native evidence is separate. |
| Native blocked | A real native run failed or necessary native evidence is missing; no accepted output claim. |
| Documented / planned | Vendor API or intended feature; availability/behavior not established in our native scope. |
| Production approved | Requires actual engineering/manufacturing review; no current product has this status. |

## Legacy accepted native baseline (2026-12-14 — 2026-12-16)

Preserved as compatibility layer; full historical records live in [status-history-2026-12.md](archive/status-history-2026-12.md), [native results](archive/native-results.md), [transfer history](archive/cabinet-native-transfer.md) and [resident acceptance 2026-12-15](archive/resident-acceptance-2026-12-15.md).

| Milestone | Native acceptance / evidence | Scope |
| --- | --- | --- |
| Protocol v3 and read-only bridge | `27752b7` and subsequent native read tests | Single script-owning saved document, read-only loopback HTTP lifecycle |
| Scoped synthetic MCP create/save | `d9d030f`, CI #12 | Positive compound creation and independent reopen |
| MOVENTO elastic width, clean output & numbered reuse | `0a75219` → `b7855a3` (CI #60–#78) | `13` panels, `40` bands, `16` veneers, `76` joinery, `174` calculated holes; `850/800/875/825/900 mm` |
| Hinged width & depth clean seed | `bb78da6` → `790840a` (CI #81–#86) | `16` panels, `2` doors, `6` shelves, `12` hinges, `78` joinery, `184` calculated holes |
| Legacy resident host reuse | `018d714`, [CI #120](https://github.com/01M/bazis-mcp/actions/runs/49406095564) | `4` sessions / `8` jobs on one manually launched anchor (`hinged`, `MOVENTO`, `2`-section hinged row) |
| Calibrated mixed composition | `74d2b60`, [CI #136](https://github.com/01M/bazis-mcp/actions/runs/49425047520) | Two `hinged + MOVENTO` layouts (`20/40 mm` gap, `29` panels, `358` bores) at calibrated `0.00903754619260629` accuracy; original accuracy restored ([investigation](archive/active-mesh-investigation.md)) |
| Shared carcass (v3 open, v4 dowels, v5 outer fronts, private rear16) | `1cfab6e` → `d953d36` (CI #143–#186) | Bare `MDF16` `2–4` sections, calibrated drilling-only `8×30` dowels, `1–2` outer hinged fronts, historical `rear16` extension |
| Native v5 XML grouping reconciliation | `2fd01d2` / `2337210` / [record at `81de390`](native-specification.md) | Reconciled grouped shelf export (`8+9 -> 20 ×2`) via pairwise local manufacturing profile equivalence |

## Active native & shop blockers

| Blocker | Current state | What is needed |
| --- | --- | --- |
| Carcass joints | [End-first reference](#package-2b) and [measured clones](#donor-reloads) passed both reloads and strict closed XML. No spare dowel depth. | Resolve seating, bottom clearance, tool access and concealment with the shop. Confirm editability separately on an authorized copy. |
| Shelf supports | C4 confirmed geometry and drilling for the two tested assemblies. Its material match was provisional. | Check exact material, drill point, residual wall, load, bearing, retention and fit with the shop. |
| Corner & lift-up engineering/shop approval | Native `90°` geometry, seam bearing, cutouts, rotated `MOVENTO 400`/`71B3550`, `doorLift` axes and closed XML accepted on `d1b0c3e`/`193ab1a` | Calibrated lift-up catalog hardware (AVENTOS/gas struts), force/load selection, real joint strength and site clearance review by human furniture engineer |
| Saved edits and revision provenance | Synthetic API 9 capture, existing-order audit, three-way comparison and document drift passed offline | Verify measured keys, pose, real cuts and bores on one separately approved edited copy (`OrderReference.ps1` → `Review-Order.mjs`). Witness the closed export. A checksum alone cannot establish when a document was generated. |
| Workshop `shop-profile.json` & blank allowances | Provisional local shop profile only; historical `.FDB` evidence pending exact article and explicit thickness checks under the new rules, no signed-off shop blank/enamel/edge policy | Confirm sheet limits, min bandable blank size, enamel blank allowances, unsupported span limits and preferred carcass/inter-module `.f3d` connectors with the workshop |
| Stage 9 single live job | [Tall cabinet](#tall-magnetic-bindings) on `ba1e51a` passed both reloads and same-revision strict closed XML review. Build and reloads took 48 s. | Review construction, drawings and final measurements. Measure the full workflow, operator actions and rework separately. |
| Live `parallelFaces` inter-module tie | `measured-joinery.mjs` (`jointType: "parallel"`) & `datumMode.parallelFaces === 5` verified offline / enum-confirmed live | Select a real local inter-module tie `.f3d` and verify live mounting, bores and closed XML on adjacent modules |
| Optional remaining local hardware pins | Resized `71B3550`, `70T3550`, `FLIPPER`, bottom `TIP-ON`, `MOVENTO 400`, `PAD`, `TARGET J10` + all 4 `СписокКромок1..4` slots live-accepted (`d1b0c3e`/`193ab1a`); half-overlay hinges remain unsupported | Calibrate and verify optional side-mounted `TIP-ON` (`tipSide`) and `MOVENTO 350` (`runner350`) when those local pins are needed; require same-revision strict XML for each new variant |
| Veneered 45° mitre kernel artifact | Solid `16 mm` 45° mitres accepted (`E1c`); `AddPlastic` + `AddCut` sharp-tip triangle artifact (`E1/E1b`) remains unwaived | Keep unwaived unless BAZIS kernel or verified production workaround eliminates `UNCUT_BEVEL_CORNER` |
| Unattended BAZIS startup & cross-revision host | Manual launch accepted (`de4fe79`, `d1b0c3e`, `ba1e51a`); direct CLI launch opens script editor without handshake | Keep explicit manual anchor launch; never force-kill or automate existing BAZIS processes |

## Engineering approval

`engineeringApproved = false`, `productionApproved = false`, `manufacturingBlankSizesVerified = false`, `attachmentVerified = false`.

Material database sign-off, blank allowances, procurement, motion and load checks, production drawings and human factory review are mandatory before release. A verified `.b3d` remains an engineering draft.

See [testing](testing.md) for exact CI/mutation gates, [native acceptance](archive/native-acceptance.md) for required fresh evidence, and [roadmap](native-first-roadmap.md) for remaining scope.
