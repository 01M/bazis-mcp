# Development handoff

**Closed calibration XML.** Resolve `Verify explicit veneer orientation and native TANDEM lock materials in closed XML` by sole parent `a7ad78746f1fbcc5bbef48d7f4abe3f798db59d5`. Verify [the integrated revision and both CI runs](docs/status.md#sharded-windows-validation). Replay the [offline regressions](docs/historical-property-coverage.md#closed-calibration-xml) on that checkout.

```powershell
git rev-parse HEAD origin/main
node scripts/Verify-CiRun.mjs --sha (git rev-parse HEAD) --catalog --check-main
node --test tests/calibration-xml.test.mjs tests/veneer-bindings.test.mjs tests/veneer-input.test.mjs
```

**Preserve both studies.** [The resident batch](docs/archive/native-results.md#veneer-and-tandem-calibration) passed on `a7ad7874` in 53.53 s. Standalone strict replay on the verifier revision matched 19/19 panels, 48/48 bores and 8/8 bands without relaunching BAZIS. Keep the original receipts and exports unchanged. This replay cannot certify a new package. No repeat launch is due.

**Next order.** Use the [one-input workflow](docs/order-workflow.md#one-input-for-the-whole-order) on a previously unseen order. Check fit, load, veneer balance and the 33 mm profile separately. Stop on any unexplained difference or unknown outcome and retain the original job evidence. Measure elapsed time, operator actions, native launches and corrections through checked drawings. Compare to a manual baseline before reporting productivity gains.

**Closed on `5957770a`.** Leave the [measured donor cabinet](docs/archive/native-results.md#measured-donor-cabinet) and its private records untouched. Nine named panels, two outward-opening leaves, 32 installations, four linked pairs and 80/80 holes passed. Numbering recorded `donorNumberingChanges: 8` and both reloads recorded `donorReloadChanges: 16` across four phases. The anchor was restored and the host stopped cleanly. The open-door export failed at 62/80. Both doors closed with playback stopped yielded 80/80, zero warnings and zero errors.

The designer retains the [open engineering decisions](docs/status.md#active-native--shop-blockers), final site survey and physical trials. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
