# BAZIS MCP

[![CI](https://github.com/01M/bazis-mcp/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/01M/bazis-mcp/actions/workflows/ci.yml)

Local MCP integration and deterministic engineering toolkit for **BAZIS-Mebelshchik** (observed environment: BAZIS 2026.12.3, Script API 9, embedded Node 22.14.0).

The goal is an AI-assisted furniture engineering workflow: move from measurements, sketches and customer requirements to editable native `.b3d` models, independent geometry/standards checks and verified production outputs — with final engineering release always approved by the human furniture engineer.

**Active branch:** `main` · **Architecture:** [Native First V2](docs/native-first-v2.md) · **Authoritative status:** [docs/status.md](docs/status.md) · **Current handoff:** [NEXT_SESSION.md](NEXT_SESSION.md) · **Docs index:** [docs/README.md](docs/README.md).

> Development software, not a certified production release. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false` until workshop `shop-profile.json` sign-off, blank allowances, procurement and human engineering approval are complete.

## Current capabilities and evidence

| Area | Current status |
| --- | --- |
| Read-only native inspection (MCP stdio → loopback bridge) | Native accepted (Protocol v3, single script-owning saved document) |
| Offline planning & GOST/shop checks (`bazis_plan_cabinet`, `bazis_plan_drawer`, `bazis_plan_furniture`, `bazis_check_production_rules`) | CI verified (`ГОСТ 16371-2014`, `ГОСТ 13025.1-85`, `ГОСТ 2.302-68`, shop `ProductionProfile`) |
| Universal measured-draft generator (`Inspect-Measured.mjs`, `Prepare-MeasuredDraft.mjs`, `bridge/measured-draft-runtime.js`, MCP `bazis_plan_measured_project` / `bazis_prepare_measured_draft`) | Native accepted in BAZIS 2026.12.3 / API 9 across Stages 1–7.4 and Package 1 (`a8080b1`): `+Z` face-forward orientation, mixed thicknesses, dual veneers, 4-edge PVC banding, `overlay`/`inset`/`grooved` (`AddCut` + `verifyGrooveMesh`) backs, `between-sides`/`under-sides` plinths, shared-carcass partitions (`sections`), 45° mitre bevels, general `panelCurves` (`bend` / `round`), `TAnimBlock3D` door/drawer animation, workshop `.FDB` catalog binding (`workshop-catalog.mjs`), rigid & composite `.f3d`/`.fr3d` catalog fittings (`BLUM` hinges/MOVENTO/TIP-ON, `FLIPPER`, `PAD`, `TARGET J10`, D5) and `UID -> Designation` restoration across `ArrangeObjects` |
| Resident Host `MeasuredDraft` batch execution (Stage 7.2) | Native accepted (`de4fe79`): single manual anchor launch, TypeScript AST verification of BAZIS-reformatted `host.js`, sequential 60-min TTL `--resident` dispatch via `Run-ResidentBatch.mjs`, automatic `anchor.b3d` restore and clean `stop.json` shutdown |
| Strict closed production XML verification (`Verify-MeasuredXml.mjs`, `Review-MeasuredBatch.mjs`, MCP `bazis_verify_measured_xml`) | Native accepted on genuine BAZIS 2026.12.3 exports (`D1`, `E2`, `F1`, `F2b`, Stage 7.3 bath/desk, Stage 7.4 joined bath, Package 1 grooved credenza `a8080b1`): 1-to-1 panel/band/bore/groove (`<СписокПазов>`) and hardware article checks, zero-width profile and duplicate detection |
| ESKD 2D assembly albums, collision-free panel drilling cards & BOM (`Generate-MeasuredDrawings.mjs`, MCP `bazis_generate_measured_drawings`) | Implemented / CI verified: GOST 2.302-68 scales, GOST 2.104 A3/A4 vector SVG, 1:1 printable HTML album (PDF), layered AutoCAD/BAZIS DXF R12, material/hardware BOM, deduplicated panel drilling cards with anti-collision dimension solver, independent zero-overlap verifier (`labelOverlaps: 0`, `outOfBounds: 0`) |
| Legacy single-family & shared-carcass workers (MOVENTO, hinged, calibrated mixed, v3–v5 shared carcass) | Historical native acceptance preserved as compatibility layer (see [docs/status.md](docs/status.md)) |

See [docs/status.md](docs/status.md) for exact commit SHAs, CI runs, tested scopes and open native/shop blockers.

## Architecture

```text
Engineer / AI (drawings, surveys, ambiguity)
  -> Deterministic planners & verifiers (src/, scripts/)
  -> TypeScript MCP server (stdio, 27 tools) -> loopback HTTP bridge (127.0.0.1:18765)
  -> BAZIS Script API 9 native runtime (bridge/)
  -> Authorized private scratch models -> native save, reload, XML & independent checks
```

BAZIS owns native geometry, elasticity, fitting mounting, calculated drilling, numbering and production exports. This repository owns typed intent, deterministic calculations, standards/shop rules, orchestration and independent readback verification.

The ordinary bridge is strictly read-only. Native writes require a locally prepared, expiring, bounded grant on private scratch copies — never customer originals, remote paths or arbitrary code.

## Repository layout

| Directory | Responsibility |
| --- | --- |
| `src/` | TypeScript MCP server (`mcp-server.ts`, 27 tools), measured MCP adapters (`measured-tools.ts`), loopback bridge client, strict response contracts and offline cabinet/drawer/furniture planners |
| `bridge/` | Self-contained JS runtimes executed inside BAZIS Script API 9 (`bazis-bridge.js`, `measured-draft-runtime.js`, `resident-host.js`, `catalog-inspect-runtime.js`, `product-worker.js`, `cabinet-runtime.js`, `project-composition.js`, probes) |
| `scripts/` | Deterministic planners & verifiers (`measured-design.mjs`, `measured-draft-plan.mjs`, `measured-fittings.mjs`, `measured-joinery.mjs`, `measured-xml-verify.mjs`, `workshop-catalog.mjs`, `panel-finish-geometry.mjs`, `opening-kinematics.mjs`, `gost-rules.mjs`, `mesh-collisions.mjs`, `catalog-fitting-check.mjs`), draft/host preparers & runners (`Prepare-MeasuredDraft.mjs`, `Prepare-ResidentHost.mjs`, `Run-ResidentBatch.mjs`, `Verify-MeasuredXml.mjs`, `Review-MeasuredBatch.mjs`), mutation runner (`MutationIntegrity.mjs`) and Windows operator helpers |
| `tests/` | Automated unit tests, seeded property suites (`fixtures/property.mjs`) and synthetic runtime/transport regressions |
| `fixtures/` | Tracked synthetic-only test fixtures (`.mjs`; customer binaries and private files remain ignored) |
| `docs/` | Architecture, acceptance evidence, API 9 observations, GOST coverage and `docs/archive/` for historical logs ([full index](docs/README.md)) |

## Setup and verification on Windows

Requirements: External Node `>=22.14.0`, npm and PowerShell 7 (`pwsh`). Use the same Windows user account for BAZIS and the local MCP server.

```powershell
npm ci
npm test
npm run test:mutations
pwsh -NoProfile -File .\scripts\New-BridgeToken.ps1
```

The bridge token is stored in the Windows user profile (`~/.bazis-mcp-token`), never in Git or MCP settings. CI runs `npm test` and `npm run test:mutations` on Windows Node `22.14.0` and `26` using synthetic fixtures only (never licensed BAZIS).

### Universal measured-draft workflow (private scratch outside Git)

```powershell
# 1. Optional: export workshop .FDB material strings to a private JSON catalog
node scripts/Export-WorkshopCatalog.mjs --fdb "C:\private\materials.fdb" --out "C:\private\workshop-materials.json"

# 2. Prepare a locally authorized resident draft package (all private paths outside Git)
node scripts/Prepare-MeasuredDraft.mjs --input "C:\private\order.json" --material-catalog "C:\private\workshop-materials.json" --catalog-manifest "C:\private\catalog.json" --joinery "C:\private\joinery.json" --animate --resident

# 3. Launch one dedicated Resident Host manually on its anchor.b3d, then dispatch & verify
node scripts/Prepare-ResidentHost.mjs --authorize
node scripts/Run-ResidentBatch.mjs "<host-dir>" "<measured-id-1>" "<measured-id-2>"
node scripts/Verify-MeasuredXml.mjs --recipe "<measured-dir>\recipe.json" --xml "<exported-closed.xml>" --receipt "<measured-dir>\receipt.json" --strict-zero-width
```

Full operator commands and safety rules: [docs/operator-guide.md](docs/operator-guide.md).

## Offline measured workflow

`sections[*].doors` accepts the structured `overlay-single-left`, `overlay-single-right` and `overlay-double` specifications. Give each section a stable ID. A single leaf in section `a` with its left edge hinged has panel ID `door-left-a`. Outer edges use the carcass boundary. Interior edges use the partition centreline with each leaf's perimeter gap deducted. Overlay fronts share thickness and stand-off. Inset drawers remain inside the opening. Enable `animateOpenings`, supply `frontEdgeBand` for four clipped edges, and use `kinematics.enforce` to reject swing or travel conflicts. Supply pinned composite fittings with explicit carrier, mounting position, article patterns and world bores. Plate direction, bore overlap and groove clearance are checked. Half-overlay hardware suitability still needs catalog and native evidence.

For `bazis_generate_measured_drawings` or CLI `--shop-profile`, an example stock profile is
```json
{"sheetSizeMm":[2800,2070],"kerfMm":4,"trimMm":10}
```
Dimensions are millimetres. Length is the sheet grain axis. The offline convention maps panel orientation 0 to local Y, 1 to X and 2 to free rotation. Set `grainByMaterial` keyed by exact material to `x`, `y` or `none` for explicit shop overrides. Confirm the convention with the workshop. Supply both kerf and per-side trim explicitly for real stock, as omitted allowances default to zero. First-fit decreasing area splits free rectangles by full-width strips, then crosscuts. The unoccupied share includes trim, kerf and reusable remnants. The estimate assumes rectangular blanks without bending allowances. SVG and DXF sheets are scaled drawings. No saw program or optimality certificate is generated.

### Editing a project

Call `bazis_edit_measured_project` with the same `measured` and compile options as `bazis_plan_measured_project` plus an ordered `operations` array. Example operations for an initially empty single opening of sufficient width are

```json
[
  {"op":"resize","moduleId":"r/base","width":1000,"height":800,"depth":480},
  {"op":"addSection","moduleId":"r/base","existingId":"left","section":{"id":"right","openingWidthMm":450,"shelfCount":1}},
  {"op":"addShelf","moduleId":"r/base","sectionId":"left"},
  {"op":"setDoors","moduleId":"r/base","sectionId":"left","doors":{"mode":"overlay-single-left","thicknessMm":16}},
  {"op":"setEdge","edge":{"thicknessMm":1}}
]
```

- Target `run/level` or `run/level/unit/id`. Width changes the run and its last affected opening. Height changes the shared level. Resize all affected runs in one batch to maintain total height. Depth is the overall envelope shared by all modules.
- `addShelf` and `removeShelf` change the count and redistribute affected clear heights equally to 0.001 mm. Height and plinth edits also redistribute openings. Adding a section takes width from the last one. `removeSection` returns the opening and partition to a neighbour.
- `addDrawer` takes `drawer`, `removeDrawer` takes `drawerId`. Set `doors`, `back`, `plinth` or `edge` to a specification or null with the matching set operation. `setMaterial` accepts `material` and optional full `panelId`. Complete material maps must match final identities and thicknesses. Explicit `addFitting` and `removeFitting` use `fitting` and `id`. Stale anchors fail validation.
- Reuse the returned `measured` and `options` for subsequent edits. Inspect `ok`, `constraints`, `compliance`, `kinematics` and `diff`. The diff groups panels, holes, grooves and hardware by added, removed, changed and unchanged. Hole and groove identities include the local operation index. The editor never writes files or updates an open model.

| Offline scope | Exact validation revision | Windows CI | Tests | Mutations |
| --- | --- | --- | ---: | ---: |
| Shared section fronts | `5b9610951e4cd9349465358b0f4768ad84546721` | [51922037566](https://github.com/01M/bazis-mcp/actions/runs/51922037566) | 533/533 | 237/237 |
| Drawing views and sheet cuts | `ecd8d2671df97aa9b503f3a082b05ab539d34eab` | [51922831903](https://github.com/01M/bazis-mcp/actions/runs/51922831903) | 535/535 | 239/239 |
| Semantic editing, MCP tool 27 | `9cfb42f1b7a57d75e4e4c772bc5dd300debe3b97` | [51923389426](https://github.com/01M/bazis-mcp/actions/runs/51923389426) | 540/540 | 241/241 |

## MCP tool groups (27 tools)

| Group | Tools |
| --- | --- |
| Offline planning & checks | `bazis_plan_cabinet`, `bazis_plan_drawer`, `bazis_plan_furniture`, `bazis_check_production_rules` |
| Measured draft, drawings & XML | `bazis_edit_measured_project`, `bazis_plan_measured_project`, `bazis_prepare_measured_draft`, `bazis_verify_measured_xml`, `bazis_generate_measured_drawings` |
| Read-only inspection | `bazis_ping`, `bazis_get_environment`, `bazis_get_model_info`, `bazis_get_model_tree`, `bazis_get_object`, `bazis_list_panels` |
| Scoped laboratory (legacy) | `bazis_create_panel_in_block`, `bazis_save_lab_model`, `bazis_build_prepared_cabinet`, `bazis_save_prepared_cabinet` |
| Product worker | `bazis_product_worker`, `bazis_plan_product`, `bazis_submit_product`, `bazis_product_job`, `bazis_shutdown_product_worker` |
| Prepared project | `bazis_plan_project`, `bazis_build_project`, `bazis_get_job` |

## Data privacy boundary

Keep all customer `.b3d` files, survey PDFs, photos, reference reports, catalog binaries, material databases, private paths, hashes and tokens strictly outside Git. Only sanitized source code, synthetic fixtures and anonymized evidence belong in this repository.
