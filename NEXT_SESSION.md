# Development handoff

**Stage 9.** Verify one unseen order with the [single-ID resident procedure](docs/operator-guide.md#one-real-order) on clean `origin/main`. The [tall magnetic candidate](docs/status.md#tall-magnetic-bindings) is the direct child of `5274b7453ed99e9ad2897184222108a8e690963e` titled `Bind tall CLIP doors and magnetic TIP-ON at explicit gaps and report spare FLIPPER rows`.

```powershell
node scripts/SessionBrief.mjs
git rev-parse HEAD origin/main
gh run list --commit (git rev-parse HEAD) --event push
```

Check both Windows logs and main reuse. Match the private material selections and fitting bytes. With separate live authorization, compare the [plate pilots](docs/measured-design.md#173l6100-plate-datum), cup offsets, magnetic strike and clipped bore to actual readback. Confirm load and shelf constraints independently. Spare support levels remain diagnostic.

Require both reloads, independent readback, restored anchor, clean shutdown and a witnessed closed export with `Review-MeasuredBatch.mjs --require-xml --strict-zero-width`. On uncertainty stop dispatch and keep the original ID. Record elapsed time, operator actions and rework. Keep all private data outside Git. Do not replay [accepted cases](docs/archive/native-results.md#grouped-empty-seed-resident-host-live-acceptance--xml-calibration-d1b0c3e--xml-e754d19--2026-12-26).

`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
