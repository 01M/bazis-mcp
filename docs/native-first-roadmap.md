# Native First V2 — required delivery roadmap

Owner approved the complete architecture on 2026-12-14. [Architecture](native-first-v2.md) is normative. Delivery runs in feature-sized increments A–E with production evidence and native capability verification alongside functional work. No checkbox is complete without appropriate evidence. [status.md](status.md) is the canonical implementation/acceptance matrix; [NEXT_SESSION.md](../NEXT_SESSION.md) prioritizes current work. Historical chronological logs live in [archive/status-history-2026-12.md](archive/status-history-2026-12.md) and [archive/native-results.md](archive/native-results.md).

## Current progress snapshot (2026-12-27)

**Stage 9 is in engineering review.** Use the existing [tall cabinet evidence](archive/native-results.md#tall-two-door-cabinet) and [open decisions](../NEXT_SESSION.md) without repeating the run. See [verified offline revisions](status.md#verified-offline-revisions) for CI and [decision evals](historical-property-coverage.md#agent-decision-evals) for interrupted work.

| Phase | Status | Evidence by scope | Key remaining gates |
| --- | --- | --- | --- |
| Integrity gate | **Ongoing** | Named source-only mutation failures on both Windows runtimes, AST verification, reloads, anchor recovery, XML and independent drawing checks | Extend seeded properties and mutations with each feature |
| **A — Foundation** | **Native baseline accepted** | Numbered legacy seeds and the universal `MeasuredDraft` workflow. The two `empty-seed` hosts restored their anchors and stopped cleanly after six models and one model respectively | Legacy height adaptation remains separate |
| **B — Native composition** | **Accepted for the tested variants** | Shared sections and doors, grooved backs, plinths, solid mitres, R1330 bend, calibrated resized fittings, paired cutouts, mirrored corners and upper lift fronts | Product-specific pins, physical lift mechanism, inter-module tie, loads and site fit. New kitchen and wardrobe features have offline evidence only |
| **C — Engineering & production profile** | **Partial** | GOST and shop checks, historical `.FDB` binding and strict XML for the four signed directions | Confirm exact stock, allowances, procurement, hinge loads and workshop rules. Resolve the [plate offset](measured-design.md#173l6100-plate-datum) for the actual fragment |
| **D — Design / edit / docs workflow** | **In progress** | MCP planning, edits, capture, revision checks and synthetic A3/A4, DXF and workshop schedules. `Run-ResidentBatch.mjs` accepts 1–8 distinct prepared IDs. Live batches include one and six measured IDs | Saved edits, physical print and licensed native outputs |
| **E — Real order & measured benefit** | **Stage 9 in progress** | Three reference models audited and two reconstructed in Stage 7.3. One later order passed both reloads and strict review of a witnessed export on `ba1e51a` | Review the actual hardware, site and drawings. Measure the full workflow and rework |

The [six live models](archive/native-results.md#resident-host-lifecycle-zero-root-seed--anchor-restoration-d1b0c3e) passed native reloads and pre-XML review on `d1b0c3e`. The original XML review stopped on an unsupported item. After the parser correction (`e754d19`), standalone strict XML passed on `193ab1a` for all six exports. The [single order](status.md#tall-magnetic-bindings) used one revision for preparation, execution and `Review-MeasuredBatch.mjs --require-xml --strict-zero-width`. All four approval flags (`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified`, `attachmentVerified`) remain `false`.

## Immediate cross-cutting gate — test and native evidence integrity

- [x] Detect targeted mutations in CI, enforce strict result and durable job evidence, provenance, independent bounded geometry and XML local drilling checks (expanded from `19/19` at CI #99 to `224/224` at `602292e`).
- [x] Run four source-only mutation shards per Windows runtime with isolated workers, clean baselines and exact failed-test attribution. Compare [current validation](testing.md#automated-gates) with [earlier Windows timings](archive/status-history-2026-12.md#timing-of-concurrent-windows-gates).
- [x] Implement candidate reload/publication/recovery gates, conservative mesh/groove/bevel verification and independent `Review-MeasuredBatch.mjs` / `Verify-MeasuredXml.mjs` acceptance (live-accepted across Stages 1–7.4 and Packages 1–2).
- [x] Consolidate shared preparation, native scratch-job lifecycle and publication including completion reports; wire `MeasuredDraft` into Resident Host with TypeScript AST formatting verification (`de4fe79`).
- [x] Resolve native MOVENTO mesh mismatch for the explicit calibrated two-section policy (`74d2b60` / CI #136) and verify universal composite `MOVENTO` runner mounting directly in `MeasuredDraft` (`E2`, `F1c`, `F2b`, Stage 7.3 desk, Package 1 credenza, Stage 7.2 dresser).
- [ ] Complete remaining legacy positive hinged/MOVENTO adapter harnesses where needed while keeping universal `MeasuredDraft` as the primary native path.

See [testing.md](testing.md).

## A — Common foundation with a new native feature

- [x] Define versioned semantic project/measured schemas, explicit `+Z` face-forward frames, micrometre dimensional chains and capability/GOST ranges while keeping legacy width/depth calls compatible (`measured-design.mjs`, `cabinet-plan.ts`).
- [x] Register clean numbered hinged/MOVENTO seeds and universal local `.f3d`/`.fr3d` catalog pins + `.FDB` workshop catalog binding (`workshop-catalog.mjs`, `Prepare-CatalogInspect.mjs`).
- [x] Share preparation, scratch lifecycle, candidate/published native reload, anchor recovery and Resident Host dispatch (`Prepare-MeasuredDraft.mjs --resident`, `Prepare-ResidentHost.mjs`, `Run-ResidentBatch.mjs`).
- [x] Expose universal measured planning, scoped lab preparation and closed XML verification in the typed MCP server (`src/mcp-server.ts`, 30 tools including variant comparison, order review and revision checks).
- [ ] Legacy full-height seed adaptation (blocked on historical reference straighteners unless replaced via universal `MeasuredDraft` construction).

## B — Native composition, not more product families

- [x] Verify native API 9 datum modes (`face=1`, `faceFace=2`, `faceButt=3`, `faceEdge=4`, `parallelFaces=5`, `box=6`), nested elastic `ObjectIsLimits` frames and calculated bore associations (`NewHoleDrilling`/`FindBodyInfo`).
- [x] Implement multi-module layouts, shared-carcass partitions (`sections`), plinths (`between-sides`/`under-sides`), `overlay`/`inset`/`grooved` (`AddCut`) backs, hinged doors, parametric `MOVENTO` drawers, rigid & composite fittings (`BLUM` hinges/MOVENTO/TIP-ON, `FLIPPER`, `PAD`, `TARGET J10`, D5) and `TAnimBlock3D` opening animation.
- [x] Combine hinged fronts, shelving, partitions, drawers, plinths, grooved backs and carcass joinery inside one universal `MeasuredDraft` pipeline with live BAZIS 2026.12.3 + closed XML acceptance (`F1c`, `F2b`, Stage 7.3/7.4, Package 1 `a8080b1`, Stage 7.2 `de4fe79`).
- [x] Recompute pinned external 71B3550, calibrated 70T3550 and FLIPPER sites from final panel faces across edits and both orientations. Retain manual overrides and reject automatic half-overlay mounting.
- [x] Resolve [calibrated TIP-ON, MOVENTO, PAD and TARGET J10](measured-design.md#additional-calibrated-bindings) offline from the final panel datums. Check the two front orientations with an independent survey, worker replay and XML.
- [x] Verify post-resize hardware on `resize-sections`, `resize-bottom` and `resize-400` with bore readback, both native reloads and witnessed closed XML. This covers 71B3550, FLIPPER, PAD, TARGET J10, 70T3550, bottom TIP-ON and MOVENTO 400 on those pins.
- [ ] Verify `tipSide` and `runner350` if needed. Resolve current magnetic clearance and remaining adjustment before reusing a historical mount. See [current blockers](status.md#active-native--shop-blockers).
- [x] Verify per-section doors (`sections[*].doors`) in a shared carcass after resizing from 900 to 920 mm.
- [ ] Live-verify `parallelFaces` inter-module tie mounting and closed XML with a real local `.f3d` tie on adjacent modules.
- [x] Plan rectangular built-ins with fillers, niche clearances, overhanging worktops and paired through cuts offline. Verify card geometry, synthetic reload and closed XML projections.
- [x] Verify aligned 400 × 350 mm through cuts in the 38 mm worktop and 16 mm roof in `built-in`, including native mesh and XML.
- [ ] Confirm real worktop support, sealing and fit on site.
- [x] Implement [90° measured corner assemblies](measured-design.md#two-walls-at-90-degrees) offline. Both hands and front signs use the existing planner, worker, hardware bindings, motion limits, editor, XML and drawing checks.
- [x] Verify `corner-left` (+Z/+X) and `corner-right` (−Z/−X) through both reloads and closed XML, including rotated runner bores, hinges, seam support and sink openings.
- [x] Compose [wall units and overhead tiers](measured-design.md#wall-units-and-lift-up-fronts) offline. Check local corner returns, upper widths, top-axis animation, ceiling and obstacle limits, chained edits, closed XML and projected symbols.
- [x] Observe upward `doorLift` playback on both corner variants, including whole and section fronts, with saved axes and reload evidence.
- [ ] Pin the actual lift mechanism and check mounting, drilling, force, linkage, wall support, anchoring, grips and installation.
- [x] Plan [modern kitchens](measured-design.md#modern-kitchen-construction), [LED and wardrobe equipment](measured-design.md#c1-lighting-and-wardrobe-equipment) offline. Verify new machining, fittings, installation and motion on the selected physical configuration before acceptance.
- [ ] Extend drawer and front systems as required by real orders.

## C — Engineering and production profile

- [x] Separate national standards (`ГОСТ 16371-2014`, `ГОСТ 13025.1-85`, `ГОСТ 2.302-68`), manufacturer hardware compatibility rules and caller-supplied `ProductionProfile` (`scripts/gost-rules.mjs`, `scripts/measured-fittings.mjs`).
- [x] Bind real workshop `.FDB` material names, codes and thicknesses read-only without DB writes (`scripts/workshop-catalog.mjs`, `Export-WorkshopCatalog.mjs`).
- [x] Check trimmed stock fit and separate exact catalog evidence from provisional name and gauge matches. Compare XML quantities through the object hierarchy, face layers in order and hardware by expected, auxiliary and foreign rows.
- [x] Calibrate `СписокКромок1..4` to left, right, top and bottom on the observed +Z, −Z, +X and −X frames. Keep unmatched assignments explicit.
- [x] Implement deterministic carcass joinery compilation (`measured-joinery.mjs`) and independent topological/bore/groove/collision verification.
- [x] Add opt-in `standard-rf`, 3D checks for opposing and crossing bores, measured four-bar linkage and shelf deflection calculations [offline](workshop-standards.md). Keep calculated sites separate from native bores.
- [x] Check [room constraints, installation, delivery and variant comparisons](measured-design.md#room-installation-and-delivery) offline. The [CPQ comparison](measured-design.md#physical-variant-comparison) reports physical quantities and risks for 2–5 variants. It does not calculate prices.
- [ ] Confirm real workshop `shop-profile.json` with the shop (sheet limits, min bandable blank size, enamel/blank allowances, unsupported span limits, preferred carcass & inter-module tie `.f3d` hardware).
- [ ] Complete real procurement/BOM validation, hinge load/spacing sign-off and human engineering approval (`engineeringApproved` remains `false`).

## D — Full design/edit/production workflow

- [x] Reuse [one order input](order-workflow.md#one-input-for-the-whole-order) from early checks through preparation and strict offline issue. Verify the complete path with synthetic package evidence. The real-order timing comparison remains open in E.

- [x] Create new multi-panel, multi-module and curved (`panelCurves` bend/round) products from measurements and requirements — not only historical seed resizes.
- [x] Compare supplied XML and recipe data with `Verify-MeasuredXml.mjs` and MCP `bazis_verify_measured_xml`. Use `Review-MeasuredBatch.mjs --require-xml --strict-zero-width` for strict review of the package, receipt and exact B3D bytes alongside that comparison. XML provenance still requires a witnessed closed export.
- [x] Keep the full private XML report after package and stability checks. Offer compact read-only plan, edit and drawing summaries without changing default results or verification.
- [x] Enable multi-draft native execution on one manually launched Resident Host (`Stage 7.2`, `de4fe79`).
- [x] Exercise [one prepared measured ID](operator-guide.md#one-real-order) offline and live on `ba1e51a` through the existing resident controls and strict review.
- [x] Add deterministic 2D ESKD (`ГОСТ 2.302-68` / `ГОСТ 2.104`) A3/A4 assembly albums, vertical cross-sections, module sheets with isometric callouts, deduplicated collision-free panel drilling cards, BOM/material/edge-band estimation, SVG/HTML(PDF) & layered DXF R12 export (`Generate-MeasuredDrawings.mjs`, MCP `bazis_generate_measured_drawings`, `bdff856`).
- [x] Generate separate material schedules, three projected views, grouped bore cards and verified guillotine Best Short Side Fit layouts with per-sheet summaries.
- [x] Edit measured intent in memory and compare compiled recipes. Preserve explicit openings and module depth scope. Share zone verdicts and explicit partial preparation between CLI and MCP.
- [x] Check actual panel bounds independently of niche dimensions and reject empty module views. The drawing CLI's `--layout compact-rd` adds a short A3 option for straight installations. The reviewed examples fit four sheets. Longer tables can continue. See [print conventions and limits](measured-design.md#workshop-drawings). Human visual and workshop acceptance remain open.
- [x] [Review manual edits](order-review.md) against verified receipt readback and optionally revised intent offline. Detect ordinal ambiguity and independent or conflicting fields without merging. Audit third-party panel and joint observations without a recipe.
- [x] [Issue and check a local revision](order-revision.md) with stable lineage, source measurements, versioned shop and catalog pins, fitting files and per-document reasons. Test both read-only MCP tools over stdio.
- [ ] Validate the new semantic and mesh observations and manual edits on a separately saved copy in a licensed native session. Confirm closed export provenance and any licensed native drawing or CNC output separately.

## E — Real order and measurable benefit (Stage 9)

- [x] Produce the editable `.b3d` and verify its closed `.xml` on one revision for the 3 mm air gap case (`ba1e51a`). Build and both reloads took 48 s.
- [x] Verify [measured donor transfer](archive/native-results.md#measured-donor-cabinet), both reloads and strict closed XML on `5957770a`. Engineering and shop review remain open.
- [ ] Complete the review of a representative previously unseen order from source measurements, photos and requirements through final drawings. Resolve 955.1008 contact and lower margin, 173L6100 pilot location, shelf supports and spare rows.
- [ ] Conduct full human furniture-engineer review (construction, clearances/load, stock/blank sizes, materials, hardware, procurement, drawings, machining); release only an approved revision.
- [ ] Measure actual commands, native launches, elapsed engineering time and rework versus manual workflow (no unmeasured speedup claims).
- [ ] Feed confirmed workshop rules and validated components back into the private shop profile and catalog manifest; record remaining feature gaps.

## Cross-cutting completion rules

Include [status](status.md) and [handoff](../NEXT_SESSION.md) in each feature commit. Verify the exact candidate with [Verify-CiRun.mjs](../scripts/Verify-CiRun.mjs) across sixteen Windows jobs, two test shards and six mutation shards per runtime (Node 22.14.0 and 26). The [CI gate](../scripts/ci-gate.mjs) allows `reuse` on a main push with complete same-SHA validation evidence in one attempt, or `docs` after checking a regular Markdown-only diff in the root or `docs/`. See [automated gates](testing.md#automated-gates).

Group genuinely new native checks into one revision-bound batch and retain accepted results. Keep private files, `.FDB`, `.f3d`, `.fr3d`, local paths, private hashes and tokens out of Git. Engineering and manufacturing approval require separate review.
