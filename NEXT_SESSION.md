# Development handoff — 2026-12-26

## Verified code

The [two-wall composition](docs/measured-design.md#two-walls-at-90-degrees) is integrated at `fc8e888e0555e09c9875e06203e32e20d4e27d2f` on top of `564fef6c36e7c18c5448780f7bdba8b79f978a17`. Both Windows versions passed 827 tests with zero skips and killed all 725 named mutations. See [exact runs](docs/status.md#verified-offline-revisions). No BAZIS session ran. All four approvals remain false.

Use `node dist/server.js --profile=measured` after `npm run build` for seven measured and order tools. The default remains 29. Keep the latest [session handle](docs/measured-design.md#compact-mcp-results) for chained edits and retain the original private survey and options for recovery. A handle does not transfer to a new server or authorize a write. The changed measured and reference sources require a fresh revision-bound host if a future live batch is authorized.

Start with `node scripts/SessionBrief.mjs`. It reads existing markers only. Preserve the same job ID for unreadable or conflicting evidence, inspect attempts and revocations independently and do not retry. Draft recovery cannot establish host recovery. Keep older packages on their matching worker revision. See the [agent decision cases](docs/historical-property-coverage.md#agent-decision-evals) for accepted R60 evidence.

## Next offline task

Exercise the first eligible de-identified L-shaped survey against the [corner example](docs/measured-design.md#two-walls-at-90-degrees). Keep order data outside Git. Compare both wall lengths with the measured room after each change. An edited wall length is a new design requirement. A zero limiter, crossed stroke, unsupported seam, missing pilot or unexplained frame change blocks handoff. With synthetic data run `npm run build` and `node --test tests/corner-*.test.mjs tests/measured-corner*.test.mjs`. With the two sample limits removed, the 600 mm modules should flag the two inner doors with a 50° common limit. Rechecking with that pair limited should clear the sampled conflict. Do not apply the limit to other geometry without recalculating it.

Profile the remaining Windows test cost with `npm run build` followed by `node --test tests/p1-xml-projection.test.mjs tests/hinged-section-plan.test.mjs`. The real CLI and reopened hinged section each took 7–11 s in the [serial trial](docs/testing.md#windows-timing-comparison). Keep independent processes, actual pinned bytes and reload checks. Compare both complete Windows jobs against the parallel baseline before changing scheduling. The 4–6× suite speedup is still open.

## Order review backlog

Review the first eligible existing saved copy with its own baseline. Reuse available private evidence. For an unfamiliar order run `node scripts/Review-Order.mjs COPY.b3d reference.json --compact`. For a verified measured release first run `node scripts/Review-MeasuredBatch.mjs DIR` on the original package, then follow [manual review](docs/order-review.md) and [order revisions](docs/order-revision.md). Keep the intact package separate. Insufficient keys or mesh observations require review. Stop on an unexplained discrepancy. Never match by position number.

Without suitable private data, reproduce the independent offline case on a link-capable Windows volume with `npm run build` and `node --test tests/order-reconcile.test.mjs tests/order-audit.test.mjs tests/measured-batch.test.mjs`. A conflicting material edit must stay on the same semantic key after renumbering. A changed copy invalidates its receipt binding, XML and album while the original still passes. Preserve the complete changed field lists.

Continue the [calibrated mounts](docs/measured-design.md#additional-calibrated-bindings) from independently measured local pins. Retain the missing 350 mm pilot offsets, bottom and closing-side TIP-ON datums, numbered edge calibration, signed mitres, core and finish pins and both orientations as separate evidence requirements. Use `node scripts/Review-MeasuredBatch.mjs DIR --require-xml --strict-zero-width` on an eligible completed package for private XML discrepancies. A strict failure remains open.

## Pending native batch

Keep BAZIS closed until separately authorized. Add the new corner cases to one revision-bound resident batch with a fresh host. Pair opposite hands and A front signs to cover both X pull directions. Include the 90° filler joint, a sink and roof opening beside the supported seam, MOVENTO side pilots and a hinged return. Inspect actual frame samples, edge indices, signed pivots, slide vectors, drilled carriers, contour and reveal mesh after numbering and both reloads. Compare the witnessed closed XML with the same recipe and receipt. Require verified anchor restoration. Stop on drift, preserve the existing job ID and retain the evidence. Real reach, handles, fittings, supports, load and installation still need workshop review.

Only after separate approval, capture a saved edited copy outside the worker session using the current disposable reference script. Group a moved shelf, equal ArtPos on distinct panels, renumbering, copied and lost keys, one changed groove and one changed drilling pattern into a single discriminating capture. Compare against the intact reference and one separately revised intent. Verify the native keys, frame samples, carrier association, triangles and exact copy bytes. An absent observation, duplicate, ordinal ambiguity or conflict must never select a replacement automatically. Preserve all evidence and resolve manually.

Keep the separately authorized resident batch for new resized mounts, numbered edge calibration, mixed sections and the built-in openings. Use a new revision-bound host with an eligible numbered hinged or MOVENTO anchor. Check all bores, outlines, grain, pinned roll widths, fitting readback, both reloads, closed XML and anchor restoration. For the two 400 × 350 mm openings in the 38 mm worktop and 16 mm roof require all reveal faces, no spanning triangles, correct position and signed free-form XML.

Do not repeat [F2b](docs/archive/native-results.md#stage-6-f2b) or other accepted primitives. Keep its two strict zero-width findings and stationary fittings visible. Retain the [native and workshop blockers](docs/status.md#active-native--shop-blockers) including stock, allowances, half-overlay hardware, loads, supports, installation and human release. Measure operator time and rework on an unseen order. Keep private data and outputs outside Git.

See [operator guide](docs/operator-guide.md), [measured design](docs/measured-design.md) and the [documentation index](docs/README.md).
