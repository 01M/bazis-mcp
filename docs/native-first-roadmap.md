# Native First V2 — required delivery roadmap

Owner approved the complete architecture on 2026-12-14. [Architecture](native-first-v2.md) is normative. Delivery runs in feature-sized increments A–E with production evidence and native capability verification alongside functional work. No checkbox is complete without appropriate evidence. [status.md](status.md) is the canonical implementation/acceptance matrix; [NEXT_SESSION.md](../NEXT_SESSION.md) prioritizes current work. Historical chronological logs live in [archive/status-history-2026-12.md](archive/status-history-2026-12.md) and [archive/native-results.md](archive/native-results.md).

## Current progress snapshot (2026-12-26)

| Offline scope | Exact validation revision | Windows CI | Tests | Mutations |
| --- | --- | --- | ---: | ---: |
| Shared section fronts | `5b9610951e4cd9349465358b0f4768ad84546721` | [51922037566](https://github.com/01M/bazis-mcp/actions/runs/51922037566) | 533/533 | 237/237 |
| Drawing views and sheet cuts | `ecd8d2671df97aa9b503f3a082b05ab539d34eab` | [51922831903](https://github.com/01M/bazis-mcp/actions/runs/51922831903) | 535/535 | 239/239 |
| Semantic editing, MCP tool 27 | `9cfb42f1b7a57d75e4e4c772bc5dd300debe3b97` | [51923389426](https://github.com/01M/bazis-mcp/actions/runs/51923389426) | 540/540 | 241/241 |
| Guillotine best short side fit and ESKD corrections | `358faa5d2b034bd23fa0ba790b108b785c378f6e` | [51925887457](https://github.com/01M/bazis-mcp/actions/runs/51925887457) | 545/545 | 255/255 |
| Built-in modules and through cuts | `c9179b818e3740ca7a11ba36cc4cdd382b2d9962` | [51927045267](https://github.com/01M/bazis-mcp/actions/runs/51927045267) | 553/553 | 265/265 |
| Zone verdicts, repeat edits, trimmed stock and physical dimensions | `8132428fd47c3941c3b12a68da4c47c3f08d62b6` | [validation 51931984131](https://github.com/01M/bazis-mcp/actions/runs/51931984131) · [main 51932272698](https://github.com/01M/bazis-mcp/actions/runs/51932272698) | 574/574 | 286/286 |
| Hierarchical XML, hardware inventory and catalog confidence | `f6e9890fa3a6c31bbbaf216ab643585f0c608dad` | [validation 51933049764](https://github.com/01M/bazis-mcp/actions/runs/51933049764) · [main 51933399530](https://github.com/01M/bazis-mcp/actions/runs/51933399530) | 586/586 | 306/306 |
| Panel-relative hinge and shelf support recalculation | `efea5a1732e98781aad6626c494adb32b2f71f6e` | [validation 51934409603](https://github.com/01M/bazis-mcp/actions/runs/51934409603) · [main 51934711658](https://github.com/01M/bazis-mcp/actions/runs/51934711658) | 604/604 | 325/325 |

| Phase | Status | Evidence by scope | Key remaining gates |
| --- | --- | --- | --- |
| Integrity gate | **Done (ongoing)** | `604/604` tests (`0` skipped), `325/325` source-only mutations on Windows Node `22.14.0` & `26` (`efea5a1`); AST-verified `host.js`, candidate/published reloads, anchor recovery, closed XML comparator, independent 2D drawing verifier | Keep extending seeded properties & mutations with every new feature |
| **A — Foundation** | **Accepted for universal `MeasuredDraft` + legacy seeds** | Clean MOVENTO & hinged width/depth seeds; universal `MeasuredDraft` generator (`c1e5df2` → `a8080b1`), `25` MCP tools (`9832e03`), Stage 7.2 Resident Host `MeasuredDraft` batch (`de4fe79`) | Optional legacy height-adaptor replacement; keep backward compatibility |
| **B — Native composition** | **Largely accepted** | Multi-module assemblies (`F1c`, `F2b`), shared-carcass partitions (`sections`), plinths (`between-sides`/`under-sides`), `overlay`/`inset`/`grooved` (`AddCut`) backs, hinged doors, `MOVENTO` drawers, 45° mitres (solid), `panelCurves` (`R1330` bent), carcass joinery (`PAD`/`TARGET J10`), `TAnimBlock3D` `+Z` animation | Native verification of per-section doors (`sections[*].doors`), live `parallelFaces` inter-module tie `.f3d` probe, corner assemblies and live worktop evidence |
| **C — Engineering & production profile** | **Partial (offline + `.FDB` live)** | Deterministic GOST 16371 / 13025 / 2.302 + `ProductionProfile` checks (`gost-rules.mjs`), real `.FDB` material catalog binding (`workshop-catalog.mjs`), hardware compatibility gates (`TIP-ON`/unsprung hinge/`MOVENTO ≤16 mm`), strict closed XML (`D1`, `E2`, `F1`, `F2b`, Stage 7.3/7.4, Package 1) | Signed-off real workshop `shop-profile.json`, blank/enamel allowances, preferred inter-module tie `.f3d`, procurement/load sign-off |
| **D — Design / edit / docs workflow** | **In progress** | Universal MCP plan/edit/prepare/XML/drawings tools (`src/measured-tools.ts`, `27` tools), single-launch Resident Host batch dispatch (`Run-ResidentBatch.mjs`), closed XML groove checks and ordered `ОблицовкаПласти1/2` layer comparisons, deterministic ESKD A3/A4 assembly albums, collision-free panel drilling cards, BOM & layered DXF (`bdff856`) | Reconciliation of manual BAZIS edits, optional native `.ldw`/CNC export evidence where licensed |
| **E — Real order & measured benefit** | **Next major gate (Stage 9)** | Three real customer reference models audited & two reconstructed (`Stage 7.3` bath & radius desk) with full hardware & closed XML | One unseen real customer order end-to-end with workshop sign-off and measured commands/launches/elapsed time/rework |

All four approval flags (`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified`, `attachmentVerified`) remain `false`.

## Immediate cross-cutting gate — test and native evidence integrity

- [x] Detect targeted mutations in CI, enforce strict result and durable job evidence, provenance, independent bounded geometry and XML local drilling checks (expanded from `19/19` at CI #99 to `224/224` at `602292e`).
- [x] Implement candidate reload/publication/recovery gates, conservative mesh/groove/bevel verification and independent `Review-MeasuredBatch.mjs` / `Verify-MeasuredXml.mjs` acceptance (live-accepted across Stages 1–7.4 and Packages 1–2).
- [x] Consolidate shared preparation, native scratch-job lifecycle and publication including completion reports; wire `MeasuredDraft` into Resident Host with TypeScript AST formatting verification (`de4fe79`).
- [x] Resolve native MOVENTO mesh mismatch for the explicit calibrated two-section policy (`74d2b60` / CI #136) and verify universal composite `MOVENTO` runner mounting directly in `MeasuredDraft` (`E2`, `F1c`, `F2b`, Stage 7.3 desk, Package 1 credenza, Stage 7.2 dresser).
- [ ] Complete remaining legacy positive hinged/MOVENTO adapter harnesses where needed while keeping universal `MeasuredDraft` as the primary native path.

See [testing.md](testing.md).

## A — Common foundation with a new native feature

- [x] Define versioned semantic project/measured schemas, explicit `+Z` face-forward frames, micrometre dimensional chains and capability/GOST ranges while keeping legacy width/depth calls compatible (`measured-design.mjs`, `cabinet-plan.ts`).
- [x] Register clean numbered hinged/MOVENTO seeds and universal local `.f3d`/`.fr3d` catalog pins + `.FDB` workshop catalog binding (`workshop-catalog.mjs`, `Prepare-CatalogInspect.mjs`).
- [x] Share preparation, scratch lifecycle, candidate/published native reload, anchor recovery and Resident Host dispatch (`Prepare-MeasuredDraft.mjs --resident`, `Prepare-ResidentHost.mjs`, `Run-ResidentBatch.mjs`).
- [x] Expose universal measured planning, scoped lab preparation and closed XML verification in the typed MCP server (`src/mcp-server.ts`, 27 tools including editing and drawings).
- [ ] Legacy full-height seed adaptation (blocked on historical reference straighteners unless replaced via universal `MeasuredDraft` construction).

## B — Native composition, not more product families

- [x] Verify native API 9 datum modes (`face=1`, `faceFace=2`, `faceButt=3`, `faceEdge=4`, `parallelFaces=5`, `box=6`), nested elastic `ObjectIsLimits` frames and calculated bore associations (`NewHoleDrilling`/`FindBodyInfo`).
- [x] Implement multi-module layouts, shared-carcass partitions (`sections`), plinths (`between-sides`/`under-sides`), `overlay`/`inset`/`grooved` (`AddCut`) backs, hinged doors, parametric `MOVENTO` drawers, rigid & composite fittings (`BLUM` hinges/MOVENTO/TIP-ON, `FLIPPER`, `PAD`, `TARGET J10`, D5) and `TAnimBlock3D` opening animation.
- [x] Combine hinged fronts, shelving, partitions, drawers, plinths, grooved backs and carcass joinery inside one universal `MeasuredDraft` pipeline with live BAZIS 2026.12.3 + closed XML acceptance (`F1c`, `F2b`, Stage 7.3/7.4, Package 1 `a8080b1`, Stage 7.2 `de4fe79`).
- [x] Recompute pinned external 71B3550, calibrated 70T3550 and FLIPPER sites from final panel faces across edits and both orientations. Retain manual overrides and reject automatic half-overlay mounting.
- [ ] Collect native post-resize evidence for the declared bindings, including pin-specific calibration, independent bore readback, both reloads and the closed specification.
- [x] Plan per-section doors offline (`sections[*].doors`) under shared top/bottom/partitions.
- [ ] Live-verify `parallelFaces` inter-module tie mounting and closed XML with a real local `.f3d` tie on adjacent modules.
- [x] Plan rectangular built-ins with fillers, niche clearances, overhanging worktops and paired through cuts offline. Verify card geometry, synthetic reload and closed XML projections.
- [ ] Verify paired cutouts on a licensed scratch model with native mesh, XML, support and actual site evidence.
- [ ] Extend composition to corner assemblies and additional drawer/front systems as required by real orders.

## C — Engineering and production profile

- [x] Separate national standards (`ГОСТ 16371-2014`, `ГОСТ 13025.1-85`, `ГОСТ 2.302-68`), manufacturer hardware compatibility rules and caller-supplied `ProductionProfile` (`scripts/gost-rules.mjs`, `scripts/measured-fittings.mjs`).
- [x] Bind real workshop `.FDB` material names, codes and thicknesses read-only without DB writes (`scripts/workshop-catalog.mjs`, `Export-WorkshopCatalog.mjs`).
- [x] Check trimmed stock fit and separate exact catalog evidence from provisional name and gauge matches. Compare XML quantities through the object hierarchy, face layers in order and hardware by expected, auxiliary and foreign rows.
- [ ] Calibrate the numbered XML edge slots to physical edges for each relevant local panel frame. Keep unmatched assignment explicit.
- [x] Implement deterministic carcass joinery compilation (`measured-joinery.mjs`) and independent topological/bore/groove/collision verification.
- [ ] Confirm real workshop `shop-profile.json` with the shop (sheet limits, min bandable blank size, enamel/blank allowances, unsupported span limits, preferred carcass & inter-module tie `.f3d` hardware).
- [ ] Complete real procurement/BOM validation, hinge load/spacing sign-off and human engineering approval (`engineeringApproved` remains `false`).

## D — Full design/edit/production workflow

- [x] Create new multi-panel, multi-module and curved (`panelCurves` bend/round) products from measurements and requirements — not only historical seed resizes.
- [x] Compare supplied XML and recipe data with `Verify-MeasuredXml.mjs` and MCP `bazis_verify_measured_xml`. Use `Review-MeasuredBatch.mjs --require-xml` to check the package, receipt and exact B3D bytes alongside that comparison. XML provenance still requires a witnessed closed export.
- [x] Enable multi-draft native execution on one manually launched Resident Host (`Stage 7.2`, `de4fe79`).
- [x] Add deterministic 2D ESKD (`ГОСТ 2.302-68` / `ГОСТ 2.104`) A3/A4 assembly albums, vertical cross-sections, module sheets with isometric callouts, deduplicated collision-free panel drilling cards, BOM/material/edge-band estimation, SVG/HTML(PDF) & layered DXF R12 export (`Generate-MeasuredDrawings.mjs`, MCP `bazis_generate_measured_drawings`, `bdff856`).
- [x] Generate separate material schedules, three projected views, grouped bore cards and verified guillotine Best Short Side Fit layouts with per-sheet summaries.
- [x] Edit measured intent in memory and compare compiled recipes. Preserve explicit openings and module depth scope. Share zone verdicts and explicit partial preparation between CLI and MCP.
- [x] Check actual panel bounds independently of niche dimensions and reject empty module views. Further work on custom cutting and rendering remains frozen.
- [ ] Reconcile manual BAZIS edits and establish native drawing/CNC export evidence where licensed.

## E — Real order and measurable benefit (Stage 9)

- [ ] Execute one unseen representative real customer order from real measurements/photos/requirements to editable native `.b3d` and closed verified `.xml`.
- [ ] Conduct full human furniture-engineer review (construction, clearances/load, stock/blank sizes, materials, hardware, procurement, drawings, machining); release only an approved revision.
- [ ] Measure actual commands, native launches, elapsed engineering time and rework versus manual workflow (no unmeasured speedup claims).
- [ ] Feed confirmed workshop rules and validated components back into the private shop profile and catalog manifest; record remaining feature gaps.

## Cross-cutting completion rules

Every increment adds working furniture capability, makes feature-sized atomic commits verified on both Windows CI runtimes (`Node 22.14.0` and `26`, including source-only mutations), and updates [status.md](status.md) and [NEXT_SESSION.md](../NEXT_SESSION.md). Never repeat already-accepted native scenarios merely to re-establish baseline; group genuinely new native checks into one revision-bound batch. Preserve privacy boundaries (zero customer files, `.FDB`, `.f3d`, private paths, hashes or tokens in Git) and never treat a passing test, matching SHA or screenshot as engineering/manufacturing approval.
