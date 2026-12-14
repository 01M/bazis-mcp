# Current development handoff

Updated after accepted Stage 9, 2026-12-14. Start with implementation, not history reconstruction or another isolated primitive test.

## Accepted baseline

- Branch: `feat/offline-cabinet-plan`; accepted Stage 9 implementation `8f0a3e693e4a3b42720bb4d6e256fcc15c317152`, CI #68 passed. BAZIS-Mebelshchik 2026.12.3, Script API 9.
- Stage 6b: integrated synthetic furniture save/reopen, real Blum hinges.
- Stage 7: real module reconstruction, native veneering, genuine joinery cloning and native MOVENTO catalog mounting.
- Stage 8: 900 mm draft, native-elastic and native-reload accepted in one script.
- Stage 9: two jobs, 850 and 800 mm, from saved 900 mm template. Both native-elastic-template/native-reload; 13 product panels, 40 bands, 16 veneers, 76 genuine joinery objects, 174 calculated holes per job; source unchanged and output verified. Aggregate ReopenedBatch, VerifiedJobs=2/2. No historical B3D import during native batch. Manual document switching and separate verifier launch unnecessary in this tested route.
- EngineeringApproved=False and ManufacturingBlankSizesVerified=False. The current model includes the original laboratory fixture; the 13 product panels exclude it. Native acceptance covers two jobs, not the maximum preparation limit of eight.
- Private reference, template and detailed reports already exist locally. Do not commit or request duplicate exports. User's local checkout is detached by design; explicitly fetch and switch to tested revision.
- Evidence: [cabinet-native-transfer.md](docs/cabinet-native-transfer.md), [capability-audit.md](docs/capability-audit.md).

## Next milestone: persistent, typed MCP product worker

Make the accepted complete constructor callable through MCP without a new manually launched BAZIS script for each batch. Reuse existing authenticated IPv4 loopback bridge, native batch dispatcher, template compiler and save/readback checks. Do not build an unrelated framework.

- Inspect existing bridge/MCP protocol and extract or bundle the already accepted synchronous product operations without native wrappers crossing document loads. Keep ordinary bridge read-only by default. A separate local worker scope authorizes a specific verified template, supported widths, private output root and bounded jobs; remote requests cannot expand authority or execute arbitrary scripts.
- Provide typed product planning/submission/status tools and an explicit worker shutdown. Prefer asynchronous job status over holding HTTP open through blocking native operations. Persist per-job consumption and terminal evidence, reject duplicates or concurrent conflicting jobs, never retry uncertain writes. Test queue and authorization offline before grouped native acceptance. The worker must distinguish process availability from native document identity and protect the source/template.
- Reuse the accepted native resize and reload route. No need to rerun Stage 9 as an isolated experiment. Aim for one initial operator launch, then two consecutive MCP-triggered products or batches with automatic output verification and compact status. Do not claim indefinite unattended operation before testing it.
- In the same milestone where practical, create a fixture-free reusable product template, preserving native materials, fitting geometry, elastic parameters and production semantics. Verify isolation of fixture removal and distinguish this from a complete approved factory template.
- Native specification/production blank sizes and drawing export remain high-priority downstream work. Use native configured output as the reference rather than inventing blank dimensions from bounding boxes. If a direct API is not established, use a supported application command; no fabricated procurement totals or production approval.
- Avoid extra operator handoffs. Complete feature code and tests in grouped commits; check CI for the exact revision handed to operator. If a native lifecycle ambiguity occurs, stop safely with evidence and preserve accepted outputs.

## Source map

- `bridge/bazis-bridge.js`, `src/mcp-server.ts`, `src/bridge-client.ts`, `src/response-contract.ts`: existing authenticated typed bridge/MCP.
- `bridge/build-reference-movento.js`: runMovento, runMoventoBatch, dispatchMoventoBatch; accepted native elastic template build, save, reload.
- `scripts/reference-plan.mjs`: compiler, width oracle, planTemplateBatch.
- `scripts/Prepare-MoventoBatch.mjs`, `scripts/MoventoBatch.ps1`, `scripts/MoventoAcceptance.ps1`: accepted local job preparation and compact reporting.
- `tests/reference-plan.test.mjs`, `tests/integration.test.mjs`: offline regression tests.
- `docs/capability-audit.md`: use native elasticity, joint schemes, machining, metadata, native documents and event scripts rather than recreating the engine.

Update this checkpoint after the next feature and acceptance. No claim of production readiness, arbitrary sizing, full headless operation or universal rollback.

## Worker implementation checkpoint

Dedicated authenticated worker, typed MCP planning/submission/status/shutdown and local durable job evidence implemented. Prepare using `MoventoBatch.ps1 -Worker -WidthsMm 800,850`, run one native worker script (`-Action Script -Worker`), then `-Action Test -Worker` for two real stdio MCP jobs with duplicate-ID checks. Expected `McpProductWorkerVerified`, two verified outputs, worker still idle. Native lifetime across separate MCP requests is pending. No fixture-free or production output claims; do not repeat already accepted batch primitives separately.
