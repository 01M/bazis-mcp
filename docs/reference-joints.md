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
