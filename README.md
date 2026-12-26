# BAZIS MCP

[![CI](https://github.com/01M/bazis-mcp/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/01M/bazis-mcp/actions/workflows/ci.yml)

Local MCP integration and deterministic engineering toolkit for **BAZIS-Mebelshchik** (observed environment: BAZIS 2026.12.3, Script API 9, embedded Node 22.14.0).

The goal is an AI-assisted furniture engineering workflow: move from measurements, sketches and customer requirements to editable native `.b3d` models, independent geometry/standards checks and verified production outputs — with final engineering release always approved by the human furniture engineer.

**Active branch:** `main` · **Architecture:** [Native First V2](docs/native-first-v2.md) · **Authoritative status:** [docs/status.md](docs/status.md) · **Current handoff:** [NEXT_SESSION.md](NEXT_SESSION.md) · **Docs index:** [docs/README.md](docs/README.md).

> Development software, not a certified production release. `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false` until workshop `shop-profile.json` sign-off, blank allowances, procurement and human engineering approval are complete.

## Current capabilities and evidence

**[90° measured kitchens and wardrobes](docs/measured-design.md#two-walls-at-90-degrees)** use the existing measured tools. Specify a return wall, both fillers, handle projections and required clearance. The planner closes both walls, turns the return, checks motion and lays out the worktop seam. Try the [synthetic corner](fixtures/corner.mjs) after `npm run build`. The [offline checks](docs/testing.md#corner-assemblies) cover both hands and both front signs. Native reopening, real hardware clearance and workshop acceptance remain open.

| Area | Current status |
| --- | --- |
| Read-only native inspection (MCP stdio → loopback bridge) | Native accepted (Protocol v3, single script-owning saved document) |
| [Existing order audit and manual edit review](docs/order-review.md) | Offline panel and joint findings from an API 9 reference. Compare a verified plan and receipt to a saved copy and optional revised plan. Native capture of the new fields still needs confirmation. |
| [Private order revisions](docs/order-revision.md) | Freeze an issued package, survey, questions, inputs and document hashes. Explain model, receipt, XML and drawing staleness separately. |
| Offline planning & GOST/shop checks (`bazis_plan_cabinet`, `bazis_plan_drawer`, `bazis_plan_furniture`, `bazis_check_production_rules`) | CI verified (`ГОСТ 16371-2014`, `ГОСТ 13025.1-85`, `ГОСТ 2.302-68`, shop `ProductionProfile`) |
| Universal measured-draft generator (`Inspect-Measured.mjs`, `Prepare-MeasuredDraft.mjs`, `bridge/measured-draft-runtime.js`, MCP `bazis_plan_measured_project` / `bazis_prepare_measured_draft`) | Historical native cases in BAZIS 2026.12.3 / API 9 across Stages 1–7.4 and Package 1 (`a8080b1`): `+Z` face-forward orientation, mixed thicknesses, dual veneers, 4-edge PVC banding, `overlay`/`inset`/`grooved` (`AddCut` + `verifyGrooveMesh`) backs, `between-sides`/`under-sides` plinths, shared-carcass partitions (`sections`), 45° mitre bevels, specific `panelCurves` cases (`bend` / `round`), `TAnimBlock3D` door/drawer animation, workshop `.FDB` catalog binding (`workshop-catalog.mjs`), rigid & composite `.f3d`/`.fr3d` catalog fittings (`BLUM` hinges/MOVENTO/TIP-ON, `FLIPPER`, `PAD`, `TARGET J10`, D5) and `UID -> Designation` restoration across `ArrangeObjects` |
| Resident Host `MeasuredDraft` batch execution (Stage 7.2) | Native evidence at `de4fe79` covers a single manual anchor launch, TypeScript AST verification of BAZIS-reformatted `host.js`, sequential 60-min TTL `--resident` dispatch via `Run-ResidentBatch.mjs`, automatic `anchor.b3d` restore and clean `stop.json` shutdown |
| Strict closed production XML verification (`Verify-MeasuredXml.mjs`, `Review-MeasuredBatch.mjs`, MCP `bazis_verify_measured_xml`) | The earlier verifier was accepted on genuine BAZIS 2026.12.3 exports (`D1`, `E2`, `F1`, `F2b`, Stage 7.3 bath/desk, Stage 7.4 joined bath, Package 1 grooved credenza `a8080b1`): 1-to-1 panel/band/bore/groove (`<СписокПазов>`) and hardware article checks, zero-width profile and duplicate detection |
| ESKD 2D assembly albums, collision-free panel drilling cards & BOM (`Generate-MeasuredDrawings.mjs`, MCP `bazis_generate_measured_drawings`) | Implemented / CI verified: GOST 2.302-68 scales, GOST 2.104 A3/A4 vector SVG, 1:1 printable HTML album (PDF), layered AutoCAD/BAZIS DXF R12, material/hardware BOM, deduplicated panel drilling cards with anti-collision dimension solver, independent zero-overlap verifier (`labelOverlaps: 0`, `outOfBounds: 0`) |
| Legacy single-family & shared-carcass workers (MOVENTO, hinged, calibrated mixed, v3–v5 shared carcass) | Historical native acceptance preserved as compatibility layer (see [docs/status.md](docs/status.md)) |

The current admission protocol, role-aware recipes, sampled motion limits and new drawing checks have offline coverage. Earlier native runs apply to their recorded revisions. A resident batch still requires a verified numbered hinged or MOVENTO anchor, including when every requested job uses MeasuredDraft.

See [docs/status.md](docs/status.md) for exact commit SHAs, CI runs, tested scopes and open native/shop blockers.

## Architecture

```text
Engineer / AI (drawings, surveys, ambiguity)
  -> Deterministic planners & verifiers (src/, scripts/)
  -> TypeScript MCP server (stdio, 29 tools) -> loopback HTTP bridge (127.0.0.1:18765)
  -> BAZIS Script API 9 native runtime (bridge/)
  -> Authorized private scratch models -> native save, reload, XML & independent checks
```

BAZIS owns native geometry, elasticity, fitting mounting, calculated drilling, numbering and production exports. This repository owns typed intent, deterministic calculations, standards/shop rules, orchestration and independent readback verification.

The ordinary bridge is strictly read-only. Native writes require a locally prepared, expiring, bounded grant on private scratch copies — never customer originals, remote paths or arbitrary code.

## Repository layout

| Directory | Responsibility |
| --- | --- |
| `src/` | TypeScript MCP server (`mcp-server.ts`, 29 tools), measured MCP adapters (`measured-tools.ts`), loopback bridge client, strict response contracts and offline cabinet/drawer/furniture planners |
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

For mutation concurrency and the one-worker fallback see [the test guide](docs/testing.md#automated-gates).

### Universal measured-draft workflow (private scratch outside Git)

Choose the execution route when preparing the package. Standalone uses its own start model and script. `--resident` binds the grant to the host and a clean revision for at most 60 minutes. Never run its copy of `Build-MeasuredDraft.js` manually. Both routes require the pinned synthetic fixture. The host also needs a verified numbered hinged or MOVENTO anchor source, even for an all-measured batch. Check availability with `./scripts/MoventoBatch.ps1 -Action Library`. No customer document can serve as a substitute.

The following commands show separate steps for an authorized run. Prepare two distinct drafts for a batch. Restore the host anchor after each, then export one closed XML per package for final review.

```powershell
# 1. Optional: export workshop .FDB material strings to a private JSON catalog
node scripts/Export-WorkshopCatalog.mjs --fdb "C:\private\materials.fdb" --out "C:\private\workshop-materials.json"

# 2. Prepare a locally authorized resident draft package (all private paths outside Git)
node scripts/Prepare-MeasuredDraft.mjs --input "C:\private\order.json" --material-catalog "C:\private\workshop-materials.json" --catalog-manifest "C:\private\catalog.json" --joinery "C:\private\joinery.json" --animate --resident

# 3. Prepare one host. Open its private anchor.b3d and run its generated host.js once.
node scripts/Prepare-ResidentHost.mjs --authorize
# After the manual launch and readiness handshake
node scripts/Run-ResidentBatch.mjs "<host-dir>" "<measured-id-1>" "<measured-id-2>"
# After closing the host and exporting XML from each closed model
node scripts/Review-MeasuredBatch.mjs "<measured-dir-1>" "<measured-dir-2>" --require-xml --strict-zero-width
```

A draft receipt proves restoration of its start document. Resident review separately requires the host completion and independent acceptance records. Failed or uncertain sessions stay consumed. `Verify-MeasuredXml.mjs` compares supplied data only. See the [operator guide](docs/operator-guide.md) for admission, shutdown and review.

## Offline measured workflow

New CLI and MCP plans use `+Z` by default. Choose `--front-minus-z` or `frontFacing: "-Z"` for the older transfer view. Inspect `verdict.zones` for every module. Survey overruns, out-of-range allowances and motion conflicts block preparation. A planned subset with unresolved or preview-only zones needs `--allow-partial` or `allowPartial: true` and still reports `ok: false`.

Use [panel-relative hardware bindings](docs/measured-design.md#panel-relative-hardware-bindings) to resize pinned 71B3550 or calibrated 70T3550 hinges, FLIPPER supports, TIP-ON 956A1002, MOVENTO 760H3500S / 760H4000S and bottom PAD / top TARGET J10 joints. Edits recalculate sites and drilling from the finished faces in both orientations. Unsupported thicknesses, uncalibrated runner depths and sprung hinges on magnetic doors fail closed. Keep manual placements explicit. The new combinations have offline coverage and still need native and engineering checks.

Set `compact: true` for a [summary](docs/measured-design.md#compact-mcp-results) from `bazis_plan_measured_project`, `bazis_edit_measured_project` or `bazis_generate_measured_drawings`. Read the verdict, outstanding questions, discrepancies and truncation flag. Plan and edit also return `draftHandle`, `revision` and `measuredSha256`. Pass the latest handle to edit, prepare, drawings or XML verification in the same session. Keep a full copy for use after restart or eviction. Rendering drawing files requires the full response.

For a kitchen with many modules see [inventory and motion limits](docs/measured-design.md#large-measured-orders) and [synthetic timings](docs/testing.md#synthetic-scale-checks). The 24-unit checks include a 552-panel drawer layout and a separate 576-support assembly.

The [batch review](docs/measured-design.md#private-xml-reports) above now retains the full XML comparison beside the packages. Use its `xmlReport` reference for diagnosis without running a second comparator. Keep the new report directories private.

The strengthened [XML and catalog checks](docs/measured-design.md#scope-of-the-measured-xml-and-catalog-checks) report unknown edge mapping as `edgeSideStatus: "unmapped"`. A successful provisional lookup leaves `materialCatalogVerified: false`. Only exact names, articles and explicit thicknesses can set that flag. These changes have offline evidence only.

`sections[*].doors` accepts the structured `overlay-single-left`, `overlay-single-right` and `overlay-double` specifications. Give each section a stable ID. A single leaf in section `a` with its left edge hinged has panel ID `door-left-a`. Outer edges use the carcass boundary. Interior edges use the partition centreline with each leaf's perimeter gap deducted. Overlay fronts share thickness and stand-off. Inset drawers remain inside the opening. Enable `animateOpenings`, supply `frontEdgeBand` for four clipped edges, and inspect motion conflicts in the verdict. For nonstandard mounts supply pinned composite fittings with explicit carrier, mounting position, article patterns and world bores. Plate direction, bore overlap and groove clearance are checked. Half-overlay hardware suitability still needs catalog and native evidence.

Use a fresh output directory for each [drawing album](docs/operator-guide.md#35-eskd-2d-drawing-album-panel-drilling-cards--dxf-export-offline). The CLI publishes one revision at a time. A blocked or partial drawing pack is diagnostic and returns exit code 2 even if every sheet passed its layout checks.

For `bazis_generate_measured_drawings` or CLI `--shop-profile`, an example stock profile is
```json
{"sheetSizeMm":[2800,2070],"kerfMm":4,"trimMm":10}
```
Dimensions are millimetres. Length is the sheet grain axis. The offline convention maps panel orientation 0 to local Y, 1 to X and 2 to free rotation. Set `grainByMaterial` keyed by exact material to `x`, `y` or `none` for explicit shop overrides. Confirm the convention with the workshop. Supply both kerf and per-side trim explicitly for real stock, as omitted allowances default to zero. The planner sorts blanks by decreasing area, uses guillotine Best Short Side Fit across free rectangles and legal orientations, and chooses the split retaining the larger continuous remnant. Set `"grain":"none"` for a solid finish. Per-material overrides take precedence. Each map reports sheet number, material, quantity, utilisation, waste, kerf and trim. The unoccupied share includes trim, kerf and reusable remnants. The estimate assumes rectangular blanks without bending allowances. SVG and DXF sheets are scaled drawings. No saw program or optimality certificate is generated.

### Built-in cabinets

A measured level or unit reserves the **installed envelope**. For a 1000 × 900 × 620 mm space use this `cabinet` object.

```json
{
  "panelThicknessMm": 16, "shelfCount": 0, "depthMm": 560,
  "niche": {
    "widthMm": 1000, "depthMm": 620, "leftGapMm": 2, "rightGapMm": 3,
    "frontGapMm": 5, "rearGapMm": 5
  },
  "fillers": [
    {"side": "left", "widthMm": 45},
    {"side": "right", "widthMm": 30, "setbackMm": 8}
  ],
  "countertop": {
    "thicknessMm": 38, "leftMm": 20, "rightMm": 40, "frontMm": 35, "rearMm": 15,
    "cutouts": [
      {"id": "sink", "xMm": 150, "frontMm": 110, "widthMm": 400, "depthMm": 350, "clearanceBelowMm": 150}
    ]
  }
}
```

The measured compiler subtracts the larger of filler width and worktop projection on each side, plus explicit wall gaps. Here the carcass is 910 × 862 × 560 mm. The lower-level `planCabinet` API takes these **carcass** dimensions directly. Overhangs are relative to carcass edges. Front and rear projection include the larger of the actual panel projection and the worktop overhang. Omitted projections and gaps are zero. Optional filler thickness defaults to the carcass thickness. Setback is measured inward from the carcass front. Dimensions for these installation fields are integer millimetres.

The `niche` constraint reports the outermost panels on each side in `wallPanels`. Width and depth must close exactly. The module sheet measures the physical panel bounds (610 mm deep here) and reports the 620 mm niche and 5 mm clearances separately. Compliance checks usable `sheetSizeMm` after per-edge trim before cutting. This models a rectangular niche with parallel walls. It does not measure wall bow, plumbing, skirting, strength or actual site fit.

A rectangular cutout starts at `xMm` from the worktop left and `frontMm` from its front. Each cut passes through the worktop and the roof below. Keep it inside the roof, clear of the sides, partitions, other slots and front edge finish. Specify `clearanceBelowMm` for the required unobstructed depth below the roof. Omission checks the opening only. A complete sink or appliance body needs separate clearance and engineering review. Cut panels require an unveneered rectangular substrate without mitres. The XML comparison expects a free-form operation, its encoded position and size, name, length and explicit section dimensions. Native export and mesh behaviour still need verification.

Use `setFillers`, `setCountertop` and `setNiche` with `moduleId` and the corresponding lowercase field, or null to remove. Editing keeps the outer envelope fixed, adjusts the last section width and recomputes affected shelf heights and carcass depth. Supply a matching niche when resizing a reserved space. The editor cannot alter site measurements silently.

### Editing a project

Call `bazis_edit_measured_project` with a `draftHandle` or with the original `measured` and compile options, plus an ordered `operations` array. Example operations for an initially empty single opening of sufficient width are

```json
[
  {"op":"resize","moduleId":"r/base","width":1000,"height":800,"depth":480},
  {"op":"addSection","moduleId":"r/base","existingId":"left","section":{"id":"right","openingWidthMm":450,"shelfCount":1}},
  {"op":"addShelf","moduleId":"r/base","sectionId":"left"},
  {"op":"setDoors","moduleId":"r/base","sectionId":"left","doors":{"mode":"overlay-single-left","thicknessMm":16}},
  {"op":"setEdge","edge":{"thicknessMm":1}}
]
```

- Target `run/level` or `run/level/unit/id`. Width changes the run and its last affected opening. Height changes the shared level. Resize all affected runs in one batch to maintain total height. A depth resize changes only its target module by default. Specify `scope: "project"` with `depth` to apply the envelope delta to every module.
- `addShelf` and `removeShelf` change the count and redistribute affected clear heights equally to 0.001 mm. Height edits preserve explicit lower openings and adjust the upper one. Automatically spaced shelves remain automatic. Repeating the same height yields an empty diff. Adding a section takes width from the last one. `removeSection` returns the opening and partition to a neighbour.
- `addDrawer` takes `drawer`, `removeDrawer` takes `drawerId`. Set `doors`, `back`, `plinth` or `edge` to a specification or null with the matching set operation. `setMaterial` accepts `material` and optional full `panelId`. Complete material maps must match final identities and thicknesses. A new shelf can receive its own material within the same batch. Explicit `addFitting` and `removeFitting` use `fitting` and `id`. Stale anchors fail validation.
- Use `addHardwareBinding` with `binding` or `removeHardwareBinding` with `id`. A named `manualSites` override preserves the pin and bore pattern. A fully manual fitting can replace a removed group.
- Reuse the returned `measured` and `options` for subsequent edits. Inspect `ok`, `constraints`, `compliance`, `kinematics` and `diff`. The diff groups panels, holes, grooves and hardware by added, removed, changed and unchanged. Hole and groove identities include the local operation index. The editor never writes files or updates an open model.

See the [verified revisions, both Windows runs and mutation totals](docs/status.md#verified-offline-revisions) for offline evidence.

## Review a saved order

Run `node scripts/Review-Order.mjs COPY.b3d reference.json --compact` for a third-party order. Add `recipe.json receipt.json` before the flag for a measured order. Add the next compiled recipe as the last file for a three-way comparison. Use the [capture and comparison guide](docs/order-review.md). Missing observations and ambiguous keys require review. Position numbers never select a part.

Use [OrderRevision.mjs](docs/order-revision.md) to issue a private passport into a new directory. After edits, check the same passport against the current inputs and saved copy. Keep the original package intact. Both new MCP tools accept in-memory objects and support `compact: true`. Only the local CLI checks actual file bytes.

## MCP tool groups (29 tools)

The default stdio command `node dist/server.js` registers all 29 tools. Use `node dist/server.js --profile=measured` or set `BAZIS_MCP_PROFILE=measured` for seven measured and order tools. A command-line profile overrides the environment. Use `--profile=full` to select all tools explicitly. The smaller profile includes scoped preparation and still requires `authorizeLocalLabWrite: true` on every write.

| Group | Tools |
| --- | --- |
| Offline planning & checks | `bazis_plan_cabinet`, `bazis_plan_drawer`, `bazis_plan_furniture`, `bazis_check_production_rules` |
| Read-only order review | `bazis_review_order`, `bazis_check_order_revision` |
| Measured draft, drawings & XML | `bazis_edit_measured_project`, `bazis_plan_measured_project`, `bazis_prepare_measured_draft`, `bazis_verify_measured_xml`, `bazis_generate_measured_drawings` |
| Read-only inspection | `bazis_ping`, `bazis_get_environment`, `bazis_get_model_info`, `bazis_get_model_tree`, `bazis_get_object`, `bazis_list_panels` |
| Scoped laboratory (legacy) | `bazis_create_panel_in_block`, `bazis_save_lab_model`, `bazis_build_prepared_cabinet`, `bazis_save_prepared_cabinet` |
| Product worker | `bazis_product_worker`, `bazis_plan_product`, `bazis_submit_product`, `bazis_product_job`, `bazis_shutdown_product_worker` |
| Prepared project | `bazis_plan_project`, `bazis_build_project`, `bazis_get_job` |

## Data privacy boundary

Keep all customer `.b3d` files, survey PDFs, photos, reference reports, catalog binaries, material databases, private paths, hashes and tokens strictly outside Git. Only sanitized source code, synthetic fixtures and anonymized evidence belong in this repository.
