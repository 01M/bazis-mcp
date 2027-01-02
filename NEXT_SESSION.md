# Development handoff

**Workshop Canon v2.** Identify `Enforce Workshop Canon v2 finish, mounting and concealed joint rules` by sole parent `7399fe2f88403a90757cfe124c20d596d452ccc0`. Check [the exact candidate](docs/status.md#sharded-windows-validation) before any native work. If still pending, resume the existing candidate on Windows with working hard links and junctions. Keep both worktrees clean. Stop on any changed ref, failed baseline or missing job.

```powershell
git rev-parse HEAD origin/main
node scripts/MutationIntegrity.mjs --check-targets
node scripts/MutationIntegrity.mjs --filter 'canon-v2-|contacts-|layout-|measured-pair-|order-input-'
npm test
```

**Next native decision.** After integration, use one separately authorized calibration for both 16.5 mm faces. Check the 16 mm core, 0 or 0.5 mm local Z shift, one 0.5 mm plastic, hole datums and XML through numbering, save and both reloads. Preserve the job and stop on discrepancies. Keep [balance, stock and hardware trials](docs/measured-design.md#workshop-canon-v2) open. No unpinned mounting proposal may enter a native build.

**New order.** Use the [one-input workflow](docs/order-workflow.md#one-input-for-the-whole-order) on a previously unseen order. Measure elapsed time, operator actions, native launches and corrections through checked drawings. Compare to a manual baseline before reporting productivity gains.

**Closed on `5957770a`.** Leave the [measured donor cabinet](docs/archive/native-results.md#measured-donor-cabinet) and its private records untouched. Nine named panels, two outward-opening leaves, 32 installations, four linked pairs and 80/80 holes passed. Numbering recorded `donorNumberingChanges: 8` and both reloads recorded `donorReloadChanges: 16` across four phases. The anchor was restored and the host stopped cleanly. The open-door export failed at 62/80. Both doors closed with playback stopped yielded 80/80, zero warnings and zero errors.

The designer retains the [open engineering decisions](docs/status.md#active-native--shop-blockers), final site survey and physical trials. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
