# Development handoff

## Current verified baseline

- **Vector PDF `e987fe8`** passed [Windows validation](https://github.com/01M/bazis-mcp/actions/runs/52012265899) on both supported Node versions with 899 tests and 860 mutations. When comparing revisions, verify that each installed position in the specification leads to the correct machining card, including the two sides on one shared card.
- **Workshop sheets `027af7c`** passed [Windows validation](https://github.com/01M/bazis-mcp/actions/runs/52011461454) on Node 22.14.0 and 26 with 895 tests and 855 mutations. Use [the CLI](docs/measured-design.md#workshop-drawings) with `--pdf` for an offline issue with the PDF pinned to the order revision.
- **Previous XML CI (`193ab1a`, implementation `e754d19`):** [Windows CI](https://github.com/01M/bazis-mcp/actions/runs/52006073363) green on Node `22.14.0` and `26` (**882/882 tests, 0 skipped, 827/827 source-only mutations**).
- **Grouped live acceptance (`d1b0c3e` native + `193ab1a` strict closed XML):** One manually launched `empty-seed` `Resident Host` (`1,961`-byte zero-root `.b3d`) ran all `6` distinct scenarios (`built-in` paired `400 × 350 mm` through cutouts, `resize-sections`, `resize-bottom`, `resize-400` `-Z`, `corner-left` `+Z/+X`, `corner-right` `-Z/-X` with upper `doorLift` fronts) in `2m 45s` (`6/6` `allReopened: true`, `anchorRestored: true`, clean `stop.json`). Standalone `Verify-MeasuredXml.mjs --strict-zero-width` on `193ab1a` then passed **`6/6` (`ok: true`, `issues: 0`, `edgeSideStatus: "verified"`, `unexpected: 0`)**, confirming all four `СписокКромок1..4` edge slots (`left/right/top/bottom`) across `+Z/-Z/+X/-X`. See [live evidence](docs/archive/native-results.md#grouped-empty-seed-resident-host-live-acceptance--xml-calibration-d1b0c3e--xml-e754d19--2026-12-26). Do not repeat these accepted scenarios. All four approvals remain `false`.

## Primary next steps

**Drawing review is active.** Use the [synthetic replay](docs/testing.md#workshop-drawings) before the real order. Have a designer inspect A3 and A4 at actual size and check the cover control, legend and numbered machining tables with the shop. A missing reference, clipped label, wrong entry side or stock mismatch blocks issue. Keep all four approvals false. No new BAZIS launch is needed for this visual review.

1. **Stage 9 — First unseen real customer order (with workshop profile & timing):**
   - Confirm a real workshop `shop-profile.json` outside Git (sheet limits, min bandable blank, enamel/blank allowances, unsupported spans, preferred carcass & inter-module tie `.f3d`).
   - Run one unseen representative customer order end-to-end on clean `origin/main` using `empty-seed` (`--profile=measured` MCP + `Prepare-ResidentHost.mjs --empty-seed` + `Prepare-MeasuredDraft.mjs --resident --empty-seed` + `Run-ResidentBatch.mjs` + witnessed closed XML + `Review-MeasuredBatch.mjs --require-xml --strict-zero-width` + ESKD drawings), while recording actual commands, native launches, elapsed engineering minutes and rework against manual baseline.
2. **Optional short live check — one saved edited copy (`OrderReference.ps1` → `Review-Order.mjs`):**
   - After separate approval and outside any worker session, edit one separate saved copy of an accepted `.b3d` (moved shelf, equal `ArtPos`, renumbering, copied/lost key, changed groove and bore), capture `reference.json` via `pwsh -File scripts/OrderReference.ps1`, and run `node scripts/Review-Order.mjs` to close the last offline-only B3D audit gate. See [one saved copy](docs/operator-guide.md#one-saved-copy).
3. **Remaining open native / workshop gates (as needed by real orders):**
   - Live `parallelFaces` inter-module tie `.f3d` on adjacent modules; calibrated lift-up catalog hardware (`AVENTOS`/gas struts) and load selection; optional `tipSide` and `runner350` local pins; human engineering and manufacturing release (`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified`, `attachmentVerified` stay `false`).

Start every session with `node scripts/SessionBrief.mjs`. Keep private files, paths, hashes and `.b3d`/`.xml` outputs outside Git. See [status](docs/status.md), [operator guide](docs/operator-guide.md), [measured design](docs/measured-design.md), [order review](docs/order-review.md) and [documentation index](docs/README.md).
