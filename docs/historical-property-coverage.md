# Historical defect property coverage

The [R60 commit regression](archive/native-results.md#round-panel-commit) uses independently triangulated convex prisms. Fixed cases reject reversed grid changes, a third resolution, a changed analytic center and duplicate triangles. Seeded cases reverse winding or displace vertices on either side. Mutation `round-commit-skip-topology` removes the full prism check. Native persistence still requires both reloads.

The measured draft runtime previously discarded the differing snapshot after commit. A fixed 1 mm displacement and seeded signed shifts verify both private snapshots, independent rejection, no save, recovery and no retry. Mutation `commit-stale-snapshot` substitutes the old snapshot. Batch review tests cover redaction and multiple altered fields. The native cause still requires the [panel lab reproducer](archive/native-results.md#panel-lab-commit-mismatch).

Audit boundary: main at 81b6a7f, first-parent-visible GitHub commit listing, 126 commits (initial a5b6799 through 81b6a7f). Commit titles, current regression suites and testing/status evidence were inspected; this is a defect-class inventory, not a forensic audit of every diff or proof of every historical bug. Earlier feature commits may contain undocumented fixes. Fixed examples and targeted mutations remain mandatory.

| Historical repair/evidence | Generated invariant | Scope |
|---|---|---|
| 81bfd44, 38a1f31, 27752b7 | read-contract: identity, partial field evidence, pagination, finite geometry | pure response contracts; native context detection remains fixed integration coverage |
| e4661be, ff8771f, 6972a24, 25aaedf | cabinet-fabrication: finished/core sizes, coaxial blind drilling | planner; native clipping/boring behavior remains native-only |
| 0b4736e, 5700b6f, 8ff769a | hinge-drilling: translated left/right measured bores, permutation and duplicate rejection | independent contract; actual native mounting/owner transfer native-only |
| 2d33a5c | drawer-groove: width variation, wall intersections covered by grooves | planner |
| 8f0a3e6, 616015a | reference-width, batch-stop: absolute/incremental equivalence, rigid anchors, stop on failed recipe | planner and dispatcher |
| a1066ed | fixture-removal: preserve unrelated objects, reject modified fixture geometry | pure native fixture selector |
| b7855a3, 9d88f3a | numbering-identity: durable IDs independent of designation | pure identity; native arrangement options fixed regression |
| b961648, 59aa8d9, 790840a | hinged-depth, job-contract, queue-intent: rigid basis, finish, drilling, intent, invalid data | bounded synthetic oracle, combined-axis native behavior not newly accepted |
| 48e6fd6, ac2afda, 701d9d8, e2d085c, 6e4401b | composition-layout, native-composition, mesh-shape, local-layout: placement, repeated sources, lifecycle faults, mesh winding and vertices | stateful double and pure geometry, not a BAZIS tessellator |
| cab88ff, 0ebf403, 94707d2, 972531c | publication-exclusive, native-composition, queue-intent, job-contract | generated content/faults; exact artifact/provenance cases remain fixed |
| 1907804, 63516f8, 1e7f060 | source-oracle: independent accepted source cannot alias changed native readback | generated source corruption |
| 25bc2ae, 80664bc, f6b2cfd, 340e20b, 018d714 | bundle-eol, editor-formatting: independent normalized sources, AST/token equivalence, comment indentation | generated formatting; actual editor behavior separate |
| 699e253, 81b6a7f | mesh-shape plus existing calibrated lifecycle regression and two targeted mutations | exact original/fine settings remain fixed experiment, not a randomized accuracy guarantee |

## Second increment: additional historical repairs

| Historical repair/evidence | Generated invariant | Scope |
|---|---|---|
| b7a8261 | hinge-article-boundary: exactly one calibrated article each, reject word-adjacent lookalikes | extracted unchanged pure predicate used by native inspection |
| 29227ae, 04b1370, 5d90e67 | reference-catalog: exact MOVENTO family, reject ambiguous catalog and cross-unit bore links | compiler |
| bb78da6 | hinged-source: arbitrary translated geometry, native UID remapping, duplicate rejection | actual pure subtree association |
| b961648 | bridge-admission-error, depth-recipe-evidence: invalid depth is a confirmed rejection, unknown outcome stays unknown; exact recipe, durable status and contradictory evidence | loopback synthetic bridge and queue |
| b2b581d, 6e8804a, 4aaf1b3, 59aa8d9 | native-xml-through-blind-hierarchy: generated valid through/blind bores, material code and nested quantities; changed blind depth rejected | actual PowerShell reader and synthetic XML; fixed tests still check direction, material and finish corruption |
| 226d848, 340e20b, c009954 | resident-sequence: generated sequence length and partial-request polling, missing receipt halts without anchor restoration | stateful host double; no claim of actual direct startup |
| 505b3df, ee42a44, 94707d2 | local-bytes, artifact-bytes, operator-invariant-decimals: bounded reads, links, exact bytes and receipts, decimal localization | temporary files and actual PowerShell helper |
| 699e253, 81b6a7f | calibrated-lifecycle: both section orders, strict fine evidence, restored original setting and fault paths | synthetic setting-dependent mesh, not native tessellation |

## Third increment: remaining identified offline repair families

| Historical repair/evidence | Generated invariant | Scope |
|---|---|---|
| 61f9e73, e2494a8 | catalog-choice: exact filename, datum mode, native filename failure/cancellation, guarded chooser and independent recheck | existing selection logic extracted without changing native mount; actual vendor calls still require BAZIS |
| 89b96d6, 27ef3dd | mutation-target, mutation-verdict, adapter-dispatch: exact unique edit, named failure, sanitized child environment; default discovery regression | actual mutation runner uses the tested helpers; two historical catalog mutations added |
| 3f41479, ee42a44, 9f2b825, c009954 | registry-eligibility, operator-selection, operator-launch-preconditions: immutable native evidence, durable receipts, most recent eligible local reports, exact revision, launch opt-in and preconditions | real temporary filesystem and actual PowerShell helpers with mocked process startup |
| 99f7340, d9d030f, c3e5fc1 | lab-one-shot, prepared-cabinet-sequence: generated dimensions, permission consumption, expiry, rollback/commit ambiguity, separate save and no retry, generated command sequences | real bridge code in synthetic model/filesystem and loopback adapter; not actual BAZIS |
| 9d88f3a, b7855a3 | numbering-options: generated installed settings, strict overrides and native error handling | actual numbering wrapper with synthetic arranger |
| 4aaf1b3, 59aa8d9 | native-xml-through-blind-hierarchy extended with generated local coordinate, direction, material and finish corruption | real PowerShell XML reader |
| b3e28a2, 20b4cca | diagnostic-bundle: generated config, syntax and exact entrypoint | diagnostic preparation only |

## Explicit remaining native/evidence boundaries

- Actual direct application startup (77e70ca / c009954) is not accepted. Generated local startup admission, host selection and session sequences now check the surrounding logic; no actual vendor process is launched in CI. Do not retry the already failed native direct startup without new evidence.
- Full native hinged/MOVENTO subtree mounting, customized drawer, native history, ownership, clipping, elasticity, and native number/specification generation are not recreated by the pure contracts or stateful doubles. Keep historical native reports and require grouped acceptance when changing those operations.
- Mixed TIP-ON BLUMOTION shaft tessellation: full native probe at 20b4cca; calibrated policy implementation has synthetic generated cases, and the grouped native acceptance passed at 74d2b60 / CI #136 for two layouts with originalAccuracyRestored=true and originalAccuracyGeometryVerified=false. No repeat diagnostic or universal mesh equivalence claim.
- This inventory maps identified repair families, not every undocumented bug or every possible input. The original audit inspected history titles/current tests and selected diffs; unclassified historical changes may remain. Do not report 100% bug coverage.

Seed replay: `BAZIS_PROPERTY_SEED=12648430` (PowerShell: `$env:BAZIS_PROPERTY_SEED='12648430'`); run `npm test`. Each named property uses independent deterministic cases; failing case index and seed are reported. No automatic shrinking. Keep the minimized fixed regressions and mutation gate. New offline defect fixes must include a generated invariant; native-only defects must retain a precise native reproducer and explicit evidence boundary.

- 087a448 / CI #138: indexed shelf IDs could be undefined under strict TypeScript compilation. Explicit checked support identities; `shared-carcass` property now checks every generated lower/upper panel ID and matching physical Y faces, including zero-shelf sections. Keep noUncheckedIndexedAccess enabled. Candidate CI pending.

- 8782eef / CI #147: duplicate local `b` binding prevented module loading; rename fitting bounds, retain direct module-import regression in reference-joints.test.mjs. Preflight found synthetic shared-coordinate aliasing between plan and inspection; serialized fixture matches actual separate JSON records. Existing joint-transfer and joint-set-conflict generated checks and both mutation gates retained. Full candidate CI pending.

- 7d913df / CI #151: ordinary suite 209/209 on both runtimes, mutation baseline failed due to a transitive dist import absent from the source-only sandbox. Split pure transfer/property tests from integration and retain the article mutation unchanged except target path. Fixed environment regression executes the actual named pure suite in a source-only subprocess (including its 96 generated cases); shared sandbox directory contract prevents drift. No mutation waived. Candidate CI pending.

- 5915241 native dowel probe: donor-stage rejection of zero triangles despite existing native drilling definitions. Regression tests source representation helper and 96 generated cases (empty vs solid, count and mesh changes); targeted mutation requires exact donor representation. Fresh native calibration pending CI.


## Integrated worker numbering boundary — native failure and correction (2026-12-15)

CI #159 on 0c9397f passed 223/223 tests and 32/32 mutations on Windows Node 22.14.0 and 26. First new joined native job (1040×850×420, 8 panels, 24 dowels, 48 bores) reached post-numbering readback, then failed "Mounted panel geometry or finish differs." No output was published; recovery reopened-base-verified, resident host stopped, second job not started. The failure occurred after successful pre-numbering mount/readback and after the post-numbering bore comparison, but the original failure report omitted the first differing panel field. Do not claim the exact changed field from that report.

Official BAZIS Script API documents ArtPos and Designation as distinct properties and the native arranger assigns both positions and designations. Vendor update 2023-10-30 explicitly documents clearing user designations when hierarchical numbering is disabled (https://bazissoft.ru/updates/sys/2023/2023-10-30?amp=true). Designation change is a plausible explanation, not a confirmed observation in the failed job. The prior gate excluded only ArtPos even during allObjects. New gate permits only ArtPos and Designation to change at the explicit native arrange(allObjects) boundary; shape, local/global geometry, finish, face/texture metadata, identities and all bores remain checked. Store full before/after panel evidence and independently verify the transition on the operator side. Freeze the post-numbering snapshot and require it unchanged during arrange(check), commit, save, candidate and final reopen. Outside the numbering operation designation changes remain failures. Record first differing field, panel identity, expected/actual value and stage in private failure report and compact field/component diagnostic. No production settings modified, no native geometry tolerance loosened. Test clearing/assigning designations, forbidden texture/face changes, mount/check/reopen designation corruption, generated dimensions, artifact transition corruption, and targeted mutation of the finish gate. Full correction CI and fresh native acceptance pending; do not reuse failed host or job. Existing successful private calibration is unchanged.


## Explicit section route guard (2026-12-15)

CI #162 at 9f75e83 passed 226/226 tests and 33/33 mutations, both Windows versions. Subsequent operator attempt requested SectionDraftDefinition but returned schemaVersion 1 mixed component plan, 29 panels/358 bores, instead of schemaVersion 4. It failed at the already known uncalibrated mixed import triangle mismatch. No joined numbering evidence from that attempt; recovery reopened-base-verified, not-published, host stopped. An explicitly bound empty string previously bypassed the truthiness check in MoventoBatch.ps1 and selected the default composition. The exact variable value in the operator shell was not captured; this is a demonstrated route defect, not proof of the particular shell state. Reject null/empty/whitespace definition parameters before preparation; require an existing section file, schema and intended plan version; bind the exact raw definition SHA-256 to prepared session metadata and check the returned route and plan identities in Prepare and again in recursive Run before controller invocation. Default composition remains available when deliberately invoked without a definition. Real PowerShell regression with stub Node/build actions exercises missing parameters, wrong route/hash/version and correct geometry/joined intent. No native mount, numbering or mesh rule changed. Exact CI required before main; fresh host and fresh session only, recreate the definition explicitly rather than rely on an earlier shell variable. Do not repeat calibration or retry the failed mixed job.

- Rear contour direction: native 1040×850 rear returned reversed left-edge endpoints. Exact undirected rectangle edge bijection tested for all 16 reversal masks and reversed list order at four sizes, rejects missing/duplicate/displaced/non-line edges; full extension regression requires unchanged native snapshot through reload. Targeted edge-match mutation. Historical offline reinspection pending.

## Historical rear16 extension independently accepted — 2026-12-15

Operator transcript confirms `HistoricalPrivateSectionExtensionEvidenceVerified` under verifier d953d36 / [CI #186](https://github.com/01M/bazis-mcp/actions/runs/49468227514), 276/276 tests and 48/48 mutations on both Windows runtimes, zero skipped. Original native source revision d8659f6; no native repeat. Original candidate bytes, reconstructed grant and script, native receipt, rejection evidence, complete geometry and drilling readback checked by the historical verification route. 1040×850×420 common carcass plus 16 mm overlay rear: 9 panels, 80 calculated bores, 8 bands, 5966 mm band length, 0 veneers. Rear native size [1040,850,16], all nine article positions distinct (1–9). Private inspection packet produced successfully. This accepts the private rear extension and its inspection data for this one scope, not a published worker artifact, manufacturing blanks, native production documents or engineering approval. Original stopped host remains non-reusable; no old markers changed. Evidence is the operator transcript, not remote inspection of private B3D. Do not repeat this rear-only case or either accepted hinged common carcass. Next: prepare exactly two fresh private rear extensions on the already verified one-front and two-front v5 outputs; expected totals 10 panels/90 bores and 11 panels/100 bores, respectively. Execute both on one fresh d953d36 resident host, independently verify both packets, stop on uncertainty. Use the exact CI-green code revision even if a subsequent documentation-only main commit exists. MOVENTO width/stock mismatch remains separate.

- Audit 218c61c: seeded resident deadline and blind residual properties, exact start/revocation/claim and post-load tests, position group and scoped front evidence regressions. Native delayed-dispatch observation remains code-derived. See status for scope.

- Second audit: full v5 queue/HTTP/MCP stdio regression, strict front pair negatives, active host acknowledgement/abort and deferred job revocation, hinged-seed ray residual, actual section artifact grouping, and grouped native XML adapter fixture. Actual BAZIS and native XML still pending.

- Third audit: near-unit legacy hinged ray normalization, first-host ACK observation and post-restore revocation mutations; XML product scope/multiplicity, unsupported nonempty edge lists and both mixed grouped/single row orders. Actual native XML export and grouped row semantics remain pending.

- Native XML grouping discrepancy: pure allocation regressions and 64 seeded renumber/order cases; model profile, XML bore and uniqueness mutations; synthetic PowerShell adapter replay. Real saved XML replay pending; no full production approval.

## Measured design and overlay limits

Seeded row partitions check pairwise non-overlap, area closure and a displaced bay. Overlay translation and setback cases distinguish exact contact from penetration, including a targeted boundary mutation. Neither establishes native mechanism travel.

CI #197 exposed different path and descriptor device IDs on Windows Node 22.14. Reproduce with the P1 XML intake suite. Seeded device offsets preserve valid evidence across namespaces and reject a changed device on the second handle. Path identity, single links, size, timestamps and byte pins remain required.

## Fractional shelf placement

Two equal half-millimetre clear heights can become unequal when an integer allocator distributes the remainder. The measured preview regression checks the actual shelf face, rejects unclosed inputs and uses 100 seeded unequal pairs with an intermediate opening. Signed residuals are checked over 120 seeded chains. Native fractional placement remains unverified.

## Measured transfer

The synthetic split-level regression combines a fractional run offset with an odd shelf remainder. A source-only seeded property changes one extent at a time and requires both extrema, with reversed Z. The upper-bound mutation must fail that named property. Missing and duplicate panel identities fail closed.

Measured placement regression checks 80 seeded fractional shelf heights with nonzero offsets in all axes. It checks global extrema, local origin, panel face and front plane while keeping the legacy nominal deltas. Native verification remains separate.

## API 9 offline verifiers (mesh, catalog fittings, veneer/mitre)

Pure zero-dependency verifiers are isolated from the external `saxes` XML parser so their tests and six new targeted mutations execute in the source-only sandbox (`bridge/scripts/tests/fixtures`, no `node_modules`).

- `mesh-collisions-invariance` (48 seeded translations and axis permutations): verifies triangle-vs-panel clipping before single-bore convex cylinder checks; mutations `mesh-waive-interior-clip` and `mesh-waive-single-bore`.
- `catalog-fitting-datum` (48 seeded cardinal orientations, offsets and collar thicknesses): measures shank, projection and collar from the native hole datum rather than `GabMin/GabMax`, rejects zero-gap collar interference and foreign panel mesh intrusion; mutations `fitting-waive-collar-clearance` and `fitting-waive-foreign-mesh`.
- `mitre-bevel-mesh` (48 seeded panel sizes, four bevel orientations and veneer offsets): catches residual uncut back-veneer corners even when projected bevel area matches, checks micrometre substrate thickness flags and requires distinct `frontFace` and `ArtPos` on opposite-bevel mirrored pairs; mutations `mitre-waive-uncut-corner` and `mirror-waive-artpos-split`.
- XML specification audit adds UTF-8 BOM and empty-width regressions without relaxing invalid-width failures. Native BAZIS API 9 cutting, numbering and export behavior remain separately verified.

## GOST standards and shop ProductionProfile checks

Pure zero-dependency module `scripts/gost-rules.mjs` separates national standard tables (`ГОСТ 16371-2014`, `ГОСТ 13025.1-85`, `ГОСТ 2.302-68`) from explicit caller-supplied workshop rules.

- `gost-16371-boundaries` (48 seeded cases): verifies exact Table 1 dimension tolerance tiers up to 8000 mm, clause 5.2.2 door/drawer opening gaps and 5 mm/m shelf deflection bounds; mutations `gost-waive-dim-tier`, `gost-waive-door-gap` and `gost-waive-glass-thickness`.
- `gost-13025-compartments` (48 seeded cases): verifies functional minimum clear depths and heights for hanging-rail and dish storage compartments; mutation `gost-waive-wardrobe-depth`.
- Fixed regressions cover warpage tiers, ESKD drawing scales (`gost-waive-eskd-scale`) and explicit shop `ProductionProfile` checks including unconfigured profile reporting (`shop-waive-sheet-limit`). Offline checks never certify physical lab testing or production approval.
- `measured-compliance-projection` (48 seeded cases in `tests/measured-compliance.test.mjs`): verifies measured plan overall dimensions, derived panel counts and shelf span limits via `scripts/measured-compliance.mjs`; mutations `measured-compliance-drop-overall` and `measured-compliance-drop-shelves`. Real CLI (`Inspect-Measured.mjs`) and MCP stdio (`bazis_check_production_rules`) integration are covered in `tests/production-rules-mcp.test.mjs` and `tests/integration.test.mjs`.

## Universal measured-carcass native draft generator

Pure zero-dependency modules (`scripts/measured-draft-plan.mjs`, `scripts/measured-draft-bundle.mjs`, `bridge/measured-draft-runtime.js`) compile multi-assembly measured layouts into syntax-checked, self-contained BAZIS Script API 9 draft scripts and verify readback snapshots in the source-only mutation sandbox:

- `measured-draft-recipe` (48 seeded cases in `tests/measured-draft-plan.test.mjs`): verifies multi-assembly micrometre bounds, fractional shelf openings, symmetric removable shelf side-gap deduction, two-sided veneer core offset, inter-assembly collision rejection (`measured-draft-waive-overlap`) and independent readback failure on shifted bounds, lost designations, missing finishes or unexpected drilling (`measured-draft-waive-drilling`).
- `measured-draft-native` (24 seeded cases in `tests/measured-draft-runtime.test.mjs`): runs the actual LF/CRLF-bundled `bridge/measured-draft-runtime.js` inside a stateful synthetic API 9 test double covering fixture removal, `AddButt`, `AddPlastic`, `ArrangeObjects` `UID -> Designation` restoration (`measured-draft-skip-designation-restore`), independent candidate reload (`measured-draft-skip-candidate-reload`), exclusive publication, published reload, anchor restoration and fail-closed fault cleanup. End-to-end `planMeasured` + CLI fixture-pin enforcement is verified separately in `tests/measured-draft-cli.test.mjs`. Live native BAZIS execution of `Prepare-MeasuredDraft.mjs` output remains separately verified by the operator.
## Measured draft numbering — 2026-12-21

Native reproducer at 27e0c7d: generate a double-veneered single carcass with three removable shelves, arrange allObjects, restore Designation, run check and read panels. Empty designations at post-numbering. Exact clearing point unknown. The measured-draft-native seed varies clearing on allObjects and check across generated assemblies and asserts restoration counts through both reloads. A minimal single-block regression forces clearing on every check. Negative cases cover changed ArtPos, foreign designation and duplicate UID. Native correction verified for one assembly at c1e5df2. See [observations](archive/native-results.md#measured-draft-2026-12-21).

## Mixed shelves and backs

measured-mixed-thickness checks fractional openings, independently projected rear and shelf extents, core limits and finishes. Pure regressions cover overlay depth closure, shelf thickness in the reverse chain, rear finish exclusion and independent shelf depth and thickness verification. Native evidence pending.

## Measured catalog invariants

measured-fitting-placement varies world translations and tests both possible vertex frames plus ambiguous and inconsistent observations. measured-fitting-readback perturbs each bore field and association. measured-fitting-reload varies the site, numbering behavior and reload failure on the stateful double. Fixed regressions cover catalog pin substitution, wrong datum, unsupported mesh policy, missing contact, double-counted profile, foreign panel penetration and native reload drift in the bundled test double. Live API 9 validation remains outstanding.

## Sparse API 9 drilling results

The measured runtime regression reproduces a null FindBodyInfo on the undrilled shelf of a face-mounted support. Restoring the previous conditional fails this case (measured-require-empty-body). A null drilled side fails independent bore matching and a present malformed shelf record fails body validation. The measured-fitting-reload seed varies null shelf and undefined empty results across mount types and reloads. Native reproducer pending: compare the support side bore against the plan with no shelf or rear drilling after each reload.

## Round supports and mesh precision

bounded-mesh-noise varies the tolerance and checks both sides of radial, axial and face boundaries. measured-round-contact varies polygon resolution and phase at a fixed axis, then rejects displaced, resized and misplaced supports. Regressions retain exact defaults, float32 source gating, the tolerance ceiling, incomplete rims and numeric native datum matching. Live BAZIS 2026.12.3 acceptance passed for C3 at f2842a8 with four `faceFace` supports.

## Hinged overlay doors and composite `TFurnAsm` catalog fittings

- `measured-doors-layout` (48 seeded cases in `tests/measured-draft-plan.test.mjs`): varies `overlay-single-left`, `overlay-single-right` and `overlay-double` modes, cabinet dimensions, door thicknesses, standoff/perimeter/center gaps; asserts exact door bounds, 4-edge door banding, GOST 16371-2014 clause 5.2.2 opening gap limits (`<= 2.0 mm`) and readback failure on single-edge drift. Targeted mutations: `door-ignore-front-offset`, `door-skip-four-bands`, `door-drop-gost-gaps`, `door-waive-thickness-check`, `door-skip-band-edge-classify`.
- `measured-composite-fitting-reload` (12 seeded cases in `tests/measured-draft-runtime.test.mjs`): runs the bundled `bridge/measured-draft-runtime.js` on a stateful synthetic API 9 double with 4-edge veneered overlay doors, two composite `TFurnAsm` BLUM-style hinges (14 members, word-boundary `71B3550`/`173L6100`, 5 carriers each) and optional mixed rigid `faceFace` shelf supports across `ArrangeObjects`, candidate reload, published reload and anchor recovery; injects carrier loss, member loss and identity loss. Targeted mutations: `composite-waive-article-boundary`, `composite-waive-foreign-collision`, `hinge-waive-pair-validation`, `composite-skip-carrier-registration`. Live BAZIS API 9 acceptance passed for D1 at `ce8a8eb` (double doors + 4 BLUM `.fr3d` hinges + 4 D5 supports).

## Stage 2 — 45-degree mitre bevels and opening kinematics

- `opening-kinematics-invariance` (48 seeded cases in `tests/opening-kinematics.test.mjs`): verifies world X/Y/Z translation invariance, exact left/right mirror symmetry and closed-state non-overlap across simultaneous door-vs-drawer and door-vs-door sweeps; targeted mutations `kinematics-ignore-door-drawer`, `kinematics-ignore-door-door`, `kinematics-ignore-y-overlap`.
- `measured-mitre-bevel-recipe` (32 seeded cases in `tests/measured-draft-plan.test.mjs`) plus stateful native runtime regression in `tests/measured-draft-runtime.test.mjs`: verifies `AddCut` after `AddPlastic` over full `[-coreOffsetZMm, finished - coreOffsetZMm]` Z envelope with `1 mm` CNC cutter overrun along the exact 45° plane, `verifyMitreBevelMesh` uncut back-veneer corner detection, `verifyMirroredBevelSeparation` distinct `FrontFace`/`ArtPos` checks and both native reloads; targeted mutations `mitre-waive-mesh-readback`, `mitre-waive-mirror-readback`, `mitre-skip-front-face-split`, `mitre-skip-native-addcut`, `mitre-skip-cutter-overrun`, `mitre-skip-z-veneer-offset`. Live `E1` diagnostic at `1efb190` reproduced the `0.5 mm` coplanar veneer grazing artifact (`UNCUT_BEVEL_CORNER` `16.5` vs `17.0`); fresh `E1b` acceptance pending.

## Stage 3 — Parametric drawers, composite `MOVENTO` runners and blind-bore joinery

- `measured-movento-runner` (32 seeded cases in `tests/measured-fittings.test.mjs`) plus stateful runtime and transfer/plan regressions (`tests/measured-draft-runtime.test.mjs`, `tests/measured-design.test.mjs`, `tests/measured-transfer.test.mjs`): varies cabinet opening widths, `SKW = innerWidth - 42 mm` drawer boxes, composite `box`-mode `MOVENTO` `.fr3d` runners (`760H3500S` × 1 + `T51.7601` × 2, nested `ObjectIsLimits` elastic frames, explicit `mounted.Orient` / `mounted.Position` placement, 4+ panel bore association across sides, drawer back and bottom), and strict blind-bore residual checks (`drillMode === 2`); targeted mutations `drawer-ignore-overlay-offset`, `runner-waive-width-check`, `runner-waive-pattern-count`, `joinery-waive-blind-residual`, `movento-skip-box-position`, `movento-skip-rotate180y`, `movento-forbid-limit-frame`. Live BAZIS 2026.12.3 acceptance passed for `E2` at `1efb190` and `E1c` (unveneered `16 mm` 45° bevels) at `612fc25`; `AddPlastic + AddCut(45°)` remains a confirmed native BAZIS 2026.12.3 tessellator boundary (`E1`/`E1b`).

## Stage 4 — Measured-draft production XML verification

- `measured-xml-production-bijection` (32 seeded cases in `tests/measured-xml-verify.test.mjs`, zero external dependencies) plus real `saxes` BOM/CLI integration (`tests/measured-xml-cli.test.mjs`): verifies 1-to-1 panel bijection across grouped quantities, exact clipped cut dimensions, edge band lengths/thicknesses, local bore coordinates/directions/types (`Глухое`/`Сквозное`), composite/rigid hardware totals and double-counting rejection; targeted mutations `xml-verify-ignore-cut-size`, `xml-verify-ignore-band-length`, `xml-verify-ignore-bore-pos`, `xml-verify-ignore-bore-type`, `xml-verify-ignore-hardware-count`, `xml-verify-waive-duplicates`, `xml-verify-ignore-group-names`. Real BAZIS 2026.12.3 exports `D1.xml`, `E2.xml` and `F1.xml` verified cleanly offline (`ok: true`).

## Stage 6 — Native `TAnimBlock3D` opening animation, `+Z` face-forward orientation, geometry grouping & 8-hour TTL

- `measured-animated-reload` (12 seeded cases in `tests/measured-draft-runtime.test.mjs`) plus fixed runtime/plan/CLI/XML regressions: varies drawer slide lengths (`300..500 mm`), door max angles (`95..115°`), kinematics door limiters (`75..86°`) and `comparePanelNames` (`true`/`false`), runs the bundled `bridge/measured-draft-runtime.js` on the stateful API 9 double with lazy-created `Animation`, sign-preserving `SalonType` defaults and native BAZIS `+Z` face-forward orientation (`frontFacing: '+Z'`), asserts exact survival across `ArrangeObjects` and both native reloads, verifies `480`-minute TTL acceptance vs `481`-minute rejection, and injects reload faults (`anim-lost-reload`, `anim-wrong-angle`, `anim-wrong-slide`); targeted mutations `anim-skip-salon-type`, `anim-skip-door-angle`, `anim-skip-drawer-slide`, `numbering-ignore-group-mode`, `front-plus-z-band-edge`, `front-plus-z-drawer-slide`, `front-plus-z-runner-box`. Live `F2` (`3c0626a`, `-Z`) proved `TAnimBlock3D` reload persistence, `350 mm` drawer pull and grouped numbering while exposing BAZIS's native `+Z`-front `SalonType` convention; live `F2b` (`+Z` face-forward) pending.

## CI mutation selection

The seeded mutation filter regression varies regex punctuation and verifies that a unique passing TAP result is required before targeting a named regression. Missing, skipped, duplicate and unrelated records cannot stand in for that result.

## Stage 7 — reference diagnostics

The panel lab failure at `5624d7b` is reproduced by a synthetic setter rejecting an empty trajectory. The seeded `bend-path-before-flag` cases vary radius, arc direction and unassigned getter behaviour. Missing attachment and unrelated getter failures stop before build. The `bend-before-path` mutation restores the unsafe order. See [native reproducer](archive/native-results.md#panel-lab-bend-activation). Real setter semantics remain unverified.

Seeded curve tests vary radius, direction and dimensions. Fixed and generated negative cases cover clipped mesh inventory, shifted trajectories, wrong finished dimensions and reversed layers. Hardware tests rotate joint layouts and perturb relative bore positions. Batch regressions block changed scripts, ambiguous attempts, corrupt model bytes and bad readback. Offline results do not prove native write support.

Seeded tests vary rear perimeter inset and width, and perturb drilling position, direction, diameter and depth without changing counts. Fixed cases cover missing layer evidence, disconnected definition origins, bend radius, magnetic opening clearance and asymmetric drawer tolerances. Real bend trajectory capture remains unverified. A diagnostic does not establish a native defect.

## Stage 7.1 — general curved panels, workshop material catalog binding & hardware compatibility gate

- `general-curved-panels` (24 seeded cases in `tests/panel-lab.test.mjs`) plus stateful native runtime regression in `tests/measured-draft-runtime.test.mjs`: promotes live-verified `--panel-lab` curve builders into general `panelCurves` recipes (`!panelLab`), supporting both CW (`ccw: false`) and CCW (`ccw: true`) bends (including sweeps `> π/2`), arbitrary right-handed panel bases/assembly offsets, and arbitrary uniform quarter-circle round-fillet prism grids (`steps >= 4`) with `isRoundCommitTransition` commit verification; targeted mutations `curve-cw-sign-hardcoded`, `round-commit-allow-coarser-to-finer`, `xml-allow-curved-panel`, `runtime-skip-general-round-commit`, `runtime-skip-general-curve-inspect`. Live native acceptance on real multi-panel furniture with non-lab `panelCurves` remains separate from the accepted synthetic `--panel-lab` run (`1308d6d`).
- `workshop-catalog-binding` (32 seeded cases in `tests/workshop-catalog.test.mjs`): validates pure zero-dependency `scripts/workshop-catalog.mjs` (`parseFdbMaterialStrings`, `parseMaterialXmlExport`, `validateRecipeMaterialsAgainstCatalog`), checking exact panel core, face layer and edge band names, articles, kinds, thicknesses and rejecting zero-thickness/enamel edge markers (`ENAMEL_EDGE_MARKER_UNVERIFIED`); targeted mutations `catalog-waive-unresolved`, `catalog-waive-thickness`, `catalog-waive-enamel-marker`, `catalog-waive-article-mismatch`.
- `hardware-compatibility-gate` (32 seeded cases in `tests/measured-fittings.test.mjs`) plus composite `FLIPPER`-style shelf-support and read-only catalog inspector regressions (`tests/catalog-inspect-runtime.test.mjs`): enforces composite 2-panel shelf supports, door `ejector` mounts, `>= 1.5 mm` front actuation standoff gap, magnetic-ejector vs sprung-hinge incompatibility and `MOVENTO 760H` `<= 16 mm` finished drawer side limit; targeted mutations `fitting-waive-magnetic-sprung`, `fitting-waive-ejector-gap`, `fitting-waive-movento-side-16`. Real native mounting of newly discovered local workshop `.f3d`/`.fr3d` catalog files requires live `Inspect-Catalog.js` verification before production runs.
- `edge-open-and-auto-drill` (32 seeded cases in `tests/measured-fittings.test.mjs`) plus stateful native runtime, XML, draft-plan and catalog-inspector regressions (`tests/measured-draft-runtime.test.mjs`, `tests/measured-xml-verify.test.mjs`, `tests/measured-draft-plan.test.mjs`, `tests/catalog-inspect-runtime.test.mjs`): verifies explicit opt-in `edgeOpen` single-edge keyhole pockets (`FLIPPER 2574 20`), `drillMode: 0` auto-definition to `calculatedDrillMode` (`1 | 2`) resolution across readback and XML, single-space article patterns (`2574 20` / `2574 36`), `faceEdge` (`datumMode = 4`) mounting, right-handed `+Z` `Inspect-Catalog.js` rig bounds (`side-right`, `bottom`, `shelf`, `top`), and `spec.drawers.runner === 'blum-movento-760h'` compile-time finished-side checks; targeted mutations `fitting-waive-edge-open-center`, `fitting-waive-edge-open-corner`, `fitting-waive-edge-open-opposite`, `fitting-waive-calc-drillmode`, `fitting-allow-calc-drillmode-nonzero`, `xml-ignore-calc-drillmode`, `plan-movento-runner-typo`, `inspect-wrong-shelf-basis`. Live `faceEdge` and `FLIPPER` native mounting remain separately verified in BAZIS 2026.12.3.
- `ejector-definition-standoff` (24 seeded cases in `tests/measured-fittings.test.mjs`) plus stateful runtime and 7-panel `MOVENTO` drawer-box regressions: verifies exact door-to-body actuation gap clipping (`definitionStandoffMm`: e.g. `TIP-ON 956A1002 + 955.1008` `76 mm` definition clipped across `2 mm` standoff to `74 mm` calculated/XML bore) and `7`-panel runner mating envelopes (`2` cabinet sides + `5` drawer box panels); targeted mutations `ejector-waive-def-standoff-match`, `ejector-skip-def-standoff-shift`, `ejector-allow-def-standoff-non-ejector`. Live full-hardware bath and desk acceptance remain separately verified in BAZIS 2026.12.3.
