# Development handoff — 2026-12-26

## Verified code

Roadmap D order review is integrated at `89d9d39b67522390c81baac54e72953be7b5edbc`. The passport and drawing provenance follow at `2f339faf7e6bc47807238a4b94f46a066465b698`. The latter has 29 MCP tools, 768 passing tests with zero skips and 674 named mutation kills on both Windows versions. See [exact run evidence](docs/status.md#verified-offline-revisions) and [focused tests](docs/testing.md#order-review-and-revision-verification). No BAZIS session ran. All four approvals remain false.

Start with `node scripts/SessionBrief.mjs`. It reads existing markers only. Preserve the same job ID for unreadable or conflicting evidence, inspect attempts and revocations independently and do not retry. Draft recovery cannot establish host recovery. Keep older packages on their matching worker revision. See the [agent decision cases](docs/historical-property-coverage.md#agent-decision-evals) for accepted R60 evidence.

## Next offline task

Review the first eligible existing saved copy with its own baseline. Reuse available private evidence. For an unfamiliar order run `node scripts/Review-Order.mjs COPY.b3d reference.json --compact`. For a verified measured release first run `node scripts/Review-MeasuredBatch.mjs DIR` on the original package, then follow [manual review](docs/order-review.md) and [order revisions](docs/order-revision.md). Keep the intact package separate. Insufficient keys or mesh observations require review. Stop on an unexplained discrepancy. Never match by position number.

Without suitable private data, reproduce the independent offline case on a link-capable Windows volume with `npm run build` and `node --test tests/order-reconcile.test.mjs tests/order-audit.test.mjs tests/measured-batch.test.mjs`. A conflicting material edit must stay on the same semantic key after renumbering. A changed copy invalidates its receipt binding, XML and album while the original still passes. Preserve the complete changed field lists.

Continue the [calibrated mounts](docs/measured-design.md#additional-calibrated-bindings) from independently measured local pins. Retain the missing 350 mm pilot offsets, bottom and closing-side TIP-ON datums, numbered edge calibration, signed mitres, core and finish pins and both orientations as separate evidence requirements. Use `node scripts/Review-MeasuredBatch.mjs DIR --require-xml --strict-zero-width` on an eligible completed package for private XML discrepancies. A strict failure remains open.

## Pending native batch

Only after separate approval, capture a saved edited copy outside the worker session using the current disposable reference script. Group a moved shelf, equal ArtPos on distinct panels, renumbering, copied and lost keys, one changed groove and one changed drilling pattern into a single discriminating capture. Compare against the intact reference and one separately revised intent. Verify the native keys, frame samples, carrier association, triangles and exact copy bytes. An absent observation, duplicate, ordinal ambiguity or conflict must never select a replacement automatically. Preserve all evidence and resolve manually.

Keep the separately authorized resident batch for new resized mounts, numbered edge calibration, mixed sections and the built-in openings. Use a new revision-bound host with an eligible numbered hinged or MOVENTO anchor. Check all bores, outlines, grain, pinned roll widths, fitting readback, both reloads, closed XML and anchor restoration. For the two 400 × 350 mm openings in the 38 mm worktop and 16 mm roof require all reveal faces, no spanning triangles, correct position and signed free-form XML.

Do not repeat [F2b](docs/archive/native-results.md#stage-6-f2b) or other accepted primitives. Keep its two strict zero-width findings and stationary fittings visible. Retain the [native and workshop blockers](docs/status.md#active-native--shop-blockers) including stock, allowances, half-overlay hardware, loads, supports, installation and human release. Measure operator time and rework on an unseen order. Keep private data and outputs outside Git.

See [operator guide](docs/operator-guide.md), [measured design](docs/measured-design.md) and the [documentation index](docs/README.md).
