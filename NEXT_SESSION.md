# Development handoff

**Stage 9 — one grouped calibration, pending separate authorization.** Start from the integrated `Канон цеха v1 — BAZIS-first` revision with parent `51d03ca`. Check [CI and outstanding gates](docs/status.md#workshop-canon-v1) before preparing native work.

```powershell
node scripts/SessionBrief.mjs
git rev-parse HEAD origin/main
gh run list --commit (git rev-parse HEAD) --event push
```

Keep inputs and reports outside Git. [Existing controls](docs/status.md#tall-magnetic-bindings) need no replay. Review the [two front planes](docs/measured-design.md#model-and-installed-door-planes) and [workshop limits](docs/workshop-standards.md).

1. A · Both hands, 0 mm model seat and 3 mm working air. Check exact articles, both plate pilots at 37 mm from the side front, bottom bore at 76 mm, hinge clearance and signed strike contact. Preserve the member meshes. Drilling alone cannot verify the assembly.
2. B · Mirror toward −Z with an open insert. The installed faces must coincide and the model door must be recessed 3 mm. Keep the cross plate unless a straight variant is separately identified and calibrated.
3. C · Measure the smooth 2574 50 and D5 independently. Check collar, clearance, bearing, recess, edge finish and actual bores. Keep spare rows diagnostic.

Use one revision-bound [resident batch](docs/operator-guide.md#grouped-acceptance-for-bazis-2026123). Stop on the first failure or unknown outcome. Keep its ID and evidence, check host anchor restoration and do not retry. Require both reloads, independent readback and witnessed closed XML for successful jobs. Physical checks and site acceptance remain open.

`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
