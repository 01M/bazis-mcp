# Development handoff

**Stage 9 — zero-seat calibration.** Identify `Verify CLIP flanges from the side front and signed 955.1008 contact` by its single parent `2dba9db`. Check [CI and outstanding gates](docs/status.md#workshop-canon-v1). [A stopped before numbering](docs/archive/native-results.md#zero-seat-diagnostic-a) on the parent. Preserve the original evidence. No retry of the failed session or reuse of its prepared jobs.

```powershell
node scripts/SessionBrief.mjs
git rev-parse HEAD origin/main
gh run list --commit (git rev-parse HEAD) --event push
node --test tests/workshop-mesh.test.mjs tests/craft-engineering.test.mjs
```

Keep inputs and reports outside Git. [Existing controls](docs/status.md#tall-magnetic-bindings) need no replay. Review the [two front planes](docs/measured-design.md#model-and-installed-door-planes) and [workshop limits](docs/workshop-standards.md).

1. A · Check the corrected verifier through both reloads. With 0 mm model seat and 3 mm working air, require both hands, the exact articles, pilots at 37 mm from the side front and bottom bore at 76 mm. Preserve member ranges, installed cup clearance, strike model side, signed extent, contact centre and margins.
2. B · Mirror toward −Z with an open insert. The installed faces must coincide and the model door must be recessed 3 mm. Keep the cross plate unless a straight variant is separately identified and calibrated.
3. C · Measure the smooth 2574 50 and D5 independently. Check collar, clearance, bearing, recess, edge finish and actual bores. Keep spare rows diagnostic.

Only with separate authorization use one fresh revision-bound [resident batch](docs/operator-guide.md#grouped-acceptance-for-bazis-2026123). Stop on the first failure or unknown outcome. Keep its ID and evidence, check host anchor restoration and do not retry. Require both reloads, independent readback and witnessed closed XML for successful jobs. Physical checks and site acceptance remain open.

`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
