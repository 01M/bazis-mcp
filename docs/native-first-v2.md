# Native First V2 — furniture engineering architecture

Adopted by the project owner on 2026-12-14. This is the required target architecture and implementation scope, not a description of features already delivered. It supersedes the old linear stage-15–20 roadmap and family-per-builder design. Preserve accepted native behavior and local safety boundaries. See [current status](status.md), [roadmap](native-first-roadmap.md), [handoff](../NEXT_SESSION.md), [capability audit](capability-audit.md), [native transfer evidence](archive/cabinet-native-transfer.md), and [specification evidence](native-specification.md).

## Owner decision — hybrid execution, 2026-12-18

The owner approved a hybrid workflow for [real orders](order-workflow.md). AI interprets drawings, survey ambiguity and unusual construction decisions. Deterministic local code resolves dimensions, datums, component selection, repeatable machining rules and independent checks. Routine parameter changes should require no AI calls when they stay within reviewed rules. MCP orchestrates bounded operations. Reuse the existing worker for batches, with explicit local authority and immutable evidence.

Use native components and Script API to materialize editable blocks and panels, apply material, finishes, fittings and drilling, then save, reload and inspect. Use the GUI only for unavailable commands such as specific production exports. Keep supplier, site, structural, production and expert decisions explicit. Freeze viewer expansion. Prioritize a real editable draft, then production evidence and reuse on another order. Measure elapsed time, operator interventions, AI calls and rework.

The [vendor manual, section 6.4.4](https://s3-cold.bazissoft.ru/documentation/ru/Bazis.pdf#page=117) describes importing panels and fasteners from bCAD. Investigate only with an available project XML example or schema. Compare editability, contour, edges, materials, mount semantics, holes and production output after reopening a synthetic assembly. Specification XML is a different format. Consider direct file generation or headless execution if a supported writer or SDK becomes available. Do not assume either is impossible or already supported.

## 1. Goal and non-goals

Reduce the time needed to turn measurements, photos, dimensioned sketches, interior layouts and requirements into an editable native B3D, a checked assembly, parts and manufacturing documentation. Measure manual interactions and engineering time on a real order. The human engineer reviews and approves production release. The system must work beyond variants of existing cupboards.

BAZIS is the native CAD, machining, fitting and production engine. Our software decides what to build, resolves constraints and production rules, chooses native operations, orchestrates them and independently checks the result. Do not build a parallel CAD engine, reverse engineer B3D, replace a working native export with guessed manufacturing data, or depend exclusively on complete historical order templates. Native First is a preference based on capabilities and evidence, not blind trust in native output. Use explicit geometry, calculations and native construction when needed, including individual nonstandard parts. Do not silently downgrade, invent hardware, or emit a plausible but unverified production model.

## 2. What changed since initial development

| Former assumption or lab restriction | Revised direction |
| --- | --- |
| Explicitly reconstruct all panel and fitting transforms | Native piecewise elasticity, rigid anchors, nested elastic blocks; independent oracle remains |
| Recreate every fitting | Reuse intact native assemblies, or mount actual catalog items/schemes |
| One manual launch per product | One authorized sequential worker session, repeated typed jobs |
| Manual reopen | Native LoadModelFromFile and reacquire all wrappers, verified readback |
| Pinned synthetic fixture | Clean immutable reusable seeds; fresh native scratch where supported |
| Own numbering | Native arrangePositions and check, separate durable semantic identity |
| Own production specification | Native XML/document generation and independent comparisons |
| One builder per furniture family | Compose compatible reusable components, retain adapters during migration |

Accepted baseline: Stage 14 implementation bb78da6a69674c09f056c5b907ef6bc8908466d5, CI #81, checkpoint 440b068; BAZIS-Mebelshchik 2026.12.3, API 9, embedded Node 22.14.0. Stage 10 real stdio worker; Stage 11 fixture-free output; Stage 12 actual native XML matched 13 panels and 174 panel-local bores, 40 bands, 16 veneers by count; native uncoated dimensions present, not approved. Stage 13 clean MOVENTO template reuse and numbering with durable identity. Stage 14 two hinged narrower variants (800/850 mm), 16 panels, 2 doors, 6 shelves, 12 hinge objects, 78 native fastener objects, 184 bores; intact Owner/ReTransform transfer, verified native save/reload and numbering. The counts apply to accepted reference variants only. Existing evidence is operator reports plus recorded comparisons, not a fresh native run by this architecture change.

Since adoption, Increment A has historical native acceptance for clean hinged depth and combined width/depth (b961648 / CI #85 and 790840a / CI #86). A compatible version-1 prepared two-module project layout and a version-2 bounded ordered row layout (2–4 sections, repeated assets, up to 8 registered sources, explicit local definition) exist. Native mixed composition is accepted for the explicit calibrated two-section policy at 74d2b60 / CI #136 (two gaps, 29 panels/358 bores each, original accuracy and anchor restored); original-setting mesh equivalence and broader layouts remain unverified. The integrity audit through e2d085c / CI #99 strengthened verification, publication, provenance and test gates. Subsequent simplification through 972531c / CI #104 consolidated preparation, direct single-width planning, publication/completion reports and the native scratch-job lifecycle without new native acceptance. [Status](status.md) is authoritative; [testing](testing.md) lists limitations. CI #108–109 verified the version-2 row layout and read-only local asset discovery with repeated instances, identity and artifact checks. The local library is currently an eligibility-checked view of existing accepted whole-module runs, not the general component/section/joint library or FurnitureProject schema described below.

Documented, not universally accepted: elastic transformation on all axes, nested elastic blocks, parametric sections, parametric joint schemes and automatic count adjustment, native shape and machining APIs, native document generation. Unknown: direct scripted export of all documents, general headless operation, concurrent native documents, multiple licensed instances, unattended recovery. Do not treat unknown as impossible or documented as tested. Check installed API/version and vendor references before selecting an operation.

## 3. Target layers and ownership

```text
Project inputs / engineer / AI
  -> High-level typed MCP tools
  -> FurnitureProject + constraints + composition
  -> Component library + ProductionProfile + vendor rules
  -> Deterministic project compiler (resolved plan)
  -> Existing local product worker / native adapter
  -> BAZIS native model and native production facilities
  -> Independent validation + versioned evidence
  -> Editable B3D + authorized documents + human approval
```

- AI interprets intent, proposes layouts, resolves ambiguity with the engineer, chooses from known capabilities; it does not invent hidden manufacturing facts or issue hundreds of individual panel calls.
- Design core owns semantic project structure, dimensions, topology, openings, constraints and component choices. Distinguish overall finished dimensions, carcass dimensions and usable openings; explicit units/frames, no ambiguous dimensional meaning.
- Compiler resolves compatible component versions, dependencies, assembly order, joints, materials and operations into an explicit reproducible plan. Validate before mutating; unsupported parameters produce useful diagnostics.
- BAZIS owns the native object graph, contours, feature geometry, fitting installation, calculated drilling, position arrangement and supported production output.
- Independent validator compares intent and physical/engineering expectations with native observation and saved/reloaded observation. Native output alone cannot certify itself.
- Persist project revision, plan, component versions, production profile revision, output digests and evidence locally. B3D remains the editable engineering deliverable; semantic project is the design-intent record. Detect changes made in ordinary BAZIS; do not silently overwrite manual edits. Define supported reconciliation and explicit conflicts before claiming round-trip editing.

## 4. Composition instead of product-family inheritance

MOVENTO is a drawer system, hinged is a front system; they are not mutually exclusive furniture types. Model a product as carcass, sections/openings, partitions, shelves, backs, plinths, tops, hanging rails, drawers, fronts, fittings and joints. Multiple products and sections can compose a room/order. Component contracts describe dimensions, local frame, attachment interfaces, clearances, compatible materials/thickness, dependencies, allowed parameter ranges and topology changes. Resolve shared walls/partitions, common joints and ownership explicitly; avoid double panels, duplicate holes, duplicated hardware and overlapping modules. Keep rigid hardware rigid.

Support fixed/relative section sizing with explicit resolution of panel thickness, clearances and remaining usable space. Add/change/remove contents and choose compatible hinge/runner systems independently. Include conventional, built-in, corner and multi-section construction; extend to angled, curved and machined details, worktops, cutouts, grooves, non-panel geometry and complex assemblies. Use native contours and machining, not mesh substitutes for manufacturable panels. Mesh preview is optional and cannot establish machining semantics.

## 5. Semantic project contract (proposed, not implemented)

```json
{
  "schemaVersion": 2,
  "productionProfile": "default",
  "product": {
    "type": "storage",
    "dimensionsMm": {"width": 1200, "height": 2400, "depth": 600},
    "carcass": {"construction": "standard", "material": "profile.carcassMaterial"},
    "sections": [
      {"id": "left", "width": {"fraction": 0.4}, "contents": [{"type": "hangingRail"}]},
      {"id": "right", "width": {"fraction": 0.6}, "contents": [
        {"type": "shelves", "count": 3},
        {"type": "drawers", "count": 3, "system": "blum.movento"}
      ]}
    ],
    "fronts": {"type": "hinged", "hingePolicy": "profile.standard"}
  }
}
```

Illustration only; not an approved construction or final wire schema. Resolve fractions against explicitly defined usable space, not blindly against overall width. Require stable semantic IDs, revision-aware edits, typed constraints and versioned inputs. Support requests such as widening a section, changing shelf/drawer counts, changing depth and fronts; rebuild affected components and dependencies, preserve unaffected intent and validate the entire result. Full rebuild from known intent is an acceptable first implementation; incremental mutation of an arbitrary manually edited B3D requires additional evidence. Keep existing width-only MCP calls backward compatible during migration.

## 6. Local component library

Extract intact reusable native seeds/fragments from authorized historical models; normalize local frame, identify roles, preserve native hierarchy, material/finish, hardware, calculated drilling, production flags and identity; verify clean save/reload and provenance. Register once, reuse independently of the full order. Where licensed available, use actual native parametric sections, catalog fragments and joint schemes; don't assume all catalogs are installed. Embedded hardware reuse does not establish fresh procurement/catalog binding. No separate Hettich/Blum software is required for the already accepted transfer route.

Library categories: carcasses; storage/wardrobe sections; shelf and hanging modules; fronts; MOVENTO/TANDEM and other drawer mechanisms; hinges, fittings; confirmed joint schemes; nonstandard native parts (radius, angle, groove, cutout, worktop). Each manifest records stable ID/version, kind, native asset digest and provenance, dimensions/parameter domain, roles and attachment interfaces, frame, permitted transformations, dependencies, material/finish and hardware identity, validation evidence, unresolved engineering conditions. Use role metadata rather than Russian names or a single hinge article at runtime. Reference-name matching can remain a bounded extraction adapter, not general business logic. Never commit private models, catalog binaries, local paths, private dimensions, tokens or production database content. New historical orders may enrich the library after explicit local selection, extraction and review; no automatic training on or uploading B3D.

## 7. Native strategies and shared adapter

Choose the shortest supported route per component, not a universal algorithm:
1. Reuse an intact, verified native component; preserve hidden/native assembly semantics.
2. Parameterize using native elastic planes, nested blocks, actual sections and schemes. Calculate expected change independently, constrain dimensions and preserve thickness, local directions, finish, rigid anchors and mating geometry.
3. Build unique geometry natively: panels, arcs/contours, custom grooves/cuts, assemblies, necessary explicit transforms and native fittings. Reject unsupported cases rather than pretend.

Extract only reusable operations with a real consumer, incrementally:
- Document: safe scratch create/load, lifecycle, save/publish/reload, re-resolve wrappers after load.
- Assembly: import/transfer/placement/composition, owner-local and global frames, native hierarchy.
- Panel: native geometry, contour, material, edges, face treatment, cuts/grooves.
- Elasticity: axes, planes, weights, constraints, size, rigid hardware anchoring.
- Hardware: actual fitting and section mount, connected fastener lookup and joint schemes.
- Geometry: explicit coordinate frames, bounds, local transformations, contact interfaces.
- Identity: stable semantic user properties independent of native UID/position.
- Production: native flags, positions, checking, approved document operations.
- Inspection: canonical actual model snapshot, geometry, drilling, finish, topology, materials, metadata.

Keep TypeScript and self-contained JavaScript native runtime; keep current MCP stdio/authenticated loopback. Do not wrap the entire API or move every file up front. Use the existing shared scratch-job lifecycle in product-worker.js and candidate publication in build-reference-movento.js, including completion reports. Reuse local-preparation.mjs and operator-common.ps1 for preparation. Avoid parallel implementations of the same technical responsibility; retain separate native geometry rules and independent verification where their behavior or evidentiary purpose differs. A new abstraction, mode or layer needs a concrete consumer and technical justification. Existing MOVENTO and hinged code remain working adapters/regression paths until replacements pass equivalent acceptance.

## 8. Connection topology, fittings and machining

Represent a joint between named mating panel surfaces/edges, its actual geometry, materials and intended connection. Choose a compatible production scheme and apply it with native fitting APIs. Investigate documented MountFurniture with MountParams.boxSize / datumMode.box for parametric sections, datumMode.joint and basePlane/basePoint for schemes, FindConnectedFasteners for topology. See vendor documentation linked in capability audit. Native scheme behavior with different joint lengths/counts and freshly mounted schemes needs actual acceptance. Do not fabricate parameter values or API calls. When supported, let native scheme adapt counts/spacing instead of duplicating the mechanism. Otherwise use validated bounded explicit placement rules, or report unsupported. Validate all affected panels and all drilling (including unexpected bores), contact, edge distance, depths, mode, orientations, hardware clearances, rigid geometry. Avoid cross-boundary drilling when extracting components; explicitly establish inter-component joints on composition. Do not equate fastener objects, drilling carriers or holes with procurement quantities.

## 9. ProductionProfile

Separate universal geometric constraints, manufacturer-specific compatibility/installation rules, and workshop practice. Version a local profile covering material database identity, core/finished thickness, face and edge treatments, cut/blank allowance policy, gaps and overlays, shelf supports, carcass joints (confirmats, minifix/Hettich, dowels, etc.), drawer/hinge rules and load limits, permitted fittings, machining limits/tolerances, manufacturing flags, numbering/grouping, documentation settings and procurement semantics. Unknown values stay unknown, not guessed defaults. Historical geometry is evidence for a specific construction, not automatic approval of all derived rules. Obtain engineering review of rules and actual material DB binding; no database mutation by default. Keep approved shop profile separate from synthetic fixtures.

## 10. High-level MCP contract

The table describes target capabilities. For the current inventory see the [MCP registrations](../src/mcp-server.ts). `bazis_plan_project` reads a locally prepared layout by `projectId`, `bazis_build_project` submits that layout and `bazis_get_job` reads stable status. The separate [measured workflow](measured-design.md) already offers bounded planning, edits, draft preparation, XML checks and drawing generation. The general semantic contract and the other names below remain proposals.

| Tool | Purpose |
| --- | --- |
| bazis_get_capabilities | Report actual available runtime, components, supported parameters and authorization |
| bazis_search_library | Discover local authorized components and compatibility |
| bazis_analyze_model | Extract native engineering semantics, relevant roles, constraints and evidence |
| bazis_plan_project | Validate intent and resolve a versioned plan without writes |
| bazis_build_project | Submit authorized complex native build |
| bazis_edit_project | Revision-aware semantic edits and validated rebuild |
| bazis_validate_project | Return scoped engineering and persistence evidence |
| bazis_export_project | Authorized native documentation release with verification |
| bazis_get_job | Read stable job status and results |

Keep low-level read/diagnostic tools and existing compatibility operations. Expose concise, typed capability/error contracts; no arbitrary script, paths or model mutation. Large build is one bounded job, not hundreds of calls. Expose plan/job identity, revision and evidence; when transport outcome is uncertain query original ID, no replacement job or uncertain retry. Reject same job ID with different resolved inputs (all dimensions, components, profile/revision, not just width). Separate planning from authorization and production approval.

## 11. Worker and safety

Generalize existing worker from one family/seed/width range to a locally authorized set of components and operations in a single sequential native session. Current product eight-job / one-hour scope and project two-job / one-hour scope are implementation policies, not BAZIS limits; any widened scope remains locally granted, bounded and reviewable. Preserve ordinary read-only bridge, loopback/token protection, private scratch isolation, exact file/digest validation, immutable originals, exclusive publication, durable status and no uncertain retries. No remote paths, arbitrary code, writes to original files or token leakage. Avoid separate operator approval for internal operations within an authorized job. Native synchronous work remains non-preemptible by JS; do not promise concurrent operations or cancellation. Reacquire wrappers after document loads. Verify before commit, after private candidate reload before publication, and after final reload; a fault or uncertain outcome quarantines job/session until reconciled, not an automatic retry. Preserve existing grant/interlock behavior while migrating; new scope requires local authorization and evidence.

Consider separate licensed BAZIS instance or Windows VM for independent working sessions only after checking actual capabilities/license and safe isolation; not an assumed feature. No infrastructure rewrite solely to enable a new furniture variation.

## 12. Native production output, not last-stage afterthought

Parallel track starting now: use native positioning, assembly flags, real XML, native drawings and available production commands. Investigate direct documented APIs, events and bounded standard UI commands if direct export is absent; avoid inventing headless export. Prefer one configured native export in a useful feature acceptance, do not request duplicate historical exports. Compare actual numbered B3D with native specification, finished and uncoated/blank sizes (presence != correctness), per-panel quantity, material IDs, edge/face treatment, all local bore fields, assembly hierarchy, procurement quantities, actual drawings, manufacturing data. Keep document configuration and revision tied to verified model. The first new composed product should aim to produce actual native specification and available drawings alongside its B3D; if not feasible, record exact blocker and continue the other track. PDF/DXF/CNC/cutting/estimate outputs depend on licensed installed facilities and verified production rules. Do not release machine-ready data without engineering approval; no guessed blanks or procurement totals.

## 13. Independent validation and acceptance

Separate desired intent, resolved plan, native observation before save, reopened observation, and actual documents. Use independent constraints/expected calculations, not a copy of the builder's output. Check dimensions/openings, panel orientation/contour/core and finished thickness, edge and face treatment, material identity, assembly membership and joints, collision/clearance and motion where supported, rigid hardware and supported load/spacing, complete bore coordinates/directions/diameters/modes/depths (through-mode semantics), absence of unexpected machining, durable role identity, native positions/production flags and file hashes. Compare semantic readback, not native UID equality; source unchanged. Check invariants for arbitrary composition; exact counts remain regressions for accepted seeds only. Geometry or native save/reload is not engineering approval. Keep `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` false for measured drafts. Record capability and evidence separately. Historical project workers report narrowly scoped native attachment checks for specific plans. Distinguish offline tests, CI, operator-reported native acceptance, independent file comparison and factory approval. Keep the targeted mutation gate, independent source-oracle checks, stateful runtime fault tests and durable evidence. Mesh fingerprints are conservative diagnostic/invariant evidence, not proof of exact solids. No profile-envelope waiver; unexplained native changes fail closed. See [testing](testing.md).

## 14. Repository evolution

Logical responsibilities: MCP, project intent/compiler, library, production rules, independent validation, runtime client, native transport/worker/operations/adapters and tests, scripts and documentation. These are responsibilities, not a required directory hierarchy or a mandate to add a separate layer for each. Use existing files first; extract common code alongside a real feature. Existing cabinet-plan and cabinet runtime preserve accepted synthetic baseline and reusable rules, drawer-plan contributes drawer rules, reference-plan evolves into component/compiler/oracles, MOVENTO and hinged runtime become compatibility adapters, product-worker generalizes, MCP remains stable during transition. Retire duplicated preparers, full historical-order loading on every job, family-specific hardcoded names and lab-only constraints from the production path only after replacements are accepted. Keep legacy tests, evidence and accepted fallback paths; do not delete useful prototypes prematurely.

## 15. End-to-end definition of success

The engineer supplies measurements, photos, technical sketches and requirements. The design assistant composes a compatible project, resolves unknowns and presents engineering decisions. BAZIS builds an editable model, and independent checks identify errors and unsupported conditions. The engineer can request semantic changes or edit in BAZIS. The approved revision receives coherent native specifications, part and assembly drawings, a hardware list and authorized manufacturing outputs.

On a real authorized order, compare design time, manual steps, rework and documentation quality with the usual process. Report speed gains only after measuring them. Deliver every roadmap item and record blockers.
