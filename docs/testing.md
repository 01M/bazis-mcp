# Testing and evidence integrity

Start with the [automated gates](#automated-gates) and [coverage limits](#what-the-suites-establish). The [acceptance matrix](status.md) records which scenarios also have native evidence. Earlier counts and timings in the replay sections belong to their own revisions.

| Focus | Checks |
| --- | --- |
| Resident dispatch | [Empty seed](#empty-seed-regression-scope) · [Grouped rehearsal](#grouped-resident-rehearsal) · [Admission and recovery](#resident-admission-and-recovery) · [Strict XML](#measured-xml-containers-and-numbered-edges) |
| Planning and drawings | [Installation](#installation-replay) · [Workshop](#workshop-drawings) · [Lifts](#wall-tiers-and-lift-up-fronts) · [Corners](#corner-assemblies) · [Order revisions](#order-review-and-revision-verification) |
| Regression work | [Source-only mutations](#targeted-source-only-mutation-catalogue) · [Seeded properties](#historical-defect-properties) · [Agent decisions](#replaying-agent-decisions) · [Timing evidence](#windows-timing-comparison) |

## Automated gates

For executable changes, install dependencies with `npm ci` on a fresh checkout. Before pushing, validate the entire catalogue, run mutations for the affected areas and execute the full test suite. The example targets the CI gate.

```powershell
node scripts/MutationIntegrity.mjs --check-targets
node scripts/MutationIntegrity.mjs --file scripts/ci-gate.mjs
# Alternatively, select by mutation ID with the following command
# node scripts/MutationIntegrity.mjs --filter '^ci-'
npm test
```

`npm test` compiles strict TypeScript (`tsc -p tsconfig.json`) and executes all suites under `tests/` via `node --test`. [MutationIntegrity.mjs](../scripts/MutationIntegrity.mjs) checks every catalogue ID and edit before selecting any subset. An invalid edit or duplicate ID anywhere blocks every mode.

| Invocation | Scope |
| --- | --- |
| `--check-targets` | Validate the full catalogue without starting tests. |
| `--filter <pattern>` | Match a JavaScript regular expression against the mutation ID, source path or target test path. |
| `--file <path>` | Match an exact repository-relative source or target test path. Combine with `--filter` for the intersection. |
| `--shard k/n` | Run partition `k` of `n` with integer `1 ≤ k ≤ n` and `2 ≤ n ≤ 16`. Example replay command is `node scripts/MutationIntegrity.mjs --shard 2/6`. |
| `npm run test:mutations` | Run all baselines and all mutations locally. |

Use selectors only for local diagnosis. An empty match fails. Filtered runs report partial coverage and cannot be combined with sharding or target-only validation. Each complete set of shards covers the catalogue exactly once. See [partition and evidence regressions](historical-property-coverage.md#sharded-ci).

The [workflow](../.github/workflows/ci.yml) runs [ci-gate.mjs](../scripts/ci-gate.mjs) on Ubuntu with a five-minute timeout. Inspect the successful gate log for the exact push SHA. CI uses isolated synthetic fixtures, temporary directories, OS-assigned ports and mock tokens. It never launches BAZIS.

| Log | Decision |
| --- | --- |
| `CI mode = docs` | Compare the previous push head or PR base to the new SHA using `git diff --raw -z --no-renames`. Every added, modified or deleted path in the nonempty diff must be a regular `100644` file ending in `.md` at the root or under `docs/`. Renames count as deletion plus addition. Require `git diff --check` to pass. |
| `CI mode = reuse` | Only a push to `main` with the successful validation evidence below can skip the duplicate matrix. Confirm the run ID and SHA in the log. |
| `CI mode = full` | Start sixteen `windows-latest` jobs in parallel after the gate. Each Node version (`22.14.0` and `26`) runs two test shards and six mutation shards with a ten-minute timeout per job. This includes the first validation branch push, manual dispatch and changes outside the Markdown scope without valid reuse evidence. |

The Windows jobs run on a failed gate as well unless the workflow is cancelled. For Markdown-only work, stage new files first and check the complete local diff before publishing.

```powershell
node --input-type=module -e "import {docsOnly} from './scripts/ci-gate.mjs'; import {execFileSync} from 'node:child_process'; if (!docsOnly(execFileSync('git',['diff','--raw','-z','--no-renames','HEAD'],{encoding:'utf8'}))) process.exit(1)"
git diff --check HEAD
```

For reuse, the gate queries [workflow runs](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-workflow) for this repository's `ci.yml` at the exact SHA, then [jobs for that attempt](https://docs.github.com/en/rest/actions/workflow-jobs#list-jobs-for-a-workflow-run-attempt). Require the latest matching `validation/*` push, workflow name `CI`, matching repository and head repository, completed success and all jobs successful on the same SHA, run and attempt. Missing, truncated or contradictory data and API errors select the full matrix.

| Required Windows job per Node version | Successful step | Execution |
| --- | --- | --- |
| `test (<node>, 1)` and `test (<node>, 2)` | `Run full tests` | Set up Node with npm caching, run `npm ci`, then `node scripts/Run-Tests.mjs --shard <k>/2` (build on both). |
| `mutations (<node>, 1)` through `mutations (<node>, 6)` | `Run source-only mutations` | Set up Node and run `node scripts/MutationIntegrity.mjs --shard <k>/6` without installing dependencies. |

Test shards partition all regular `tests/**/*.test.mjs` recursively (2–8 shards). The verifier checks each file count and catalogue size against the local partition and sums complete passing totals. Weights use rounded Node 22 TAP times and intervals between mutation completions in [53207654759](https://github.com/01M/bazis-mcp/actions/runs/53207654759). These approximate costs affect scheduling only.

### Verifying a candidate

After local checks and one commit as 01M on a fresh validation branch, prefer the integrator. Supply the expected parent and optionally the clean linked checkout. Add `--dry-run` for preflight only.

```powershell
node scripts/Integrate-Validation.mjs --branch validation/<slug> --parent <40-hex> --sync-worktree <path>
```

It creates the branch exclusively, verifies validation, advances main with a parent lease, verifies reuse or full fallback, synchronizes and removes the branch. On failure inspect the refs and existing run before taking further action. A failure after the main push leaves main advanced.

Run [Verify-CiRun.mjs](../scripts/Verify-CiRun.mjs) from the clean candidate checkout with read access through `gh api`. The verifier never pushes, reruns jobs or deletes branches.

```powershell
$sha = git rev-parse HEAD
node scripts/Verify-CiRun.mjs --sha $sha --wait --catalog
# Only after a verified fast-forward of main
node scripts/Verify-CiRun.mjs --sha $sha --wait --check-main
```

By default the verifier uses `HEAD`, repository `01M/bazis-mcp` and a 600-second wait limit. Override with `--sha <40-hex>`, `--repo <owner/name>` or `--timeout-sec <seconds>`. Use `--wait` to poll. Require `ok: true`, the intended SHA and validation attempt, both test totals with zero failures and skips, and `allCatalogIdsMatched: true` with `--catalog`. Compare the raw `KILLED <id>` records with the local catalogue separately for each runtime. Reject missing, extra or repeated IDs even if the totals match. Retain the run IDs and `durationSec`. Advance main only from the expected parent. Confirm `mainMode` reports `reuse` of this validation or verify the successful full fallback. Delete the temporary branch remotely and locally and recheck `staleValidationBranches`.

### Mutation execution

Each worker has an isolated temporary source-only copy of `bridge/`, `scripts/`, `tests/` and `fixtures/` without `dist/` or `node_modules/`. Set `BAZIS_MUTATION_WORKERS` to an integer from 1 to 4 to cap concurrency. The default ceiling is four. Available CPUs and memory at startup bound the count further, with at least one worker. Given enough CPUs, 1,536 MiB permits two workers, 2,304 MiB three and 3,072 MiB four. This scheduling check cannot bound peak memory. A failure stops assignment and drains active work before cleanup.

After global target checks, each shard or filtered run waits for its own complete set of clean baselines. Before changing files it runs each selected target suite in full and each distinct file/name pair with the exact filter the mutant will use. A named regression must pass uniquely in both clean contexts. The mutant must exit 1 with only that top-level failure. A missing, ambiguous or skipped result fails the gate.

Every suite, control and mutant runs its single file directly in its own fresh Node process. A private TAP reporter file separates results from console output. The runner checks file type and size, exit status, cancellation count, failure count and exact named result. Each copy runs one command at a time. There is no shared module cache across invocations.

## What the suites establish

| Area | Automated coverage & explicit limits |
| --- | --- |
| Universal measured geometry & planning | Micrometre dimensional chains, mixed panel/shelf thicknesses, fractional shelf openings, `overlay`/`inset`/`grooved` backs, `between-sides`/`under-sides` plinths, shared-carcass partitions (`sections`), 4-edge banded doors, parametric `MOVENTO`/`TANDEM` drawer boxes, dual veneers, general `panelCurves` (`bend`/`round`), inter-assembly collisions. Geometry/intent verification only — not structural/load certification. |
| GOST & shop compliance | `ГОСТ 16371-2014`, `ГОСТ 13025.1-85`, `ГОСТ 2.302-68` and explicit caller-supplied `ProductionProfile` sheet/span/gap gates (`scripts/gost-rules.mjs`, `scripts/measured-compliance.mjs`). Offline standards checks, not lab certification. |
| Audit regressions | Per-zone decisions, partial preparation, unchanged openings, local depth, newly materialized shelves, stock after trim, panel-derived dimensions, and empty sheet refusal. |
| Bound catalog sites | Native-independent expected points and bores on both hands and both fronts. A structured XML fixture and the synthetic worker independently reject a stale pilot. The [live group](#empty-seed-regression-scope) covered post-resize saves and both reloads for sections, the bottom magnetic case and MOVENTO 400. It omitted the side actuator and resized 350 runner. |
| Workshop `.FDB` catalog binding | Provisional name-only and inferred matches retain explicit reasons. Pure `.FDB`/XML material string parsing and exact core/layer/band/thickness/article matching (`scripts/workshop-catalog.mjs`), rejecting unverified zero-thickness enamel markers. Does not write to BAZIS material DB. |
| Catalog fittings & carcass joinery | Rigid (`face`/`faceFace`/`faceButt`/`faceEdge`) and composite (`TFurnAsm` hinges, `FLIPPER`, `TIP-ON`, `MOVENTO` `box`) mounting plans, `measured-joinery.mjs` (`faceFace` carcass seams, `parallel` inter-module seams, Z-normal plinth seams), collar/shank/datum precision (`catalog-fitting-check.mjs`), foreign-panel mesh collisions (`mesh-collisions.mjs`), bore-vs-groove collision rejection, through/blind residual checks and hardware compatibility gates. |
| 3D mesh, bevels, grooves & kinematics | `verifyMitreBevelMesh`, `verifyMirroredBevelSeparation`, `verifyGrooveMesh`, `isRoundCommitTransition` (`panel-finish-geometry.mjs`) and simultaneous door/drawer sweeps (`opening-kinematics.mjs`). Check the reported trajectory and `simplifiedPivotModel`. Side hinges can use a measured [four-bar linkage](../tests/hinge-motion.test.mjs), a catalog envelope or a simplified pivot. These geometry checks cannot certify BAZIS solids or playback. |
| Workshop and installation | [Opposed and crossing bores](../tests/machining-web.test.mjs), reserve rows, groove clearances and [instantaneous shelf deflection](../tests/shelf-deflection.test.mjs). Verify the service load, support and material data separately. See [workshop defaults](historical-property-coverage.md#workshop-defaults-door-checks-and-compact-drawings), [modern kitchens](historical-property-coverage.md#modern-kitchen), [room, delivery and variant checks](#installation-replay) and [LED and wardrobe equipment](historical-property-coverage.md#c1-multi-operation-panels-and-wardrobe-equipment). |
| Stateful API 9 `MeasuredDraft` runtime | Bundled LF/CRLF `bridge/measured-draft-runtime.js` against a stateful synthetic API 9 test double covering empty starts, legacy fixture removal, `AddButt`, `AddPlastic`, `AddCut(freeForm)` bevel/groove trajectories, `panelCurves`, `TAnimBlock3D` animation, `ArrangeObjects` `UID -> Designation` restore, candidate/published reloads, anchor restoration and fault recovery. |
| Resident Host, AST & mixed batches | `bridge/resident-host.js`, `scripts/resident-source-evidence.mjs`, `scripts/measured-resident-artifact.mjs`, `scripts/resident-batch.mjs`: TypeScript AST verification of reformatted `host.js` (including embedded `MeasuredDraft` library), `Symbol.for('bazis-mcp.resident-host')` & 60-min TTL guards, grant/fingerprint/output SHA-256 pinning, admission deadlines, post-restore revocation and all-four-`false` approval checks. |
| Strict closed production XML | The zero-dependency verifier and `saxes` CLI check one-to-one panel assignment across ancestor quantities, clipped cut sizes, per-side face stacks, [numbered edge slots and coded wrappers](#measured-xml-containers-and-numbered-edges), unexpected hardware, local bore positions/directions/types (`Глухое`/`Сквозное`), `<СписокПазов><Паз>` (`freeForm` `<Тип>0</Тип>` exact length/name/sign), hardware article counts, zero-width profiles and duplicates. P1 bound XML intake has separate tests in `tests/p1-xml-*.test.mjs`. |
| MCP stdio & loopback HTTP transport | [Profile tests](../tests/mcp-profile.test.mjs) check 30 tools by default and 8 with `--profile=measured` (`src/mcp-server.ts`, `src/measured-tools.ts`, `src/response-contract.ts`). Real stdio discovery and calls, plus loopback transport against a synthetic bridge, enforce read-only defaults, path/scope containment, locally configured empty seed or pinned legacy fixture and `authorizeLocalLabWrite: true`. |
| ESKD 2D drawing packs & DXF | Pure `measured-drawings-model.mjs`, separate independent verifier `measured-drawings-verify.mjs` and SVG/HTML/DXF renderer `measured-drawings-render.mjs`: GOST 2.302-68 scales, A3/A4 assembly album, BOM, deduplicated panel drilling cards, anti-collision dimension/label solver (`labelOverlaps: 0`, `outOfBounds: 0`), CLI & MCP `bazis_generate_measured_drawings`. |
| Legacy compatibility workers | Retained MOVENTO, hinged width/depth, calibrated mixed composition, shared-carcass v3–v5, private `rear16` extension and PowerShell operator regressions (`MoventoBatch.ps1`, `operator-common.ps1`). |

## What a verified native run must demonstrate

Authorization & immutable inputs → independent plan & compliance gate → live native inspection → construction, mounting & calculated drilling → numbering & `Designation` restoration → commit → candidate native save & independent reopen → exclusive publication → final native reopen & readback → anchor restoration → independent completion/batch review (and closed XML verification when exported).

Reports are trusted local evidence, not cryptographic attestation of native GUI execution. A `.b3d` file on disk, matching SHA-256, object count or screenshot never substitutes for independent readback or manufacturing approval (`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`).

See the [December CI history](archive/status-history-2026-12.md), [concurrent Windows timings](archive/status-history-2026-12.md#timing-of-concurrent-windows-gates) and [early resident acceptance](archive/resident-acceptance-2026-12-15.md). For active native blockers, see [status.md](status.md).

## Empty seed regression scope

The [historical coverage map](historical-property-coverage.md#empty-seed-and-clean-lab) links the operator regressions. Run the following after building. Each test supplies isolated inputs. The grouped rehearsal writes one synthetic seed, exercises the same private JSON reader and creates its own lab. It retains no dispatchable output.

```powershell
node --test tests/empty-seed.test.mjs tests/resident-host.test.mjs tests/resident-source-evidence.test.mjs tests/resident-batch-cli.test.mjs tests/catalog-inspect-runtime.test.mjs tests/measured-draft-runtime.test.mjs tests/measured-batch.test.mjs tests/measured-mcp-tools.test.mjs
```

The 27 source-only mutations added at `381a251` cover binary header and length, mixed grants, silent material selection, the checkout, the host selector, UID reuse, document identity, reloads and restoration. Compilation, independent reconstruction and strict XML stay in the full suite. Use an NTFS environment with link support. Tests never open BAZIS.

**Separate live evidence.** One zero-root host on `d1b0c3e` [reopened six drafts](archive/native-results.md#resident-host-lifecycle-zero-root-seed--anchor-restoration-d1b0c3e) and restored its anchor. The six witnessed closed exports passed standalone strict comparison on `193ab1a`. That comparison spans two revisions. The [single order](archive/native-results.md#tall-two-door-cabinet) on `ba1e51a` passed both reloads, anchor restoration, clean shutdown and strict batch XML review on the same revision. Keep its 72 native bores separate from the 68 in the [synthetic replay](historical-property-coverage.md#tall-magnetic-bindings).

**Export state.** The [measured donor cabinet](archive/native-results.md#measured-donor-cabinet) on `5957770a` retained nine panels, 32 installations and 80 holes. Strict review rejected 62/80 holes with doors open. With both leaves closed and playback stopped, 80/80 matched with zero warnings and zero errors. Preserve the accepted observation without rerunning the package. All four approvals remain false.

For the 1–8 ID admission rule and the 3 mm case, run these focused checks after build. They need no host.

```powershell
node --test tests/resident-batch.test.mjs tests/measured-draft-cli.test.mjs tests/tall-magnetic-draft.test.mjs tests/measured-magnetic-bindings.test.mjs tests/hardware-layout.test.mjs tests/flipper-bindings.test.mjs
```

## Grouped resident rehearsal

Use PowerShell 7 in a clean Git checkout with dependencies installed.

```powershell
npm run build && node scripts/Prepare-ResidentAcceptance.mjs --dry-run
node scripts/Prepare-ResidentAcceptance.mjs --modern-kitchen --dry-run
node --test tests/resident-acceptance*.test.mjs tests/audit-inventory.test.mjs tests/modern-kitchen.test.mjs
```

| Expected `SyntheticPreflightOnly` result | Surveys | Verified scripts | Scope |
| --- | ---: | ---: | --- |
| Standard | 7 | 8 | Synthetic pins omit `tipBottom` and `tipSide`. Both historical magnetic sites remain negative tests in [recipe admission](../tests/resident-acceptance-recipes.test.mjs). |
| `--modern-kitchen` | 2 | 3 | `kitchen-600` and `kitchen-450` have 49 and 47 panels and no catalog fittings. [Native verification](archive/workshop-replays.md#grouped-kitchen-verification) remains open. |

Each rehearsal uses a fresh temporary directory, IDs and deadlines. It checks selected cases, distinct IDs, clean revision, host and measured implementation fingerprint, JavaScript syntax, AST entrypoint and embedded grant, applicable catalog bytes, material matches, compliance, motion and independent prepared-package results. It parses strict review options without fabricating receipts or XML. Expect `edgeSideStatus: "unmapped"`. No temporary host or package is retained.

[Admission and legend regressions](historical-property-coverage.md#grouped-preparation-and-edge-legend) run in the source-only sandbox. Recipe compilation, edits, TypeScript parsing and package review run in the full test gate. The live command and the one-copy procedure are in the [operator guide](operator-guide.md#grouped-acceptance-for-bazis-2026123). Only actual closed XML, published bytes, both reloads and anchor restoration can close the respective native gates.

## Resident admission and recovery

The measured runtime VM rejects a wrong execution route, ordinary bridge and prior resident evidence before native changes. The batch CLI test runs a real child process in a synthetic lab with checkout, host and artifact boundaries replaced. It distinguishes a pre-dispatch refusal from a dispatched failure, and checks terminal and native receipts, request cleanup and revocation. The external package checker independently validates policy, numbering, both model files and the resident chain. SessionBrief reports markers only. [Manual launch and normal restoration](#empty-seed-regression-scope) have live evidence. Unattended startup and recovery from injected failures still require separate native evidence.

## Measured XML containers and numbered edges

Run `node --test tests/d5-xml.test.mjs tests/carcass-contacts.test.mjs tests/finish-policy.test.mjs` in the source-only sandbox. After the TypeScript build, include `tests/tall-magnetic-draft.test.mjs` for the 48/80 bore regression and a positive complete-order path. [The acceptance archive](archive/native-results.md#c4-shelf-supports) distinguishes the later standalone XML comparison from live evidence.

Run the [XML regressions](historical-property-coverage.md#measured-xml-containers-and-numbered-edges) with synthetic data only.

```powershell
node --test tests/specification-xml.test.mjs tests/specification-xml-saxes.test.mjs tests/measured-xml-wrappers.test.mjs tests/measured-xml-slots.test.mjs tests/measured-xml-verify.test.mjs tests/measured-xml-cli.test.mjs tests/xml-scale.test.mjs
```

The source-only tests feed SAX events from [synthetic rows](../fixtures/specification-xml.mjs) and verify the resulting inventory. The full suite also exercises the XML parser, CLI, batch reports and MCP. A valid numbered comparison needs a complete panel assignment. Moving an otherwise identical band to the opposite side must report `BAND_SLOT_MISMATCH`. With no XML to inspect, the grouped preparation rehearsal still reports `unmapped`.

The 29 added mutations cover list scope and material presence (7), wrapper admission and descendant accounting (11), and slot assignment, projection and diagnostics (11). The [comparison rules](measured-design.md#scope-of-the-measured-xml-and-catalog-checks) leave all four approvals false. Review of an empty-seed package still requires its original clean revision. A standalone XML check cannot establish package provenance.

## Installation replay

After `npm run build`, run `node --test tests/room-envelope*.mjs tests/delivery-erection*.mjs tests/installation-*.test.mjs tests/variant-metrics.test.mjs tests/measured-variants.test.mjs tests/mcp-profile.test.mjs tests/measured-workshop-pdf.test.mjs`. The pure suites have 60 room, 39 delivery, 40 installation drawing, 44 physical comparison and 13 cross-check mutations. The compiled planner, PDF glyph extraction and real stdio transport run outside the source-only sandbox. See the [audit cases](historical-property-coverage.md#room-and-installation-audit-after-kitchen-fixes).

Use [installationSurvey(), installationStock and installationVariants()](../fixtures/installation.mjs) with `compareMeasuredVariants` and `planMeasuredProject` from the compiled measured tools. Pass the same recipe, kinematics and stock profile to `generateMeasuredDrawingsDirectory` on each paper size with PDF enabled, the same synthetic title block and separate fresh private directories. Compare the two `workshop.json` files byte for byte. Check the paper 100 mm control. Inspect A3 8–9 and A4 10–11 for both scribe faces, E1 plug, V1 access, R1 clearance and upright assembly. Use physical measurements and a confirmed shop profile before any real order. No BAZIS run is involved.

## Workshop drawings

For a [surveyed pair](measured-design.md#site-survey), run `node --test tests/site-fit.test.mjs tests/drawing-site.test.mjs`. Exercise both A3 layouts, verify print dimensions at actual size and inspect rendered pages. Check the independent survey evidence, visible blocked status and the original four false flags. Changing the common datum, inventory or measured widths must invalidate the corresponding evidence. The catalogue coverage and site assessment are separate from layout errors.

For the current A3 path, run `node --test tests/compact-rd.test.mjs tests/compact-rd-pdf.test.mjs tests/compact-audit.test.mjs tests/compact-levels.test.mjs` after build. Compare `--layout compact-rd` and the default detailed layout on the same straight installation. The [four-sheet example](archive/workshop-replays.md) must retain the workshop schedule, painted edges and actual section axis. Check continuation rows on larger examples. The following A3/A4 page references use detailed mode.

Run `node --test tests/workshop-schedule.test.mjs tests/workshop-rules.test.mjs tests/corner-projections.test.mjs` for the source-only additions. After build, include `tests/workshop-kitchen-api.test.mjs`. The 75 additional mutations cover the signed projection and section clearances, coordinate geometry, finished Z, printable operations, revision-bound procurement, standards and shop checks.

For the expanded visual replay also take `resize-400` with the same 4 mm grooved back, three copies of the drawer and its runner binding, bottom elevations 30, 278 and 526 mm, inset facade bottoms 20, 268 and 516 mm, height 240 mm. Use a separate `resize-sections` with no rear and a complete material map. Both doors have a 15.2 mm core with 0.6 mm oak on side 0 (orientation 1) and 0.2 mm enamel on side 1 (orientation 0). Sides have 15.6 mm cores with 0.2 mm enamel on each face, other panels are 16 mm. These thicknesses exercise the coordinate conversion only. Check two opposite entries at Z 0 and 16, the 0.7442 m² oak row, the three-sheet aggregate of 16.31%, and the three-runner kit's six locking device patterns. Require byte-identical JSON between paper sizes on each recipe. The 100 mm physical print check is separate.

```powershell
node --test tests/measured-workshop-album.test.mjs tests/measured-workshop-cards.test.mjs tests/measured-workshop-views.test.mjs tests/measured-drawings.test.mjs tests/measured-module-drawing.test.mjs
```

After installing dependencies, also run `node --test tests/measured-workshop-pdf.test.mjs tests/order-album.test.mjs`. Inspect MediaBox, mm-to-point transform, visible frame path, glyph inventory, reproducible binary output, missing-glyph refusal and exact revision digest. PDFKit and svg-to-pdfkit are pinned. The PDF writer uses the pinned font and catalog interfaces for glyph checks and print preferences, so rerun the full integration tests on any upgrade. Five further source-only mutations cover header, dimension ticks, cover totals, PDF alias and orphan digest.

The five drawing suites above run without compiled plans, fonts or installed packages. The full tests retain CLI and stdio MCP, handles, compact output, translated corners and duplicated stock. The 28 additional source-only edits attack actual projection vertices, section stations and hatches, callout visibility, hinge angles, card schedules, grain and machining marks, pagination, cut maps, physical scale and DXF endpoints. The printed inventory mutation now operates on all continuation rows. See [fixed and generated controls](historical-property-coverage.md#workshop-drawings).

Keep the left and right sides of the built-in on one machining card. Check both designations against the two specification rows. Try removing one use and changing the drilling continuation title. The independent oracle must reject both edits. Keep the material and hardware totals on the second A4 specification page of the kitchen. Seven more source-only controls cover those relationships and the repeated group header.

For a visual replay use `buildResidentAcceptanceCases(syntheticAcceptancePins())` from the existing synthetic acceptance tests. Select `resize-sections` with a grooved 4 mm back, 12 mm rear offset and 8 mm groove depth, `built-in`, and `corner-right`. Compile each with its own facing, animated openings and a 1 mm test edge. For the example maps only, use 2800 × 2070 mm stock, 4 mm kerf and 10 mm trim. Inspect both paper sizes at 100%. These values are fixtures and confer no shop approval.

## Wall tiers and lift-up fronts

Build once and replay from the repository root.

```powershell
npm run build
node --test tests/lift-*.test.mjs
node --test --test-name-pattern='^lift ' tests/measured-draft-runtime.test.mjs
node scripts/MutationIntegrity.mjs --check-targets
```

The independent elevation and inverse-angle calculations check moving corner extrema and first ceiling contact across ±X and ±Z. Other cases cross a lamp between samples, enter a cornice, exercise a moving return, an overhead door and a drawer, then replay the proposed limits. The stateful double reconstructs a whole leaf and a section leaf, checks the world velocity sign and edge locations after both reloads and injects axis loss on the candidate and sign reversal on the published copy. It cannot certify BAZIS playback.

The source-only gate covers pure motion, tier edits, catalog refusal, stock projection, drawing verification and runtime readback. Compiled integration tests use the built cabinet planner and measured MCP adapters. A separate grouped XML fixture counts 46 panels on two walls, including mixed front types on a shared partition. The renderer and cutting routines are unchanged. See [regressions and seeds](historical-property-coverage.md#wall-tiers-and-lift-up-fronts).

A local stdio run on `8d44906` used `node dist/server.js --profile=measured`. Discovery returned seven tools. Planning, editing and drawing shared one server session. Three runs of 600, 800 and 600 mm shared a 2,540 mm ceiling. The 880 mm base included a 38 mm top. Above a 600 mm gap, two 338 mm deep tiers were 600 and 420 mm high. The six flush lifts at 110° produced three door pairs and three ceiling conflicts. Applying 90° below and 95° above through the revision 1 handle produced revision 2 with a 5.743211 mm minimum ceiling clearance. The verified A3 album had 66 panels, 32 sheets, 18 distinct detail sheets, no label overlaps, out-of-bounds items or nonstandard scales. The general elevation and local front were inspected visually. No actual drilling or installed hardware was involved.

## Corner assemblies

Build first and run the corner cases from the repository root.

```powershell
npm run build
node --test tests/corner-*.test.mjs tests/measured-corner*.test.mjs
node --test --test-name-pattern=corner tests/measured-draft-runtime.test.mjs
node scripts/MutationIntegrity.mjs --check-targets
```

The tests compare signed room measurements, angle limits on replay, full drawer strokes, both plinth returns, support contact, paired openings, bore directions and positions, edge lengths, XML, printed arcs and each plan rectangle. API 9 doubles retain stored orientations through two reloads and inject a lost MOVENTO basis. The geometry and editor integration suites use built plans. The mutation runner uses only source files for the independent hardware, motion, projection, XML and stateful controls. The 50,000 sample, 100,000 pair and 5,000,000 comparison caps remain active. Fixed-obstacle limiter searches reserve comparisons in advance.

Use the [property replay](historical-property-coverage.md#corner-assemblies) and [revision table](status.md#verified-offline-revisions) for offline evidence. Both mirrored examples passed the [six-model live run](#empty-seed-regression-scope). Other configurations need their own evidence. Hardware clearance under load, installation and workshop approval remain open.

At `fc8e888` an additional local stdio check exercised the measured profile on four synthetic arrangements. A 1820 × 1670 mm layout used two cabinets on each wing, open outer shelves, 38 mm worktops and a 400 × 350 mm sink opening. Changing B's filler from 60 to 72 mm, its inner module width from 600 to 640 mm and its depth from 600 to 630 mm yielded 1850 × 1722 mm. The revision 2 handle produced a verified A3 album with 37 panels, 29 sheets, two through cuts, zero label overlaps and zero out-of-bounds items in each case. Both mirrored overview sheets were also inspected visually. This check used synthetic materials without mounted hardware. Rotated fittings have separate tests.

## Cabinet details, motion and revision isolation

Cabinet tests compare grouped blank quantities with physical panels and check edge axes independently. Raw placement tests include overlapping ID prefixes and a door sharing a drawer's block name. They run in the source-only mutation sandbox. A separate compiled suite checks the same invariants through `planCabinet` and the measured transfer. Opening tests cover endpoint sampling, bounded pair work and unknown limiters. Drawing tests inspect the sweep and its pivot, exercise diagnostic previews and refuse reuse of an output directory.

## Order review and revision verification

Run on a Windows volume supporting hard links and junctions. The first command below checks the mutation catalog. The focused suites supplement the full gates.

```powershell
node scripts/MutationIntegrity.mjs --check-targets
npm run build
node --test tests/inspect-measured-copy.test.mjs tests/order-audit.test.mjs tests/order-reconcile.test.mjs
node --test tests/order-revision.test.mjs tests/order-observation.test.mjs tests/order-album.test.mjs
node --test tests/measured-batch.test.mjs tests/measured-mcp-tools.test.mjs tests/measured-drawings-cli.test.mjs
node --test tests/measured-order-args.test.mjs tests/measured-order-input.test.mjs tests/order-blockers.test.mjs tests/order-cycle.test.mjs tests/xml-scale.test.mjs
```

The first six suites run without installed modules or compiled plans. The [property ledger](historical-property-coverage.md#order-review-and-revisions) describes the independent observations and injected faults. The full integration test issues a passport from an actual synthetic package with XML and a generated album. It rejects a different plan, a changed candidate, profile drift and a replaced sheet before issue. After issue the copy invalidates its receipt binding, XML and album while the pristine package still passes. Stdio checks discovery, validation, bounded replies and false approvals. No licensed native process is part of either gate.

### Synthetic order timings

Local Windows, Node 26.12.1. Use [the synthetic frame](../fixtures/order-release.mjs) with four panels, 16 fittings, 32 bores and nine A3 sheets. Time fresh Node processes from launch through exit, keeping fixture creation outside the measurement. Run one warm-up, then alternate the two routes for five paired observations using new output directories. Both routes use the same checkout and pinned synthetic fixture. Compare XML report, PDF and passport byte for byte. All three matched in every pair.

| Scope | Median elapsed |
| --- | ---: |
| [`plan`](order-workflow.md#before-bazis), including reviewed HTML preview | 371 ms |
| Separate strict batch review, album generation, issue and check, four processes | 1,988 ms |
| [`finish`](order-workflow.md#after-the-closed-export) with the same inputs, one process | 1,410 ms |

For [panel matching](../tests/xml-scale.test.mjs) compare `verifyMeasuredXmlAgainstRecipe` with `e9229bd9` using the same parsed rows in memory. Use identical 400 × 250 × 16 mm shelves and the last identity as the first representative. After one warm-up take the median of seven alternating pairs and require full report equality. This measures the verifier alone.

| Panels | Rows | Previous | Grouped |
| ---: | ---: | ---: | ---: |
| 32 | 1 | 0.276 ms | 0.262 ms |
| 128 | 1 | 1.58 ms | 0.31 ms |
| 512 | 1 | 62.30 ms | 1.02 ms |
| 1,024 | 1 | 554.19 ms | 1.99 ms |
| 1,024 | 16 | 599.66 ms | 10.01 ms |
| 512 | 512 anonymous rows | 192.67 ms | 130.77 ms |

The verifier stores one eligible range per XML row. It first assigns free slots while reserving the named representative. On any failure it restarts the full ordered search to preserve exact reassignment and mismatch diagnostics. Timings depend on grouping and machine load. No wall-clock threshold is a correctness gate. Source interpretation, BAZIS, witnessed export and human review remain outside these measurements.

## Calibrated edits and review

Run the following focused checks on a link-capable Windows volume. Use the full gates above for integration.

```powershell
npm run build
node --test tests/measured-magnetic-bindings.test.mjs tests/measured-magnetic-edit.test.mjs tests/measured-runner-binding.test.mjs tests/measured-runner-edit.test.mjs tests/measured-bound-runtime.test.mjs
node --test tests/measured-batch.test.mjs tests/measured-xml-reports.test.mjs tests/measured-compact.test.mjs tests/measured-compact-mcp.test.mjs tests/measured-mcp-tools.test.mjs
```

The [failure inventory](historical-property-coverage.md#calibrated-edits-and-private-review) covers the pure tests, independent survey dimensions, compiled XML and worker observations. The CLI report tests require real hard links and junctions. Preserve `--check-targets`, both clean control phases and all named kills. A failed baseline blocks the entire mutant phase.

On a synthetic two-module project with 17 panels and 24 sheets, Node 26.12.1 and `gpt-tokenizer` 3.4.0 (`o200k_base`) gave these counts for JSON response text only. The 920 → 940 mm resize retained six changed panels, fourteen changed holes and four changed mounts. All three responses kept the unresolved front datum.

| Tool | Full bytes | Compact bytes | Full tokens | Compact tokens |
| --- | ---: | ---: | ---: | ---: |
| Plan | 30,565 | 806 | 10,675 | 227 |
| Edit | 39,238 | 1,051 | 13,311 | 307 |
| Drawings without graphics | 48,103 | 1,083 | 16,653 | 316 |

Input tokens, MCP framing, native runtime and order throughput are outside this measurement.

An additional in-memory replay at `9634395` passed all six combinations of the three resized fixtures and both orientations. For each, the full edit fed a fresh plan and drawing pack. The plan matched the edit's fitting inventory and each compact result agreed with its full verdict. The TIP-ON and carcass fixture produced 11 sheets with 22 expected bores. The 350 and 400 mm runner fixtures produced 14 sheets with four expected bores each. These were synthetic albums.

## Session, filesystem and process regressions

Run the following after building on Windows with NTFS. The three PowerShell suites each use one `pwsh` process. Each call uses a fresh runspace and temporary directory, resets the exit status, and restores the environment and working directory. The tests still run the original PowerShell scripts. The isolated cases cover a thrown error, early exit and nonzero external command status.

```powershell
node --test tests/local-path-scale.test.mjs tests/local-fixture.test.mjs tests/reference-equivalent.test.mjs
node --test tests/measured-bundle-cache.test.mjs tests/measured-bundle-source.test.mjs tests/resident-source-evidence.test.mjs
node --test tests/native-specification.test.mjs tests/operator-common.test.mjs tests/legacy-worker-admission.test.mjs
node --test tests/mcp-profile.test.mjs tests/measured-drafts.test.mjs tests/measured-mcp-tools.test.mjs
```

Inspect both CI logs for a real file symlink, junction, hardlink and Windows short name. A local host lacking the file symlink privilege emits an explicit diagnostic. CI requires this check. P1 still walks every ancestor with native spelling. A preparation path whose spelling exactly matches native resolution uses a leaf lstat and one native lookup. Short aliases retain the original walk.

The bundler caches only one template under the complete normalized implementation digest. Each grant gets a fresh syntax check. Standalone JSON extraction before the AST provides a reconstruction candidate only. The shortcut requires both matching SHA-256 and byte equality with that reconstruction. All other source goes through the parser and formatting verifier, including BOM-only and CRLF changes. Recheck the catalog and the evidence inventory independently.

## Replaying engineering counterexamples

Use the [two focused test commands and scope notes](engineering-audit.md#воспроизведение-без-базис). For comparison, run the same named tests with seed `20261226` against the original `bridge`, `scripts` and `fixtures` from `5fa5cd1` in a separate temporary directory. Both full gates are still required. Synthetic bundle success exercises the script on test doubles only.

## Replaying agent decisions

The [six cases and scoring rules](historical-property-coverage.md#agent-decision-evals) use the existing Node suites. The first command checks edit anchors and IDs only. It launches no test processes and cannot certify a kill. The second runs the focused regressions, including a real synthetic batch subprocess. The full gates remain required.

```powershell
node scripts/MutationIntegrity.mjs --check-targets
node --test --test-name-pattern="interrupted evidence|measured failure reports|batch CLI revokes|pinned door articles|article evidence and declared|filtered sibling|mutation gate rejects unrelated|catalog preflight|verified round prism" tests/session-brief.test.mjs tests/resident-batch-cli.test.mjs tests/measured-fittings.test.mjs tests/mutation-evidence.test.mjs tests/panel-lab.test.mjs
```

For the before/after comparison, run the three updated suites for session brief, resident batch CLI and measured fittings against the unmodified sources at `7e5dbc2` in a disposable copy. The mutation harness has its own controls in `tests/mutation-evidence.test.mjs`. Preserve the source-only directory set. A Windows `EPERM` while creating synthetic links is an environment failure. Use a link-capable test environment and keep those assertions enabled.

## Targeted source-only mutation catalogue

Three earlier audit increments added 21, 20 and 19 targeted mutations. The SAX event reducer runs without dependencies. Pure edit operations run without Zod or compiled plans. The full suite exercises real `saxes` integration, MCP edits, the actual editor, measured transfer, XML parser, drawing cards and both front directions after TypeScript compilation. To replay focused checks, build first.

```powershell
node --test tests/measured-verdict.test.mjs tests/measured-edit-roundtrip.test.mjs tests/measured-module-drawing.test.mjs tests/shop-sheet-stock-api.test.mjs
node --test tests/specification-xml.test.mjs tests/specification-xml-saxes.test.mjs tests/measured-xml-cli.test.mjs tests/workshop-catalog-integrity.test.mjs
node --test tests/measured-hardware-bindings.test.mjs tests/measured-hardware-edit.test.mjs tests/measured-draft-plan.test.mjs
node --test --test-name-pattern="resized 71B3550" tests/measured-draft-runtime.test.mjs
node --test tests/cutting-integrity.test.mjs tests/built-in-integrity.test.mjs tests/measured-built-in.test.mjs tests/measured-xml-verify.test.mjs
node --test --test-name-pattern="countertop AddCut" tests/measured-draft-runtime.test.mjs
```

The full mutation catalogue starts in [scripts/MutationIntegrity.mjs](../scripts/MutationIntegrity.mjs). Keep a minimal regression for each fix, a seeded property where feasible and a targeted mutation that dies on its exact named pure test inside the source-only sandbox. Record native-only cases separately with a precise reproducer.

The table preserves an earlier breakdown. Use [the verified baseline](#automated-gates) for current totals.

| Subsystem | Targeted mutations | Representative guards enforced |
| --- | ---: | --- |
| Universal `MeasuredDraft` plan, fittings & joinery | 90+ | Mixed thicknesses, overlay/inset/grooved backs, plinth elevation, 4-edge doors, GOST gaps, `MOVENTO` box/width/rotation, `FLIPPER` `edgeOpen` & auto `drillMode`, `TIP-ON` standoff clipping, carcass & parallel joinery normals/bounds, bore-vs-groove collisions, through/blind residuals, hardware compatibility |
| Stateful `MeasuredDraft` runtime & mesh/bevel/groove/curve geometry | 45+ | `AddCut` bevel & groove trajectory bounds, `verifyGrooveMesh` cavity/area/corner, `verifyMitreBevelMesh`, `TAnimBlock3D`, `+Z` front orientation, `ArrangeObjects` designation restore, candidate reload, `panelCurves` CW/CCW & round commit topology, `Symbol.for` & 60-min resident TTL |
| Resident Host, batches & publication | 30+ | Measured/worker fingerprint & grant SHA pinning, first-ACK deadline, active & post-restore revocation, anchor restoration, independent readback & all-four-`false` approvals, exclusive publication |
| Production XML, GOST compliance & workshop `.FDB` catalog | 30+ | Cut sizes, band lengths, bore coordinates/types, `<СписокПазов>` `<Тип>0</Тип>` length/sign, rigid/composite hardware counts, duplicates, GOST Table 1/5.2.2/depth/scale, shop sheet limits, `.FDB` thickness/article/enamel markers |
| ESKD 2D drawings, collision-free panel cards & DXF | 13 | GOST 2.302-68 scale gate, AABB label-overlap check, ESKD frame bounds, 1-to-1 panel bore & groove completeness, BOM board area & band-clipped cut size, approval flags, overlap solver, panel deduplication, DXF Y-up flip |
| Semantic recipe diff | 2 | Lost unchanged identity or missing fitting bores |
| Legacy composition, shared carcass & dowel/hinge/depth oracles | 29+ | Source oracle, calibrated restoration, rigid basis/depth bounds, dowel representation, hinged front status, section numbering/drilling, XML model profiles |

See [historical property coverage](historical-property-coverage.md) for subsequent additions. No global mutation score is implied.

## Historical defect properties

Seeded deterministic property tests live across `tests/*.test.mjs` using `fixtures/property.mjs`. Replay any seed locally with:

```powershell
$env:BAZIS_PROPERTY_SEED='12648430'; npm test
```

See [historical-property-coverage.md](historical-property-coverage.md) for the complete defect-class inventory and explicit native-only boundaries.

## Offline increments · 2026-12-26

See the [verified revisions, both Windows runs and mutation totals](archive/status-history-2026-12.md#verified-offline-revisions) for offline evidence.

At this checkpoint, local tests and source-only mutations passed. Both Windows jobs (Node `22.14.0` and `26`) reported zero skips and both exit codes zero. All four approvals remain false.

A passing CI run or documentation-only commit never substitutes for live native BAZIS acceptance or engineering/production approval.

## Synthetic scale checks

After `npm run build`, run `node --test tests/*-scale.test.mjs` with the default seed or set `BAZIS_PROPERTY_SEED` to replay another sequence. The full compiler tests need the built plan. The motion, mesh, XML and order limits suites also run in the source-only mutation gate.

Local Windows Node 26.12.1 comparisons with `257164b` used warmed synthetic inputs and checked output equality. Ten mixed modules took 99.30 → 1.40 ms for opening analysis. The 24-module case went from a budget rejection to 2.28 ms. For 48 composite hinges with 1,600 triangles each and 288 panels, fitting evidence took 1,694.67 → 5.94 ms. XML with 318 panels and 728 bores took 82.43 → 3.48 ms with names and 87.54 → 5.89 ms ignoring names. These medians depend on density and hardware. They measure neither native execution nor real-order throughput.

## Windows timing comparison

The [historical job timings](archive/status-history-2026-12.md#windows-timing-comparison) compare sequential and concurrent commands on a shared runner. Compare the current `durationSec` from gate start through the last Windows job with 634 seconds on `5957770a` and 185 seconds on `b1231e3e`. Report elapsed time for one attempt, separately from local development time and real-order work.

## Grouped preparation timings

See the [file profile](archive/status-history-2026-12.md#windows-file-profile) and [full Windows jobs](archive/status-history-2026-12.md#full-windows-jobs-for-grouped-preparation) for `ed90ef4` and `e6f4d6e`. Those historical case counts differ from the [current rehearsal](#grouped-resident-rehearsal).
