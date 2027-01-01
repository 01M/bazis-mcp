# Development handoff

**Package 3 — one-sided veneer and a new order.** Start with a 16.5 mm finished panel veneered on one face. Then take a previously unseen real order from source measurements through checked drawings. Record elapsed time, operator actions, native launches, corrections and time spent on rework from the start. Keep a comparable manual baseline before reporting any productivity gain.

**Resume.** Identify `Balance sixteen Windows jobs and automate verified integration` by sole parent `b1231e3e01dbe444e8e766cd7e39df668485f9bc`. On that checkout use the [sixteen-job verification procedure](docs/status.md#sharded-windows-validation). Confirm the exact validation and main runs, complete catalogue coverage on both runtimes and no leftover validation branch.

```powershell
git rev-parse HEAD origin/main
node scripts/Verify-CiRun.mjs --sha (git rev-parse HEAD) --wait --catalog --check-main
npm run build
node --test tests/measured-draft-plan.test.mjs tests/measured-draft-runtime.test.mjs tests/measured-material-xml.test.mjs
```

**First checks.** Trace the specified core and single finish through planning, panel datums, drilling, readback and XML. Exercise each face separately. Preserve the exact fractional thickness and reject a swapped, missing or duplicated finish. Confirm material and process evidence before resolving [veneer balance and stock questions](docs/measured-design.md). For new native behavior, prepare one separately authorized calibration covering `ArrangeObjects`, save and reload together. Stop on any unexplained difference or uncertain outcome and preserve the original job evidence. Keep real inputs and outputs outside Git.

**Closed on `5957770a`.** Leave the [measured donor cabinet](docs/archive/native-results.md#measured-donor-cabinet) and its private records untouched. Nine named panels, two outward-opening leaves, 32 installations, four linked pairs and 80/80 holes passed. Numbering recorded `donorNumberingChanges: 8` and both reloads recorded `donorReloadChanges: 16` across four phases. The anchor was restored and the host stopped cleanly. The open-door export failed at 62/80. Both doors closed with playback stopped yielded 80/80, zero warnings and zero errors.

The designer retains the [open engineering decisions](docs/status.md#active-native--shop-blockers), final site survey and physical trials. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
