# Historical native bridge and laboratory observations

> Historical protocol v3 and synthetic laboratory evidence. Dates, pending checks and original scopes below are retained as recorded. For the later product worker, seed reuse, XML and composition chronology see [native transfer](cabinet-native-transfer.md); for current acceptance status use [status](../status.md). Positive synthetic laboratory acceptance is not approval for arbitrary native writes.
Date: 2026-12-06 (operator's local date). Tested source: `27752b7`.
BAZIS-Mebelshchik 2026.12.3 (64-bit), Script API 9, embedded Node v22.14.0.
Evidence: operator-provided PowerShell outputs and earlier scratch-panel creation experiment. No customer files, names, model paths, material records or tokens are included here.

## Results

| Check | Observation |
| --- | --- |
| Local build and automated tests | 17 passed, 0 failed or skipped; npm reported 0 known vulnerabilities |
| Startup and persistence | Authenticated repeated requests succeeded |
| Authentication | Native smoke test passed anonymous rejection and authenticated readiness |
| Synthetic saved panel model A | 2 root objects, 3 total objects, 1 panel |
| Panel readback | 600 × 400 × 16.5 mm overall local dimensions, 16 mm base thickness, 4 contour elements, 1 plastic; empty readIssues |
| Document scope | After an attempted switch, the bridge still reported A, identical context and counts. Visible GUI state was not independently confirmed. |
| Shutdown A | Acknowledged, port released |
| Restart on saved model B | New context; previous A context rejected |
| Production-derived scratch model B | 4 root objects, 270 total objects, 18 panels; native smoke test passed pagination, UID lookup, and expected counts; no panel readIssues printed |
| Shutdown B | Acknowledged, port released |

## Desktop Codex integration

Operator-reported end-to-end results on the synthetic saved model A, using the local unified ChatGPT desktop app and the user Codex configuration file. All six MCP tools succeeded with protocol 3, bridge 0.1.0, Script API 9, embedded Node v22.14.0, win32/x64 and readOnly true. The model info returned two roots; the tree returned three objects; panel listing and object lookup returned the same panel and no readIssues. Geometry, base thickness, designation, contour count and veneer count agreed with the independent native readback. The operator reported no changes to the model.

An earlier invocation returned BRIDGE_UNAVAILABLE while the local port was not listening and the independent PowerShell ping also failed. Starting the native bridge resolved the failure without a reported configuration or sandbox change. This distinguishes stdio MCP availability from native bridge readiness.

## Timing

30 sequential PowerShell Invoke-RestMethod panel-list calls on model B (default page limit 25, all 18 panels; structural traversal of 270 objects per call). Timed via Measure-Command, not isolated native execution time. Operator reported no request errors.

| Metric | Milliseconds |
| --- | ---: |
| Minimum | 8.6561 |
| Mean | 16.29857 |
| Maximum | 28.8626 |

Raw per-call samples were not retained in the report. No percentiles, concurrency or long-duration stability claims.

## Supported workflow and pending checks

Operate one saved, unedited scratch document per bridge session. Verify model info and expected counts; shut down and restart from the intended document when changing targets. The structural context is not a native document identifier, GUI-focus detector, or full geometry revision.

Additional lifecycle checks on a saved synthetic laboratory copy: the operator could interact with the BAZIS interface during the read-only bridge session. The smoke test returned 3 objects and 1 panel, shutdown released the port, and the operator explicitly confirmed matching pre/post SHA-256 hashes. The editor subsequently ran independent laboratory probes.

## Native transaction probes (2026-12-06)

Operator-reported API 9 experiments, restricted to a saved disposable synthetic model, with the HTTP bridge stopped during the mutation probes:

- Registered a panel name change with RegisterObjectChanging(panel, false); RevertCurrentChanges restored the baseline name and tested tree projection.
- Created a root block; RevertCurrentChanges restored the same tested tree projection. The full intermediate tree was not visible in the screenshot, so the exact intermediate count was not independently verified.
- Renamed the panel and committed the operation with CommitCurrentChanges. A second registered rename was reverted, and the first committed name was preserved.
- A third registered rename was left uncommitted before CancelExecution. A new read-only bridge session returned the first committed name, confirming that the last uncommitted rename was cancelled while the earlier committed rename survived in memory.
- The operator confirmed the scratch B3D SHA-256 remained equal to its baseline after both experiments. Committing to the native history did not write the B3D file in these experiments.

These observations are limited to the tested projection, operations, and runtime. They do not prove rollback for arbitrary geometry, global material state, or concurrent/manual edits. A subsequent read-only session must not be used to imply that the committed dirty model is saved on disk.

The compound async probe (07-compound-transaction.js) subsequently passed. An injected failure after creation of a block and 320 × 200 × 16 mm panel was followed by successful RevertCurrentChanges. A separate pair was created and committed, then the script was cancelled without saving. The independent read-only session returned 5 objects and 2 panels, including the original panel and the committed new panel (UID 111, owner 110, 4 contour elements, 0 edge treatments/cuts/plastics, empty readIssues). The earlier rolled-back UIDs 108/109 were not reused for that creation. The operator confirmed unchanged B3D SHA-256. These results establish the tested compound creation path, not general rollback or restoration of active material selection.

Local authorization preflight at 118efdc: CI #8 passed both Windows Node versions; operator npm test 20/20 passed. Preparation succeeded, native startup logged preflight passed, smoke returned 3 objects/1 panel and readOnly true, shutdown released the port. A later attempted launch on another scratch model returned the expected generic preflight rejection; grant expiry at that exact attempt was not independently confirmed.

## First native MCP creation

Operator-reported local Codex App acceptance on 2026-12-06 using bridge code at 99f7340 (CI #9 passed both Windows Node versions; local npm test 24/24 passed). The smoke script initially rejected the expected writable environment because its old check assumed readOnly true; this was corrected at 7bb38dc (CI #10 passed).

The operator prepared a new synthetic session. Codex called the creation tool exactly once with block name MCP First Block, panel name MCP First Panel, width 800 and height 450. The response returned block UID 108, panel UID 109, a fresh modelContext and saved false. Independent MCP reads confirmed 3 roots, 5 objects and 2 panels, the new context matched, and the original panel UID 107 matched every returned baseline field. The new panel's owner was 108 at depth 1; local size 800 × 450 × 16 mm, origin position, global bounds from zero to (800,450,16), fixed synthetic material and designation LAB.MUT.001, straight panel, texture orientation 0, 4 contour elements and no edge treatments/cuts/plastics or readIssues. The environment returned readOnly true after creation. No additional write was reported.

This establishes the successful creation path through Codex → MCP → native BAZIS. Actual segment coordinates and native repeated-call denial still require verification. Synthetic tests cover failure injection and repeat denial; they are not native evidence. The first successful native MCP operation is not full mutation acceptance.

## Independent save and reopen of first MCP result

The 08-save-reopen probe verified the original fixture hash and the zero-byte persistent write-attempted marker, wrote a separate BZ85 file (31832 bytes), reported source unchanged and the current native filename unchanged. Output SHA-256: 6e68116f0ab1f0f06e8225070a4f87823443c5886c183338a0612eb64b60f60d. The operator independently matched that hash, closed the source without saving, reopened result.b3d, and started an ordinary read-only bridge. The smoke check passed (3 roots, 5 objects, 2 panels), and both panels preserved their UIDs, parent UIDs, names, designations, material, thickness, local sizes, origin positions, global bounds and feature counts, with empty readIssues. This establishes persistence of the tested projection. It does not establish exact contour coordinates or every hidden native property. Saving used a separate operator-run native probe, not MCP.

## Native MCP create, save and independent reopen

Operator-reported native acceptance of d9d030f, CI #12 successful on Windows Node 22.14.0 and 26.x. In a fresh locally authorized synthetic session, Codex called creation once and save once. Creation produced block UID 108 and panel UID 109 (900 × 500 × 16 mm). Independent readback verified 5 objects, 3 roots and 2 panels, unchanged original panel projection and empty readIssues. The save response reported saved true, reopenRequired true, 33300 bytes and SHA-256 8a61540c43aced7a886a2e6b34329b80e2921689aa1419bd6cdb81edf2ebd39e. The returned model context and tree/panel responses remained consistent across save; readOnly changed from false before save to true afterwards.

Independent PowerShell checks matched output size/hash and source fixture SHA-256, confirmed both consumption markers exist and pending.b3d is absent. Shutdown released the port. The operator closed the source without saving, reopened result.b3d and started the ordinary bridge. Native smoke passed with 5 objects and 2 panels, 3 roots and readOnly true. Both panel projections retained identity, owner, names, designations, material, thickness, local sizes, origin positions, global bounds and feature counts; no readIssues. This closes the positive MCP creation/save/reopen acceptance on the tested synthetic fixture, including the observed publication path. It does not prove complete hidden state, exact contour coordinates, arbitrary filesystem behavior or negative native scenarios.

## Remaining native negative acceptance

Use only disposable synthetic documents. Read-only negative acceptance passed on the reopened synthetic MCP output (operator-reported Codex App test). One valid creation request returned WRITE_NOT_AUTHORIZED, one valid save request returned SAVE_NOT_AUTHORIZED, and a tree request with an all-zero context returned MODEL_CONTEXT_CHANGED. Environment remained readOnly true; all returned model/tree/panel fields, including context, remained identical (5 objects, 3 roots, 2 panels). The output SHA-256 independently matched the published hash after these tests. The source hash was independently verified at the prior positive acceptance stage, not rechecked in this negative run. Creation-only authorized session negative acceptance passed (operator-reported native Codex and PowerShell evidence): fresh synthetic model, 3 objects, 2 roots, 1 panel, readOnly false and AuthorizedSaveAttempts 0. Width 0 was rejected at the MCP input validator, not by the native bridge. Valid dimensions with all-zero context returned MODEL_CONTEXT_CHANGED. Save with the valid context returned SAVE_NOT_AUTHORIZED. Model info, tree, panel list and environment responses remained identical; both consumption markers were absent. This proves non-consumption for these tested requests. Save denial before creation when a separate save grant exists still requires a distinct test. Native invalid-dimension HTTP validation is covered by synthetic tests, not this Codex test. Creation-only session continued successfully: one authorized creation produced Security Test Block UID 108 and Security Test Panel UID 109 (350 × 250 × 16 mm). Independent readback confirmed 5 objects and 2 panels, readOnly true. A separate intentional second creation with fresh context returned WRITE_NOT_AUTHORIZED; save returned SAVE_NOT_AUTHORIZED. All returned model/tree/panel/environment fields remained unchanged after both denials. PowerShell confirmed write-attempted exists, save-attempted absent and source SHA-256 unchanged. Repeat creation and separate save permission checks passed. In a fresh session with both permissions, verify premature save denial before creation, then one successful creation and save, repeat save denial and persistent restart denial while the grant is still unexpired. Never retry a failed or uncertain operation. Fault injection remains covered by the synthetic tests and the independent native rollback probe; do not inject faults into a customer model.

Outstanding: no-model behavior, exact cancellation scope for pre-existing user edits (do not test on customer data), native duplicate start where applicable, remaining negative native mutation checks and deeper geometry verification. Desktop Codex read-only integration and the positive compound creation path have passed.

## Measured draft 2026-12-21

27e0c7d stopped at numbering-check after successful pre-numbering readback. The truncated failure report showed five empty designations. No commit or publication. Anchor recovery verified.

A fresh c1e5df2 attempt on the same recipe returned MeasuredDraftReopened. All seven panel designations required restoration after allObjects and after each of three check calls, including both reload checks. Raw reopened snapshots matched before repairs. ArtPos remained stable. Independent receipt readback verified seven panels, seven bands, fourteen veneers and zero calculated drilling. Candidate and published file digests matched the receipt. Anchor restoration and fixture digest verified.

The on-disk script after execution differed from its manifest SHA-256. Regeneration using the saved grant reproduced the manifest digest. The observed copy had a BOM and whitespace differences only, with identical parsed tokens and normalized syntax. Byte identity of the executed copy is unproven. This evidence covers a diagnostic variant with provisional shop limits only. No engineering, attachment, blank-size or production approval.

## Measured draft grouped run 2026-12-21

Operator executed three locally prepared `c473d49` packages (A, B, C) in BAZIS 2026.12.3 / Script API 9 on disposable pinned synthetic fixtures with provisional shop profile limits. Private paths, order identifiers, catalog binaries and digests remain outside Git.

- **A (`MeasuredDraftReopened`, `anchorRestored: true`):** mixed-thickness veneered section (`16 mm` core body + `2×0.5 mm` veneer = `17 mm`, three `25 mm` core shelves + `2×0.5 mm` veneer = `26 mm` with `1.25 mm` side gap and `10 mm` inset depth deduction, `10 mm` uncoated inset back — 8 panels, 7 bands, 14 veneers, 0 calculated holes). Designations restored across all four `ArrangeObjects` calls (`allObjects` + three `check` calls), candidate and published reloads matched, disk B3D SHA-256 matched `receipt.json`.
- **B (`MeasuredDraftReopened`, `anchorRestored: true`):** two adjacent `16/25 mm` carcasses with `10 mm` overlay backs and `20 mm` front reserve closing to `400 mm` depth (12 panels, 10 bands, 0 veneers, 0 calculated holes). Identical parts across both blocks shared native `ArtPos` while retaining unique `MD.01.*` and `MD.02.*` designations through candidate/published reloads and anchor restoration; disk B3D SHA-256 matched `receipt.json`.
- **C (`MeasuredDraftFailed`, `publication: not-published`, `recovery: reopened-anchor-verified`):** four pinned rigid catalog shelf supports mounted (`!List`, `FindDatumMode() === 2`), mesh triangle frames resolved, and sparse `FindBodyInfo` succeeded on undrilled shelf and back; stopped at `pre-numbering-readback` with `native hole mismatch` on the first support. No output published.
- **C2 (`c3e8629`, `MeasuredDraftFailed`, `reopened-anchor-verified`):** compact `failure.json` diagnostic recorded exact live `fastenerOperations.datumMode` values (`face = 1`, `faceFace = 2`, `faceButt = 3`, `box = 6`) and showed that passing `panel1 = side, panel2 = shelf` oriented local `-X` upward into the shelf (`[0, 1, 0]`) instead of into the side panel.
- **C3 (`f2842a8`, `MeasuredDraftReopened`, `anchorRestored: true`):** after mounting `faceFace` shelf supports with `panel1 = shelf, panel2 = receiving side`, all four pinned rigid catalog supports passed full physical mesh verification (`physicalMeshVerified: true`, `frame: local`, `toleranceMm: 0.0001`, shank depth `8.0 mm`, projection `9.0 mm`, collar `Ø7 × 1.0 mm` inside `1.25 mm` shelf gap, support radius `2.5 mm` flush with shelf underside, zero unintended panel intrusion), `NewHoleDrilling` verified exactly four `Ø5 × 9 mm` (`drillMode: 2`) side bores and zero bores on the shelf and inset back (sparse `FindBodyInfo`), all four `ArrangeObjects` phases restored 6 designations without altering fittings/bores or `ArtPos`, candidate and published reloads matched identically, and disk B3D SHA-256 matched `receipt.json`.
- **D1 (`ce8a8eb`, `MeasuredDraftReopened`, `anchorRestored: true`):** first live acceptance of Stage 1 ("closed double-door cabinet") in the universal measured-draft generator (`600 × 800 × 400 mm`, `16 mm` body, `25 mm` shelf with `1.25 mm` side gaps, `10 mm` uncoated inset back, two `297 × 796 × 18 mm` overlay doors with `2 mm` standoff/perimeter/center gaps checked by ГОСТ 16371-2014 clause 5.2.2). Independent receipt readback verified all 8 panels, 13 edge bands (`7673.5 mm`, including all 4 edges `left/right/bottom/top` on both doors and 0 on the back), 4 pinned composite `.fr3d` BLUM `71B3550` + `173L6100` hinges (`assembly: composite`, 14 members, 5 fastener carriers, `11,948` triangles each, `frame: local`, `toleranceMm: 0.0001`, zero foreign-panel intrusion) alongside 4 pinned rigid `.f3d` `faceFace` shelf supports (128 triangles each, collar `1.0 mm` inside `1.25 mm` gap, `2.5 mm` support radius flush with shelf underside) in the same model, and all 24 calculated bores (6 on each side panel and 6 on each door; 0 on shelf, bottom, top and inset back). Native `ArrangeObjects` assigned distinct `ArtPos` across mirrored left/right sides and doors (`1..8`), restored all 8 blank `Designation` values across all four arrangement phases, preserved identical snapshots across both native reloads (`candidate.b3d` and published `.b3d`, byte-for-byte equal, `1,113,191` bytes, disk SHA-256 matched `receipt.json`), and restored the pinned synthetic anchor unchanged. As observed in prior runs, the BAZIS script editor reformatted the executed JS copy on disk (byte identity of executed JS remains unproven).
- **E2 (`1efb190`, `MeasuredDraftReopened`, `anchorRestored: true`):** first live acceptance of Stage 3 (parametric `MOVENTO` drawer + real local pinned `.fr3d` BLUM `MOVENTO L=350 TIP-ON BLUMOTION 40 кг` composite `box`-mode runner) in the universal measured-draft generator (`600 × 450 × 400 mm`, `16 mm` body, `10 mm` bare inset back, 5 parametric drawer box panels using `SKW = innerWidth - 42 mm`, `SKL = 340 mm` and `12 mm` open underside recess under `drawer-front`/`drawer-back`, plus 4-edge banded `18 mm` overlay drawer facade with `2 mm` ГОСТ gaps). Independent readback verified all 11 panels, 8 bands (`3668 mm`), 1 composite `box`-mode runner mounted with `rotate180Y: true` (`35` subtree members, `2` nested `ObjectIsLimits` frames, `760H3500S` × 1 + `T51.7601` × 2 verified, `4` carriers, `28,888` triangles, `frame: local`, `toleranceMm: 0`, `physicalMeshVerified: true`, zero collisions against carcass bottom/top/back, drawer front and drawer facade), and all 4 calculated `Ø2 × 10 mm` (`drillMode: 2`) blind bores on `side-left` and `side-right`. Native `ArrangeObjects` assigned `ArtPos` `1..11`, restored all 11 blank `Designation` values across all four arrangement phases, preserved identical candidate and published `.b3d` bytes (`452,218` bytes, disk SHA-256 matched `receipt.json`), and restored the pinned synthetic anchor unchanged.
- **E1 (`1efb190`, `MeasuredDraftFailed`, `publication: not-published`, `recovery: reopened-anchor-verified`):** live diagnostic of Stage 2 (45° mitre bevels after `AddPlastic` on `16 + 2×0.5 = 17 mm` veneered `bottom` and `top`). `verifyMitreBevelMesh` passed projected area and all 4 endpoints, and failed closed with `UNCUT_BEVEL_CORNER` (`minDistMm: 16.5`, `expectedMinMm: 17` — exact `0.5 mm` veneer-thickness sharp-tip grazing artifact caused by a zero-overrun cut contour coplanar with outer stock faces). Anchor restored unchanged. Corrected via `1 mm` CNC cutter overrun along the exact 45° plane for fresh `E1b` verification.

Engineering, attachment, blank-size and production approvals remain `false`.
