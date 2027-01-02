# Historical native bridge and laboratory observations

Local identifiers and artifact fingerprints are abbreviated for privacy. Use the original private records for byte comparisons.

## Veneer and TANDEM calibration

**Live reload on `a7ad7874`.** The operator reported one 53.53 s Resident Host session in BAZIS 2026.12.3 / API 9. Both drafts passed candidate and final reload. The batch returned `ResidentBatchVerified`, `verifiedMeasuredDrafts: 2`, `independentReadbackVerified: true`, `anchorRestored: true` and `HOST_STOPPED=stopped`. Both studies used four FLIPPER 2574 23 housings with 2574 50 studs.

| Study | Native configuration | Standalone strict comparison of the closed export |
| --- | --- | --- |
| Single veneer | 16.5 mm panels with one veneered face each (−Z and +Z), 17 mm shelf with four 0.5 mm bands, four PAD D8.8 | 5/5 panels, 16/16 bores, 8/8 bands, numbered sides verified. Local Z includes −0.5 and 16.5 mm. |
| Thick doors and drawer | 17 mm carcass and drawer, 33 mm shelf and two 33 mm fronts, two 71B9550 with 173L6100 and two with 175H3100, one TANDEM 560F5500B with left and right T51.1700.04 locks | 14/14 panels, 32/32 bores, no bands expected or present. Straight plate offsets were 18/50 mm and runner pilots were at 37/261 mm and +39 mm. |

**Offline replay on the [verifier revision](../status.md#sharded-windows-validation) following `a7ad7874`.** The original comparison stopped on explicit unset grain, the outer assembly tag and block type, and the locks' common material record. Running `Verify-MeasuredXml.mjs --strict-zero-width` separately on each unchanged recipe and export returned `ok: true`, empty issues, zero unexpected hardware rows, zero possible duplicates and zero zero-width profiles. This comparison used no receipt and no new native session. It does not establish same-revision package provenance or physical fit.

`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.

## Measured donor cabinet

**Closed on `5957770a` in BAZIS 2026.12.3 / API 9.** The operator confirmed nine panels with Russian names and two animated door subblocks. Both leaves opened outward and returned. The module retained eight cloned screws and eight cloned dowels without internal connector cups or separate countersinks. The temporary staging block was removed. Six hinges, two push latches and eight shelf supports brought the total to 32 installations. BAZIS calculated 80/80 holes and `FindConnectedFasteners` confirmed four panel pairs.

Numbering recorded `donorNumberingChanges: 8`. Commit, candidate save, candidate reload, publication and published reload passed. The four reload observations recorded `donorReloadChanges: 16` in total. Candidate and published snapshots matched byte for byte at each corresponding phase. The host restored the anchor and stopped cleanly.

| Witnessed export state | Strict review |
| --- | --- |
| Doors open | BAZIS exported no holes on either front. Review rejected 62/80 holes. Keep this as a diagnostic of the export state. |
| Both doors closed, playback stopped | The UTF-8 export produced zero BAZIS warnings. `Review-MeasuredBatch.mjs --require-xml --strict-zero-width` exited 0 with `allReopened: true`, `xmlChecked: true`, 9/9 panels and 80/80 holes. Review found no errors, zero-width profiles, unexpected hardware rows or duplicates. The saved model bytes were unchanged across export. |

Preserve the closed run and both observations. The designer still needs to resolve engineering decisions, the final site survey and physical trials. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.

## Donor reload diagnostic

BAZIS 2026.12.3 on `5fb3e737`. Nine panels, two animated blocks, 16 donor clones, 16 catalogue installations and four linked pairs passed both numbering phases. The numbered snapshot survived commit and candidate save byte for byte. The candidate reopened and passed positioned readback. The first difference was a raw through depth on a right-hand connector, from 16.000000000000096 to 16.000000000000004 mm.

The reported full comparison isolated the same change in four right-hand connectors, in local and transformed definitions only. All eight connectors then shared the first depth for their position. This is consistent with definition reuse on serialization. All 80 calculated holes, the dowels, catalogue geometry, panels and animations were unchanged.

The comparison stopped at candidate load before the next numbering check. Recovery verified the reopened anchor and the host stopped with failure and retries disabled. Preserve the records. The next check could retain or reverse the change. Neither outcome nor publication has been witnessed for this transfer. See the [synthetic regression](../historical-property-coverage.md#donor-reloads).

## Donor numbering diagnostic

BAZIS 2026.12.3 on `30b5985`. The worker built nine panels and two animated door blocks. It cloned eight screws and eight dowels under their owning assembly, removed the staging block and installed 16 catalogue fittings. The calculation returned 80 holes. Four panel pairs passed link checks. Both numbering modes verified all nine restored designations and the numbered readback passed.

The byte comparison stopped at `numbering-check`. The selected donor reference records a through depth of 15.999999999999996 mm. The eight numbered screws showed 16.000000000000004 or 16.000000000000096 mm, a difference of about 1e-13 mm or less. Each local depth matched its transformed definition and calculated through hole exactly. Inspection precedes the drilling calculation. The failed run retained the numbered observations but no first-difference record or complete earlier snapshot, so the exact native call that refined the depth remains unresolved.

No commit, candidate save, publication or reload occurred. The worker verified the reopened anchor and stopped with retries disabled. Preserve the failed host and draft records. The [offline regression](../historical-property-coverage.md#donor-numbering) does not establish native acceptance.

## End-first reference

BAZIS 2026.12.3 API 9, `904e37f`. The operator completed the standalone reference at 187 and 219 mm in 16 mm MDF on both hands. Two selections yielded eight 7×50 screws and eight 8×30 dowels. Each of four panel pairs returned its four exact carriers. Each column below represents eight calculated holes.

| Screw, outer side | Screw, end | Dowel, side | Dowel, end |
| --- | --- | --- | --- |
| Ø8 through 16 mm | Ø5 blind 35 mm | Ø8 blind 10 mm | Ø8 blind 20 mm |

Both saved copies reopened with independent readback, 32 bores and zero separate Ø10 seats. Anchor restored and clean stop. The operator reviewed four views, confirmed no inside cups or separate countersink, exported with zero warnings and closed without saving. The before and after model digests match.

The [closed XML review](../joinery-probe.md#closed-end-first-reference) replays the original model and export. Four pairs of congruent blanks each retain one representative identity. Each hardware row reports eight pieces with `objectCode !== materialCode`. All 32 operations match. `dowelBottomClearanceMm: 0` leaves the +2 mm workshop allowance unresolved. This run did not use measured cloning or establish head seating, adhesion, editability or manufacturing readiness.

The first entries cover [Stage 9](../status.md#workshop-canon-v1) and the preceding six-model run. Later sections preserve earlier observations, including superseded next steps. The [current handoff](../../NEXT_SESSION.md) governs any further work.

## C4 shelf supports

**Live evidence on `c3c0552` in BAZIS 2026.12.3.** The separate C4 calibration completed candidate and published reloads, independent readback, anchor restoration and a clean stop. The six panels carried eight installations, twelve fitting members, twelve bores and twelve edge bands. The mesh report covered 1,280 triangles with zero unexplained intersections. Four smooth 2574 50 studs used Ø5 × 13 at +7 mm. Each 2574 20 pocket lay 6.5 mm from the carrier and 5.5 mm from the finished shelf end. At 1 mm side clearance the opening was 2 mm. The four nickel D5 pins had Ø5 × 9 holes 2.5 mm below the shelf and 1.25 mm side clearance. Eight reserve positions remained virtual. The material check matched by name only.

**Original XML result.** The closed export matched the panel, edge and bore inventories. The comparator rejected the D5 group because its numeric code did not identify the required article. Preserve that failed report.

**Later standalone comparison.** On `Verify grouped D5 supports and bind required contacts to planned panels` (parent `c3c0552`), the unchanged C4 export passed with its original recipe and receipt under `--strict-zero-width`. The grouped support was credited once to four confirmed sites. The two 2574 articles and D5 each matched 4/4. All four comparisons below exited 0 with zero unexpected rows, zero zero-width profiles and zero issues. No new worker or cross-revision batch ran.

| Saved export | Panels | Edge bands | Bores |
| --- | --- | --- | --- |
| C4 | 6/6 | 12/12, `edgeSideStatus: verified` | 12/12 |
| A | 7/7 | 0/0 | 32/32 |
| B3 | 11/11 | 0/0 | 16/16 |
| Earlier tall pair | 9/9 | 0/0 | 72/72 |

This evidence applies to the tested pins and gaps. Shop approval, joint strength and attachment remain open.

## Outward motion and carrier-referenced pockets

**BAZIS 2026.12.3 · `a62efeb` · B3 followed by C3.** The [split empty-seed host](../operator-guide.md#compact-empty-host) reached ready state and ran the measured library via `vm.Script`. The operator reported editor opening and host startup each under one second. These observations exclude model execution. The saved `host.js` was 74,926 bytes (about 75 kB). The reported 1,514 lines correspond to 1,514 CRLF endings. Eight additional LF endings bring the physical count to 1,522. The separate `measured-plan.js` was 612,698 bytes.

**B3 accepted live and in closed XML.** The −Z front and 250 mm open insert retained a 0 mm model seat, 3 mm installed air and aligned working faces. Both native reloads passed. The receipt recorded `MeasuredDraftReopened`, 11 restored designations, 4 fittings, 16 calculated bores and `anchorRestored: true`. Six side pilots were 37 mm from the front and the Ø10 bottom bore was 76 mm deep. The saved hinge axis ran along +Y at the outer face, with +110° rotation and zero shift. The operator witnessed normal outward travel toward −Z and reported zero export warnings. The B3-only `Review-MeasuredBatch.mjs --require-xml --strict-zero-width` exited 0 on the witnessed closed export. XML matched 11/11 panels and 16/16 bores with zero issues, possible duplicates or zero-width profiles.

**C3 stopped before numbering and commit.** The first left front stud failed the native hole check. The recipe had placed the Ø15 × 12 underside pocket 6.5 mm from the shelf end. The observed `faceFace` mount kept the entire assembly on the carrier datum. The snapshot contains native fittings and calculated bores. Panel limits for the offline comparison come from the recipe.

* On both hands the smooth 2574 50 side bore was Ø5 × 13 at +7 mm from the shelf underside. The Ø9 × 1 collar occupied the full 1 mm gap without penetrating the shelf. The 2574 20 housing extended 1 mm under the gap and 14 mm under the shelf.
* All four +Y pockets were 6.5 mm inward from the carrier face. At 1 mm clearance their centres were 5.5 mm from the finished shelf edge, leaving exactly 2 mm open. The earlier [zero-gap reconstruction](#zero-seat-and-support-calibration) had assumed that the housing and pocket would move with the shelf.
* The second shelf had 1.25 mm clearance per side. Four D5 pins produced Ø5 × 9 side bores at −2.5 mm. The two shelves together yielded 12 calculated bores.

Offline replay regenerated only the expected mounts. All four old pocket centres differed by 1 mm. The revised checks matched 8/8 sites, all 12 composite members, 12 local and transformed definitions and 12 calculated bores. Independent clipping against all six recipe panels checked 7,680 triangle–panel pairs. None of the 320 housing, 448 stud or 512 D5 triangles penetrated stock outside its bore. Restoring zero clearance in the comparison produced 56 intersecting stud triangles.

C3 had no publication or XML. Draft recovery reported `reopened-anchor-verified`. The host stopped with `host-failed` and `retryAllowed: false`. Preserve this attempt separately from [C4](#c4-shelf-supports). All four approval flags remain false.

## Zero-seat and support calibration

On `75b5301`, A and B completed both native reloads, independent readback and anchor restoration. Standalone strict checks of the two witnessed **closed** exports found no issues, duplicate candidates or zero-width profiles. The subsequent failure on C prevents a successful batch claim.

| Case | Geometry and machining | Operator observation |
| --- | --- | --- |
| A · +Z | 7 panels, 8 fittings, 32 bores. Twelve Ø2 pilots 37 mm from the side front, two Ø10 × 76 bottom bores. Model seat 0 mm and working air 3 mm. Both 955.1008 contact patches had zero overhang and about 0.25 mm lower margin. | Live acceptance. Both hands opened outward and closed. Zero export warnings. XML matched 7 panels and 32 bores. |
| B · −Z | 11 panels including an open insert, 4 fittings, 16 bores. Six pilots at 37 mm and one bottom bore at 76 mm. The modeled front sits 3 mm behind the aligned installed faces. | Geometry, drilling and XML passed. The leaf moved into the cabinet. Motion rejected. |

Both salon defaults had +75° angle and 18 mm shift. The saved angle was +110° with zero shift. For A the local axis depth 187 plus block origin 8 gives world Z = 195 at the rear. Left used −Y and right +Y. For B the left axis at local −22 plus origin 25 gives world Z = 3, the outer face. The default −Y axis acting on the +X lever produced +Z motion, opposite to the required −Z. Earlier +Z and rotated lift observations agree with using block-local endpoints. B3 subsequently passed the [motion checks](../measured-design.md#signed-native-rotation) and witnessed playback.

**C stopped before commit.** The first smooth stud failed the native hole comparison. No publication or XML. Draft recovery was `reopened-anchor-verified`. The host reported `host-failed`. Retain this attempt without retry.

* Four 2574 20 / 2574 50 pairs supplied 80 + 112 triangles each. The underside flange spanned 15 × 1.2 × 18 mm. The stud spanned 11 × 9 × 9 mm. Side definition mode 0 became calculated mode 2, Ø5 × 13 at +7 from shelf bottom. The open underside bore ran +Y, Ø15 × 12 at 6.5 mm from the end.
* Four D5 pins supplied 128 triangles each. Mode 2, Ø5 × 9 at −2.5. Each mesh has an 8 mm shaft in the carrier, a 1 mm collar of diameter 7 and 8 mm of bearing past the collar.
* Offline reconstruction checked all 1,280 triangles, member ranges, 12 local definitions, 12 transformed definitions and 12 calculated bores. At zero clearance the smooth stud flange extended 0.406 mm radially beyond the pocket. Each stud had 14 intersecting triangles, including four reaching the core behind the 0.4 mm edge. The full readback blocks this geometry. Moving the shelf, housing and pocket together by 1 mm per side while holding the stud fixed cleared the reconstructed mesh. C3 subsequently showed that the native housing and pocket stay with the carrier.

## Zero-seat diagnostic A

On `2dba9db`, case A used +Z, both hands, a 0 mm model seat and 3 mm working air. The failure snapshot contained all eight fittings and 32 calculated bores. Distances below reference **recipe panel planes** because the partial readback did not contain measured panels.

| Observation | Independent comparison |
| --- | --- |
| Six 70T3550.TLMB hinges and 173L6100 cross plates | Twelve Ø2 pilots at Z = 158 relative to front Z = 195 give 37.000 mm. Both links and each plate cleared side material outside the pilots. |
| Cup flange | Per cup, 182 triangles intersected the side in the CAD seat. All 312 vertex occurrences inside it lay at Z ≈ 194.900. The 0.100 mm projection leaves 2.900 mm at the installed plane. |
| Two 956A1002 bodies | Each Ø10 bore starts on the bottom front at Z = 195 and ends at 119, depth 76.000 mm. The body spans the same interval with zero projection. |
| Two adhesive 955.1008 plates | Each 18 × 13 × 1 mm envelope contains a closed ten-sided prism. Eight triangles face −Z at the rear, eight face +Z at rear + 1 and twenty form the walls. Contact area ≈ 214.955 mm². The origin lies at rear + 1. Lower margin ≈ 0.25 mm, overhang 0. The signed interval [0, +1] matches the earlier 3 mm seat after translation. |

The carrier check failed closed on the first cup before numbering. The draft reported `reopened-anchor-verified` with no commit or publication. Host status was `host-failed`, retry forbidden. No separate host restoration claim. B and C did not start. The signed mirror and corrected contact checks are offline diagnostics. Native reloads, XML, physical clearance and adhesion remain open.

## Tall two-door cabinet

2026-12-27 · BAZIS-Mebelshchik 2026.12.3 · `ba1e51a` · [Windows validation and main reuse](../status.md#tall-magnetic-bindings). One `Resident Host` job used `empty-seed`.

The 1106 × 1205 × 220 mm cabinet has a 16 mm enamelled MDF carcass. Depth comprises an 8 mm applied back, 187 mm carcass, 3 mm air and 22 mm enamelled fronts. Independent readback confirmed 9 panels, 24 fitting assemblies and 72 native bores.

| Assembly | Quantity | Placement |
| --- | ---: | --- |
| 70T3550 + 173L6100 | 6 | Three hinges per leaf |
| TIP-ON 956A1002 + 955.1008 | 2 | Bottom actuators with adhesive strikes |
| FLIPPER 2574 20 + 2574 36 | 8 | Shelf supports |
| TARGET J10 | 8 | Top and bottom |

- Build and both native reloads took 48 s. The result was `ResidentMeasuredDraftVerified` with `independentReadbackVerified: true` and `anchorRestored: true`. The host stopped cleanly (`host-stopped.json` reported `stopped`).
- The operator opened both leaves by animation, returned them to closed and witnessed zero warnings on XML export. The operator did not resave the `.b3d`. A manual top-view measurement gave ΔZ = 3 mm, ΔX = 2 mm and a 3.606 mm diagonal.
- Closed export review with `Review-MeasuredBatch.mjs --require-xml --strict-zero-width` exited 0. It reported `allReopened: true`, `artifactState: "reopened"`, `residentState: "verified"`, `xmlChecked: true`, `zeroWidthProfiles: 0`, `unexpectedHardwareRows: 0`, `issues: []`, `complianceOk: true` and `kinematicsOk: true`.
- Both actual 955.1008 meshes showed `overhangMm = 0`, `bottomMargin = 0.25` mm and `air = 3` mm. The bore in the bottom panel measured 73 mm (76 − 3).

**Open engineering decisions.** The strike meshes reach Z = 199 mm against the rear face at 198 mm. Verify contact independently of edge overhang. At 3 mm air the 173L6100 pilots sit 34 mm from the side front against the 37 mm system row. Review the proposed smooth FLIPPER 2574 50 replacement for 2574 36, spare rows and final site measurements. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.

## Grouped empty-seed Resident Host live acceptance & XML calibration (`d1b0c3e` / XML `193ab1a`) — 2026-12-26

2026-12-26, BAZIS-Mebelshchik 2026.12.3 / Script API 9. One grouped `Resident Host` batch prepared with `Prepare-ResidentAcceptance.mjs --authorize --empty-seed ... --inputs ...` on exact clean revision `d1b0c3e` (empty-seed implementation `381a251`, [validation CI](https://github.com/01M/bazis-mcp/actions/runs/51996519464), [main CI](https://github.com/01M/bazis-mcp/actions/runs/51997295678): **876/876 tests, 0 skipped, 798/798 source-only mutations** on Windows Node `22.14.0` and `26`), using one operator-saved empty `BZ85` `.b3d` (`1,961` bytes, `model.Count === 0`) as both host anchor and draft start document, with `7` locally pinned workshop catalog fittings (`71B3550`, calibrated `70T3550`, `FLIPPER`, calibrated bottom `TIP-ON 956A1002`, calibrated `MOVENTO L=400`, `PAD`, `TARGET J10`; optional `tipSide` and `runner350` omitted explicitly).

### Resident Host lifecycle, zero-root seed & anchor restoration (`d1b0c3e`)

- Opening the generated `anchor.b3d` (`model.Count === 0`) and running `host.js` once in BAZIS 2026.12.3 produced `host-ready.json` with `anchorMode: "empty-seed"` after the native script editor reformatted `host.js`.
- `Run-ResidentBatch.mjs` verified the reformatted `host.js` via TypeScript AST against `d1b0c3e` and executed all `6` distinct `60`-minute TTL `--resident` drafts sequentially in `2m 45s` (`ResidentBatchVerified`, `verifiedMeasuredDrafts: 6`, `anchorRestored: true`). Every package passed independent pre-numbering readback, four-phase `ArrangeObjects`, candidate and published native reloads, and full empty-anchor restoration (`model.Count === 0`).
- Writing `stop.json` cleanly terminated the host (`host-stopped.json: {"status":"stopped"}`). Pre-XML `Review-MeasuredBatch.mjs` on `d1b0c3e` confirmed `allReopened: true`, `startMode: "empty-seed"`, `artifactState: "reopened"`, `residentState: "verified"`, `complianceOverride: false`, `retryAllowed: false` on all `6/6` packages.

### Accepted live scenarios (6 models, 104 panels, 113 bands, 6 through cutouts, 27 fittings, 96 bores, 12 animated blocks)

| # | Scenario | Orientation | Panels | Through cuts | Fittings / bores | Animated | Live native observations |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| 1 | `built-in` | `+Z` | 7 | 2 | 0 / 0 | 0 | Niche fillers + `38 mm` overhanging countertop + paired `400 × 350 mm` through `AddCut` openings in worktop and `16 mm` roof (`verifyGrooveMesh` passed; visual top/perspective inspection confirmed aligned through opening). |
| 2 | `resize-sections` | `+Z` | 8 | 0 | 16 / 48 | 2 | Post-resize (`900 → 920`) shared carcass with `sections[*].doors`, recomputed `71B3550`, `FLIPPER`, `PAD`, `TARGET J10`, closed doors verified visually. |
| 3 | `resize-bottom` | `+Z` | 5 | 0 | 4 / 16 | 1 | Post-resize (`520 → 540`) `22 mm` door with calibrated `70T3550` (`3×` hinges) and bottom magnetic `TIP-ON 956A1002`. |
| 4 | `resize-400` | `-Z` | 10 | 0 | 1 / 4 | 1 | Post-resize (`600 → 620`) recomputed `MOVENTO L=400`; operator re-inspection confirmed drawer slides outward through its `-Z` facade (`AxisEnd = [0, 0, -400]`) rather than inward. |
| 5 | `corner-left` | `+Z` / `+X` | 37 | 2 | 3 / 14 | 4 | Left `90°` two-wall kitchen: corner filler joint, worktop seam bearing (`corner-support`), sink cutout, `+X`-rotated `MOVENTO L=400` (4 world bores), rotated `71B3550`, upper wall tier + whole and section lift-up fronts (`doorLift`) raising upward cleanly. |
| 6 | `corner-right` | `-Z` / `-X` | 37 | 2 | 3 / 14 | 4 | Right mirrored `90°` kitchen (`-Z` / `-X`): all joints, seam bearing, cutout, `-X`-rotated `MOVENTO L=400`, hinged door and both upper lift-up fronts verified; extended drawer clears adjacent lower wing by `24 mm` in world `Z` (`1078` vs `1102 mm`). |

### Closed XML diagnostic on `d1b0c3e`, offline fix (`e754d19`), and strict verification (`193ab1a`)

- Operator returned all moving fronts/drawers to closed positions and exported six witnessed closed `export.xml` files. (BAZIS issued the expected warning about distinct positions on identical parts because the acceptance batch intentionally omitted `--group-by-geometry` to retain 1-to-1 part identity and edge-slot calibration.)
- Running `Review-MeasuredBatch.mjs --require-xml --strict-zero-width` on `d1b0c3e` failed closed in `specification-xml.mjs` (`Unsupported XML item`) because live BAZIS 2026.12.3 exports `<Блок>` and `<Сборка>` container elements alongside `<Объект>` inside `<СписокЭлементов>`, and exports the composite `MOVENTO` wrapper (`<Сборка><ТипОбъекта>Блок</ТипОбъекта><Код>760H4000B</Код>`) without `<ОсновнойМатериал>` above its three matched child hardware items.
- The six live exports also established an unambiguous native 4-slot edge mapping across all four opening directions (`+Z`, `-Z`, `+X`, `-X`) on all single-band control panels: `СписокКромок1` = `left`, `СписокКромок2` = `right`, `СписокКромок3` = `top`, `СписокКромок4` = `bottom`.
- Both XML parser findings and strict `СписокКромок1..4` verification were implemented in `e754d19` / `193ab1a` ([validation CI](https://github.com/01M/bazis-mcp/actions/runs/52005305348), [main CI](https://github.com/01M/bazis-mcp/actions/runs/52006073363): **882/882 tests, 0 skipped, 827/827 source-only mutations**).
- Standalone `Verify-MeasuredXml.mjs --strict-zero-width` on `193ab1a` against all `6` live `d1b0c3e` packages (`recipe.json` + `receipt.json` + witnessed closed `export.xml`) passed **`6/6` (`ok: true`, `issues: 0`, `edgeSideStatus: "verified"`, `hardwareIdentityStatus: "by-pattern"`, `unexpected: 0`)**. Because the six empty-seed packages remain bound to `d1b0c3e`, `Review-MeasuredBatch.mjs --require-xml` was not re-dispatched across the revision boundary (and native runs were not repeated solely for an offline parser fix).

Private paths, host/package IDs, catalog files and file digests remain outside Git. Open native/shop gates: optional `tipSide` / `runner350` local pins, live `parallelFaces` inter-module tie `.f3d`, one separately approved saved edited copy (`OrderReference.ps1` / `Review-Order.mjs`), calibrated lift-up catalog hardware and load selection, confirmed workshop `shop-profile.json`, Stage 9 timed unseen real order, and all four approval flags (`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified`, `attachmentVerified`) remain `false`.

## Stage 7.2 live acceptance — Resident Host MeasuredDraft batch (`de4fe79`) — 2026-12-25

2026-12-25, BAZIS-Mebelshchik 2026.12.3 / Script API 9, exact clean revision `de4fe79` (building on Package 2 `9832e03`, [validation CI](https://github.com/01M/bazis-mcp/actions/runs/51820324033), [main CI](https://github.com/01M/bazis-mcp/actions/runs/51822113257), and Package 1 `a8080b1`, [validation CI](https://github.com/01M/bazis-mcp/actions/runs/51824132071), [main CI](https://github.com/01M/bazis-mcp/actions/runs/51824542401)).

### Resident Host lifecycle, AST source gate & anchor restoration

A fresh private Resident Host (`Prepare-ResidentHost.mjs --authorize`) was opened once in BAZIS 2026.12.3 on its dedicated private `anchor.b3d` and started via `host.js`. As expected on BAZIS 2026.12.3, opening `host.js` in the native script editor reformatted the file on disk before `host-ready.json` was published. Before dispatching any job, `Run-ResidentBatch.mjs` / `Run-ResidentSession.mjs` independently reconstructed `host.js` from clean checkout `de4fe79` and passed full TypeScript AST/token equivalence verification (`verifyResidentSource` / `verifyFormatting`), matching the live ready digest and `fingerprints.measured`.

`Run-ResidentBatch.mjs` then dispatched two distinct 60-minute TTL `--resident` packages sequentially with zero manual model opens or script runs between drafts. Each draft passed independent artifact and readback verification (`ResidentMeasuredDraftVerified`, `independentReadbackVerified: true`, `anchorRestored: true`), followed by `ResidentBatchVerified` (`verifiedMeasuredDrafts: 2`, `anchorRestored: true`). Writing `stop.json` afterward cleanly shut down the host (`host-stopped.json: {"status":"stopped"}`) with no leftover `request.json` or failure markers. `Review-MeasuredBatch.mjs` confirmed `allReopened: true`, both drafts `state: "reopened"`, `complianceOverride: false`, `xmlChecked: false`, `retryAllowed: false`.

### Accepted resident packages (`.FDB` materials + verified local hardware, no XML exported)

- **Resident Draft 1 — single-door PVC-banded LDSP storage cabinet (`520 × 860 × 360 mm`, `+Z`, `--animate`, `--group-by-geometry`, `--band 2`):**
  - **Materials (`.FDB`-validated via `--material-catalog`):** `7×` `ЛДСП, 16 мм, Белый Премиум, W1`, `1×` `ДСП 10 мм` inset back, and `10` clipped `2 mm` edge bands (`Кромка ПВХ, 19/2 мм, Белый Премиум, W1`, `6,416 mm` total across carcass fronts, shelf fronts and all 4 door edges) — first live `.FDB` LDSP + `2 mm` PVC banding build and first live `overlay-single-left` door build.
  - **Geometry & hardware:** `8/8` panels (`2` removable shelves, `clearHeights: [260, 260, 276]`, `1` animated `doorLeft` rotating `110°`), `18/18` real local catalog fittings (`2×` composite BLUM `71B3550 + 173L6100` hinges + `8×` composite `FLIPPER 2574 20 + 2574 36`, `10` composite `physicalMeshVerified: true` totaling `25,432` triangles; `4×` rigid `drilling-only` `PAD` `2 16230 10 BL` on bottom seams + `4×` rigid `drilling-only` `TARGET J10` `TARGETJ10/P16/M6` on top seams, `8` `physicalMeshVerified: false`), `46/46` calculated bores, `8/8` designations restored across all four `ArrangeObjects` phases (`ArtPos 1..7`, grouping both shelves under one `ArtPos` while keeping hinged/unhinged sides and bottom/top distinct), `586,589`-byte candidate and published `.b3d` exact byte match, `0` issues.
- **Resident Draft 2 — two-drawer NCS enamel dresser with `under-sides` plinth & 4-side grooved back (`680 × 760 × 500 mm`, `+Z`, `--no-band`, `--animate`, `--group-by-geometry`):**
  - **Materials (`.FDB`-validated via `--material-catalog`):** `16×` `МДФ 16 мм эмаль NCS S 1502 Y20R` (carcass, plinth, upper shelf and both drawer boxes), `2×` `МДФ 19 мм эмаль NCS S 1502 Y20R` (overlay drawer facades) and `1×` `МДФ 4 мм эмаль NCS S1505-Y30R` (grooved rear panel).
  - **Geometry & hardware:** `19/19` panels including `80 mm` plinth (`40 mm` setback, `sideMode: "under-sides"` — first live `under-sides` plinth), `4/4` native `AddCut(freeForm)` `П4x8` rear grooves (`664 mm` stopped on sides, `648 mm` through on bottom/top, all passing `verifyGrooveMesh` across commit and both native reloads), `1` upper shelf (`clearHeights: [420, 212]`), `2×` stacked animated `+400 mm` `MOVENTO L=400 BLUMOTION` (`760H4000S + 2× T51.7601`, `7` mating panels each, overlay `19 mm` facades), `4×` composite `FLIPPER 2574 20 + 2574 36` (`6` composite `physicalMeshVerified: true` totaling `43,504` triangles), `4×` rigid `drilling-only` `PAD` + `4×` rigid `drilling-only` `TARGET J10` (`8` `physicalMeshVerified: false`), `14/14` fittings, `36/36` calculated bores, `19/19` designations restored across all four `ArrangeObjects` phases (`ArtPos 1..11`, cleanly grouping identical drawer box parts and both overlay facades), `702,067`-byte candidate and published `.b3d` exact byte match, `0` issues.

Production XML was **not** exported for either of these two resident models (`xmlChecked: false`). Private paths, host/package identifiers and file digests remain strictly outside Git. Do not repeat these two accepted resident scenarios. Live `parallelFaces` inter-module tie probe, workshop-confirmed `shop-profile.json`, timed unseen real order (Stage 9) and all four approval flags (`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified`, `attachmentVerified`) remain `false`.

## Package 1 live acceptance — plinth, 4-side grooved rear (`AddCut`), partition & closed XML (`a8080b1`) — 2026-12-25

2026-12-25, BAZIS-Mebelshchik 2026.12.3 / Script API 9, exact CI-verified code revision `a8080b1` ([validation CI](https://github.com/01M/bazis-mcp/actions/runs/51824132071), [main CI](https://github.com/01M/bazis-mcp/actions/runs/51824542401): **520/520 tests, 0 skipped, 223/223 source-only mutations** on Windows Node `22.14.0` and `26`), built on top of Package 1 (`2e49725`) and Package 2 (`9832e03`, [validation CI](https://github.com/01M/bazis-mcp/actions/runs/51820324033), [main CI](https://github.com/01M/bazis-mcp/actions/runs/51822113257)).

### Initial diagnostic at `9832e03` (`AddCut` groove trajectory overrun)

First live launch on `9832e03` built all `16` panels, `17` fittings, `40` bores and all four `AddCut` groove meshes (`verifyGrooveMesh` passed on all four panels; confirmed `fastenerOperations.datumMode.parallelFaces === 5`), then failed closed at `pre-numbering-readback` on `bottom` and `top` (`GSize [969, 480, 16]` vs expected `[968, 480, 16]`, `GabMin.x = 15` vs `16`). Anchor restored (`reopened-anchor-verified`), no `.b3d` published. Root cause: setting `s0 = g.startMm - 1 = -1` on through-grooves (`stopped: false`) expanded BAZIS's native `GSize`/`GabMin` by `1 mm`. Fixed in `a8080b1` by passing exact `[g.startMm, g.endMm]` trajectories (matching the vendor SDK sample), with seeded property `groove-trajectory-bounds` and mutation `groove-trajectory-overrun`.

### Accepted live model + strict closed XML (`a8080b1` + freeForm XML `<Тип>0</Тип>` rule)

Two-section plinth credenza (`1000 × 900 × 480 mm`, `+Z` face-forward, `--no-band`, `--animate`, `--group-by-geometry`) on `16/16` real `.FDB`-validated enamel panels (`15× 16 mm` MDF enamel + `1× 4 mm` MDF enamel rear panel):

- **Plinth (`100 mm`, `50 mm` setback, `between-sides`):** elevated `bottom` (`Y = 100..116`), full height closure.
- **Grooved rear panel (`back.mode: "grooved"`, `4 mm`, `12 mm` rear lip, `8 mm` depth, `8 mm` remaining wall):** four native `panelOperations.AddCut(..., cutType.freeForm, 'Паз под заднюю стенку', 'П4x8')` grooves on `side-left` (`784 mm`, `120` tris), `side-right` (`784 mm`, `114` tris), `bottom` (`968 mm`, `135` tris) and `top` (`968 mm`, `135` tris), all passing `verifyGrooveMesh` across commit and both native reloads.
- **Shared-carcass `sections` (`partition-1`):** `left` section (`476 mm`) with two shelves + `8×` composite `FLIPPER 2574 20 + 2574 36` (`physicalMeshVerified: true`, mounted against both `side-left` and `partition-1`); `right` section (`476 mm`) with upper shelf + animated `+400 mm` `MOVENTO L=400 BLUMOTION` (`760H4000S + 2× T51.7601`, `physicalMeshVerified: true`, `1.5 mm` GOST-compliant inset drawer gap).
- **Carcass joinery (`--joinery`):** `4×` rigid `drilling-only` `PAD` (`2 16230 10 BL`) on elevated `bottom` seams + `4×` rigid `drilling-only` `TARGET J10` (`TARGETJ10/P16/M6`) on `top` seams (`17` total catalog fittings, `40/40` bores clear of all four grooves).

Live run completed cleanly (`MeasuredDraftReopened`, `385,375`-byte candidate/published `.b3d` exact SHA-256 match, `16/16` designations restored across all four `ArrangeObjects` phases, `anchorRestored: true`). Closed XML (`export.xml`) proved that BAZIS 2026.12.3 exports `cutType.freeForm` grooves as `<СписокПазов><Паз>` with `<Тип>0</Тип>`, exact `<Название>`, `<Обозначение>`, `<Количество>1</Количество>` and exact `<Длина>` (`784` / `968`), while emitting `<Ширина>0</Ширина>` and `<Глубина>0</Глубина>`. With strict `<Тип>0</Тип>` + `0×0` + exact length/name/sign handling (preserving 3D width/depth verification via `verifyGrooveMesh`), `Review-MeasuredBatch.mjs --require-xml --strict-zero-width` and `Verify-MeasuredXml.mjs --strict-zero-width` passed (**`allReopened: true`, `state: "reopened"`, `xmlChecked: true`, `zeroWidthProfiles: 0`, `ok: true`**: `16/16` panels, `40/40` bores, `4/4` grooves, all 6 hardware article patterns exact: `8× 2574 20`, `8× 2574 36`, `1× 760H4000S`, `2× T51.7601`, `4× 2 16230 10 BL`, `4× TARGETJ10/P16/M6`, `0` issues, `0` duplicates).

Do not repeat this accepted plinth + grooved-back + partition run. Live Resident Host `measured-*` dispatch, live `parallelFaces` inter-module tie probe (with a probed `.f3d` tie), confirmed workshop `shop-profile.json`, timed unseen order and all four approval flags remain `false`.

## Stage 7.4 carcass joinery & closed XML accepted — 2026-12-25

2026-12-25, BAZIS-Mebelshchik 2026.12.3 / Script API 9, exact CI-verified code revision `3be2367` ([validation CI](https://github.com/01M/bazis-mcp/actions/runs/51771278942), [main CI](https://github.com/01M/bazis-mcp/actions/runs/51813078533): **499/499 tests, 0 skipped, 198/198 source-only mutations** on Windows Node `22.14.0` and `26`).

### Read-only API 9 carcass joinery probe (`Probe-JoineryApi.js`)

This was a local diagnostic script. The observations below are the retained evidence.

Single read-only session (`JoineryApiProbeCompleted`, `anchorRestored: true`, zero `.b3d` writes) introspected live `fastenerOperations` (`datumMode`, `paramFastType`, `holeDrillMode`, `basePlaneMount`, `CreateFurnitureInfo`, `MountFurniture`, `NewHoleDrilling`, `FindConnectedFasteners`, `AddFastenerHole`, `GetFastenerElementList`) and `TFurnitureInfo` prototype (`LoadFromXBS`, `SaveToXBS`, `Params`, `FileName`, etc.), and proved two key native contracts:

- **Parametric `Fasteners.config` boundary:** passing bare config names (such as euroscrew or confirmats+dowels schemes) to `CreateFurnitureInfo(name)` resolves them as relative file paths under the hardware folder, triggers modal file-read errors and yields `FindDatumMode() === 0`; `CreateFurnitureInfo()` with no arguments initializes `Params = null`. Non-interactive API 9 mounting via `MountFurniture` requires pinned `.f3d`/`.fr3d` catalog files on disk.
- **Four live-verified local `.f3d`/`.fr3d` carcass connectors on the `+Z` rig:**
  - **Italiana Ferramenta `PAD` (`2 16230 10 BL`, `.f3d`):** `datumMode: face (1)`, rigid drilling-only (`0` triangles), mounts on side inner face (`rotationAngle: 0`), drills coaxial `Ø5 × 11.5 mm` blind in side + `Ø8 × 30 mm` blind in mating edge.
  - **Italiana Ferramenta `TARGET J10` (`TARGETJ10/P16/M6`, `.f3d`):** `datumMode: faceFace (2)`, rigid drilling-only (`0` triangles), requires `edge-first` panel order (`panel1 = edge, panel2 = side`) at the inner face of the horizontal panel, drills `Ø8 × 13 mm` blind in side + perpendicular intersecting `Ø10 × 40 mm` edge bore and `Ø10 × 8 mm` face bore at `20 mm` offset in the horizontal panel.
  - **Recessed 16 mm cam connector (`42.0110.01GEH` + `42.0720`, `.fr3d`):** `datumMode: faceFace (2)`, composite (`10,920` triangles), `edge-first`, drills `Ø25 × 12 mm` in side + `Ø5 × 33 mm` in horizontal panel.
  - **Corner bracket `40 × 40 × 20` (`3147`, `.f3d`):** `datumMode: faceFace (2)`, rigid physical mesh (`208` triangles), `edge-first`, drills `2× Ø2.5 × 2.5 mm` in each panel.

### Joined-carcass Stage 7.4 bathroom cabinet + strict closed XML (`3be2367`)

Extended the accepted `1106 × 1205 × 220 mm` full-hardware bathroom cabinet (`9/9` real `.FDB`-validated enamel panels, `2` animated doors, `+Z`, `comparePanelNames: false`, `16` composite fittings with `physicalMeshVerified: true`) via the new `--joinery` carcass joinery compiler (`scripts/measured-joinery.mjs`) across all four carcass corner seams (`zOffsetsFromFrontMm: [50, 140]`):

- **Bottom ↔ left/right sides:** `4×` rigid `drilling-only` `Italiana Ferramenta PAD` (`2 16230 10 BL`, `face`, `8` blind bores `Ø5 × 11.5` + `Ø8 × 30`).
- **Top ↔ left/right sides:** `4×` rigid `drilling-only` `Italiana Ferramenta TARGET J10` (`TARGETJ10/P16/M6`, `faceFace`, `edge-first`, `12` blind bores including perpendicular intersecting `Ø10 × 40` + `Ø10 × 8` + `Ø8 × 13`).

`Review-MeasuredBatch.mjs --require-xml --strict-zero-width` and `Verify-MeasuredXml.mjs --strict-zero-width` passed on the first run (**`allReopened: true`, `state: "reopened"`, `xmlChecked: true`, `zeroWidthProfiles: 0`, `ok: true`**): `MeasuredDraftReopened`, `anchorRestored: true`, `fixtureFree: true`, `1,640,272`-byte candidate/published `.b3d` exact SHA-256 match, `9/9` designations restored across all four `ArrangeObjects` phases (`ArtPos 1..7`, distinct handed `ArtPos 3` vs `4` for side panels and `6` vs `7` for top vs bottom), `16/16` physical-mesh fittings `physicalMeshVerified: true` and `8/8` `drilling-only` carcass connectors honestly flagged `physicalMeshVerified: false`, and genuine closed XML matching **`9/9` panels, `68/68` bores, all 8 hardware article counts (`6× 70T3550`, `6× 173L6100`, `8× 2574 20`, `8× 2574 36`, `2× 956A1002`, `2× 955.1008`, `4× 2 16230 10 BL`, `4× TARGETJ10/P16/M6`), `0` issues, `0` zero-width profiles, `0` possible duplicates**.

Do not repeat this accepted joined-carcass bathroom run. Parametric euroscrew/dowel `.f3d` export (if workshop requires `KON 7×50` / `Rastex 15/15 D` / `Шкант 8×30`), shop blank/enamel allowances, unseen timed real order, and all four approval flags remain `false`.

## Stage 7.3 full-hardware bath, radius desk & catalog probes — 2026-12-25

2026-12-25, BAZIS-Mebelshchik 2026.12.3 / Script API 9, exact CI-verified code revisions `14fac20` ([Windows CI](https://github.com/01M/bazis-mcp/actions/runs/51757314762): 492/492 tests, 183/183 mutations) and `16e67ba` ([Windows CI](https://github.com/01M/bazis-mcp/actions/runs/51760025678): 494/494 tests, 0 skipped, 186/186 source-only mutations on Windows Node `22.14.0` and `26`).

### Fixed-rig catalog inspection (`Inspect-Catalog.js` at `14fac20`)

Single read-only session (`CatalogInspectCompleted`, `anchorRestored: true`, zero `.b3d` writes) confirmed exact right-handed `+Z` rig bounds across all six panels (`side-left`, `side-right`, `bottom`, `shelf`, `top`, `door`) and `7/7` `ok: true` probes:

- **Composite `FLIPPER` (`2574 20` + `2574 36`, `.fr3d`) left & right:** both mounted cleanly (`faceFace = 2`, `192` tris) and produced `2/2` calculated blind bores (`Ø5 × 9 mm` `drillMode: 0 → 2` on side + `Ø15 × 12 mm` `drillMode: 2` edge-open pocket at `sideInner ± 6.5 mm` on shelf underside).
- **Composite `BLUM TIP-ON` door kits (`.fr3d`, long `956A1002 + 955.1008` and standard `956.1002 + 955.1008`):** mounted cleanly via `faceFace (2)` (`panel1 = bottom`, `panel2 = door`, `132` tris, `4` members). Live bore evidence showed the catalog definition (`Ø10 × 76 mm` / `Ø10 × 50 mm`) originates at the door rear face (`Z = 382`) and BAZIS clips it across the `2 mm` actuation air gap to `74 mm` / `48 mm` calculated depth entering the `bottom` front edge (`Z = 380`).
- **Standalone `TIP-ON` (`.f3d`, `faceEdge = 4`):** mounted in both `panel1 + panel2` and single-panel modes (`96` tris, `0` hole carriers).
- **Recessed `K-PUSH TECH 20 мм` (`57004020IJ`, `.f3d`, `face = 1`):** confirmed that `datumMode.face` always snaps to the panel's main plast face (`Y = 16`, drilling vertically through thickness) rather than a front butt edge.

### Full-hardware Stage 7.3 bathroom cabinet + closed XML (`16e67ba`)

Reconstructed the `1106 × 1205 × 220 mm` clearance bathroom cabinet (`9/9` real `.FDB`-validated enamel panels, `1 mm` overlay rear inset, `2 mm` actuation standoff, `+Z`, `comparePanelNames: false`, `2` animated doors) with **16 real catalog fittings** (`6×` unsprung BLUM `70T3550 + 173L6100` hinges with side pilots at `doorRearZ − 37 = 161 mm`, `8×` composite `FLIPPER 2574 20 + 2574 36` supports, and `2×` magnetic BLUM `TIP-ON 956A1002 + 955.1008` kits with `definitionStandoffMm: 2` clipped `76 → 74 mm` at `Y = 16 − 9 = 7 mm`), totaling **`48` calculated bores**.

`Review-MeasuredBatch.mjs --require-xml --strict-zero-width` passed with **`allReopened: true`, `state: "reopened"`, `xmlChecked: true`, `zeroWidthProfiles: 0`**: `MeasuredDraftReopened`, `anchorRestored: true`, `1,639,199`-byte candidate/published `.b3d` exact SHA-256 match, `16/16` fittings `physicalMeshVerified: true` (`toleranceMm: 0.0001`), `9/9` designations restored across all four `ArrangeObjects` phases (`ArtPos 1..7`), and genuine closed XML matching **`9/9` panels, `48/48` bores, `6× 70T3550`, `6× 173L6100`, `8× 2574 20`, `8× 2574 36`, `2× 956A1002`, `2× 955.1008`, `0` issues, `0` zero-width profiles, `0` possible duplicates**.

### Stage 7.3 radius desk (`33 mm` stacks + `R1330` curve + `MOVENTO L=400`, `16e67ba`)

Built and reopened a two-assembly `1384 × 800 × 560 mm` radius desk reconstruction (`15/15` real `.FDB`-validated panels: `33 mm` double-core `16 + 16 + 0.5 × 2` oak-veneered desk carcass panels, `17 mm` oak-veneered shelf and inset drawer facade, compliant `16 mm` finished drawer box sides, `16` face layers total), **`MOVENTO L=400 BLUMOTION`** (`760H4000S + 2× T51.7601`, `19` members, `7` mating panels including `drw1-front`, `4/4` blind `Ø2 × 10 mm` side bores, animated `+400 mm` drawer slide), and the **first live-accepted non-lab general `panelCurves` bent panel** (`wing/low/side-right`, `R = 1330 mm` CCW, `280 × 767 × 16 mm` developed → `277.936 × 767 × 45.012 mm` bent, `652` triangles, `ArtPos 5` distinct from flat `ArtPos 7`).

Receipt verified `MeasuredDraftReopened`, `anchorRestored: true`, `351,665`-byte `.b3d`, `physicalMeshVerified: true` on `MOVENTO`, `15/15` designations restored across all four `ArrangeObjects` phases and both native reloads. Inspection of the genuine closed XML export confirmed `33 mm` multi-layer `<ПорядокОблицовкиПласти>`, exact `4/4` side bores at `Z = ±16.5 mm`, clean `760H4000S` + `2× T51.7601` hardware counts with `0` zero-width profiles, and established live curved-panel XML behavior: BAZIS exports bent `TFurnPanel` objects as `<Панель>` rows with developed rectangular sizes (`280 × 767 × 16`, `<Прямоугольная>Y</Прямоугольная>`) and distinct `ArtPos`, **omitting bend radius `R1330` from XML** — validating the existing refusal to approve bent-panel manufacturing from XML alone.

Do not repeat these accepted bath or desk reconstructions. Shop blank/enamel allowances, carcass joinery (euroscrews/dowels/Rastex), living-room scale-up, unseen timed order, and all four approval flags remain `false`.

## Stage 7.1 catalog inspection and Stage 7.3 workshop-catalog bath draft — 2026-12-25

2026-12-25, BAZIS-Mebelshchik 2026.12.3 / Script API 9, exact CI-verified code revision `24df3a0` ([Windows CI](https://github.com/01M/bazis-mcp/actions/runs/51753688570): 487/487 tests, 0 skipped, 175/175 source-only mutations on Node 22.14.0 and 26).

### Read-only local catalog hardware inspection (`Inspect-Catalog.js`)

Single read-only session on the pinned synthetic fixture (`status: "CatalogInspectCompleted"`, `anchorRestored: true`, zero `.b3d` commits or saves) captured live API 9 `fastenerOperations.datumMode` (`face=1`, `faceFace=2`, `faceButt=3`, `faceEdge=4`, `parallelFaces=5`, `box=6`, `joint=7`) and exact subtree/drilling evidence across six newly collected local workshop catalog files:

- **Unsprung 110° overlay hinge (`70T3550.TLMB` + `173L6100`, `.fr3d`):** `datumMode: faceFace (2)`, `14` members, `11,604` triangles, `5/5` calculated blind bores (`Ø35 × 13 mm` cup + `2× Ø2 × 10 mm` door pilots + `2× Ø2 × 10 mm` side pilots) — ready for direct mounting in `+Z` measured drafts paired with magnetic push-to-open ejectors.
- **`MOVENTO L=400 BLUMOTION 40 кг` (`760H4000S` + `2× T51.7601`, `.fr3d`):** `datumMode: box (6)`, `19` members including `1` elastic `frame`, `21,368` triangles, `4` blind `Ø2 × 10 mm` side bores (`Z = -37 / -293 mm`, `Y = +39 mm`), zero zero-width sync profiles.
- **Composite `FLIPPER` shelf support (`2574 20` + `2574 36`, `.fr3d`):** `datumMode: faceFace (2)`, `3` members, `192` triangles, `Ø15 × 12 mm` (`drillMode: 2`) housing at `X = sideInner + 6.5 mm` and `Ø5 × 9 mm` (`drillMode: 0` auto) euroscrew pin at `Y = shelfBottom + 7 mm`; at `0 mm` shelf gap the `drillMode: 0` pin also calculated a shelf edge contact bore while the `1 mm` edge-overhanging Ø15 pocket requires explicit edge-open bore handling before production mounting.
- **Recessed magnetic `K-PUSH TECH 20 мм` (`57004020IJ`, `.f3d`):** `datumMode: face (1)`, rigid (`208` triangles), `Ø10 × 50 mm` (`drillMode: 0`).
- **Recessed `TIP-ON` door actuator (`.f3d`):** `datumMode: faceEdge (4)` — requires adding `faceEdge` mounting support before native edge mounting.
- **Door straightener (`WS067.001.013`, `.f3d`):** `datumMode: face (1)`, rigid drilling-only (`0` triangles), fixed-length `2634 mm` groove (`Ø12`) + two `Ø35 × 12 mm` end cups at `±1257 mm` (explaining unmatched straightener definitions on shorter doors).

### First workshop-catalog-bound Stage 7.3 reference build + closed XML

Rebuilt the `1106 × 1205 × 220 mm` clearance variant of the bathroom cabinet (`16 mm` body, `22 mm` overlay double doors with corrected `2 mm` actuation standoff and `2 mm` perimeter/center gaps, `8 mm` overlay rear with `1 mm` perimeter inset, `+Z` face-forward, `comparePanelNames: false`, `2` animated doors, `0` bands/fittings) using 9/9 workshop material names validated offline against the private local `.FDB` catalog (`--material-catalog`, `sourceMode: "fdb-text-scan"`).

`Review-MeasuredBatch.mjs --require-xml --strict-zero-width` passed with `allReopened: true`, `state: "reopened"`, `xmlChecked: true`, `zeroWidthProfiles: 0`, `MeasuredDraftReopened`, `anchorRestored: true`, `57,125`-byte candidate/published `.b3d` exact match, 9/9 cleared designations restored across all four `ArrangeObjects` phases (`ArtPos 1..4` cleanly grouped by geometry), and genuine closed XML matching 9/9 panels (`0` issues). Hardware mounting, shop blank allowances, enamel edge process confirmation and all four approval flags remain `false`.

## Synthetic panel lab accepted — 2026-12-25

2026-12-25, BAZIS-Mebelshchik 2026.12.3 / Script API 9, exact revision `1308d6d` (code baseline `15f745a`, [Windows CI](https://github.com/01M/bazis-mcp/actions/runs/51014226890): 477/477 tests, 0 skipped, 163/163 source-only mutations on Node 22.14.0 and 26). A freshly prepared `--panel-lab` package passed `Review-MeasuredBatch.mjs` with `allReopened: true`, `state: "reopened"`, `status: "MeasuredDraftReopened"`, `anchorRestored: true` and unchanged pinned fixture digest.

All four synthetic panels (`0` bands, `4` coating/core layers, `0` calculated bores) passed construction, all four `ArrangeObjects` phases (`allObjects` + three `check` calls, restoring 4/4 cleared designations each with stable `ArtPos 1..4`), `CommitCurrentChanges`, candidate save and reload, exclusive publication (`9,735` bytes, candidate and published `.b3d` byte-for-byte identical and matching `receipt.file` SHA-256), and final reload:

- **`probe/bend` (`ArtPos 1`):** R600 bent panel (`300 × 200 mm` developed, `16 mm` core, single directed arc path, `direction: 0`, `652` triangles, finished bounds `287.655 × 200 × 87.492 mm`).
- **`probe/round` (`ArtPos 4`):** R60 corner-fillet panel (`300 × 200 × 16 mm`, `5` contour segments). `roundCommit` confirmed the exact R60 retessellation during `CommitCurrentChanges` (`64 → 48` triangles, 13 → 9 uniform arc segments, `isLabRoundCommit: true`) and exact subsequent persistence (`roundCommit.after === receipt.inspection`) across save and both native reloads.
- **`probe/stack` (`ArtPos 2`):** `300 × 200 × 33 mm` multi-layer panel (`16 mm` core + `16 mm` side-1 layer + `0.5 mm` side-0 and `0.5 mm` side-1 outer veneer layers, core-outward order preserved).
- **`probe/leather` (`ArtPos 3`):** `300 × 200 × 17 mm` panel (`16 mm` core + `1 mm` side-0 coating layer).

As in prior runs, BAZIS reformatted the executed JS copy on disk; `Review-MeasuredBatch.mjs` reconstructed the trusted bundle from `1308d6d` and verified syntax/token equivalence (`verifyFormatting`; exact executed byte identity remains unproven). No XML was exported (panel lab excludes XML). Synthetic diagnostic materials only — do not repeat this four-panel lab. Real material DB binding, production allowances, bend tooling radii, hardware mounts and all four approval flags remain `false`.

## Round panel commit

> The persistence follow-up below was completed at [`1308d6d`](#synthetic-panel-lab-accepted--2026-12-25). The earlier attempts at `5624d7b`, `e73e067` and `8c2332c` are historical diagnostics. Do not prepare or run replacements for them.

The four-panel lab at `8c2332c` stopped after commit. Both private snapshots passed independent readback. The only JSON changes were the R60 mesh vertices and triangle count (64 to 48). Its directed analytic contour stayed identical. The uniform quarter-circle grids used 13 and 9 segments respectively, with maximum planar vertex error below 0.000000001 mm against their own grids. Offline replay verified outward orientation, adjacent walls, opposite edge pairing and no duplicate directed edges on both prisms. The R600 bend and layered panels were unchanged. Recovery and fixture digest verified, no candidate or publication. Repeat only with the corrected synthetic package to test persistence.

## Panel lab commit mismatch

> The later [two-snapshot comparison](#round-panel-commit) and both native reloads above supersede the original request for another run.

The synthetic four-panel lab at `e73e067` reached commit. Independent replay of the post-numbering snapshot against the recipe passed for four panels and four layers. The R600 bend had 652 triangles and the R60 rounded panel had 64. The layered specimens measured 33 and 17 mm. Both numbering operations verified four restored designations each.

`CommitCurrentChanges` returned, then exact comparison failed before candidate save. The failed job retained only the post-numbering snapshot. No specific field change is established. The anchor reopened and its file digest matched the fixture. No candidate, publication or receipt. Preserve this job and use a new synthetic panel lab to capture the difference. Native persistence remains unverified.

> Historical protocol v3 and synthetic laboratory evidence. Dates, pending checks and original scopes below are retained as recorded. For the later product worker, seed reuse, XML and composition chronology see [native transfer](cabinet-native-transfer.md); for current acceptance status use [status](../status.md). Positive synthetic laboratory acceptance is not approval for arbitrary native writes.
Date: 2026-12-06 (operator's local date). Tested source: `27752b7`.
BAZIS-Mebelshchik 2026.12.3 (64-bit), Script API 9, embedded Node v22.14.0.
Evidence: operator-provided PowerShell outputs and earlier scratch-panel creation experiment. No private files, names, model paths, material records or tokens are included here.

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

The 08-save-reopen probe verified the original fixture hash and the zero-byte persistent write-attempted marker, wrote a separate BZ85 file (31832 bytes), reported source unchanged and the current native filename unchanged. Output SHA-256: 6e68116f0ab1…. The operator independently matched that hash, closed the source without saving, reopened result.b3d, and started an ordinary read-only bridge. The smoke check passed (3 roots, 5 objects, 2 panels), and both panels preserved their UIDs, parent UIDs, names, designations, material, thickness, local sizes, origin positions, global bounds and feature counts, with empty readIssues. This establishes persistence of the tested projection. It does not establish exact contour coordinates or every hidden native property. Saving used a separate operator-run native probe, not MCP.

## Native MCP create, save and independent reopen

Operator-reported native acceptance of d9d030f, CI #12 successful on Windows Node 22.14.0 and 26.x. In a fresh locally authorized synthetic session, Codex called creation once and save once. Creation produced block UID 108 and panel UID 109 (900 × 500 × 16 mm). Independent readback verified 5 objects, 3 roots and 2 panels, unchanged original panel projection and empty readIssues. The save response reported saved true, reopenRequired true, 33300 bytes and SHA-256 8a61540c43ac…. The returned model context and tree/panel responses remained consistent across save; readOnly changed from false before save to true afterwards.

Independent PowerShell checks matched output size/hash and source fixture SHA-256, confirmed both consumption markers exist and pending.b3d is absent. Shutdown released the port. The operator closed the source without saving, reopened result.b3d and started the ordinary bridge. Native smoke passed with 5 objects and 2 panels, 3 roots and readOnly true. Both panel projections retained identity, owner, names, designations, material, thickness, local sizes, origin positions, global bounds and feature counts; no readIssues. This closes the positive MCP creation/save/reopen acceptance on the tested synthetic fixture, including the observed publication path. It does not prove complete hidden state, exact contour coordinates, arbitrary filesystem behavior or negative native scenarios.

## Remaining native negative acceptance

Use only disposable synthetic documents. Read-only negative acceptance passed on the reopened synthetic MCP output (operator-reported Codex App test). One valid creation request returned WRITE_NOT_AUTHORIZED, one valid save request returned SAVE_NOT_AUTHORIZED, and a tree request with an all-zero context returned MODEL_CONTEXT_CHANGED. Environment remained readOnly true; all returned model/tree/panel fields, including context, remained identical (5 objects, 3 roots, 2 panels). The output SHA-256 independently matched the published hash after these tests. The source hash was independently verified at the prior positive acceptance stage, not rechecked in this negative run. Creation-only authorized session negative acceptance passed (operator-reported native Codex and PowerShell evidence): fresh synthetic model, 3 objects, 2 roots, 1 panel, readOnly false and AuthorizedSaveAttempts 0. Width 0 was rejected at the MCP input validator, not by the native bridge. Valid dimensions with all-zero context returned MODEL_CONTEXT_CHANGED. Save with the valid context returned SAVE_NOT_AUTHORIZED. Model info, tree, panel list and environment responses remained identical; both consumption markers were absent. This proves non-consumption for these tested requests. Save denial before creation when a separate save grant exists still requires a distinct test. Native invalid-dimension HTTP validation is covered by synthetic tests, not this Codex test. Creation-only session continued successfully: one authorized creation produced Security Test Block UID 108 and Security Test Panel UID 109 (350 × 250 × 16 mm). Independent readback confirmed 5 objects and 2 panels, readOnly true. A separate intentional second creation with fresh context returned WRITE_NOT_AUTHORIZED; save returned SAVE_NOT_AUTHORIZED. All returned model/tree/panel/environment fields remained unchanged after both denials. PowerShell confirmed write-attempted exists, save-attempted absent and source SHA-256 unchanged. Repeat creation and separate save permission checks passed. In a fresh session with both permissions, verify premature save denial before creation, then one successful creation and save, repeat save denial and persistent restart denial while the grant is still unexpired. Never retry a failed or uncertain operation. Fault injection remains covered by the synthetic tests and the independent native rollback probe; do not inject faults into a private model.

Outstanding: no-model behavior, exact cancellation scope for pre-existing user edits (do not test on private data), native duplicate start where applicable, remaining negative native mutation checks and deeper geometry verification. Desktop Codex read-only integration and the positive compound creation path have passed.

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
- **E1 / E1b (`1efb190`, `612fc25`, `MeasuredDraftFailed`, `publication: not-published`, `recovery: reopened-anchor-verified`):** live diagnostic of 45° mitre bevels after `AddPlastic` on `16 + 2×0.5 = 17 mm` veneered `bottom` and `top` with `0 mm` (`E1`) and `1 mm` (`E1b`) cutter overrun. Both passed projected bevel area and all 4 endpoints, and failed closed with `UNCUT_BEVEL_CORNER` (`minDistMm: 16.5`, `expectedMinMm: 17`), establishing that BAZIS 2026.12.3's native `AddPlastic + AddCut(freeForm)` tessellator emits a deterministic single end-cap triangle artifact on the `0.5 mm` sharp-tip veneer layer regardless of cutter overrun. Anchor restored unchanged; no waiver granted.
- **E1c (`612fc25`, `MeasuredDraftReopened`, `anchorRestored: true`):** live acceptance of Stage 2 (45° mitre bevels + mirrored `ArtPos` separation) on unveneered `16 mm` MDF (`600 × 800 × 380 mm`, `10 mm` inset back, `5` panels, `2` front edge bands on `side-left`/`side-right` `1600 mm`, front banding automatically omitted on bevelled `bottom` and `top`). Independent readback verified both 45° bevels (`21` and `23` panel triangles, zero uncut corners, exact `566 × 16 = 9056 mm²` bevel area and all 4 endpoints), distinct mirrored `FrontFace` (`0` vs `1`) and distinct native `ArtPos` (`4` vs `3`), 4/4 `ArrangeObjects` phases restoring all 5 blank `Designation` values, identical candidate and published `.b3d` bytes (`35,113` bytes, disk SHA-256 matched `receipt.json`), and restored anchor unchanged.
- **Stage 4 real BAZIS XML verification (`D1.xml`, `E2.xml`):** genuine specification XML exports from accepted `D1` (`101,580` bytes) and `E2` (`74,401` bytes) were independently verified against their `recipe.json` and `receipt.json` via `scripts/Verify-MeasuredXml.mjs` (both `.b3d` files verified unchanged on disk). `D1.xml` passed `ok: true` with `8/8` panels (exact finished and clipped unbanded cut dimensions, materials and `ArtPos 1..8`), `13/13` edge bands, `24/24` local bores matching to `< 0.001 mm`, `4× 71B3550`, `4× 173L6100`, `4×` rigid D5 supports, `0` zero-width profiles and `0` double-counted items. `E2.xml` passed `ok: true` with `11/11` panels (`ArtPos 1..11`), `8/8` bands, `4/4` local bores matching to `< 0.001 mm`, `1× 760H3500S`, `2× T51.7601`, `0` double-counted items, and `1` zero-width vendor profile (`Профиль1`, TIP-ON sync shaft) surfaced transparently.
- **F1c + `F1.xml` (Stage 5 live acceptance at `cff4c89`, [CI #240](https://github.com/01M/bazis-mcp/actions/runs/50819244775), `MeasuredDraftReopened`, `anchorRestored: true`):** first full multi-module composite furniture acceptance combining hinged overlay doors, two stacked parametric `MOVENTO L=350` drawers, removable shelves on `D5` supports across both modules, and enforced `86°` door-vs-drawer opening kinematics (`1226 × 800 × 400 mm`: left `600 mm` double-door module + `26 mm` reserve divider + right `600 mm` double-drawer + upper-shelf module, `kinematicsOk: true`, `0` conflicts with `left/cab/door-right: 86°`, blocked at `110°`). Independent readback verified all `26` panels across `2` assemblies, `26` edge bands (`14,239 mm`), `14` pinned real local catalog fittings totaling `106,552` 3D mesh triangles (`4×` composite BLUM `71B3550 + 173L6100` hinges, `2×` composite BLUM `MOVENTO L=350 TIP-ON BLUMOTION 40 кг` runners with `rotate180Y: true` at `toleranceMm: 0`, and `8×` rigid `D5` supports — all `physicalMeshVerified: true`, `frame: local`), `36` calculated blind bores, all 4 `ArrangeObjects` phases restoring `26/26` designations, identical candidate/published `.b3d` (`1,962,451` bytes, disk SHA-256 matched `receipt.json`), and restored anchor unchanged. Genuine exported `F1.xml` passed `scripts/Verify-MeasuredXml.mjs` with `ok: true`, `issues: []`, matching `26/26` panels (with receipt `ArtPos` and clipped unbanded cut dimensions), `26/26` bands, `36/36` local bores (`< 0.001 mm`), `4× 71B3550`, `4× 173L6100`, `2× 760H3500S`, `4× T51.7601`, `8×` rigid D5, `0` double-counted items, and `2` vendor TIP-ON sync shafts (`Профиль1`) surfaced transparently. Note: BAZIS GUI export flagged identical-geometry differently-named parts (`top`/`bottom`, `d1`/`d2` box parts) because our `ArrangeObjects` enables `comparePanelNames = true` while user GUI settings leave name comparison off; continuing preserved exact `receipt.json` positions.

Engineering, attachment, blank-size and production approvals remain `false`.

## Panel lab bend activation

> The [four-panel acceptance](#synthetic-panel-lab-accepted--2026-12-25) includes this corrected bend. No replacement is pending.

2026-12-22, API 9, `5624d7b`. On the pinned synthetic fixture the first panel of `--panel-lab` (R600, development 300 × 200 mm, core 16 mm) failed with `Bent contour is not assigned` at `construct-assemblies`, `probe/bend`, phase `build`. The old code enabled bending before populating the path. The exact native throwing call was not recorded. No commit or publication. Recovery reported `reopened-anchor-verified` and the fixture digest matched. Preserve markers. Verify the replacement in a fresh directory only. The updated failure report distinguishes path lookup, creation, insertion, assignment, attachment, flag, direction, build and inspection.

## Stage 7 bend capture

Two updated read-only captures on BAZIS 2026.12.3 API 9 matched the unchanged original digests. All five bent panels reported a single directed arc and an extrusion direction. Independently computed arc lengths matched the developed contour spans within 0.001 mm. Prior versus current panel bounds and calculated drilling matched. Existing fitting discrepancies remain. This is native read evidence only. Forming radii, blank allowances and generated panel behaviour remain open.

## Stage 6 F2b

2026-12-21, BAZIS 2026.12.3 / Script API 9, revision `4c5f2a0`. The two-module +Z draft reopened with `MeasuredDraftReopened`, `anchorRestored: true`, 14 fittings and 36 calculated holes. The published 1,961,583-byte model matched the receipt SHA-256 and candidate. The on-disk script differed in formatting. Rebundling the embedded grant at this revision reproduced both manifest digests, the recipe matched, and the script syntax trees agreed.

The operator confirmed the front view, both doors opening outward with the right limited, and both drawers moving forward. Native defaults before configuration showed left −Y, right +Y and two +Z slides. The recipe sets 110° / 86° and 350 mm travel with both MOVENTO units unrotated. These values were not independently measured in motion. The four animated blocks contain panels. Catalog assemblies remain separate, so hinge cups and sliding hardware stay in the closed pose during playback. This acceptance excludes hardware articulation and attachment.

Closed F2b.xml with geometry grouping (`comparePanelNames: false`) passed Verify-MeasuredXml against recipe and receipt. All 26 panels, 26 bands and 36 bores matched, including door bores. Hardware patterns matched 4 × 71B3550, 4 × 173L6100, 2 × 760H3500S and 4 × T51.7601, with 8 rigid supports and no possible duplicates. Optional `--strict-zero-width` failed solely on two zero-width profiles at position 14, consistent with F1c. Keep doors and drawers closed for export. All four approvals remain false.
