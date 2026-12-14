# BAZIS MCP

Local MCP integration for **BAZIS-Mebelshchik**. The goal is to automate custom furniture engineering from measurements, sketches and requirements into editable native B3D models and verified production documentation, with final approval by the furniture engineer.

**Development branch:** `main` · **Architecture:** [Native First V2](docs/native-first-v2.md) · **Current status:** [implementation and evidence](docs/status.md) · **Next task:** [NEXT_SESSION.md](NEXT_SESSION.md).

> Development software, not a production release. The native reference-derived MOVENTO and hinged variants have historical acceptance; the hardened implementation at 018d714 passed native hinged and MOVENTO width jobs and two hinged-only row layouts. Mixed-project composition is blocked by a native geometry discrepancy. No engineering or manufacturing approval is implied.

## What works today

| Capability | Evidence |
| --- | --- |
| Read-only inspection via local MCP | Native and desktop Codex acceptance |
| Offline cabinet and TANDEM drawer drafts | Automated tests; not manufacturing plans |
| Native MOVENTO reference-derived products, width adaptation and clean seed reuse | Historical native acceptance, including typed MCP jobs and numbering |
| Native hinged products, clean seed reuse and combined width/depth adaptation | Historical native acceptance; fixed reference topology |
| Prepared ordered row layout (2–4 independent sections) | Two hinged-only two-section layouts accepted natively; mixed, repeats and 3–4 sections pending |
| Unattended local acceptance | Revision-bound resident host, direct startup blocked on 2026.12.3; explicit experimental launch only, single Run command, independent receipt and compact diagnostics; native resident reuse accepted at 018d714 (four sessions/eight jobs), initial manual launch required |
| Artifact provenance, private candidate reload, geometry and mesh checks | Implemented; code baseline CI #115 passed (130 tests and 19/19 targeted mutations per runtime); native hinged, MOVENTO and two hinged-only row layouts passed at 018d714; mixed composition pending |
| XML specification comparison | Historical real export compared; strengthened current reader tested with synthetic XML |

See [status](docs/status.md) for exact revisions, tested dimensions, outstanding evidence and scope. No generic furniture design, shared carcasses, arbitrary internal layout, height adaptation, automatic drawing export or production release is accepted yet.

## Architecture

```text
Local AI / Codex
  -> TypeScript MCP server (stdio)
  -> authenticated IPv4 loopback HTTP bridge (127.0.0.1:18765)
  -> BAZIS Script API 9, native JavaScript runtime
  -> authorized private scratch models / native save and reload
```

BAZIS owns native geometry, fitting installation, drilling and available production operations. Our software owns typed intent, deterministic planning, orchestration, constraints and independent validation. All three native worker families share one scratch-job lifecycle and candidate publication mechanism; their specific geometry rules remain separate. The ordinary bridge is read-only. Product creation requires a locally prepared, expiring, bounded worker. No remote paths, arbitrary scripts or writes to customer originals.

## Setup on Windows

Observed environment: BAZIS-Mebelshchik 2026.12.3, Script API 9, embedded Node 22.14.0. External Node >=22.14.0, npm and PowerShell 7. Use the same Windows account for both processes.

```powershell
npm ci
npm test
npm run test:mutations
pwsh -NoProfile -File .\scripts\New-BridgeToken.ps1
```

The token is stored in the user's private profile, not MCP configuration or Git. CI tests Windows Node 22.14.0 and 26 using synthetic data, not the licensed BAZIS engine. See [testing](docs/testing.md).

For installation in local Codex, read-only inspection, prepared worker commands, stopping workers and diagnosing failed jobs, use the [operator guide](docs/operator-guide.md). Do not start a new native acceptance run until the current [handoff](NEXT_SESSION.md) explicitly calls for it.

## MCP tool groups

| Group | Tools |
| --- | --- |
| Offline | `bazis_plan_cabinet`, `bazis_plan_drawer` |
| Read-only | `bazis_ping`, `bazis_get_environment`, `bazis_get_model_info`, `bazis_get_model_tree`, `bazis_get_object`, `bazis_list_panels` |
| Scoped laboratory | `bazis_create_panel_in_block`, `bazis_save_lab_model`, `bazis_build_prepared_cabinet`, `bazis_save_prepared_cabinet` |
| Product worker | `bazis_product_worker`, `bazis_plan_product`, `bazis_submit_product`, `bazis_product_job`, `bazis_shutdown_product_worker` |
| Prepared project | `bazis_plan_project`, `bazis_build_project`, `bazis_get_job` (alias of product job status) |

Tool discovery does not grant authorization. Product/project operations only run within a corresponding local grant; read inspection requires the correct script-owning document and current structural modelContext. A timeout is not permission to resubmit a job. Query the original ID.

## Documentation map

| Need | Document |
| --- | --- |
| Current facts, accepted revisions and blockers | [Status and evidence](docs/status.md) |
| Resume development | [NEXT_SESSION](NEXT_SESSION.md), [AGENTS](AGENTS.md), read-only `node scripts/SessionBrief.mjs` |
| Current mixed-geometry investigation | [Active experiment and decision tree](docs/active-mesh-investigation.md) |
| Target architecture and required work | [Native First V2](docs/native-first-v2.md), [Roadmap A–E](docs/native-first-roadmap.md) |
| Run / diagnose locally | [Operator guide](docs/operator-guide.md), [Native acceptance](docs/native-acceptance.md) |
| Test and release gates | [Testing and evidence integrity](docs/testing.md) |
| Protocol and trust boundaries | [Engineering notes](docs/engineering.md), [Mutation design](docs/mutation-design.md) |
| Native capabilities and vendor references | [Capability audit](docs/capability-audit.md) |
| Production output and XML | [Native specification](docs/native-specification.md) |
| Historical native observations | [Bridge and laboratory results](docs/native-results.md), [Cabinet and product transfer history](docs/cabinet-native-transfer.md), [Legacy workflows](docs/legacy-workflows.md) |

Keep all B3D files, reference reports, catalog binaries, local paths, private specifications, tokens and production database contents outside Git. Only sanitized evidence and synthetic fixtures belong in this repository.
