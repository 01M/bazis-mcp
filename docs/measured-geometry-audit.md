# Measured transfer geometry and XML stock

## Scope

This change builds on [Package 2D](status.md#package-2d) and adds independent comparisons between a stored plan and its compiled recipe. The [regression index](historical-property-coverage.md#measured-transfer-and-xml) lists the controls. All examples below use synthetic data.

In the shelf example, the same panel and fitting IDs describe two valid layouts. Changing the opening height by 32 mm moves the support bore from 323 to 355 mm. A second example translates a module by 50 mm without changing its specification. For each front orientation, both matching pairs must pass and both crossed pairs must fail before output creation and on readback.

## Package contract

Compare panel IDs within each assembly. Verify the project and module origins, local axes, panel bounds, core offsets, front planes, owners and finished dimensions on the micrometre grid. Apply corner transforms, depth reflection, removable shelf clearances and veneer offsets exactly once. Edge tape stays inside the finished envelope. The preview of a straight run may use a different depth reference from the installed layout. Every panel of that module must use the same reference.

Check manually specified fittings, bore positions and axes in the original frame. Recompute ordinary seam sites against the selected joint groups. When [CLI preparation](../scripts/Prepare-MeasuredDraft.mjs) receives an external joint plan it retains the effective groups. Donor groups must agree when both inputs specify them. A previously saved plan without the necessary geometry can fail the new checks.

In [measured XML](../scripts/measured-xml-verify.mjs), compare `ОсновнойМатериал/Толщина` and any explicit panel `Толщина` independently with the uncoated core. Compare `ОбщаяТолщина` with the finished thickness. For a 16 mm core with 1 mm of facing, the finished thickness is 17 mm. If the total is missing, the panel field must satisfy both checks. A valid total permits omission of the optional panel thickness. Supplied thicknesses must be positive, finite and within the closed ±1 μm comparison interval.

## Historical defect coverage

| Test suite | Invariant |
| --- | --- |
| [Transfer](../tests/measured-transfer-geometry.test.mjs) | Both front signs, moved panels and manual sites, local axes and seam offsets |
| [Packages](../tests/measured-package-geometry.test.mjs) | Eight matching preparations and reads, eight crossed preparations and eight stored plan replacements |
| [Planner](../tests/measured-plan-rotation.test.mjs) | Corner turns, fractional shelf gaps, banding, shared panels, runner hands and separate joint inputs |
| [XML parser](../tests/measured-xml-audit-regression.test.mjs) | Missing, malformed, zero and contradictory core values, veneers and both tolerance boundaries |
| [Grouped stock](../tests/measured-material-xml.test.mjs) | Consistent material and total thickness cannot mask an invalid panel field |

The [26 transfer controls](../scripts/carcass-contact-mutations.mjs) and [six stock controls](../scripts/measured-material-xml-mutations.mjs) extend the 2,658 existing mutations. The expected combined totals are 1,387 tests and 2,690 distinct mutation IDs. See [automated gates](testing.md#automated-gates) for the full suite. Replay generated failures with the reported seed and case number.
