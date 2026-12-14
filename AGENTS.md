# BAZIS MCP — development instructions

## Read first

1. [NEXT_SESSION.md](NEXT_SESSION.md): current actionable handoff.
2. [Status and evidence](docs/status.md): authoritative acceptance matrix and blockers.
3. [Native First V2](docs/native-first-v2.md) and [required roadmap A–E](docs/native-first-roadmap.md): owner-approved architecture and full delivery scope.

Historical observations and old laboratory commands are evidence, not instructions to repeat every stage. The owner has approved `main` as the active development branch. Work there by default, using short-lived branches only when parallel or risky changes benefit from isolation. Preserve history with normal fast-forward updates or reviewed merges; never force-push. Main is development, not a production release. The former feature branch and archived original main are historical recovery points, not parallel development targets. Preserve accepted native behavior during incremental migration. The goal is an AI furniture engineer that creates and checks native products, not a second CAD engine or another family-specific framework.

## Engineering principles

- BAZIS owns native geometry, fittings, drilling, elasticity and native production facilities. Our code owns intent, component composition, production rules, orchestration and independent validation. Prefer verified native components/sections/joint schemes and unique native geometry when necessary.
- MOVENTO and hinged are composable mechanisms; current family-scoped workers are compatibility implementation, not target architecture. Use existing worker and protocol. One technical responsibility should have one implementation unless a distinct behavior or independent verification requires separation. Keep direct code for simple operations; introduce abstractions, modes, layers or new interfaces only for concrete current needs. Extract shared operations only with a real consumer. Do not merge an independent oracle with the native builder it verifies, or remove supported diagnostics, authorization or evidence merely to reduce code size.
- Verify API 9 behavior using official [references and capabilities](docs/capability-audit.md). Distinguish vendor documentation, synthetic tests, operator native evidence and actual engineering approval. No guessed API calls or universal claims from one native variant.
- Validate finite numerical values, coordinate frames, topology, full contour/finish/hardware/bore semantics, independent plan and actual readback. Missing data is not zero. Never approve a model by counts, identical-looking screenshot or a self-comparison alone. Strictly reject unexplained profile/mesh discrepancies; diagnostic analytic evidence is not an acceptance waiver.
- Preserve stable semantic identity separately from native UID and numbering. Read [testing](docs/testing.md) and [mutation design](docs/mutation-design.md); do not weaken tests/tolerances to obtain green CI.

## Trust, authorization and data

- Default bridge is read-only, IPv4 loopback only; authenticated fixed RPC method set, bounded request/response, no arbitrary code or paths. Tokens stay in local profile, never Git, logs, output or MCP settings.
- Inspect the script-owning document, not the visible tab. Resolve native wrappers in each synchronous operation and reacquire after native loads. Structural modelContext is required for read tree/panel/UID operations but is not complete identity or authorization.
- Scoped lab writes and locally prepared product/project worker grants are distinct authorized exceptions; neither permits arbitrary customer writes. Separate local authorization for save, hash-verified scratch input, exact scope and expiry, exclusive attempt markers and outputs. No GUI edits or document switches during a worker session. Do not touch unsaved customer data.
- Verify native preconditions, independent plan, commit, save candidate, native reload, exclusive publication, final reload and completion reports where worker path requires them. Native history is not a disk transaction; do not use history rollback across document loads. Recovery must be evidenced, and failure/unknown outcomes must stop the worker. Query the existing job ID after timeout; never replace it or erase markers.
- Protect original customer files, reference reports, catalog binaries, materials DB, licensing information and private output paths/hashes. Keep them outside Git. Only approved source, synthetic fixtures and sanitized evidence in the existing private repository. Do not open tracked JS in the BAZIS editor; use generated or disposable runtime copies.
- No remote expansion of scope, broad license assumptions or bypass. Local grant is a safety interlock, not protection against arbitrary same-user code.

## Development throughput

- Implement feature-sized work directly when asked. Reuse accepted data and local files. Avoid redundant probes, huge screenshot requests, repeated manual runs or new frameworks without a concrete reason. Group native acceptance only when it will resolve a new behavior or material uncertainty.
- Automated tests use isolated synthetic data, OS-assigned ports and mock tokens. Never point CI at actual BAZIS. Run `npm test` and `npm run test:mutations`; exact revision CI on Windows Node 22.14 and 26 must pass before operator handoff. Native acceptance scripts must not be discovered by ordinary `node --test`. Keep bundling LF/CRLF tests. A passing test double is not native execution.
- Make feature-sized atomic commits with source, tests and relevant docs. With GitHub connector, read current branch head and base tree, build one tree and one commit with that parent, then fast-forward using expected head SHA; never force over concurrent changes. Check the actual integrated revision, not unrelated runs.
- Do not require the operator to rerun known native primitives. Use existing `MoventoBatch.ps1` / preparation and evidence helpers. One grouped acceptance should verify distinct outputs and relevant negative cases, with compact JSON and detailed private reports. Stop if evidence is uncertain; do not claim remote access to the user's BAZIS instance.
- Update [status](docs/status.md) with exact native/CI evidence and [NEXT_SESSION](NEXT_SESSION.md) with the next concrete task; update affected architecture, operator and validation docs as needed. Archive history in [native results](docs/native-results.md) and [transfer history](docs/cabinet-native-transfer.md). Do not conflate an implemented checkbox with accepted production. Never claim a measured productivity gain until a representative real order has been measured.
