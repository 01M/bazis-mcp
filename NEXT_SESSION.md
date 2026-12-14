# Current development handoff

Updated after accepted Stage 7 on 2026-12-14. Read this file first, then implement the task below. Do not repeat the successful native experiments.

## Starting point

- Work branch: `feat/offline-cabinet-plan`; accepted Stage 7 implementation `0a7521918e85b459f56b768b81fde745b9cbfddc`; evidence commit `9fcdb08d210ade7e4ec4dc3a29d31438af6cd627`, CI #62 passed.
- Native environment: BAZIS-Mebelshchik 2026.12.3, Script API 9. User's cabinet worktree is detached by design. Update using explicit fetch and exact revision switch, not bare pull.
- Synthetic furniture roundtrip accepted: 77 objects, 10 panels including original fixture, 14 bands, 4 Blum hinges, 36 calculated holes.
- Real reference module roundtrip accepted: 13 rebuilt panels, 40 bands, 16 face veneers, 76 genuine reference fitting objects, 170 joinery bores + 4 MOVENTO bores, saved and independently reopened. Source unchanged. Engineering and manufacturing blank sizes not approved.
- Actual reference report and matching B3D already provided in project conversation and retained locally by the existing workflow. They are private; do not commit, publish, request duplicate exports, or substitute synthetic data for actual-reference offline checks. The private next-session engineering note `movento-next-session.md` records detailed panel spans, fitting anchor counts and candidate calculations if available in the project conversation/files. If unavailable, derive them locally from the same existing reference report.
- Full history/evidence: [cabinet-native-transfer.md](docs/cabinet-native-transfer.md), stages 6b and 7.

## Single next milestone: new-size native MOVENTO cabinet

Implementation now present: width oracle, native-first elastic candidate with verified rollback/explicit fallback, and opt-in native file reload. Next action is grouped native acceptance, not reimplementation. Use `MoventoAcceptance.ps1 -WidthMm 900 -AutoReopen`; if automatic reload is not supported, retain the established manual reopen/verifier actions. No production approval implied. The audit's other capabilities remain in the backlog, to be used in the relevant feature rather than replaced by custom engines.

Move from exact reference reconstruction to a product generated from explicit dimensions. Start with **width adaptation of the already accepted rectangular MOVENTO construction**, keeping height, depth, material stack, drawer construction and nominal runner length constant. This is a deliberately bounded first real parametric family, not a claim that arbitrary customer furniture can be generated.

**New capability audit:** [docs/capability-audit.md](docs/capability-audit.md). Native elastic resizing, explicit model loading and native output generation are documented capabilities, not impossibilities. Do not reimplement the native engine by default. Keep the existing width oracle as the independent acceptance target; try the elastic route on a disposable copy when practical in the same milestone, with the explicit planner as fallback. No new isolated prerequisite lab or repeat of accepted work.

Implement the entire path in one batch:

1. Extend the pure reference recipe with a width parameter and a no-op path. Use geometrical panel roles and assembly structure, never real customer UIDs as hardcoded production rules. Preserve original source geometry and poses for matching imported genuine hardware.
2. Resize spanning panels along their actual local axis; move the right-side panels rigidly. Preserve thickness, all non-width dimensions, finish data and orientation. Transform band endpoints and expected bounds consistently. Keep local hardware geometry and hole diameters/depths unchanged. Use explicit left/centre/right anchored placement rules derived from the reference; verify expected bore positions are moved with their originating fitting, not scaled. The private analysis classifies all 76 fitting origins (33 left, 10 centre, 33 right) and four runner bores (two per side); this is a candidate rule to validate, not universal engineering evidence.
3. Recompute runner frame width from opening width, mount the actual parametric MOVENTO fragment using the proven catalog path. Preserve the runner length and fixed installation offsets. Verify article, frame size and actual drilling. Do not stretch downloaded solids or invent new hardware. Check that the selected target width is supported before declaring acceptance; distinguish draft geometric validity from catalog/engineering limits.
4. Wire the width input through existing preparation and PowerShell workflow; reuse the native builder and readback verifier, not a second standalone lab. Add offline tests for original-width identity, at least two changed widths, invalid dimensions, preserved finishes and rigid fitting transforms. Test against the available real report, not only synthetic data. Reject unsupported geometry rather than silently dropping machining or fitting data.
5. Deliver a new-size native B3D and independently reopened semantic evidence for at least one changed-width case, with correct dimensions, articles, hole placement and counts. Keep source unchanged; no production approval or blank-size claims. Give the user a single compact command sequence after integrated code and tests, not one request per new function.

## Source map (read only the files needed)

| File | Purpose |
|---|---|
| `scripts/reference-plan.mjs` | `indexReference`, `summarizeReference`, `compileMoventoUnit`: accepted extraction of panels, joinery, native runner section and expected bores. Extend/reuse this recipe. |
| `scripts/Prepare-MoventoReference.mjs` | Local source hash, fixture, catalog and private build/verifier scripts. Add width input here. |
| `bridge/build-reference-movento.js` | Proven panel/finish builder, native source fitting cloning, MOVENTO mount, semantic drilling comparison, private save and reopen checks. |
| `scripts/MoventoAcceptance.ps1` | Operator preparation, clipboard handoff, reopen and compact acceptance. Extend existing command; no new manual pipeline. |
| `tests/reference-plan.test.mjs` | Offline compiler, coordinate and drilling-boundary tests. Add width cases. |
| `src/mcp-server.ts`, `src/drawer-plan.ts` | Existing offline MCP planner; TANDEM draft is separate, not a substitute for MOVENTO. |

## Development rules

Implement, run available offline checks, and commit the feature and tests together. Use a single atomic GitHub commit if working through the connector. Never use force push. Check the CI result for the exact revision handed to the operator. If it is not complete, say so; do not invent a successful result.

Use the native builder's compact Summary to diagnose failure; request more evidence only if necessary. Do not require repeated native confirmation of veneering, import/clone, catalog mounting or unchanged-size save/reopen. Keep existing private-source and explicit save authorization boundaries.

Do not treat this handoff as an instruction to implement every future feature before delivering a working variant. Height/depth variation, other hardware families, complex shapes, production output and integrated MCP write routing remain later work unless the evidence and implementation support them in the same batch.

After the next implementation, replace this handoff with the new checkpoint and concrete follow-on task. The next session must start with code, not another process discussion.
