# Testing and evidence integrity

## Installation replay

After `npm run build`, run `node --test tests/room-envelope*.mjs tests/delivery-erection*.mjs tests/installation-*.test.mjs tests/variant-metrics.test.mjs tests/measured-variants.test.mjs tests/mcp-profile.test.mjs tests/measured-workshop-pdf.test.mjs`. The pure suites have 60 room, 39 delivery, 40 installation drawing, 44 physical comparison and 13 cross-check mutations. The compiled planner, PDF glyph extraction and real stdio transport run outside the source-only sandbox. See the [audit cases](historical-property-coverage.md#room-and-installation-audit-after-kitchen-fixes).

Use [installationSurvey(), installationStock and installationVariants()](../fixtures/installation.mjs) with `compareMeasuredVariants` and `planMeasuredProject` from the compiled measured tools. Pass the same recipe, kinematics and stock profile to `generateMeasuredDrawingsDirectory` on each paper size with PDF enabled, order number B-04 and separate fresh private directories. Compare the two `workshop.json` files byte for byte. Check the paper 100 mm control. Inspect A3 8–9 and A4 10–11 for both scribe faces, E1 plug, V1 access, R1 clearance and upright assembly. Use physical measurements and a confirmed shop profile before any real order. No BAZIS run is involved.

## Workshop drawings

Run `node --test tests/workshop-schedule.test.mjs tests/workshop-rules.test.mjs tests/corner-projections.test.mjs` for the source-only additions. After build, include `tests/workshop-kitchen-api.test.mjs`. The 75 additional mutations cover the signed projection and section clearances, coordinate geometry, finished Z, printable operations, revision-bound procurement, standards and shop checks.

For the expanded visual replay also take `resize-400` with the same 4 mm grooved back, three copies of the drawer and its runner binding, bottom elevations 30, 278 and 526 mm, inset facade bottoms 20, 268 and 516 mm, height 240 mm. Use a separate `resize-sections` with no rear and a complete material map. Both doors have a 15.2 mm core with 0.6 mm oak on side 0 (orientation 1) and 0.2 mm enamel on side 1 (orientation 0). Sides have 15.6 mm cores with 0.2 mm enamel on each face, other panels are 16 mm. These thicknesses exercise the coordinate conversion only. Check two opposite entries at Z 0 and 16, the 0.7442 m² oak row, the three-sheet aggregate of 16.31%, and the three-runner kit's six locking device patterns. Require byte-identical JSON between paper sizes on each recipe. The 100 mm physical print check is separate.

```powershell
node --test tests/measured-workshop-album.test.mjs tests/measured-workshop-cards.test.mjs tests/measured-workshop-views.test.mjs tests/measured-drawings.test.mjs tests/measured-module-drawing.test.mjs
node scripts/MutationIntegrity.mjs --check-targets
npm test
npm run test:mutations
```

After installing dependencies, also run `node --test tests/measured-workshop-pdf.test.mjs tests/order-album.test.mjs`. Inspect MediaBox, mm-to-point transform, visible frame path, glyph inventory, reproducible binary output, missing-glyph refusal and exact revision digest. PDFKit and svg-to-pdfkit are pinned. The PDF writer uses the pinned font and catalog interfaces for glyph checks and print preferences, so rerun the full integration tests on any upgrade. Five further source-only mutations cover header, dimension ticks, cover totals, PDF alias and orphan digest.

The first line runs without compiled plans, fonts or installed packages. The full tests retain CLI and stdio MCP, handles, compact output, translated corners and duplicated stock. The 28 additional source-only edits attack actual projection vertices, section stations and hatches, callout visibility, hinge angles, card schedules, grain and machining marks, pagination, cut maps, physical scale and DXF endpoints. The printed inventory mutation now operates on all continuation rows. See [fixed and generated controls](historical-property-coverage.md#workshop-drawings).

Keep the left and right sides of the built-in on one machining card. Check both designations against the two specification rows. Try removing one use and changing the drilling continuation title. The independent oracle must reject both edits. Keep the material and hardware totals on the second A4 specification page of the kitchen. Seven more source-only controls cover those relationships and the repeated group header.

For a visual replay use `buildResidentAcceptanceCases(syntheticAcceptancePins())` from the existing synthetic acceptance tests. Select `resize-sections` with a grooved 4 mm back, 12 mm rear offset and 8 mm groove depth, `built-in`, and `corner-right`. Compile each with its own facing, animated openings and a 1 mm test edge. For the example maps only, use 2800 × 2070 mm stock, 4 mm kerf and 10 mm trim. Inspect both paper sizes at 100%. These values are fixtures and confer no shop approval.

## Measured XML containers and numbered edges

Run the [XML regressions](historical-property-coverage.md#measured-xml-containers-and-numbered-edges) with synthetic data only.

```powershell
node --test tests/specification-xml.test.mjs tests/specification-xml-saxes.test.mjs tests/measured-xml-wrappers.test.mjs tests/measured-xml-slots.test.mjs tests/measured-xml-verify.test.mjs tests/measured-xml-cli.test.mjs tests/xml-scale.test.mjs
node scripts/MutationIntegrity.mjs --check-targets
npm test
npm run test:mutations
```

The source-only tests feed SAX events from [synthetic rows](../fixtures/specification-xml.mjs) and verify the resulting inventory. The full suite also exercises the XML parser, CLI, batch reports and MCP. A valid numbered comparison needs a complete panel assignment. Moving an otherwise identical band to the opposite side must report `BAND_SLOT_MISMATCH`. With no XML to inspect, the grouped preparation rehearsal still reports `unmapped`.

The 29 added mutations cover list scope and material presence (7), wrapper admission and descendant accounting (11), and slot assignment, projection and diagnostics (11). The [comparison rules](measured-design.md#scope-of-the-measured-xml-and-catalog-checks) leave all four approvals false. Review of an empty-seed package still requires its original clean revision. A standalone XML check cannot establish package provenance.

## Empty seed regression scope

The [historical coverage map](historical-property-coverage.md#empty-seed-and-clean-lab) links the operator regressions. Run the following after building. Each test supplies isolated inputs. The grouped rehearsal writes one synthetic seed, exercises the same private JSON reader and creates its own lab. It retains no dispatchable output.

```powershell
node --test tests/empty-seed.test.mjs tests/resident-host.test.mjs tests/resident-source-evidence.test.mjs tests/resident-batch-cli.test.mjs tests/catalog-inspect-runtime.test.mjs tests/measured-draft-runtime.test.mjs tests/measured-batch.test.mjs tests/measured-mcp-tools.test.mjs
```

The 27 new source-only mutations cover binary header and length, mixed grants, silent material selection, the checkout, the host selector, UID reuse, document identity, reloads and restoration. Compilation, independent reconstruction and strict XML stay in the full suite. Use an NTFS environment with link support. Tests never open BAZIS. A real zero-root model and actual API 9 persistence remain unverified.

## Grouped resident rehearsal

Use PowerShell 7 in a clean Git checkout with dependencies installed.

```powershell
npm run build && node scripts/Prepare-ResidentAcceptance.mjs --dry-run
node --test tests/resident-acceptance*.test.mjs tests/audit-inventory.test.mjs
node scripts/MutationIntegrity.mjs --check-targets
npm test
npm run test:mutations
```

The rehearsal builds seven surveys with synthetic pins in a fresh temporary directory. It checks the selected cases, distinct IDs, clean revision, host and measured implementation fingerprint, JavaScript syntax, AST entrypoint and embedded grant, catalog bytes, material matches, compliance, motion and all independent prepared-package results. It parses the strict review options without fabricating receipts or XML. Expect `SyntheticPreflightOnly`, eight verified scripts, omitted `tipBottom` and `tipSide` and an unmapped slot status. The historical two magnetic sites remain explicit negative tests in `tests/resident-acceptance-recipes.test.mjs`. IDs and deadlines are fresh on every run. No temporary host or prepared package is retained.

[Admission and legend regressions](historical-property-coverage.md#grouped-preparation-and-edge-legend) run in the source-only sandbox. Recipe compilation, edits, TypeScript parsing and package review run in the full test gate. The live command and the one-copy procedure are in the [operator guide](operator-guide.md#grouped-acceptance-for-bazis-2026123). Only actual closed XML, published bytes, both reloads and anchor restoration can close the respective native gates.

### Windows file profile

The baseline is [ed90ef4](https://github.com/01M/bazis-mcp/actions/runs/51985355248). Local Windows Node 26.12.1 ran `npm test` followed by `npm run test:mutations`. An external preload timed each test child from spawn to exit. Full-suite files overlap. Mutation totals sum the complete suite, individual clean controls and named mutants for that file across two workers. Local measurements include the same instrumentation on both revisions. They cannot be added to predict hosted wall time.

The baseline had 849 passes and 755 kills. Local wall times were 23.32 s and 89.58 s. The candidate [e6f4d6e](https://github.com/01M/bazis-mcp/commit/e6f4d6e7f1d053f3f7ebac460952dd1e99d683e6) took 20.29 s and 84.38 s locally with the same preload. Without profiling on the clean SHA, both commands exited 0 in 18.90 s and 84.13 s. The table shows seconds per file in the instrumented run. Blank cells indicate a file outside the mutation catalogue.

| Test file, omitting `.test.mjs` | Baseline | Candidate | Baseline mutations | Candidate mutations |
| --- | ---: | ---: | ---: | ---: |
| measured-batch | 13.29 | 13.52 | | |
| hinged-section-plan | 12.01 | 9.77 | | |
| measured-draft-runtime | 10.22 | 9.65 | 17.84 | 15.74 |
| hinged-section-native | 10.09 | 7.34 | 4.69 | 2.93 |
| joined-native | 9.43 | 6.94 | 4.09 | 2.42 |
| integration | 9.20 | 9.86 | | |
| p1-xml-projection | 8.56 | 6.29 | | |
| native-specification | 7.35 | 7.35 | | |
| joined-section-plan | 6.58 | 4.19 | | |
| legacy-worker-admission | 5.79 | 5.46 | 9.31 | 9.43 |
| measured-resident-artifact | 5.60 | 6.20 | | |
| section-extension-native | 4.17 | 2.44 | 5.24 | 2.42 |
| resident-batch-cli | 3.88 | 4.24 | 8.35 | 8.69 |
| measured-fittings | 0.56 | 0.38 | 6.41 | 6.48 |
| measured-draft-plan | 0.77 | 0.87 | 5.69 | 5.71 |

The full-suite run went from 156 to 159 files. The mutation gate went from 1,194 to 1,216 independent processes, excluding the nested process regression fixtures. The slowest file, measured-batch, still checks real files and AST edits. The section fixture comparison additionally retained identical file bytes, events and reports over 72 generated runs.

### Full Windows jobs for grouped preparation

The push comparison was mixed, with Node 26 taking 13 s longer. Two further matched runs of both unchanged SHAs used the same workflow, alternating dispatch order. The comparison uses all three runs per SHA and Node version. Values are seconds from GitHub job start through completion, excluding queue time. Parentheses show just the concurrent test and mutation step. These figures include a different number of tests and mutants on the candidate.

| Run | Node 22.14.0 | Node 26.15.1 |
| --- | ---: | ---: |
| [Baseline push](https://github.com/01M/bazis-mcp/actions/runs/51985355248) | 239 (206) | 135 (113) |
| [Validation push](https://github.com/01M/bazis-mcp/actions/runs/51990680608) | 171 (145) | 148 (123) |
| [Baseline repeat 1](https://github.com/01M/bazis-mcp/actions/runs/51991015411) | 173 (148) | 195 (161) |
| [Validation repeat 1](https://github.com/01M/bazis-mcp/actions/runs/51991020115) | 177 (150) | 136 (110) |
| [Baseline repeat 2](https://github.com/01M/bazis-mcp/actions/runs/51991047950) | 208 (179) | 179 (150) |
| [Validation repeat 2](https://github.com/01M/bazis-mcp/actions/runs/51991042817) | 185 (156) | 180 (149) |
| Baseline median | 208 (179) | 179 (150) |
| Validation median | 177 (150) | 148 (123) |

Complete-job medians fell by 14.9% and 17.3%. For Node 22, medians from npm banner through summary were 104.59 → 83.56 s for tests including build and 178.04 → 148.54 s for mutations. For Node 26 they were 90.99 → 70.52 s and 148.99 → 121.67 s. These timings overlap. Hosted runner variation is substantial. Three observations do not establish a guaranteed speedup or a native productivity gain.

Section fixtures now compute transformed drilling rays once per drilling pass and project each point once per bound. The measured and section doubles reuse compiled scripts in fresh realms. P1 runs eight independent CLI checks in two isolated export directories. The stale pin stays with the same admitted copy. The parser must reject malformed input with the expected diagnostic. Formatting checks locate source lines only on a mismatch. The workflow and mutation process isolation are unchanged.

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

Use the [property replay](historical-property-coverage.md#corner-assemblies) and [revision table](status.md#verified-offline-revisions) for evidence. A physical acceptance requires a fresh authorized host and independently captured native files.

At `fc8e888` an additional local stdio check exercised the measured profile on four synthetic arrangements. A 1820 × 1670 mm layout used two cabinets on each wing, open outer shelves, 38 mm worktops and a 400 × 350 mm sink opening. Changing B's filler from 60 to 72 mm, its inner module width from 600 to 640 mm and its depth from 600 to 630 mm yielded 1850 × 1722 mm. The revision 2 handle produced a verified A3 album with 37 panels, 29 sheets, two through cuts, zero label overlaps and zero out-of-bounds items in each case. Both mirrored overview sheets were also inspected visually. This check used synthetic materials without mounted hardware. Rotated fittings have separate tests.

## Synthetic scale checks

After `npm run build`, run `node --test tests/*-scale.test.mjs` with the default seed or set `BAZIS_PROPERTY_SEED` to replay another sequence. The full compiler tests need the built plan. The motion, mesh, XML and order limits suites also run in the source-only mutation gate.

Local Windows Node 26.12.1 comparisons with `257164b` used warmed synthetic inputs and checked output equality. Ten mixed modules took 99.30 → 1.40 ms for opening analysis. The 24-module case went from a budget rejection to 2.28 ms. For 48 composite hinges with 1,600 triangles each and 288 panels, fitting evidence took 1,694.67 → 5.94 ms. XML with 318 panels and 728 bores took 82.43 → 3.48 ms with names and 87.54 → 5.89 ms ignoring names. These medians depend on density and hardware. They measure neither native execution nor real-order throughput.

## Windows timing comparison

Durations in seconds from the two job logs of each push. Tests include TypeScript compilation. Timings run from each npm script banner to its final summary. The combined step includes npm startup and ends at the exit-code line. The two commands overlap in the parallel runs. Checkout, dependency installation and queue time are excluded.

| Commit and run | Node | npm test | Mutations | Combined step |
| --- | --- | ---: | ---: | ---: |
| [257164b baseline](https://github.com/01M/bazis-mcp/actions/runs/51967745906) | 22.14.0 | 158.40 | 237.30 | 238.45 |
| Same | 26.15.1 | 104.30 | 156.14 | 157.14 |
| [a02a4a8 validation](https://github.com/01M/bazis-mcp/actions/runs/51971501833) | 22.14.0 | 154.35 | 237.04 | 238.06 |
| Same | 26.15.1 | 136.65 | 195.14 | 196.25 |
| [a02a4a8 main](https://github.com/01M/bazis-mcp/actions/runs/51972087750) | 22.14.0 | 155.63 | 239.48 | 241.11 |
| Same | 26.15.1 | 102.34 | 150.37 | 151.09 |
| [f6d035a validation](https://github.com/01M/bazis-mcp/actions/runs/51973006453) | 22.14.0 | 84.46 | 141.89 | 143.09 |
| Same | 26.15.1 | 88.18 | 143.83 | 144.86 |
| [f6d035a main](https://github.com/01M/bazis-mcp/actions/runs/51973447210) | 22.14.0 | 122.60 | 198.42 | 200.03 |
| Same | 26.15.1 | 99.80 | 154.43 | 155.62 |
| [ccdcb97 serial trial](https://github.com/01M/bazis-mcp/actions/runs/51973834533) | 22.14.0 | 43.07 | 84.54 | 128.98 |
| Same | 26.15.1 | 50.06 | 93.65 | 145.78 |

The trial on `ccdcb97902e9f662872418d2bfc55665463e9e3b` changed only the workflow. It ran `npm test -- --test-concurrency=4` before mutations and checked both exit codes. Both Windows jobs passed all 800 tests without skips and killed all 699 named mutants. The slowest combined step took 145.78 s compared with 144.86 s for parallel validation at `f6d035a`. The trial shortened the time to the full test summary but did not establish a gain across the matrix. Main keeps parallel execution.

The same SHA varied substantially between hosted runners. The 4–6× end-to-end goal remains open. On the same local Windows Node 26.12.1 installation, running `npm test` without concurrent mutations took 42.61 s at `257164b` and 20.19 s at `f6d035a` (2.11×). The three targeted PowerShell suites used three host processes instead of 59. A five-panel standalone package verification took 52.43 → 5.05 ms locally with a warmed template. These timings do not predict native or shop performance.

For the [MCP profile test](../tests/mcp-profile.test.mjs) on `f6d035a`, the serialized tool list went from 50,769 to 17,603 UTF-8 bytes. A local `o200k_base` count of the same JSON arrays gave 12,812 → 4,271 tokens for complete tools and 9,899 → 3,263 for input schemas alone. For the synthetic 16-unit survey, full and compact plan bodies took 32,928 and 458 tokens. A direct add-shelf request took 718 tokens and a handle request took 42. Counts vary with generated IDs, encoding and client wrapping. A batch of 128 unknown operations produced 1,528 bytes of formatted validation text from a 119,700-byte Zod message.

## Automated gates

```powershell
npm test
npm run test:mutations
```

`npm test` compiles strict TypeScript (`tsc -p tsconfig.json`) and executes all suites under `tests/` via `node --test`. `npm run test:mutations` runs [MutationIntegrity.mjs](../scripts/MutationIntegrity.mjs) in isolated temporary source-only copies (`bridge/`, `scripts/`, `tests/`, `fixtures/` — no `dist/` or `node_modules/`).

Both commands are mandatory for executable changes in [.github/workflows/ci.yml](../.github/workflows/ci.yml) on **Windows Node `22.14.0` and `26`** with a 15-minute timeout per job. CI never launches licensed BAZIS. It uses isolated synthetic fixtures, temporary directories, OS-assigned ports and mock tokens only.

The [gate](../scripts/ci-gate.mjs) checks the entire Git tree difference against the push's previous head or the PR base, with renames split into deletions and additions. A nonempty change confined to regular `.md` files in the root and `docs/` runs `git diff --check`. The first validation push and manual dispatch run both Windows jobs.

Only a push to `main` can reuse a validation result. The gate queries [workflow runs](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-workflow) for this repository's `ci.yml` at the exact SHA, then [jobs for that attempt](https://docs.github.com/en/rest/actions/workflow-jobs#list-jobs-for-a-workflow-run-attempt). Require the latest matching `validation/*` push, workflow name `CI`, matching repository and head repository, completed success, both named Windows jobs and successful combined steps. Missing, truncated or contradictory data and API errors select the full matrix. Review both raw validation logs before advancing main. A successful reuse message names the run and SHA.

The mutation gate schedules at most two children at a time in separate source-only copies. Each suite and each exact filtered control must pass before the first mutant starts. A failure stops assignment and drains the other copy before cleanup. Use `BAZIS_MUTATION_WORKERS=1` to cap concurrency on a busy machine. The default and `2` fall back to one worker below two available CPUs or 1536 MiB of available memory at startup. This is a scheduling guard, not a peak-memory guarantee. Other values fail closed. `node scripts/MutationIntegrity.mjs --check-targets` only validates catalog edits in a single copy.

Each Windows CI job runs both commands in parallel and fails if either exits non-zero. The mutation runner checks every edit against clean source first. Before changing files it runs each complete target suite and each distinct file/name pair with the exact filter the mutant will use. A named regression must pass uniquely in both clean contexts. The mutant must exit 1 with only that top-level failure. A missing, ambiguous or skipped result fails the gate.

Every suite, control and mutant runs its single file directly in its own fresh Node process. A private TAP reporter file separates results from console output. The runner checks file type and size, exit status, cancellation count, failure count and exact named result. Each copy runs one command at a time. There is no shared module cache across invocations.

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

## Order review and revision verification

Run on a Windows volume supporting hard links and junctions. The first command below checks the mutation catalog. The focused suites supplement the full gates.

```powershell
node scripts/MutationIntegrity.mjs --check-targets
npm run build
node --test tests/inspect-measured-copy.test.mjs tests/order-audit.test.mjs tests/order-reconcile.test.mjs
node --test tests/order-revision.test.mjs tests/order-observation.test.mjs tests/order-album.test.mjs
node --test tests/measured-batch.test.mjs tests/measured-mcp-tools.test.mjs tests/measured-drawings-cli.test.mjs
```

The first six suites run without installed modules or compiled plans. The [property ledger](historical-property-coverage.md#order-review-and-revisions) describes the independent observations and injected faults. The full integration test issues a passport from an actual synthetic package with XML and a generated album. It rejects a different plan, a changed candidate, profile drift and a replaced sheet before issue. After issue the copy invalidates its receipt binding, XML and album while the pristine package still passes. Stdio checks discovery, validation, bounded replies and false approvals. No licensed native process is part of either gate.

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

## Replaying engineering counterexamples

Use the [two focused test commands and scope notes](engineering-audit.md#воспроизведение-без-базис). For comparison, run the same named tests with seed `20261226` against the original `bridge`, `scripts` and `fixtures` from `5fa5cd1` in a separate temporary directory. Both full gates are still required. Synthetic bundle success exercises the script on test doubles only.

## Replaying agent decisions

The [six cases and scoring rules](historical-property-coverage.md#agent-decision-evals) use the existing Node suites. The first command checks edit anchors and IDs only. It launches no test processes and cannot certify a kill. The second runs the focused regressions, including a real synthetic batch subprocess. The full gates remain required.

```powershell
node scripts/MutationIntegrity.mjs --check-targets
node --test --test-name-pattern="interrupted evidence|measured failure reports|batch CLI revokes|pinned door articles|article evidence and declared|filtered sibling|mutation gate rejects unrelated|catalog preflight|verified round prism" tests/session-brief.test.mjs tests/resident-batch-cli.test.mjs tests/measured-fittings.test.mjs tests/mutation-evidence.test.mjs tests/panel-lab.test.mjs
```

For the before/after comparison, run the three updated suites for session brief, resident batch CLI and measured fittings against the unmodified sources at `7e5dbc2` in a disposable copy. The mutation harness has its own controls in `tests/mutation-evidence.test.mjs`. Preserve the source-only directory set. A Windows `EPERM` while creating synthetic links is an environment failure. Use a link-capable test environment and keep those assertions enabled.


## Offline increments · 2026-12-26

See the [verified revisions, both Windows runs and mutation totals](status.md#verified-offline-revisions) for offline evidence.

Local tests and source-only mutations passed. Both Windows jobs (Node `22.14.0` and `26`) reported zero skips and both exit codes zero. All four approvals remain false.

A passing CI run or documentation-only commit never substitutes for live native BAZIS acceptance or engineering/production approval.

## Cabinet details, motion and revision isolation

Cabinet tests compare grouped blank quantities with physical panels and check edge axes independently. Raw placement tests include overlapping ID prefixes and a door sharing a drawer's block name. They run in the source-only mutation sandbox. A separate compiled suite checks the same invariants through `planCabinet` and the measured transfer. Opening tests cover endpoint sampling, bounded pair work and unknown limiters. Drawing tests inspect the sweep and its pivot, exercise diagnostic previews and refuse reuse of an output directory.

## Resident admission and recovery

The measured runtime VM rejects a wrong execution route, ordinary bridge and prior resident evidence before native changes. The batch CLI test runs a real child process in a synthetic lab with checkout, host and artifact boundaries replaced. It distinguishes a pre-dispatch refusal from a dispatched failure, and checks terminal and native receipts, request cleanup and revocation. The external package checker independently validates policy, numbering, both model files and the resident chain. SessionBrief reports markers only. Native startup and recovery on the changed protocol remain unverified.

## What the suites establish

| Area | Automated coverage & explicit limits |
| --- | --- |
| Universal measured geometry & planning | Micrometre dimensional chains, mixed panel/shelf thicknesses, fractional shelf openings, `overlay`/`inset`/`grooved` backs, `between-sides`/`under-sides` plinths, shared-carcass partitions (`sections`), 4-edge banded doors, parametric `MOVENTO`/`TANDEM` drawer boxes, dual veneers, general `panelCurves` (`bend`/`round`), inter-assembly collisions. Geometry/intent verification only — not structural/load certification. |
| GOST & shop compliance | `ГОСТ 16371-2014`, `ГОСТ 13025.1-85`, `ГОСТ 2.302-68` and explicit caller-supplied `ProductionProfile` sheet/span/gap gates (`scripts/gost-rules.mjs`, `scripts/measured-compliance.mjs`). Offline standards checks, not lab certification. |
| Audit regressions | Per-zone decisions, partial preparation, unchanged openings, local depth, newly materialized shelves, stock after trim, panel-derived dimensions, and empty sheet refusal. |
| Bound catalog sites | Native-independent expected points and bores on both hands and both fronts. A structured XML fixture and the synthetic worker independently reject a stale pilot. Real post-resize saves and both reloads remain pending. |
| Workshop `.FDB` catalog binding | Provisional name-only and inferred matches retain explicit reasons. Pure `.FDB`/XML material string parsing and exact core/layer/band/thickness/article matching (`scripts/workshop-catalog.mjs`), rejecting unverified zero-thickness enamel markers. Does not write to BAZIS material DB. |
| Catalog fittings & carcass joinery | Rigid (`face`/`faceFace`/`faceButt`/`faceEdge`) and composite (`TFurnAsm` hinges, `FLIPPER`, `TIP-ON`, `MOVENTO` `box`) mounting plans, `measured-joinery.mjs` (`faceFace` carcass seams, `parallel` inter-module seams, Z-normal plinth seams), collar/shank/datum precision (`catalog-fitting-check.mjs`), foreign-panel mesh collisions (`mesh-collisions.mjs`), bore-vs-groove collision rejection, through/blind residual checks and hardware compatibility gates. |
| 3D mesh, bevels, grooves & kinematics | `verifyMitreBevelMesh`, `verifyMirroredBevelSeparation`, `verifyGrooveMesh`, `isRoundCommitTransition` (`panel-finish-geometry.mjs`) and simultaneous door/drawer sweep kinematics (`opening-kinematics.mjs`, `simplifiedPivotModel: true`). Pure geometry checks — not a BAZIS solid-kernel simulator. |
| Stateful API 9 `MeasuredDraft` runtime | Bundled LF/CRLF `bridge/measured-draft-runtime.js` against a stateful synthetic API 9 test double covering empty starts, legacy fixture removal, `AddButt`, `AddPlastic`, `AddCut(freeForm)` bevel/groove trajectories, `panelCurves`, `TAnimBlock3D` animation, `ArrangeObjects` `UID -> Designation` restore, candidate/published reloads, anchor restoration and fault recovery. |
| Resident Host, AST & mixed batches | `bridge/resident-host.js`, `scripts/resident-source-evidence.mjs`, `scripts/measured-resident-artifact.mjs`, `scripts/resident-batch.mjs`: TypeScript AST verification of reformatted `host.js` (including embedded `MeasuredDraft` library), `Symbol.for('bazis-mcp.resident-host')` & 60-min TTL guards, grant/fingerprint/output SHA-256 pinning, admission deadlines, post-restore revocation and all-four-`false` approval checks. |
| Strict closed production XML | The zero-dependency verifier and `saxes` CLI check one-to-one panel assignment across ancestor quantities, clipped cut sizes, per-side face stacks, [numbered edge slots and coded wrappers](#measured-xml-containers-and-numbered-edges), unexpected hardware, local bore positions/directions/types (`Глухое`/`Сквозное`), `<СписокПазов><Паз>` (`freeForm` `<Тип>0</Тип>` exact length/name/sign), hardware article counts, zero-width profiles and duplicates. P1 bound XML intake has separate tests in `tests/p1-xml-*.test.mjs`. |
| MCP stdio & loopback HTTP transport | 29 MCP tools (`src/mcp-server.ts`, `src/measured-tools.ts`, `src/response-contract.ts`) with real stdio discovery and calls, plus loopback transport against a synthetic bridge, enforcing read-only defaults, path/scope containment, locally configured empty seed or pinned legacy fixture and `authorizeLocalLabWrite: true`. |
| ESKD 2D drawing packs & DXF | Pure `measured-drawings-model.mjs`, separate independent verifier `measured-drawings-verify.mjs` and SVG/HTML/DXF renderer `measured-drawings-render.mjs`: GOST 2.302-68 scales, A3/A4 assembly album, BOM, deduplicated panel drilling cards, anti-collision dimension/label solver (`labelOverlaps: 0`, `outOfBounds: 0`), CLI & MCP `bazis_generate_measured_drawings`. |
| Legacy compatibility workers | Retained MOVENTO, hinged width/depth, calibrated mixed composition, shared-carcass v3–v5, private `rear16` extension and PowerShell operator regressions (`MoventoBatch.ps1`, `operator-common.ps1`). |

## Targeted source-only mutation catalogue

The three audit increments add 21, 20 and 19 targeted mutations. The SAX event reducer runs without dependencies. Real `saxes` integration and MCP edits run in the full suite. Pure edit operations run without Zod or compiled plans. The actual editor, measured transfer, XML parser, drawing cards and both front directions are exercised after TypeScript compilation. For focused replay after building, run

```powershell
node --test tests/measured-verdict.test.mjs tests/measured-edit-roundtrip.test.mjs tests/measured-module-drawing.test.mjs tests/shop-sheet-stock-api.test.mjs
node --test tests/specification-xml.test.mjs tests/specification-xml-saxes.test.mjs tests/measured-xml-cli.test.mjs tests/workshop-catalog-integrity.test.mjs
node --test tests/measured-hardware-bindings.test.mjs tests/measured-hardware-edit.test.mjs tests/measured-draft-plan.test.mjs
node --test --test-name-pattern="resized 71B3550" tests/measured-draft-runtime.test.mjs
node --test tests/cutting-integrity.test.mjs tests/built-in-integrity.test.mjs tests/measured-built-in.test.mjs tests/measured-xml-verify.test.mjs
node --test --test-name-pattern="countertop AddCut" tests/measured-draft-runtime.test.mjs
```

The full mutation catalogue lives in [scripts/MutationIntegrity.mjs](../scripts/MutationIntegrity.mjs). Every defect fix must retain a minimal fixed regression, a seeded property where modelable offline, and a targeted mutation that dies on its exact named pure test inside the source-only sandbox:

| Subsystem | Targeted mutations | Representative guards enforced |
| --- | ---: | --- |
| Universal `MeasuredDraft` plan, fittings & joinery | 90+ | Mixed thicknesses, overlay/inset/grooved backs, plinth elevation, 4-edge doors, GOST gaps, `MOVENTO` box/width/rotation, `FLIPPER` `edgeOpen` & auto `drillMode`, `TIP-ON` standoff clipping, carcass & parallel joinery normals/bounds, bore-vs-groove collisions, through/blind residuals, hardware compatibility |
| Stateful `MeasuredDraft` runtime & mesh/bevel/groove/curve geometry | 45+ | `AddCut` bevel & groove trajectory bounds, `verifyGrooveMesh` cavity/area/corner, `verifyMitreBevelMesh`, `TAnimBlock3D`, `+Z` front orientation, `ArrangeObjects` designation restore, candidate reload, `panelCurves` CW/CCW & round commit topology, `Symbol.for` & 60-min resident TTL |
| Resident Host, batches & publication | 30+ | Measured/worker fingerprint & grant SHA pinning, first-ACK deadline, active & post-restore revocation, anchor restoration, independent readback & all-four-`false` approvals, exclusive publication |
| Production XML, GOST compliance & workshop `.FDB` catalog | 30+ | Cut sizes, band lengths, bore coordinates/types, `<СписокПазов>` `<Тип>0</Тип>` length/sign, rigid/composite hardware counts, duplicates, GOST Table 1/5.2.2/depth/scale, shop sheet limits, `.FDB` thickness/article/enamel markers |
| ESKD 2D drawings, collision-free panel cards & DXF | 13 | GOST 2.302-68 scale gate, AABB label-overlap check, ESKD frame bounds, 1-to-1 panel bore & groove completeness, BOM board area & band-clipped cut size, approval flags, overlap solver, panel deduplication, DXF Y-up flip |
| Semantic recipe diff | 2 | Lost unchanged identity or missing fitting bores |
| Legacy composition, shared carcass & dowel/hinge/depth oracles | 29+ | Source oracle, calibrated restoration, rigid basis/depth bounds, dowel representation, hinged front status, section numbering/drilling, XML model profiles |

The per-revision totals above cover the targeted mutations present at that revision. See [historical property coverage](historical-property-coverage.md) for subsequent additions. No global mutation score is implied.

## Historical defect properties

Seeded deterministic property tests live across `tests/*.test.mjs` using `fixtures/property.mjs`. Replay any seed locally with:

```powershell
$env:BAZIS_PROPERTY_SEED='12648430'; npm test
```

See [historical-property-coverage.md](historical-property-coverage.md) for the complete defect-class inventory and explicit native-only boundaries.

## What a verified native run must demonstrate

Authorization & immutable inputs → independent plan & compliance gate → live native inspection → construction, mounting & calculated drilling → numbering & `Designation` restoration → commit → candidate native save & independent reopen → exclusive publication → final native reopen & readback → anchor restoration → independent completion/batch review (and closed XML verification when exported).

Reports are trusted local evidence, not cryptographic attestation of native GUI execution. A `.b3d` file on disk, matching SHA-256, object count or screenshot never substitutes for independent readback or manufacturing approval (`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`).

For archived chronological CI logs from December 15–22, see [archive/status-history-2026-12.md](archive/status-history-2026-12.md) and [archive/resident-acceptance-2026-12-15.md](archive/resident-acceptance-2026-12-15.md). For active native blockers, see [status.md](status.md).
