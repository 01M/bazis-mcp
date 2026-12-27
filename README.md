# BAZIS MCP

[![CI](https://github.com/01M/bazis-mcp/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/01M/bazis-mcp/actions/workflows/ci.yml)
[Quick start](#quick-start-on-windows) · [Operator guide](docs/operator-guide.md) · [Evidence and blockers](docs/status.md) · [Documentation](docs/README.md) · [Next session](NEXT_SESSION.md)

Plan furniture from measurements, build an editable `.b3d` in BAZIS-Mebelshchik and compare the reopened model and closed specification XML with the design. The local MCP server exposes planning, inspection and review tools. BAZIS owns the geometry, fitting installation, drilling, numbering and native exports.

**Stage 9 is in engineering review.** The [two-door cabinet](docs/archive/native-results.md#tall-two-door-cabinet) passed native readback and XML checks. Strike contact, hinge drilling, shelf supports and site dimensions still need review. On `main` all four measured release flags remain `false` — `engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified`.

## Current capabilities and evidence

The [acceptance matrix](docs/status.md) records the evidence at `1381f02`. Native results apply to the listed variants in BAZIS 2026.12.3, Script API 9, embedded Node 22.14.0. Offline checks use synthetic data or compare existing artifacts.

| Scope | What was verified | Evidence |
| --- | --- | --- |
| [Native inspection and construction](docs/status.md#legacy-accepted-native-baseline-2026-12-14--2026-12-16) | Read-only protocol v3, numbered MOVENTO and hinged variants, shared carcasses and calibrated mixed layouts. Measured drafts also cover grooved backs, plinths, solid mitres, curved panels and pinned fittings. | Native, scoped by [revision](docs/status.md#universal-measured-draft-acceptance-matrix-bazis-2026123--script-api-9) |
| [Six empty-seed models](docs/archive/native-results.md#accepted-live-scenarios-6-models-104-panels-113-bands-6-through-cutouts-27-fittings-96-bores-12-animated-blocks) | Built-in with paired cuts, three hardware resizes and two mirrored 90° kitchens with lift fronts. All six reopened, the host restored the anchor and stopped cleanly. | Native `d1b0c3e`. Standalone strict XML passed 6/6 on `193ab1a` after the parser fix. |
| [Single empty-seed cabinet](docs/status.md#tall-magnetic-bindings) | 1106 × 1205 × 220 mm, 3 mm front air gap, 9 panels, 24 fittings and 72 native bores. Build and two reloads took 48 s. Both leaves moved and the closed export had zero warnings. | Native and strict batch XML on `ba1e51a` |
| [Modern kitchens](docs/measured-design.md#modern-kitchen-construction) | Worktop rails, Gola profiles, dishwasher spans, ventilated appliance bays, motion and machining checks | Offline |
| [Survey, installation, delivery and CPQ](docs/measured-design.md#room-installation-and-delivery) | Room limits, delivery and erection clearances. Compare 2–5 variants by quantities, storage and risks. No pricing. | Offline |
| [LED and wardrobe equipment](docs/measured-design.md#c1-lighting-and-wardrobe-equipment) | Channels, cable routes, drivers, rails and moving clearances | Offline |
| [Workshop rules](docs/workshop-standards.md) | Opt-in `standard-rf` records applied defaults. Checks include opposing and crossing bores in 3D, hinge clearances, optional measured four-bar linkage and shelf deflection. | Offline, subject to actual hardware and material data |
| [Drawings and cutting](docs/measured-design.md#workshop-drawings) | Detailed A3/A4 albums, drilling cards, BOM, sheet layouts and DXF R12. `--layout compact-rd` produced four landscape A3 sheets in the straight examples. Additional sheets can carry overflow or diagnostics. | Offline checks and [visual review](docs/archive/workshop-replays.md) of synthetic albums |
| [Edit review](docs/order-review.md) and [order revisions](docs/order-revision.md) | Compare a saved copy with intent and verified readback. Identify stale documents and ambiguous part identities. | Offline. Separate native saved-copy check remains open. |

## Quick start on Windows

Use PowerShell 7, npm and external Node.js ≥ 22.14.0. From the repository root, install dependencies and run the offline checks.

```powershell
npm ci
npm test
npm run test:mutations
```

`npm test` builds the server. For a [measured design](docs/measured-design.md), set `BAZIS_ORDER` to a private input JSON file and `BAZIS_REVIEW` to a new output directory outside Git. Inspect the verdict for every zone before preparing a model.

```powershell
node scripts/Inspect-Measured.mjs "$env:BAZIS_ORDER" "$env:BAZIS_REVIEW"
```

### Resident Host for one or more drafts

1. For an authorized native run, follow [one real order](docs/operator-guide.md#one-real-order). Save one empty model, set `BAZIS_EMPTY_SEED` and prepare a host and a resident draft on the same clean revision. A numbered family seed is unnecessary. Only native readback establishes zero roots.
2. With separate live authorization, open the generated `anchor.b3d`, run the generated `host.js` once and wait for readiness. Using the guide's PowerShell variables, dispatch **1–8 distinct prepared IDs**. For a single draft, use `node scripts/Run-ResidentBatch.mjs $resident.RunDirectory $draft.projectId`. The [grouped scenario generator](docs/operator-guide.md#grouped-acceptance-for-bazis-2026123) serves a separate acceptance workflow.
3. Require independent readback, both reloads, host anchor restoration and clean shutdown. Witness the closed XML export and review the same revision with `Review-MeasuredBatch.mjs --require-xml --strict-zero-width`. Preserve the original ID and markers on any uncertain outcome. Never resubmit.

## MCP tool groups (30 tools)

Configure the stdio client to run `node dist/server.js` after building. The [server](src/mcp-server.ts) registers all 30 tools by default. `--profile=measured` selects only the first two groups (8 tools). The command line overrides `BAZIS_MCP_PROFILE`. Measured preparation still requires `authorizeLocalLabWrite: true`.

| Group | Tools |
| --- | --- |
| Read-only order review | `bazis_review_order`, `bazis_check_order_revision` |
| Measured draft, drawings & XML | `bazis_compare_measured_variants`, `bazis_edit_measured_project`, `bazis_plan_measured_project`, `bazis_prepare_measured_draft`, `bazis_verify_measured_xml`, `bazis_generate_measured_drawings` |
| Offline planning & checks | `bazis_plan_cabinet`, `bazis_plan_drawer`, `bazis_plan_furniture`, `bazis_check_production_rules` |
| Read-only inspection | `bazis_ping`, `bazis_get_environment`, `bazis_get_model_info`, `bazis_get_model_tree`, `bazis_get_object`, `bazis_list_panels` |
| Scoped laboratory (legacy) | `bazis_create_panel_in_block`, `bazis_save_lab_model`, `bazis_build_prepared_cabinet`, `bazis_save_prepared_cabinet` |
| Product worker | `bazis_product_worker`, `bazis_plan_product`, `bazis_submit_product`, `bazis_product_job`, `bazis_shutdown_product_worker` |
| Prepared project | `bazis_plan_project`, `bazis_build_project`, `bazis_get_job` |

## Repository and CI

| Location | Responsibility |
| --- | --- |
| [src/](src/) | TypeScript MCP server, bridge client, planners and response validation |
| [bridge/](bridge/) | Script API 9 runtimes for inspection, native drafts and workers |
| [scripts/](scripts/) | Design calculations, preparation, independent checks, drawings and operator commands |
| [tests/](tests/) and [fixtures/](fixtures/) | Automated regressions, generated properties and synthetic inputs |
| [docs/](docs/README.md) | [Architecture](docs/native-first-v2.md), [roadmap](docs/native-first-roadmap.md), guides and historical evidence |

The [CI gate](scripts/ci-gate.mjs) checks regular Markdown-only changes in the root and `docs/` with `docs`. On a push to `main`, `reuse` requires successful Windows validation of the identical SHA. Otherwise the [full matrix](docs/testing.md#automated-gates) runs tests and source-only mutations on Windows Node 22.14.0 and 26. The latest code baseline passed **1193 tests and 1968 mutations** per runtime. CI never starts BAZIS.

## Safety and privacy

- The [ordinary bridge](docs/engineering.md) is read-only, authenticated and bound to IPv4 loopback. Create its token with `pwsh -NoProfile -File ./scripts/New-BridgeToken.ps1` under the same Windows account. Keep it in the user profile, outside Git, logs and MCP settings.
- Inspect the script-owning document. Check `modelContext` before reading a tree, panel or UID. Use [scoped local grants](docs/mutation-design.md) on private scratch copies for writes. Never edit or switch documents during a worker session.
- Keep original models, surveys, photos, catalog binaries, material databases, reports, paths and artifact hashes outside Git. Use synthetic fixtures and sanitized evidence. Production release requires human engineering and workshop approval.
