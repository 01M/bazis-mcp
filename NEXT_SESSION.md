# Current development handoff

Updated after Stage 11 native clean product acceptance (2026-12-14).

- Branch: `feat/offline-cabinet-plan`. Stage 10 accepted persistent native MCP at 25bc2ae (CI #71). Stage 11 accepted two fixture-free native MCP products at 6e8804a (875/825 mm, 13 product panels, 76 joinery objects, 174 calculated holes per plan, verified saved/reloaded output, worker idle with six unused slots). No more primitive or duplicate worker acceptance runs required.
- CI #73 passed. #74 failed on a colored PowerShell display assertion, although the synthetic XML reader returned NativeSpecificationCompared. Corrected regression test asserts JSON fields. Check exact revision CI.
- EngineeringApproved=False and ManufacturingBlankSizesVerified=False. Actual export and clean-template reuse remain pending. The accepted 900 mm template still contains the original fixture; resulting 875/825 mm products do not.
- Private files stay local. User worktree detached by design. See docs/cabinet-native-transfer.md and docs/capability-audit.md for prior evidence.

## Next action: one real native specification export

Follow docs/native-specification.md. Use the last accepted clean 825 mm product or explicitly select its verified session. Stop the idle worker before any UI document modification if necessary. Export one product using native BAZIS XML specification command. Do not overwrite the accepted B3D. Run scripts/Read-MoventoSpecification.ps1 with the XML path and optionally explicit RunDirectory. Compare actual schema/options, finished dimensions, materials, quantities, uncoated dimensions and hole inventory. If native schema differs, update reader with actual local evidence; do not make user repeat native worker tests. Distinguish presence of uncoated sizes from verified stock allowances and engineering approval. Native drawing generation and procurement quantities remain separate.

Once native specification evidence is accepted, prioritize usable construction families, genuine assembly/production metadata and width/height/depth variants with actual engineering constraints. Keep using native BAZIS capabilities rather than implementing a separate CAD engine. Group code/tests/docs, check exact CI, minimize operator handoffs. No customer data in Git; no arbitrary scripts, overwrite, uncertain retry or production claims.


## Actual XML evidence received

Stage 12 actual native export is available and matched independently offline to the adapted historical module (13/13 panels and 174/174 local-coordinate bore entries, 40 bands, 16 veneers by count, native uncoated sizes for all panels). The reader is corrected for the native distinction between through and blind holes. Next implement native position arrangement using documented ObjectArranger, with geometry identity kept independent of mutable manufacturing designation; do not casually clear DRAFT tags used by current inspection. Use genuine assembly/procurement semantics and configured native output. No repeated export or worker acceptance until a new functional change requires it. Engineering and stock allowance approval remain false.


## Stage 13 implementation checkpoint

Native production position arrangement, stable identity properties and reference-derived production flags implemented, including drawing flags for the two reference assembly units. Real MCP acceptance must return `McpNumberedProductWorkerVerified` and `positionsVerified=true`, with full semantic save/reload preserved. XML evidence now retains material IDs and native hierarchy. Direct document export and material DB resolution remain pending; do not infer procurement or CNC readiness. The prior 825 mm XML export need not be repeated unless verifying the new numbered output.
