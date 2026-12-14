# Current development handoff

Updated after accepted Stage 10, 2026-12-14. Start with feature implementation, not history reconstruction.

## Accepted baseline

- Branch: `feat/offline-cabinet-plan`; accepted Stage 10 implementation `25bc2ae1343796e611317fedc4178f7ea1543c9a`; CI #71 passed. Native environment BAZIS-Mebelshchik 2026.12.3, Script API 9.
- Stage 6b accepted native synthetic hinge assembly; Stage 7 accepted reference-derived MOVENTO module; Stage 8 accepted 900 mm native-elastic/native-reload; Stage 9 accepted two native jobs reusing a saved elastic template.
- Stage 10 accepted two distinct real stdio MCP jobs at 850 and 800 mm. Each verified a private output, with 13 product panels, 76 genuine joinery objects and 174 calculated holes in the plan. Native builder checks full geometry/finish/drilling, unchanged template and saved/reloaded file. Aggregate McpProductWorkerVerified, 2/2, worker idle, 6 unused job slots. Duplicate-ID behavior checked by acceptance client. No need to rerun transport or ordinary batch tests in BAZIS separately.
- Worker is locally authorized for one saved template family and a bounded range, one hour and up to eight jobs. This chat does not itself reach the user's loopback server. Native shutdown, prolonged unattended service and crash recovery were not exercised in the acceptance. No arbitrary sizing or universal production approval.
- EngineeringApproved=False and ManufacturingBlankSizesVerified=False. Products still include original laboratory fixture; 13 product panels exclude it. User's detached checkout is intentional. Private reports/templates already available locally, never commit them or ask for duplicate exports.
- Evidence: [native transfer](docs/cabinet-native-transfer.md), [capability audit](docs/capability-audit.md).

## Next milestone: production-oriented native product output

The full design-to-B3D route already works through MCP. Now remove the laboratory residue and obtain native manufacturing evidence so the output is useful to the furniture designer, rather than repeatedly improving transport.

1. Reuse accepted native template worker. Create a clean product model from a private copy, removing only the pinned laboratory block and frame after verifying identity. Preserve the native elastic product frames, all 13 panels, finishes, fittings, drilling and runner. Verify save/reload and no collateral removal. Separate clean-template/product acceptance from older fixture-specific root-count checks; preserve old accepted workflow where needed. Keep genuine assembly/document metadata and compare it with the private reference where available.
2. Investigate actual installed native specification/drawing export using vendor API/events/commands. Prefer supported native output; use one configured application export when direct script invocation is unavailable. Parse real native XML or other supported specification output and compare quantities, finished and uncoated dimensions, materials and machining data against the actual clean product. Do not equate GSize with manufacturing blanks or fastener-object count with purchase quantity. Clearly distinguish export availability from verified factory semantics.
3. Integrate clean product generation and available native production evidence into the existing typed MCP result/acceptance rather than introduce an unrelated worker. Use one grouped native acceptance for the new features; leave explicit engineering review and manufacturing approval separate. Where native export cannot be integrated yet, deliver the clean product and precise actionable export blocker, not invented documents.
4. After the above, expand the actual construction library and dimensional range (other cabinet families, height/depth, native joint schemes, complex panels). These are concrete product features, not another transport project.

## Source map

- `bridge/build-reference-movento.js`: accepted native build, elastic template reuse, inspect, save/reload, batch dispatcher.
- `bridge/product-worker.js`, `bridge/bazis-bridge.js`, `src/mcp-server.ts`, `src/bridge-client.ts`, `src/response-contract.ts`: accepted typed worker and transport.
- `scripts/reference-plan.mjs`: independent geometry oracle.
- `scripts/Prepare-MoventoBatch.mjs`, `scripts/product-worker-bundle.mjs`, `scripts/MoventoBatch.ps1`, `scripts/Run-ProductWorkerAcceptance.mjs`: local preparation and actual stdio acceptance.
- `tests/product-worker*.test.mjs`, `tests/reference-plan.test.mjs`, `tests/integration.test.mjs`: offline regression tests.
- `docs/capability-audit.md`: native capabilities; do not rebuild the BAZIS engine.

## Completion standard

Feature-sized source/tests/docs commits, exact revision green CI before handoff, minimal operator actions. Test actual bundling on LF/CRLF and keep live native acceptance outside automatic CI discovery. Protect original data, exclusive private output, no uncertain retry. Update this checkpoint after acceptance.

## Clean output implementation checkpoint

Clean worker product output and native specification evidence intake are implemented. The next acceptance must exercise fixture removal and preserved product geometry in the actual native worker, then one configured XML export. Do not mark blank sizes or engineering approved from model geometry alone.
