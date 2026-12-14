# Testing and evidence integrity

## Automated gates

```powershell
npm test
npm run test:mutations
```

The first command compiles strict TypeScript and runs Node test suites; the second runs `scripts/MutationIntegrity.mjs` against a temporary copy. CI uses Windows Node 22.14.0 and 26, with both commands mandatory in [.github/workflows/ci.yml](../.github/workflows/ci.yml). CI never launches licensed BAZIS. Synthetic tokens, temporary directories and OS-assigned test ports are used; no customer geometry or real local bridge access.

Code baseline [e2d085c](https://github.com/01M/bazis-mcp/commit/e2d085c8e73c54a19df85def3807dbf35d85f2a2), [CI #99](https://github.com/01M/bazis-mcp/actions/runs/49238971511): 110/110 tests on each runtime, 19/19 targeted mutations killed. Both jobs succeeded. A later documentation revision does not constitute a native retest.

## Preparation regression

The shared local preparation helper is exercised against real temporary files for canonical paths, bounded reads, link rejection where required, exclusive model/script publication, correct adapter bundle selection and session evidence. All historical preparer entrypoints remain. No actual BAZIS model is used by these tests. Windows operator regression checks parse the dependent PowerShell commands and exercise common local report selection, optional exact source hash, manifest selection and invariant dimension formatting.

## What the suites establish

| Area | Test coverage and limit |
| --- | --- |
| Offline geometry | Cabinet and TANDEM drafts, reference-derived MOVENTO and hinged plans, incremental vs absolute width oracle, depth/combined cases, bounds/contours/rigid pose/bore invariants. Bounded geometry, not universal design or load approval. |
| Transport | Synthetic native bridge in VM, real HTTP client and MCP stdio against a mock bridge; strict contracts, context, lifecycle, authorization, error handling. |
| Native worker queue | Exact dimensions/recipe, duplicate ID and scope, valid evidence, durable status, expiry, failure. |
| Native adapter dispatch | Actual worker adapters execute with synthetic filesystem and stubbed native runtimes for hinged/MOVENTO/project; valid and invalid result paths tested. Full positive hinged/MOVENTO native runtime behavior still lacks a stateful end-to-end harness. |
| Mixed composition | Actual composition function exercised against stateful synthetic objects, ownership, translation, drilling, numbering, serialization, candidate/final reload, failure recovery. Same-envelope mesh changes and raw vertex/material fingerprint tested. This is not a CAD/BAZIS mesh simulator. |
| Publication / provenance | Real temporary filesystem tests of shared candidate publication; script revision/fingerprint, durable record and artifact evidence tests; no overwrite. |
| XML | Synthetic XML with local bore coordinates/direction, mode, diameter, blind depth, material code and finish counts; DTD disabled. Real historical XML evidence is separate. |
| Mutation gate | Specific historical surviving defects must trigger the named behavioral test, not a syntax error or unrelated suite failure. |

Relevant paths: `tests/reference-plan.test.mjs`, `tests/hinged-depth.test.mjs`, `tests/product-worker.test.mjs`, `tests/native-worker-adapters.test.mjs`, `tests/project-composition.test.mjs`, `fixtures/native-project.mjs`, `tests/native-publication.test.mjs`, `tests/worker-artifact-evidence.test.mjs`, `tests/native-specification.test.mjs`, `tests/production-positions.test.mjs`, and transport/contract suites.

## Targeted mutation catalogue

The audit of 701d9d8 found 19 surviving targeted mutations and 11 malformed inputs/states. The current mutation catalogue is in [MutationIntegrity.mjs](../scripts/MutationIntegrity.mjs). It requires a green baseline, exact unique mutation targets and the expected named failing test. The temporary source is restored; missing/ambiguous targets or a survived mutation fail CI. Review mutations when code changes; do not simply remove failing targets.

| Defect class | Cases |
| --- | --- |
| Composition | no-op, skip import, skip reload, skip recovery, skip comparisons, skip drilling, skip numbering |
| Worker | disabled project adapter, disabled product adapter, dropped depth, dropped recipe, dropped durable status |
| Depth oracle | stale bounds, corrupted rigid basis, drill mode, drill dimensions, opening width |
| Other | hinged runtime no-op (negative preflight), disabled position comparisons |

19/19 is detection of this finite set, not a global mutation score or proof that all faults are covered. The hinged no-op mutation is detected via a negative entry check; it does not prove a successful native hinged path.

## Integrity changes since the audit

| Revision / CI | Evidence |
| --- | --- |
| 59aa8d9 / #92 | Strict verified result gate, independent depth checks, no profile-envelope waiver, stronger XML and position checks |
| 0ebf403 / #93 | Stateful composition harness and private candidate publication |
| 27ef3dd / #94 failed | New test infrastructure bugs (incomplete fixture and recursive Node discovery), corrected without removing gates |
| 89b96d6 / #95 | Adapter tests and 19/19 mutation gate pass |
| 94707d2 / #96 | Prepared source/script provenance and durable artifact checks |
| 4aaf1b3 / #97 | Stronger hinged geometry, MOVENTO evidence v2, local XML drilling |
| cab88ff / #98 | Candidate publication and recovery for all worker families |
| e2d085c / #99 | Native triangle evidence and same-envelope mesh regression |

The earlier experimental analytic profile-envelope acceptance at 701d9d8 was explicitly removed; diagnostic comparison does not imply equality.

## What a successful worker result must demonstrate

Authorization and immutable input → independent plan → live native inspection → numbering/check → history commit → private candidate save → candidate native reopen and semantic checks → exclusive publication → final native reopen and checks → durable verified state. Operator acceptance independently reads actual model bytes and matching local plan/reports; verifies prepared script hash, revision and implementation fingerprint. Reports are not a cryptographic attestation and cannot independently prove unobserved native geometry. A missing report, failed publication, mismatched source, unverified recovery or unknown outcome cannot become accepted just because a file exists.

Provenance is from a trusted local operator, not remote authentication of the script. Legacy standalone lab saves have separate manual reopen semantics; see [mutation design](mutation-design.md). The latest native tests are not performed by CI; [native acceptance](native-acceptance.md) describes the next grouped gate.

## Remaining integrity work

- Positive full native runtime simulations for hinged and MOVENTO, including real control flow, fresh native output checks and operation failure paths; current adapter tests stub those two runtimes.
- Source-oracle binding for mixed composition (independently registered plan and accepted native evidence, not only initial live snapshot), including complete component hierarchy and machining.
- Full elastic-plane positions/weights/ranges/readback validation, finish placement and material identity; expand fault and mutation suites as coverage grows.
- Actual API 9 mesh fingerprint availability and coordinate frame/tessellation behavior, real profile discrepancy root cause, and native recovery. No tolerance waiver.
- Fresh native acceptance for hardened implementations, actual numbered XML export and manufacturing/engineering evidence. See [status](status.md) and [roadmap](native-first-roadmap.md).

Do not treat passing tests, a matching SHA, count or screenshot as manufacturing approval. Engineering and blank sizes remain unapproved.

Shared publication now also encloses completion reports, including composition; failure to write final evidence triggers the same recovery and hash-checked output cleanup as a final native reload failure. Existing mutation targets remain; synthetic report-failure cases and single-width/batch-oracle equivalence cover the simplification. No new native acceptance.

Native worker lifecycle now shares one current-document check, scratch creation, job-location registration, native load and verified output transition. Adapter regressions cover two sequential jobs per family, distinct outputs, wrong current document before mutation and changed source bytes. No change to native approval scope.
