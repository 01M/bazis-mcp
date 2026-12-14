# Development handoff — 2026-12-15

**Start here.** Read [AGENTS.md](AGENTS.md), then only the relevant code and [current status](docs/status.md). The full [Native First V2 architecture](docs/native-first-v2.md) and [A–E roadmap](docs/native-first-roadmap.md) remain required.

## Resume in the first few minutes

- Main is active; the cabinet worktree is intentionally detached because main belongs to the other worktree. Check actual remote HEAD and exact CI. Do not switch main or force-push. Preserve operator changes.
- Latest native-accepted product/composition code: **018d7148286bb24ac0711b05d993894af6dcf503 / CI #120**. Latest diagnostic baseline: **20b4ccaf57ebbb462ec7b84ec428451433717746 / [CI #125](https://github.com/01M/bazis-mcp/actions/runs/49413043571)**, passed. Later session tooling/docs do not certify new native behavior.
- The previous resident host **stopped** on the mixed job as designed. Do not reuse it, clear its claim/request markers, or restart a successful earlier acceptance. Full probe 20b4cca completed natively with restored=true, three exact saved/reopened candidates at fine accuracy. Do not run it again. Current main code baseline 1e7f060 / CI #129 passed 144 tests and 20 targeted mutations per runtime.
- If a local execution agent can run commands, use it. Otherwise ask the operator for one compact report, not a series of diagnostic snippets. On the new tooling revision, run `node scripts/SessionBrief.mjs` (read-only; no BAZIS launch, build, token, model write or dependency install). It reports latest worker/host/probe records and revision/dirty state. A ready marker is historical evidence, NOT proof of a live process. The script does not authorize retries.
- Full probe completed in private mesh-probe-6b9aa8b3d82e4e7c91134f7cc74e7c54; all results and hashes are in [active experiment](docs/active-mesh-investigation.md). Do not ask for a repeat or confuse earlier shaft-only reports with the full report.

## What is actually proven

BAZIS 2026.12.3, API 9, embedded Node 22.14.0; external Node 26.12.1 observed. One manual host launch at 018d714 supported 4 successful consecutive resident sessions, 8 verified jobs and 4 anchor restorations, no manual intervention between them:
- hinged 850/800 twice (16 panels, 78 native fasteners, 184 bores each);
- MOVENTO 850/800 (13 panels, 76 joinery, 174 bores each);
- two hinged-only row layouts [850,800] gap 20 and [800,850] gap 40 (32 panels, 368 bores each).
- Fifth session, mixed hinged + MOVENTO: failed before publication, immediately after root import; recovery `reopened-base-verified` confirmed; host stopped. No second layout ran.

See [exact native records](docs/resident-acceptance-2026-12-15.md). Not headless startup, arbitrary layout, shared carcass, factory approval or binary reproducibility. Direct script argument startup failed (editor opened, no execution). JSDoc CRLF/indentation verification was fixed and accepted; do not revisit it without new evidence.

## Next feature-sized work

1. **Calibrated mixed composition: implementation pending exact CI and native acceptance.** Local `-CalibratedFine` opt-in selects the demonstrated root-fine-after route for exactly two mixed sections at the observed original accuracy. The job reports a conditional `geometryQuality`, restores the original setting and records original-setting readback; it does not certify mesh equivalence at the original setting. No repeat probe. Before native handoff verify exact revision CI and use the read-only session brief; start one new host and group the two mixed layouts with the source gate. Full probe proves root-fine-after, root-fine-before and direct-fine-after match complete snapshots at fine accuracy through reload; restoring original accuracy changes the first mesh mismatch. Choose the supported quality policy described in [active experiment](docs/active-mesh-investigation.md); no silent global setting change, general mesh waiver, or unconditional verification. Use demonstrated root-fine-after route if appropriate. Group next native acceptance with new source gate.
2. **Work in parallel on useful independent gaps**, instead of making every feature wait for the shaft: positive stateful hinged/MOVENTO adapter coverage, native validation of the new independent source gate (plan/identity/geometry/bores), complete elastic metadata/finish placement checks and investigate actual native specification/drawing export. Use existing worker/fixtures. Group tests and commits; no new framework or duplicated adapter. Keep the 20 targeted mutation gate and add regression cases for new defects.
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

Independent composition source gate: registered local assets now carry the accepted plan and native reload inspection inside the private grant. Before any import, the native snapshot must match semantic identities, expected panel material/contours/axes/edge/veneer placement, rigid fittings, original calculated bore associations, root/elastic evidence and (MOVENTO) accepted runner geometry. This is additive to strict full snapshot comparisons and publication gates; it does not certify mesh equivalence or settle the remaining accuracy-policy decision. Synthetic regression cases cover both families and a consistent initial-source corruption; mutation gate adds bypass-source-oracle. No B3D changes or fresh native acceptance yet.

Historical property regression expansion: CI #134 (4e37053) passed on both Windows runtimes, 177 tests confirmed on Node 22.14 / 22 targeted mutations on both. Third increment covers the remaining identified offline repair families; check exact CI and [historical property coverage](docs/historical-property-coverage.md). Next primary task after green CI: one fresh resident host and two mixed layouts with explicitly authorized CalibratedFine, then component architecture. Do not equate synthetic properties with native acceptance.
