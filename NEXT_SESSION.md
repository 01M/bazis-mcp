# Current development handoff

Updated after Stage 14 native hinged-family acceptance and owner-approved Native First V2 architecture, 2026-12-14.

**Required direction:** [Native First V2](docs/native-first-v2.md) and [delivery roadmap A–E](docs/native-first-roadmap.md). All listed work is required. The former stages 15–20 are superseded by this roadmap, not dropped. No runtime change or new native acceptance was performed in the architecture checkpoint.

## Accepted baseline

- Branch: `feat/offline-cabinet-plan`; accepted Stage 14 implementation `bb78da6a69674c09f056c5b907ef6bc8908466d5`; CI #81 passed. Native environment BAZIS-Mebelshchik 2026.12.3, Script API 9.
- Stage 10: persistent typed stdio MCP constructor; Stage 11: fixture-free output; Stage 12: genuine native XML, independently matched 13 panels and 174 local-coordinate bore entries, 40 bands, 16 veneers by count; native uncoated dimensions present for all 13 panels.
- Stage 13: clean MOVENTO template reuse and native position arrangement/check, durable user-property identities and production flags survived native save/reload, CI #78 passed.
- Stage 14: two distinct hinged width variants, actual MCP aggregate McpHingedProductWorkerVerified, verifiedJobs=2, fixtureFree=true, positionsVerified=true, worker idle, remainingJobs=6. Each plan reports 16 panels, two doors, six shelves, 12 hinge objects, 78 native fastener objects and 184 calculated holes. Owner/ReTransform transfer preserved the intact embedded-hardware subtree after the earlier clone association failure. No separate Hettich/Blum applications needed for embedded hardware; do not assume catalog installation or procurement binding.
- EngineeringApproved=False, ManufacturingBlankSizesVerified=False. Actual document files from numbered outputs, material DB binding, procurement quantities, door loading and factory approval remain pending. No repeat of prior worker/numbering/export primitives required.
- Private files stay local; original reference report, B3D, XML and saved templates already exist. Never commit customer geometry or ask for duplicate exports. Detached worktree is intentional. Evidence in docs/cabinet-native-transfer.md and docs/native-specification.md.

## Increment A implementation: clean hinged seed and depth (native acceptance pending)

Implemented the first bounded slice: a local versioned seed manifest, clean numbered seed preparation from existing plan/build/reopen evidence and reference report (no original historical B3D), independent depth oracle, native additional depth plane, typed optional depth parameter and fixed-width depth scope, dimension-specific job identity and grouped acceptance. No native acceptance yet; width and height are not simultaneously variable on this route. Use existing worker preparation with `MoventoBatch.ps1 -Action Prepare -Worker -Family hinged -DepthsMm 360,340`, then existing Script and Test actions. Select a previously accepted width-only hinged seed automatically, or pass `-TemplateDirectory`. Native elasticity must still be verified. Do not re-export the source, and keep source files immutable. Next, complete native acceptance and then generalize component registry, height and multi-component composition. The complete V2 scope remains required.

## Next feature: increment A — common foundation and reusable parametric furniture

Start the architecture migration together with a real depth feature, not a standalone refactor. Define the minimal semantic component/parameter contract, local registered clean seed manifest and shared native operations needed for this feature; use existing files and transport. Keep width-only API compatible. Treat the following previously planned native tasks as concrete implementation requirements within increment A. Height is subsequent within the same overall scope when hinge spacing/load constraints are known. Investigate native section/joint schemes and documentation alongside functional delivery; first mixed product in increment B. Follow the complete roadmap for all acceptance criteria.

Both MOVENTO and hinged are now native-accepted width families. The next increment should add genuine furniture functionality, not a new bridge/queue.

- Prefer accepted clean numbered hinged output as the next reusable seed. The current hinged adapter transfers an intact subtree from a private full historical B3D on each job. Avoid historical import once a clean seed is accepted; verify seed geometry, identity, native elasticity and immutable bytes. Reuse a numbered seed during a new dimension feature rather than making it a standalone repeated test.
- Extend the independent hinged dimension oracle and native elastic planes for depth and/or height. Determine appropriate local axes from actual reference orientations. Keep fittings rigid and anchor them to the mating panels; preserve hinge/door clearances, shelf placement, back geometry and panel thickness. Do not uniformly scale hardware or guess hole placement. The first accepted multidimensional scope can be bounded narrowing with fixed counts; do not claim engineering/load approval.
- Depth is a useful candidate first since changing tall door height may require different hinge counts and spacing. Assess actual reference topology and reject unsupported plane intersections rather than silently stretching or dropping hardware. Only expose dimensions proven by plan/native comparison. Keep width-only calls backward compatible.
- Integrate typed dimension requests through existing MCP and grouped acceptance. Compare all panels, finish, hierarchy, rigid fittings, full bore coordinates/directions/modes/depths and numbering before save and on reload. Preserve source files, exclusive outputs and no uncertain retries.
- Next expand arbitrary internal shelf/divider/drawer arrangement, multi-section assemblies and genuine connection schemes. Investigate material DB binding and document export alongside these features, without inventing API calls.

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
