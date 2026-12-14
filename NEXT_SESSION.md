# Development handoff — 2026-12-15

**Start here.** Read [AGENTS.md](AGENTS.md), then only the relevant code and [current status](docs/status.md). The full [Native First V2 architecture](docs/native-first-v2.md) and [A–E roadmap](docs/native-first-roadmap.md) remain required.

## Resume in the first few minutes

- Main is active; the cabinet worktree is intentionally detached because main belongs to the other worktree. Check actual remote HEAD and exact CI. Do not switch main or force-push. Preserve operator changes.
- Latest native-accepted product/composition code: **018d7148286bb24ac0711b05d993894af6dcf503 / CI #120**. Latest diagnostic baseline: **20b4ccaf57ebbb462ec7b84ec428451433717746 / [CI #125](https://github.com/01M/bazis-mcp/actions/runs/49413043571)**, passed. Later session tooling/docs do not certify new native behavior.
- The previous resident host **stopped** on the mixed job as designed. Do not reuse it, clear its claim/request markers, or restart a successful earlier acceptance. Current local checkout and full-probe execution status are not known remotely. The operator was given the command for 20b4cca --full; no resulting native report has been received yet.
- If a local execution agent can run commands, use it. Otherwise ask the operator for one compact report, not a series of diagnostic snippets. On the new tooling revision, run `node scripts/SessionBrief.mjs` (read-only; no BAZIS launch, build, token, model write or dependency install). It reports latest worker/host/probe records and revision/dirty state. A ready marker is historical evidence, NOT proof of a live process. The script does not authorize retries.
- If the full probe is already prepared or completed, **do not prepare it again**. Retrieve its report from its existing `$probe.ReportPath` or the read-only brief. If not attempted, use the exact procedure in [active experiment](docs/active-mesh-investigation.md). Do not repeat coarse/fine shaft probes.

## What is actually proven

BAZIS 2026.12.3, API 9, embedded Node 22.14.0; external Node 26.12.1 observed. One manual host launch at 018d714 supported 4 successful consecutive resident sessions, 8 verified jobs and 4 anchor restorations, no manual intervention between them:
- hinged 850/800 twice (16 panels, 78 native fasteners, 184 bores each);
- MOVENTO 850/800 (13 panels, 76 joinery, 174 bores each);
- two hinged-only row layouts [850,800] gap 20 and [800,850] gap 40 (32 panels, 368 bores each).
- Fifth session, mixed hinged + MOVENTO: failed before publication, immediately after root import; recovery `reopened-base-verified` confirmed; host stopped. No second layout ran.

See [exact native records](docs/resident-acceptance-2026-12-15.md). Not headless startup, arbitrary layout, shared carcass, factory approval or binary reproducibility. Direct script argument startup failed (editor opened, no execution). JSDoc CRLF/indentation verification was fixed and accepted; do not revisit it without new evidence.

## Next feature-sized work

1. **Resolve mixed composition without weakening geometry.** Consume the full-model diagnostic report first. See [active experiment](docs/active-mesh-investigation.md) for precise evidence, decision tree and test cases. Keep strict original snapshot and independent native readback. A matching shaft alone is not sufficient. If all six strategies fail, compare actual reported first mismatch and inspect documented native import/rebuild alternatives before proposing one grouped experiment. Do not tune a global accuracy blindly.
2. **Work in parallel on useful independent gaps**, instead of making every feature wait for the shaft: positive stateful hinged/MOVENTO adapter coverage, native validation of the new independent source gate (plan/identity/geometry/bores), complete elastic metadata/finish placement checks and investigate actual native specification/drawing export. Use existing worker/fixtures. Group tests and commits; no new framework or duplicated adapter. Keep the 19 targeted mutation gate and add regression cases for new defects.
3. **Implement a semantic component/section increment** from A/B: role-based library contracts, openings, shelves/partitions, shared walls and verified native joint schemes. Height remains blocked by length-dependent full-height correctors. Do not invent mounting or drilling rules. Separate engineering/manufacturing rules and preserve existing width/depth operations. Use [roadmap](docs/native-first-roadmap.md) for the complete delivery scope.
4. When a real mixed correction passes synthetic tests and exact revision CI, prepare one new host on that revision and test the two mixed layouts with the same fresh accepted assets. Follow with broader 3–4/repeated sections or new functionality, not a rerun of already proven width cycles. Never retry a failed or uncertain job.

## Source map

| Need | File(s) |
| --- | --- |
| Native composition / mesh / comparison | `bridge/project-composition.js`, `bridge/mesh-composition-probe.js`, `bridge/mesh-accuracy-probe.js` |
| Diagnostic preparation / current state | `scripts/Prepare-MeshAccuracyProbe.mjs`, `scripts/mesh-probe-bundle.mjs`, `scripts/SessionBrief.mjs` |
| Native adapters | `bridge/build-reference-movento.js`, `bridge/hinged-product.js` |
| Independent planning / library | `scripts/reference-plan.mjs`, `scripts/local-project-definition.mjs`, `scripts/local-preparation.mjs` |
| Shared worker / resident controller | `bridge/product-worker.js`, `bridge/resident-host.js`, `scripts/Run-ResidentSession.mjs`, `scripts/resident-source-evidence.mjs`, `scripts/worker-artifact-evidence.mjs` |
| MCP / contracts | `src/mcp-server.ts`, `src/bridge-client.ts`, `src/response-contract.ts`, `bridge/bazis-bridge.js` |
| Operator entrypoint | `scripts/MoventoBatch.ps1`, `scripts/operator-common.ps1` |
| XML | `scripts/Read-MoventoSpecification.ps1` |
| Tests | `tests/`, `test/`, `fixtures/native-project.mjs`, `scripts/MutationIntegrity.mjs` |

Finish each increment with changed capability, regression, exact CI, compact native evidence if required, and a short updated handoff. Historical evidence belongs in [status](docs/status.md) and linked records, not a growing chronological NEXT_SESSION. No claim of production approval or measured throughput gain yet.

Independent composition source gate: registered local assets now carry the accepted plan and native reload inspection inside the private grant. Before any import, the native snapshot must match semantic identities, expected panel material/contours/axes/edge/veneer placement, rigid fittings, original calculated bore associations, root/elastic evidence and (MOVENTO) accepted runner geometry. This is additive to strict full snapshot comparisons and publication gates; it does not certify mesh equivalence or resolve the pending mixed probe. Synthetic regression cases cover both families and a consistent initial-source corruption; mutation gate adds bypass-source-oracle. No B3D changes or fresh native acceptance yet.
