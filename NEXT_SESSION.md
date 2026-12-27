# Development handoff

**Next goal — Stage 9.** Take the first unseen real order into live BAZIS. Map each calculated hardware site to a verified local `.f3d` or `.fr3d` for this product and compare the actual drilling.
**Verified baseline** [`f66663b52c54dbc7175278cfd509ca9b2d467890`](https://github.com/01M/bazis-mcp/actions/runs/52127431070) passed both Windows jobs with 1178 tests and 1919 mutation kills each.
**Single-order revision** is the direct child of that baseline titled `Prepare one resident order, align shelf and plate datums and deduplicate Windows CI`. Resolve the full SHA on clean `origin/main` and check its [validation evidence](docs/status.md#single-order-preparation) before use.

```powershell
node scripts/SessionBrief.mjs
git rev-parse HEAD origin/main
gh run list --commit (git rev-parse HEAD) --event push
```

## Primary next steps

1. Confirm the private survey, shop profile, stock, finishes, allowances, loads and catalog pins. Reconcile both plate pilots against the [173L6100 datum](docs/measured-design.md#173l6100-plate-datum). Resolve any magnetic strike clearance and adjustment blockers before preparing that variant.
2. With separate live authorization follow [one real order](docs/operator-guide.md#one-real-order). Use one empty seed, one host and one measured ID on the same revision. Require independent readback, both reloads, restored anchor and clean shutdown. On uncertainty keep the ID, stop dispatch and inspect existing evidence.
3. Witness the closed XML export. Require `Review-MeasuredBatch.mjs --require-xml --strict-zero-width` on that same revision. Reconcile the editable B3D, bores, schedule and drawings with the engineer. Record commands, launches, elapsed time and rework against the manual baseline.

Keep customer inputs and outputs outside Git. Do not replay the [six accepted scenarios](docs/archive/native-results.md#grouped-empty-seed-resident-host-live-acceptance--xml-calibration-d1b0c3e--xml-e754d19--2026-12-26). See [open gates](docs/status.md#active-native--shop-blockers) and [archived replays](docs/archive/workshop-replays.md).
`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
