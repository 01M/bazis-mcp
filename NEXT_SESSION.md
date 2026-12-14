# Current development handoff

Updated after accepted Stage 8, 2026-12-14. Start with implementation, not history reconstruction or another isolated primitive test.

## Accepted baseline

- Branch: `feat/offline-cabinet-plan`. Accepted implementation `1dd6abd7502110e28e9103260938f47d891e9097`; CI #65 passed. Native environment: BAZIS-Mebelshchik 2026.12.3, Script API 9.
- Stage 6b: integrated synthetic furniture, 77 objects, 10 panels including original fixture, 14 bands, 4 Blum hinges, 36 calculated holes, saved and reopened.
- Stage 7: real reference reconstruction, 13 product panels, 40 bands, 16 veneers, 76 genuine reference fittings, 170 joinery + 4 MOVENTO calculated bores. Saved and independently reopened.
- Stage 8: 900 mm changed-width draft, same counts as Stage 7. BuildMethod=native-elastic, ElasticDiagnostic empty, ReopenMethod=native-reload, SourceUnchanged=True, SavedFileVerified=True, ReopenedVerified=True. Native resize matched independent geometry/fitting/bore oracle and native file load continued in the same script with reacquired model. Manual verification launch no longer required for this workflow. No separate process independence implied.
- EngineeringApproved=False and ManufacturingBlankSizesVerified=False remain. Actual source order/report are private and available locally; reuse, do not request duplicate export or commit customer data.
- The worktree is detached by design. Use explicit fetch and exact revision switch. See [native evidence](docs/cabinet-native-transfer.md) and [capability audit](docs/capability-audit.md).

## Next milestone: reusable native product templates and batch job execution

Use the accepted elastic and reload mechanisms to move from one generated script per product toward one locally authorized worker session that creates multiple products from explicit requirements. Keep this a functional increment to the existing runtime, not a separate framework.

- Reuse the native builder, width oracle and existing catalog installation. Investigate reuse of saved elastic assemblies/templates, including preserving real fitting identity and drilling, so a new product need not re-import the full historical order every time. Keep runner regeneration where necessary and compare geometry/metadata after load. Do not assume the accepted saved full model is already a clean reusable product template.
- Prepare a bounded batch of at least two distinct supported width jobs; retain separate per-job output paths, source hashes and authorization/attempt markers. Use explicit model loads and reacquire all native wrappers. If batch lifecycle fails, preserve verified outputs and stop on ambiguous outcomes. Do not retry uncertain writes. Keep the existing single-job route as fallback.
- Use native elastic operations first. Do not expand height/depth or change hardware counts without an independent geometry/engineering basis. Offline width variants alone are not native acceptance.
- Use the existing compact summary interface, with per-job method, width, counts, saved/reloaded status, and actionable diagnostics. Aim for one preparation and one native launch, then a summary. Integrate the typed, locally scoped MCP job route where practical; never expose arbitrary scripts or paths. Default bridge stays read-only.
- In the same product milestone, prefer the application's native specification output for actual blank dimensions, material and assembly metadata. Use a configured native export as reference; direct programmatic generation is not yet established. Do not fabricate a cut list from GSize or equate fastener object count with procurement quantity. If needed, a single native export can provide evidence without blocking the batch feature.

## Source map

- `scripts/reference-plan.mjs`: reference compiler, width oracle.
- `bridge/build-reference-movento.js`: accepted native build, elastic candidate, fallback, catalog mount, save and native reload.
- `scripts/Prepare-MoventoReference.mjs`, `scripts/MoventoAcceptance.ps1`: local preparation and acceptance.
- `tests/reference-plan.test.mjs`: compiler and width regression tests.
- `bridge/bazis-bridge.js`, `src/mcp-server.ts`, `src/bridge-client.ts`, `src/response-contract.ts`: existing scoped MCP routing.
- `docs/capability-audit.md`: native joint schemes, machining, object metadata, native documents, event scripts and other underused APIs; integrate when relevant rather than rebuilding the native engine.

## Completion standard

A new feature-sized implementation with automated regression tests and one grouped native acceptance, not another confirmation of Stage 8. Commit source/tests/docs together, check exact revision CI, report limitations. Keep original files unchanged, authorized private outputs, no overwrite, no uncertain retry. Do not claim production readiness, full headless operation or universal rollback. Update this checkpoint after acceptance.

## Batch implementation checkpoint

The batch preparer and dispatcher are implemented. Use `MoventoBatch.ps1 -WidthsMm 850,800` from the exact tested revision; open the prepared model and run the one batch script, then `-Action Summary`. Expected: two `native-elastic-template` jobs, both native-reloaded, 13 panels / 40 bands / 16 veneers / 76 fittings / 174 holes per product. No full historical B3D import in the worker. Native batch and saved-template reuse remain pending until operator acceptance. If a batch stops, inspect compact job diagnostics; do not retry consumed sessions.
