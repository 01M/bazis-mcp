# Native reference joint evidence — first transfer slice

Accepted 1cfab6e shared carcasses have real native geometry but zero attachments. Accepted hinged/MOVENTO sources contain genuine fittings and calculated bores. Their fitted thicknesses, physical veneered thickness and mating geometry are not assumed equal to the new synthetic MDF16 carcass.

## Read-only discovery

After exact candidate CI, run from the clean detached cabinet checkout:
`node scripts/Inspect-ReferenceJoints.mjs`.

It reuses the existing hash-verified local component registry, selects one recent eligible hinged and MOVENTO donor, reads the saved plan/reopen evidence and reports counts of actual single rigid fittings drilling exactly two panels on a full edge-to-face contact. No writes, catalog calls, new grants, BAZIS launch, customer-file upload or new export. Unsupported candidates are counted by reason. Native fitting names and normalized hole patterns are evidence, not procurement identities. Summary groups identical observed patterns, prioritizes exact unveneered 16 mm compatibility and explicitly reports truncation. No assumption that any candidate will qualify.

## Transfer contract

`scripts/reference-joints.mjs` extracts the fitting pose, local hole definitions, actual source body associations and calculated holes. The first transfer supports only full edge-to-face contacts with a front-to-back seam, cardinal blind bores and a right-handed rigid basis; it preserves the measured distance along the seam, not an invented spacing rule. Source and target core thickness, physical thickness and veneer count must agree. Circular cross-section and full axial interval must fit the body. Reject unsupported topology, gaps, ambiguous identity, overlap of machining volumes, or a bore intersecting an unrelated panel. Both opposite sides and rotated partition ends use proper rotations, not mirrored hardware. The independent bore comparator consumes every actual bore exactly once, including fitting/body identities, global entry/direction, diameter/depth and mode.

This is an offline recipe and evidence stage, not a native mount or production approval. The source fitting must subsequently be selected by exact identity, imported from the pinned immutable native donor, cloned and compared after mounting, native drilling, numbering, commit and save/reopen. The new clean worker currently still builds geometry-only drafts. The next step is based on actual local eligibility: if a verified matching 16 mm donor exists, integrate that bounded clone path and group native acceptance; otherwise obtain a matching local catalog/scheme calibration or use the real matching panel material and thickness in a deliberately scoped design. Do not fake a fitting, resize bore dimensions or silently adapt stock. Multiple-part schemes, through holes, intended intersecting bores, other seam directions, spacing/load rules and actual shop material approvals remain outside this slice.

Official Script API reference: https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html (objects3d.CloneObject, modelIOOperations.LoadFileIntoCurrentModel, fastenerOperations.NewHoleDrilling / FindConnectedFasteners / MountFurniture, MountParams). Reference cloning and native drilling were previously observed in MOVENTO; fresh mounting on shared carcasses is not yet accepted.

An explicitly selected multi-joint set additionally checks combined bore volumes on a common partition, preventing individually valid opposite-side fittings from drilling into each other. Conservative overlap rejection may exclude legitimate schemes; those require independent calibrated evidence rather than a waiver.

## Observed local results (2026-12-15)

Operator read-only output at f720953, CI #148 (206 tests, 28 mutations): hinged 78 examined/8 eligible; MOVENTO 76/12. All 20 eligible instances named `Шкант 8х30`, paired blind bores diameter 8 mm, receiver depth 10 mm, edge depth 22 mm. 16 instances have 16 mm core and 16.5 mm physical thickness (one veneer); four have 17 mm physical thickness (two veneers). No exact bare-16 mm match. Single veneer offsets ±0.25 mm, seam-relative sites 72/296 mm; two-veneer sites 106/234 mm with zero offset. Floating point residuals are native numerical noise, not distinct machining dimensions. Rejected fittings are not necessarily defective; their geometry is outside this narrow compiler. No direct compatibility or new native mount established by discovery.

## Explicit private bare-16 mm calibration

Separate experimental policy `bare-mdf16-dowel8x30-v1`, only the observed name and blind 8 mm /10+22 pattern, 16 mm core and known 16.5/17 mm donor thicknesses with corresponding veneers, target bare 16 mm. Preserve the observed offset, bore dimensions and seam-relative distance; still check entire bore envelope, exact body associations and combined conflicts. Ordinary `transferReferenceJoint` remains strict. Grouped native diagnostic on the already accepted 1000×800×400 eight-panel artifact uses the hinged donor's actual 72/296 mm positions, 24 rigid clones, 48 expected bores, all twelve contact pairs. This is a fixed experiment, not a recommended spacing rule. `Prepare-DowelCalibration.mjs <verified-worker> <verified-job> --authorize-private-save` verifies existing independent artifact and registry, copies both B3D files privately, emits a bounded one-shot script. It verifies source native identities and mesh, imports into staging, clones actual fittings, checks panel geometry/finishes, exact bores, numbering, commit, save and private candidate reload. Always reload and verify the original private base; no worker publication or engineering approval. Exact CI first. If mismatch, report first stage and full private bore differences, stop, no blind retry. Actual 16 mm compatibility still pending native evidence.
## Observed donor representation and calibration correction (2026-12-15)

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
