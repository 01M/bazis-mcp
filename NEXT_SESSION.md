# Current development handoff

Updated after Stage 13 native production positioning acceptance, 2026-12-14.

## Accepted baseline

- Branch: `feat/offline-cabinet-plan`; accepted Stage 13 implementation `b7855a368aa54e8cffcfc477de183f257d66c5b7`; CI #78 passed. Native environment BAZIS-Mebelshchik 2026.12.3, Script API 9.
- Stage 10: persistent typed stdio MCP constructor; Stage 11: fixture-free output; Stage 12: genuine native XML, independently matched 13 panels and 174 local-coordinate bore entries, 40 bands, 16 veneers by count; native uncoated dimensions present for all 13 panels.
- Stage 13: 850 and 800 mm products from saved clean 875 mm template. Both verified, fixtureFree=true, positionsVerified=true, worker idle, remainingJobs=6, aggregate McpNumberedProductWorkerVerified. Native arrangement/check, durable internal identity and production flags survived native save/reload; clean template reuse accepted. A previously numbered template has not yet been exercised as seed.
- EngineeringApproved=False, ManufacturingBlankSizesVerified=False. Actual document files from the numbered output, material DB binding and procurement quantities not approved. Drawing flags are preparation, not generated drawings. No repeat of prior worker/numbering/export primitives required.
- Private files stay local; original reference report, B3D, XML and saved templates already exist. Never commit customer geometry or ask for duplicate exports. Detached worktree is intentional. Evidence in docs/cabinet-native-transfer.md and docs/native-specification.md.

## Next feature: expand the real construction library

The existing MOVENTO path is already end-to-end. Work on furniture capabilities instead of another queue, bridge or diagnostic framework.

- Inspect the local historical reference inventory and prior accepted hinged-cabinet code. Select a second useful native construction family based on actual available source geometry/hardware, preferably a hinged storage module with native shelf and door joinery. Reuse authorized template/import and geometry/drilling inspection rather than generalizing by guessing hardware positions.
- Add a typed family/recipe selector and explicit dimension parameters to the existing planner/worker where justified by the reference. Keep MOVENTO backward compatible; no arbitrary script execution. A width-only second family is a valid feature increment; height/depth must have explicit panel/fitting anchoring rules and native verification before claiming support.
- Use native elastic resizing, native catalog hardware/connection schemes, stable user-property identities, production profile and native arrangement/check wherever supported. Preserve genuine assembly hierarchy and material/finish semantics. Prefer the shortest integrated route from a verified local source to two useful new products, with one grouped operator acceptance.
- Establish clean product template reuse across numbered outputs in the course of the next family/dimension feature, not as a separate repeated test. Avoid changing already accepted files. Use independently checked geometry and drilling oracle, source hash, exclusive output and save/reload.
- Investigate native material DB binding and actual drawing/specification export along the way where supported; no invented API or approval. A supported native UI export remains acceptable while direct automation is unproven. Treat production readiness as a separate factory review.

## Source map

- `scripts/reference-plan.mjs`: compiler, width oracle, template batch, production profile.
- `bridge/build-reference-movento.js`: accepted native build, elastic template reuse, fixture removal, internal identity property, native position arrangement and semantic save/reload.
- `bridge/product-worker.js`, `src/mcp-server.ts`, `src/response-contract.ts`: accepted bounded worker and typed MCP tools.
- `bridge/probes/10-catalog-hinges.js`, `scripts/FurnitureAcceptance.ps1`, `scripts/Prepare-FurnitureAcceptance.mjs`: previous native hinge acceptance.
- `scripts/Prepare-MoventoBatch.mjs`, `scripts/MoventoBatch.ps1`, `scripts/Run-ProductWorkerAcceptance.mjs`: existing local preparation/acceptance pattern.
- `scripts/Read-MoventoSpecification.ps1`, `docs/native-specification.md`: native XML evidence.
- `docs/capability-audit.md`: native underused capabilities.

Complete a functional increment with tests, exact revision CI and minimal operator actions. Protect original data; no overwrite, uncertain retry, arbitrary writes or production claims. Update checkpoint after acceptance.


## Stage 14 implementation checkpoint

Second typed family `hinged` is implemented through the existing worker. Local `MoventoBatch.ps1 -Worker -Family hinged -WidthsMm 800,850` selects a complete closed two-door rectangular reference subtree; independent oracle verifies panels, native finishes, rigid hardware, all drilling and hierarchy. Native clone/resize/number/save/reload still needs one grouped acceptance. Existing MOVENTO default remains unchanged. This first hinged route uses the private historical reference as seed for each job, not a clean numbered hinged template. Do not claim native acceptance until the operator reports `McpHingedProductWorkerVerified`. Width-only; height/depth and new hardware counts are next furniture features.
