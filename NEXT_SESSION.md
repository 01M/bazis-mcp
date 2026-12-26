# Development handoff

## Next step — review closed XML evidence

The [offline XML fix](https://github.com/01M/bazis-mcp/commit/e754d19e553e2812f62e58ba371560c60364c423) passed [Windows validation](docs/status.md#verified-offline-revisions). It checks coded wrappers against matched descendants and numbered edges against the stock frame. Keep operator results separate. All four approvals remain false.

For an existing package, preserve its ID, files and markers. Check its revision before using the original `commands.review` with `--require-xml --strict-zero-width`. Empty-seed packages require the matching clean checkout. Stop on revision drift. The [standalone XML comparator](docs/measured-design.md#scope-of-the-measured-xml-and-catalog-checks) can diagnose XML separately but cannot establish a successful batch review. Require `allReopened: true`, every XML check and zero unexpected hardware rows before recording a batch result. Do not repeat native dispatch for an offline parser change.

## Reference for a separately authorized new batch in BAZIS 2026.12.3

Use a clean CI-verified checkout with dependencies installed. On a clean PC save one empty `.b3d` in BAZIS 2026.12.3 using **Файл → Создать → Модель → Сохранить** and close it. Keep it outside Git and the disposable lab. Set `BAZIS_EMPTY_SEED` to the file and `BAZIS_ACCEPTANCE` to the [private JSON inputs](docs/operator-guide.md#private-inputs). When preparation is authorized, run this one command in PowerShell 7.

```powershell
npm run build && node scripts/Prepare-ResidentAcceptance.mjs --authorize --empty-seed "$env:BAZIS_EMPTY_SEED" --inputs "$env:BAZIS_ACCEPTANCE"
```

Expect `ResidentAcceptancePrepared`, `startMode: "empty-seed"`, the current revision, one new host and 5–8 distinct measured IDs. Check the private report, omissions and expiry before the live session. The preparer cannot start BAZIS. The header and digest cannot establish emptiness. Require zero root objects in the opened copies at entry and after restoration. With separate live authorization, open the generated anchor, run the generated host once, wait for readiness and execute the printed `commands.run` once. Follow [run and review](docs/operator-guide.md#prepare-once-then-run-and-review) through verified restoration, shutdown, closed XML exports and the printed strict `commands.review`. Require independent readback and all XML checks. Keep the same job ID on uncertainty. Preserve attempts and revocations, and stop on missing evidence, a changed revision or any discrepancy.

## Scope and evidence

The [empty-seed baseline](https://github.com/01M/bazis-mcp/actions/runs/51996519464) is `381a251ce25e60b5154828cc52f9ac0ca1f496cc`. For any new authorized batch, use fresh IDs on the actual clean checkout. Neither the historical one-panel fixture nor a numbered host run is needed. Never delete earlier attempts to obtain a clean start. Preserve the same empty seed, both native reloads, both restorations and witnessed closed XML. All four approvals stay false.

- Check both 400 × 350 mm openings through the 38 mm worktop and 16 mm roof, including reveal faces and absence of spanning triangles. Verify the niche fillers, both 90° hands, seam support, rotated MOVENTO pilots, hinge carriers, signed drawer travel and the whole and section lifts on their horizontal axes.
- Check resized mounts, mixed section doors, frame samples, outlines, grain, edge indices and bores after numbering and both reloads. Match the single-edge controls to the numbered XML slots. Retain missing calibrations as open. Keep [the accepted F2b evidence](docs/archive/native-results.md#stage-6-f2b) and its two strict zero-width findings without repeating that run.
- After separate approval and outside the worker session, use [one saved copy](docs/operator-guide.md#one-saved-copy) for manual changes. Preserve the original package. Conflicts, missing keys or ambiguous carriers require human review.
- See [exact offline evidence](docs/status.md#verified-offline-revisions) and [native and workshop blockers](docs/status.md#active-native--shop-blockers). Older packages require their original checkout. The previous wall-tier implementation at `8d4490635e2cbacce808bc3139df4b8eddb9b58c` remains an offline result. No new native or shop acceptance has been recorded. All four approvals stay false. Real lift fittings, supports, force selection, installation and unseen-order timing remain open.

Use [session recovery](docs/operator-guide.md#5-resume--failure-diagnosis) for an existing attempt. Draft recovery alone cannot establish host recovery. See [measured design](docs/measured-design.md), [order review](docs/order-review.md) and the [documentation index](docs/README.md).
