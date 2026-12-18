# Drawer overlay clearance

`screenDrawerOverlay` in `scripts/drawer-overlay.mjs` proposes a right-hand overlay beside a fixed left front. See the synthetic input in `tests/drawer-overlay.test.mjs`. Supply complete fixed and moving inventories with unique IDs and axis-aligned bounds in one millimetre frame (+X right, +Y up, +Z inward). The caller must establish the frame, inventory and hardware travel independently.

The front shares the adjacent bottom datum. Equal reveals apply at the left joint, right limit and upper limit. Positive `faceStepMm` means the new face projects farther out. The body translates by `shiftMm` to meet the overlay back before the continuous pull and push sweep. Each moving box is checked against every fixed box. Exact rear-face contact at maximum push is reported separately from positive volume overlap.

This diagnostic assumes rigid translation and a closed neighbouring door. It cannot certify hardware travel, attachment, internal moving-part clearances, nonrectangular solids or production readiness. It makes no native changes.
