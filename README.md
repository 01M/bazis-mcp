# BAZIS MCP

Local MCP integration and deterministic engineering toolkit for **BAZIS-Mebelshchik** (observed environment: BAZIS 2026.12.3, Script API 9, embedded Node 22.14.0).

The goal is an AI-assisted furniture engineering workflow: move from measurements, sketches and customer requirements to editable native `.b3d` models, independent geometry/standards checks and verified production outputs — with final engineering release always approved by the human furniture engineer.

**Active branch:** `main` · **Architecture:** [Native First V2](docs/native-first-v2.md) · **Authoritative status:** [docs/status.md](docs/status.md) · **Current handoff:** [NEXT_SESSION.md](NEXT_SESSION.md) · **Docs index:** [docs/README.md](docs/README.md).

> Development software, not a certified production release. `engineeringApproved` and `manufacturingBlankSizesVerified` remain `false` until shop material-DB binding, blank allowances, physical hardware procurement and human engineering sign-off are complete.

## Current capabilities and evidence

| Area | Current status |
| --- | --- |
| Read-only native inspection (MCP stdio -> loopback bridge) | Native accepted (Protocol v3, single script-owning saved document) |
| Offline planning (`bazis_plan_cabinet`, `bazis_plan_drawer`, `bazis_plan_furniture`) | Automated tests; geometry/intent drafts only |
| Measured elevation, compliance & native draft generator (`Inspect-Measured.mjs`, `Prepare-MeasuredDraft.mjs`) | Implemented / offline synthetic API 9 verified; micrometre chains, fractional shelves, removable shelf gap, veneers, GOST/shop compliance gate, bundled self-contained BAZIS API 9 runtime (`bridge/measured-draft-runtime.js`) with candidate/published reload and anchor restore; live native BAZIS run pending |
| Native MOVENTO (width) & hinged (width/depth) from clean seeds | Historical native acceptance; fixed reference topologies |
| Resident host multi-session native reuse | Historical native acceptance (`018d714`: 4 sessions / 8 jobs); manual anchor startup required |
| Calibrated two-section mixed composition (hinged + MOVENTO) | Historical native acceptance (`74d2b60`, CI #136) under explicit calibrated fine accuracy; original-setting equivalence and 3–4 mixed sections open |
| Shared carcass (open sections v3, calibrated dowel joints v4, outer hinged fronts v5, private rear16) | Historical native acceptance (`1cfab6e`, `1f49c68`, `d8659f6`, `d953d36`) on synthetic bare MDF16 stock |
| Native XML specification comparison & audit | Real export grouping reconciled (`2fd01d2` / `81de390`); offline XML audit flags zero-width profiles and cross-category duplicates (`scripts/xml-audit.mjs`) |
| Pure API 9 offline verifiers (mesh/bore collisions, `.f3d` collar/datum seating, 45° mitre-veneer mesh, mirrored `ArtPos`) | CI verified (`f464aea`, CI #202) with seeded properties and source-only mutation gates |
| GOST & shop `ProductionProfile` checks (`ГОСТ 16371-2014`, `ГОСТ 13025.1-85`, `ГОСТ 2.302-68`) | CI verified (`edd0e4b`, CI #204/#205: 398 tests, 85 mutations); wired into `Inspect-Measured.mjs` (`compliance-report.json`) and offline MCP tool `bazis_check_production_rules`; engineering sign-off remains manual |

See [docs/status.md](docs/status.md) for exact commit SHAs, CI runs, tested scopes and open native/shop blockers.

## Architecture

```text
Engineer / AI (drawings, surveys, ambiguity)
  -> Deterministic planners & verifiers (src/, scripts/)
  -> TypeScript MCP server (stdio) -> loopback HTTP bridge (127.0.0.1:18765)
  -> BAZIS Script API 9 native runtime (bridge/)
  -> Authorized private scratch models -> native save, reload & independent checks
```

BAZIS owns native geometry, elasticity, fitting mounting, calculated drilling, numbering and production exports. This repository owns typed intent, deterministic calculations, standards/shop rules, orchestration and independent readback verification.

The ordinary bridge is strictly read-only. Native writes require a locally prepared, expiring, bounded grant on private scratch copies — never customer originals, remote paths or arbitrary code.

## Repository layout

| Directory | Responsibility |
| --- | --- |
| `src/` | TypeScript MCP server (`mcp-server.ts`), loopback bridge client, strict response contracts and offline cabinet/drawer/furniture planners |
| `bridge/` | Self-contained JS runtimes executed inside BAZIS Script API 9 (`bazis-bridge.js`, `product-worker.js`, `resident-host.js`, `cabinet-runtime.js`, `measured-draft-runtime.js`, `project-composition.js`, probes) |
| `scripts/` | Deterministic offline verifiers (`mesh-collisions.mjs`, `catalog-fitting-check.mjs`, `panel-finish-geometry.mjs`, `gost-rules.mjs`, `xml-audit.mjs`, `measured-design.mjs`, `measured-draft-plan.mjs`), draft/worker preparers (`Prepare-MeasuredDraft.mjs`), mutation runner (`MutationIntegrity.mjs`) and Windows operator helpers |
| `tests/` | Automated unit tests, seeded property suites (`fixtures/property.mjs`) and synthetic runtime/transport regressions |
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

## MCP tool groups

| Group | Tools |
| --- | --- |
| Offline planning & checks | `bazis_plan_cabinet`, `bazis_plan_drawer`, `bazis_plan_furniture`, `bazis_check_production_rules` |
| Read-only inspection | `bazis_ping`, `bazis_get_environment`, `bazis_get_model_info`, `bazis_get_model_tree`, `bazis_get_object`, `bazis_list_panels` |
| Scoped laboratory (legacy) | `bazis_create_panel_in_block`, `bazis_save_lab_model`, `bazis_build_prepared_cabinet`, `bazis_save_prepared_cabinet` |
| Product worker | `bazis_product_worker`, `bazis_plan_product`, `bazis_submit_product`, `bazis_product_job`, `bazis_shutdown_product_worker` |
| Prepared project | `bazis_plan_project`, `bazis_build_project`, `bazis_get_job` |

## Data privacy boundary

Keep all customer `.b3d` files, survey PDFs, photos, reference reports, catalog binaries, material databases, private paths, hashes and tokens strictly outside Git. Only sanitized source code, synthetic fixtures and anonymized evidence belong in this repository.
