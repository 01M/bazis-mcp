# First semantic shared-carcass component increment

The existing `bazis_plan_cabinet` offline tool now accepts **either** the legacy single-opening `shelfCount` or `sections` (2–4 ordered, named clear openings). Do not combine both. Explicit opening widths plus shared partition thicknesses and the two outer sides must exactly equal carcass width. X right, Y up, Z front-to-back, millimetres. This is a geometry draft, not a finished production plan.

Each section has a unique ID, its own shelf count and optional shelf front inset. One physical vertical partition sits between adjacent sections, between the same continuous top and bottom. Stable panel IDs and resolved opening bounds expose shared left/right faces, floor/ceiling identities and common supporting depth; this depth does not certify fitting/motion clearance. Internal shelf and partition contact faces are explicit with `attachment:'unresolved'`. No fake mounting or boring is generated for these contacts. Legacy external overlays are rejected for sectioned plans until front/back compatibility is specified.

Example locally authored JSON:

```json
{
  "widthMm": 1000,
  "heightMm": 800,
  "depthMm": 400,
  "panelThicknessMm": 16,
  "frontEdgeBandThicknessMm": 1,
  "carcassJoinery": "dowel8x30",
  "sections": [
    {"id":"left","openingWidthMm":400,"shelfCount":2,"shelfFrontInsetMm":20},
    {"id":"right","openingWidthMm":552,"shelfCount":1}
  ]
}
```

This example has 8 new panels (4 outer, 1 partition, 3 shelves), 8 unresolved internal contacts and 5 clear openings. The optional existing D8×30 pattern remains a **synthetic laboratory drilling carrier** for the eight outer corner pairs only, never actual catalog dowels or new internal joinery. The established native cabinet lab can prepare/build this shape using the existing `Prepare-CabinetProbe.mjs ... --authorize --accept-cabinet --authorize-save --spec ...` or prepared MCP cabinet route. Local bounds: synthetic MDF16, front band 1 mm, D8 pattern, maximum eight internal panels total; original synthetic fixture remains in the output, no production numbering approval. The existing independent native admission oracle checks all new box positions, axes, identities and bands from the declared section widths/counts, before mutation; the existing native panel/contour/finish/drilling/readback verifier is reused, not replaced. Full native acceptance of the new route is pending. No new family-specific product worker, catalog mounting or fixture-free release is claimed.

Next: connect the semantic section plan to the modern fixture-free worker/publication lifecycle, then actual local native catalog/scheme evidence for internal joints and variable shelf/partition mounting. Group new native acceptance; do not repeat already accepted mixed layouts or invent native API behavior. The present geometry implementation is a real extension of the bounded native draft path, not a general FurnitureProject or complete construction.

## Clean geometry-only worker (natively accepted)

Version-three locally prepared project plans use the existing project-ID MCP queue and resident host. `-Family project -Worker -SectionDraftDefinition <local JSON>` authorizes exactly two different open shared-carcass drafts. Definition is `{"schemaVersion":1,"specs":[<spec>,<different spec>]}`; each spec has 2–4 sections, synthetic MDF16, 1 mm front band, no `carcassJoinery`, at most eight internal panels total. The pinned old synthetic file is copied privately, verified and its two exact fixture roots removed. Shared panel/edge construction, native numbering, commit, candidate reload, exclusive publication, final reload, independent artifact checking and anchor restoration are reused. The output must contain only one carcass block and its planned panels, with zero native calculated holes and `attachmentVerified:false`. No synthetic drilling carrier is installed. Successful acceptance status is `McpSectionDraftGeometryVerified`, not construction/production approval. Native behavior (including empty-fastener hole calculation and stable readback after numbering) accepted in both layouts at 1cfab6e / CI #143. Actual joints still require local catalog/scheme evidence. Exact CI passed and grouped native acceptance is complete for this narrow scope.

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
