# Development handoff

## Next step — one grouped acceptance in BAZIS 2026.12.3

Use the clean, CI-verified `origin/main` with dependencies installed. In PowerShell 7 set the two private environment variables as described in [private inputs](docs/operator-guide.md#private-inputs). Only when the operator authorizes preparation, run this single command from the repository root.

```powershell
npm run build && node scripts/Prepare-ResidentAcceptance.mjs --authorize --anchor "$env:BAZIS_ANCHOR" --inputs "$env:BAZIS_ACCEPTANCE"
```

Expect `ResidentAcceptancePrepared`, the current revision, one new host and 5–8 distinct measured IDs. Check the private report, omissions and expiry before the live session. The preparer cannot start BAZIS. With separate live authorization, open the generated anchor, run the generated host once, wait for readiness and execute the printed `commands.run` once. Follow [run and review](docs/operator-guide.md#prepare-once-then-run-and-review) through verified restoration, shutdown, closed XML exports and the printed strict `commands.review`. Require independent readback and all XML checks. Keep the same job ID on uncertainty. Preserve attempts and revocations, and stop on missing evidence, a changed revision or any discrepancy.

## Scope and evidence

The [validated implementation](https://github.com/01M/bazis-mcp/actions/runs/51990680608) is `e6f4d6e7f1d053f3f7ebac460952dd1e99d683e6`. Both Windows jobs passed 859 tests with zero skips and killed all 771 mutants. Use the current clean documentation tip for fresh host and package IDs. The preparer binds the actual checkout revision.

- Check both 400 × 350 mm openings through the 38 mm worktop and 16 mm roof, including reveal faces and absence of spanning triangles. Verify the niche fillers, both 90° hands, seam support, rotated MOVENTO pilots, hinge carriers, signed drawer travel and the whole and section lifts on their horizontal axes.
- Check resized mounts, mixed section doors, frame samples, outlines, grain, edge indices and bores after numbering and both reloads. Match the single-edge controls to the numbered XML slots. Retain missing calibrations as open. Keep [the accepted F2b evidence](docs/archive/native-results.md#stage-6-f2b) and its two strict zero-width findings without repeating that run.
- After separate approval and outside the worker session, use [one saved copy](docs/operator-guide.md#one-saved-copy) for manual changes. Preserve the original package. Conflicts, missing keys or ambiguous carriers require human review.
- See [exact offline evidence](docs/status.md#verified-offline-revisions) and [native and workshop blockers](docs/status.md#active-native--shop-blockers). Older packages require their original checkout. The previous wall-tier implementation at `8d4490635e2cbacce808bc3139df4b8eddb9b58c` remains an offline result. No new native or shop acceptance has been recorded. All four approvals stay false. Real lift fittings, supports, force selection, installation and unseen-order timing remain open.

Use [session recovery](docs/operator-guide.md#5-resume--failure-diagnosis) for an existing attempt. Draft recovery alone cannot establish host recovery. See [measured design](docs/measured-design.md), [order review](docs/order-review.md) and the [documentation index](docs/README.md).
