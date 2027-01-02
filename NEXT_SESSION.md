# Development handoff

**Veneer and hardware calibration.** Resolve `Bind veneered panels, smooth FLIPPER, thick CLIP doors and TANDEM runners` by sole parent `c49a7b4ae6bac766822cb9cf186f04b286960a2e`. Verify [the integrated revision and both CI runs](docs/status.md#sharded-windows-validation). Replay the [offline cases](docs/historical-property-coverage.md#veneer-and-hardware-calibration) on that checkout.

```powershell
git rev-parse HEAD origin/main
node scripts/Verify-CiRun.mjs --sha (git rev-parse HEAD) --catalog --check-main
node --test tests/veneer-bindings.test.mjs tests/veneer-input.test.mjs
```

**Next native decision.** The eleven read-only fragment inspections are complete. After separate authorization use [one empty-seed resident batch](docs/operator-guide.md#one-real-order) with the two private calibration inputs. Check the [finished face, member and drilling predictions](docs/measured-design.md#pinned-calibration-studies) through numbering, candidate and final reload, then verify both closed exports with receipts and strict zero-width checks. Stop at any discrepancy or unknown outcome, retain the ID and all evidence. Keep physical fit, load, veneer balance and the thick profile outside automated acceptance.

**New order.** Use the [one-input workflow](docs/order-workflow.md#one-input-for-the-whole-order) on a previously unseen order. Measure elapsed time, operator actions, native launches and corrections through checked drawings. Compare to a manual baseline before reporting productivity gains.

**Closed on `5957770a`.** Leave the [measured donor cabinet](docs/archive/native-results.md#measured-donor-cabinet) and its private records untouched. Nine named panels, two outward-opening leaves, 32 installations, four linked pairs and 80/80 holes passed. Numbering recorded `donorNumberingChanges: 8` and both reloads recorded `donorReloadChanges: 16` across four phases. The anchor was restored and the host stopped cleanly. The open-door export failed at 62/80. Both doors closed with playback stopped yielded 80/80, zero warnings and zero errors.

The designer retains the [open engineering decisions](docs/status.md#active-native--shop-blockers), final site survey and physical trials. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
