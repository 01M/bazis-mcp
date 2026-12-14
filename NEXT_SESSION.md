# Current development handoff

Updated after accepted combined width/depth and first mixed project implementation, 2026-12-14.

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

## Increment A accepted: combined width/depth

Accepted implementation 790840aaaa1f66f550175a1df2a2c0a0080eb481, CI #86 passed. Operator reported actual MCP aggregate McpHingedSeedWidthDepthVerified, verifiedJobs=2, fixtureFree=true, positionsVerified=true, worker idle, remainingJobs=6. Both distinct combined width/depth jobs (780/360 and 760/340 mm) reused a clean numbered 800-mm width seed. Each retained 16 panels, 2 doors, 6 shelves, 12 hinge objects, 78 native fastener objects and 184 calculated holes; verified output B3D, distinct paths, no diagnostic. Native acceptance is operator report, not fresh independent inspection. No repeated X/Z test required. EngineeringApproved=false and ManufacturingBlankSizesVerified=false remain.

Height blocker: length-dependent front straighteners/correctors span the available Y planes. Investigate actual native parameterized mounting/replacement, drilling, hinge spacing/load and shelf placement. Do not silently stretch or drop hardware; alternative approved geometry without the length-dependent fitting is a candidate for initial height acceptance. Height remains required.

## Increment B first slice: mixed native project layout (native acceptance pending)

Use both existing numbered, saved/reloaded hinged and MOVENTO outputs, register their immutable hashes and local manifests. First scope is two independent complete modules, not a shared carcass or a connected furniture assembly: a project with explicit side-by-side placement and 20/40 mm non-contact gap. Native transfer/import, complete local contour/finish/hierarchy, rigid fitting pose, elastic metadata and global plus local calculated bore comparison against source snapshots, global numbering and native save/reload must succeed. Jointly calculate drilling and reject cross-component holes. Existing serial worker/transport, new typed bazis_plan_project, bazis_build_project and bazis_get_job; local grant limits layout IDs and no arbitrary paths. No new reference exports. Test guard requires expected prepared worker ID to prevent running the old worker. Use `MoventoBatch.ps1 -Action Prepare -Worker -Family project`, then Script and Test. Expect McpMixedProjectVerified for both layouts. Do not run until exact CI passes. On failure inspect composition-failure.json, no automatic retry.

First native attempt at 6a19446 failed closed at import: Native transfer/import changed source semantics. Prior report did not distinguish a geometry/metadata difference from reordered native siblings, or distinguish hinged owner transfer from MOVENTO import. No output verified, rollback requested but not independently verified; do not retry consumed session. Follow-up separates reload, hinged transfer, root-level MOVENTO import and MOVENTO transfer checks. Compare complete hierarchy/row payloads and remapped full bore multiset rather than ordinal indices; keep numbering and geometry invariants, fail closed on ambiguous matches. Compact field-level diagnostic emitted on failure, full private expected/actual mismatch retained locally; PowerShell prints compact report automatically. New revision needs exact CI and fresh operator-authorized scratch session. No claim that root import or order-independent comparison has resolved the native mismatch yet.

This is an initial composition capability, not shared walls/partitions or parametric connections. Next establish actual native parametric section and joint scheme installation, shared components and configurable internals; continue production output investigation in parallel. The full V2 roadmap remains required.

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

### Native composition follow-up

At 48e6fd6 the operator reported a second fail-closed attempt: hinged owner transfer succeeded; MOVENTO root import changed an internal `other` child (`2/1/1`) GSize.x from 6.898296360991196 to 6.65339103765848 mm. The exact geometric or cache-level cause is not established. Do not waive this comparison or identify the mismatch as a mere visual artifact. Reverse the physical construction order: MOVENTO is now the source document, hinged is imported. Keep logical layout order, source hashes and all comparison invariants. This revision requires fresh native acceptance; no retry of the faulted session.


### Native profile evidence and recovery

At ac2afda the reversed composition failed after hinged owner transfer on the same MOVENTO profile. Native source and transferred runner block and TIP-ON nested block dimensions, world poses, elasticity and flags match. The child named Профиль1 retains 500 mm longitudinal extent and pose, but its derived cross-section size/bounds differ; source B3D SHA-256 matches accepted hash. The GUI screenshot showed an empty scratch document after failure; the history rollback was not verified. Do not treat this as successful composition or proof of unchanged rendered geometry.

Use documented API 9 ObjectIsExtrusionBody, TCustomExtrusionBody.Contour/Thickness, TTriMesh.MaterialName and TSolidBody.MaterialWidth. Capture exact line/arc/circle section and extrusion depth. Compare native shape/material/pose and independent analytic bounds; permit only internal axis-aligned extrusion cross-section derived-envelope differences where both reported boxes remain within the analytic envelope and exact longitudinal extent is preserved, all other semantic fields match, and all other objects/drilling/assembly envelopes still pass. Record each difference and explicitly leave rendered mesh equivalence unverified. If contour changes, unsupported shape or bounds exceed analytic geometry, fail closed. No general tolerance increase. Existing source comparisons and native acceptance remain required.

Replace unverified history rollback across document loads with a new hash-verified recovery copy of the base, native open and strict semantic/numbering comparison with source snapshot; if recovery cannot be confirmed, say so. Worker remains faulted, no retry or overwrites. Exact CI then fresh native session needed.


## Test integrity gate (audit of 701d9d8)

CI #91 succeeded but did not exercise native composition, hinged runtime or worker adapters. Audit found 19 surviving targeted mutations and 11 malformed inputs/states. Initial hardening: queue validates result identity/shape before durable verified status, explicit expiry before scheduled execution; strict native profile envelope comparison restored (analytic differences diagnostic only, never acceptance); depth oracle validates full bore axis, basic inventory/duplicate panels and rigid basis; stricter MCP result contract and XML material-code/finish-count gate; targeted assertions for full depth result and all position flags. Native composition is BLOCKED pending actual profile geometry evidence, not relaxed tolerances. Remaining: real behavior harness, publication gating, independent source/geometry validation, artifact evidence and native acceptance. Existing native acceptance evidence is historical and not silently upgraded. No repeated native run until a meaningful next increment.


Second integrity increment: composition saves a private candidate, reloads and checks it before publication, rechecks final native document; on failure recovers base and removes only its own hash-matching unverified output when possible (explicit failure report if cleanup cannot be verified). Stateful synthetic BAZIS double executes actual composition and tests eight operation failure paths. This double is NOT native acceptance. Worker cross-checks returned native inspection against plan; operator acceptance independently reads job location, model SHA/bytes and saved/reopened manifests and inventories. MOVENTO wall verification now checks full rectangular contour, orientation and cut-index. Remaining: other adapter behavior harnesses, mutation CI and native verification. No change to prior historical evidence or production approval.


Third integrity increment: actual worker adapter dispatch tests cover all three families with stateful filesystem/native adapter doubles, including invalid inspection/missing file/wrong context. Native hinged runtime entry rejects wrong scope (not a full positive native hinged simulation). Added repeatable targeted mutation gate for the original 19 cases: baseline target suites must pass; each mutation must produce the specifically named behavioral test failure, otherwise CI fails. Mutations run only on a temporary copy. CI status and native acceptance remain to be verified.


CI #95 passed (101 tests, 19/19 targeted mutations, Node 22.14 and 26). Fourth integrity increment binds generated script SHA-256, normalized bundled-source fingerprint and clean tracked Git revision to prepared sessions and worker status. Operator acceptance verifies local script provenance, durable queued/running/verified records, exact output SHA/size, full local plan intent and saved/reopened manifests. This is trusted local provenance, not cryptographic attestation of native execution. Older prepared workers must be recreated before using the stricter acceptance command. Private model paths and data remain local.


CI #96 succeeded after the provenance increment. Fifth integrity increment adds independent bounded hinged-draft geometry invariants (world/local dimensions, signed orthogonal axes, full rectangular contour/edge topology, panel volume intersections, root envelope/hierarchy and bore identity), used by both width and depth oracles. Local archived historical reference: all 184 bores pass source and transformed 3D centreline checks at 800/360, 800/340, 780/360 and 760/340; no positive-volume panel intersections at source. This was an offline check, not new BAZIS acceptance. MOVENTO evidence version 2 captures full panel contours/axes/finish detail and native local bore entries/directions. Old accepted template manifests are compared via their historical projection after fresh native validation, not promoted to v2. XML now requires and matches actual local position and direction in addition to diameter/type/depth; legacy evidence without local geometry cannot receive full comparison status. Finish placement, procurement, blanks and engineering remain unapproved.


Sixth integrity increment: both hinged and MOVENTO worker paths now share a candidate publication gate: independently native reopen the private candidate, compare the complete existing inspection, publish exclusively, reopen final output and compare again. On a failure, keep the candidate and attempt a hash-verified native recovery of the original scratch document. Hinged clean seeds and MOVENTO templates are re-inspected; historical hinged originals recover only with verified bytes, tree inventory and matching historical source assembly (not full native geometry proof). Legacy standalone operator-reopen lab output is still explicitly an unaccepted draft. Shared publication gate has real-filesystem tests for candidate/final reload faults and exclusive publication. Fresh native acceptance remains required.
