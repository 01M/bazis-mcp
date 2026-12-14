# Current development handoff

Updated after Stage 11 native clean product acceptance (2026-12-14).

- Branch: `feat/offline-cabinet-plan`. Stage 10 accepted persistent native MCP at 25bc2ae (CI #71). Stage 11 accepted two fixture-free native MCP products at 6e8804a (875/825 mm, 13 product panels, 76 joinery objects, 174 calculated holes per plan, verified saved/reloaded output, worker idle with six unused slots). No more primitive or duplicate worker acceptance runs required.
- CI #73 passed. #74 failed on a colored PowerShell display assertion, although the synthetic XML reader returned NativeSpecificationCompared. Corrected regression test asserts JSON fields. Check exact revision CI.
- EngineeringApproved=False and ManufacturingBlankSizesVerified=False. Actual export and clean-template reuse remain pending. The accepted 900 mm template still contains the original fixture; resulting 875/825 mm products do not.
- Private files stay local. User worktree detached by design. See docs/cabinet-native-transfer.md and docs/capability-audit.md for prior evidence.

## Next action: one real native specification export

Follow docs/native-specification.md. Use the last accepted clean 825 mm product or explicitly select its verified session. Stop the idle worker before any UI document modification if necessary. Export one product using native BAZIS XML specification command. Do not overwrite the accepted B3D. Run scripts/Read-MoventoSpecification.ps1 with the XML path and optionally explicit RunDirectory. Compare actual schema/options, finished dimensions, materials, quantities, uncoated dimensions and hole inventory. If native schema differs, update reader with actual local evidence; do not make user repeat native worker tests. Distinguish presence of uncoated sizes from verified stock allowances and engineering approval. Native drawing generation and procurement quantities remain separate.

Once native specification evidence is accepted, prioritize usable construction families, genuine assembly/production metadata and width/height/depth variants with actual engineering constraints. Keep using native BAZIS capabilities rather than implementing a separate CAD engine. Group code/tests/docs, check exact CI, minimize operator handoffs. No customer data in Git; no arbitrary scripts, overwrite, uncertain retry or production claims.
