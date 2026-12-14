# Current development handoff

Updated after Increment A clean hinged seed/depth native acceptance and combined width/depth implementation, 2026-12-14.

**Required direction:** [Native First V2](docs/native-first-v2.md) and [delivery roadmap A–E](docs/native-first-roadmap.md). All listed work is required. The former stages 15–20 are superseded by this roadmap, not dropped. The architecture checkpoint was documentation-only; Increment A has since gained native runtime evidence.

## Accepted baseline

- Branch: `feat/offline-cabinet-plan`; accepted Stage 14 implementation `bb78da6a69674c09f056c5b907ef6bc8908466d5`; CI #81 passed. Native environment BAZIS-Mebelshchik 2026.12.3, Script API 9.
- Stage 10: persistent typed stdio MCP constructor; Stage 11: fixture-free output; Stage 12: genuine native XML, independently matched 13 panels and 174 local-coordinate bore entries, 40 bands, 16 veneers by count; native uncoated dimensions present for all 13 panels.
- Stage 13: clean MOVENTO template reuse and native position arrangement/check, durable user-property identities and production flags survived native save/reload, CI #78 passed.
- Stage 14: two distinct hinged width variants, actual MCP aggregate McpHingedProductWorkerVerified, verifiedJobs=2, fixtureFree=true, positionsVerified=true, worker idle, remainingJobs=6. Each plan reports 16 panels, two doors, six shelves, 12 hinge objects, 78 native fastener objects and 184 calculated holes. Owner/ReTransform transfer preserved the intact embedded-hardware subtree after the earlier clone association failure. No separate Hettich/Blum applications needed for embedded hardware; do not assume catalog installation or procurement binding.
- EngineeringApproved=False, ManufacturingBlankSizesVerified=False. Actual document files from numbered outputs, material DB binding, procurement quantities, door loading and factory approval remain pending. No repeat of prior worker/numbering/export primitives required.
- Private files stay local; original reference report, B3D, XML and saved templates already exist. Never commit customer geometry or ask for duplicate exports. Detached worktree is intentional. Evidence in docs/cabinet-native-transfer.md and docs/native-specification.md.

## Increment A accepted: clean hinged seed and depth

Accepted implementation b9616482fed5c9a12d05f2a81eafc079063aeccb; exact CI #85 passed. Operator reported actual stdio MCP aggregate McpHingedSeedDepthVerified, verifiedJobs=2, fixtureFree=true, positionsVerified=true, worker idle, remainingJobs=6. Both independent jobs reused the clean numbered 800-mm width seed, with requested depths 360 and 340 mm. Each reported 16 panels, 2 doors, 6 shelves, 12 hinge objects, 78 native fastener objects, 184 calculated holes; verified output B3D, distinct paths, no diagnostic. The accepted runtime verifies native geometry, rigid fitting pose, full calculated bores, positions, exclusive save and semantic reload; the seed is immutable and the historical full B3D is not imported. Evidence is the operator's compact acceptance output, not a fresh inspection of the private files. EngineeringApproved=false and ManufacturingBlankSizesVerified=false remain. No repeated depth-only native test needed.

## Increment A next implementation: combined width/depth

The new route computes an independent absolute width oracle from the original report, then checks incremental width planes against every expected row and bore of the narrower clean seed. Native runtime changes width and depth in one ResizeObject, using verified seed metadata and the additional Z plane. Existing width-only and fixed-width depth requests remain compatible. Optional explicit WidthsMm with DepthsMm authorizes two narrower widths and two narrower depths. Height remains fixed. Native acceptance pending.

Use existing accepted private numbered width-only seed and reference report (no original historical B3D or re-export): `MoventoBatch.ps1 -Action Prepare -Worker -Family hinged -WidthsMm 780,760 -DepthsMm 360,340`, then existing Script and Test actions. Expect McpHingedSeedWidthDepthVerified. Do not prepare until exact revision CI passes. Stop on failure; inspect compact diagnostic, no retry after uncertain native mutation.

Height blocker identified from actual private reference: four full-door-height front straighteners/correctors with length-dependent drilling span the available Y planes. Do not scale or simply move these as ordinary rigid fittings; no generic height operation is authorized. Investigate actual native parametric mounting/replacement for this fitting and its machining, along with hinge spacing/load and shelf placement. If the catalog cannot supply a valid configuration, use another verified construction without the length-dependent fitting for initial height acceptance, not silent removal of a required component. This is a genuine engineering dependency, not a worker/API limit.

After combined acceptance, prioritize reusable component registry, native section/joint schemes, mixed composition and real production output in parallel, rather than extending a monolithic hinged builder indefinitely. Both MOVENTO and hinged accepted seeds should be registered without duplicate exports. Full V2 roadmap remains required; height is not dropped. Preserve existing source evidence and all regressions.

## Source map

- `scripts/reference-plan.mjs`: MOVENTO and hinged compilers, width oracles, template batch, production profile.
- `bridge/hinged-product.js`: accepted intact source-subtree transfer, native width resize and complete semantic acceptance.
- `bridge/build-reference-movento.js`: accepted native build, elastic template reuse, fixture removal, internal identity property, shared native position arrangement and semantic save/reload.
- `bridge/product-worker.js`, `src/mcp-server.ts`, `src/response-contract.ts`: accepted bounded worker and typed family selector.
- `scripts/Prepare-HingedWorker.mjs`, `scripts/Prepare-MoventoBatch.mjs`, `scripts/MoventoBatch.ps1`, `scripts/Run-ProductWorkerAcceptance.mjs`: local preparation/acceptance pattern.
- `bridge/probes/10-catalog-hinges.js`: prior native catalog hinge acceptance.
- `scripts/Read-MoventoSpecification.ps1`, `docs/native-specification.md`: native XML evidence.
- `docs/capability-audit.md`: native underused capabilities.

Complete a functional increment with tests, exact revision CI and minimal operator actions. Protect original data; no overwrite, uncertain retry, arbitrary writes or production claims. Update checkpoint after acceptance.
