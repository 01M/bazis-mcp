# Development handoff

**Stage 9 — review the existing cabinet.** Resolve the strike and hinge positions before changing the design.

Evidence recorded at `1381f02`. [One live empty-seed job](docs/archive/native-results.md#tall-two-door-cabinet) passed on `ba1e51a` in BAZIS 2026.12.3. The 1106 × 1205 × 220 mm cabinet took 48 s to build and reload twice. Independent readback confirmed 9 panels, 24 fittings and 72 native bores. The host restored the anchor and stopped cleanly. Both leaves opened and closed. The witnessed closed XML passed strict review with zero export warnings. See [CI and scope](docs/status.md#tall-magnetic-bindings).

```powershell
node scripts/SessionBrief.mjs
git rev-parse HEAD origin/main
gh run list --commit (git rev-parse HEAD) --event push
```

Use the existing model evidence, closed XML report and drawings. Do not replay the job. Keep private records outside Git.

1. Resolve 955.1008 contact at Z = 199 vs 198 mm and the 0.25 mm lower margin. Check the [173L6100 pilots](docs/measured-design.md#173l6100-plate-datum) at 34 mm from the side front against the 37 mm row at 3 mm air.
2. Decide whether to calibrate smooth 2574 50 in place of 2574 36 and add spare shelf rows. Verify shelf load, joints, attachment, final site measurements, blanks and drawings.
3. Record decisions and rework before changing the design. Block release while any check is unresolved. A timed build alone cannot establish end-to-end savings.

`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
