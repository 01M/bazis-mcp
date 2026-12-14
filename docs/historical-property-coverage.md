# Historical defect property coverage

Audit boundary: main at 81b6a7f, first-parent-visible GitHub commit listing, 126 commits (initial a5b6799 through 81b6a7f). Commit titles, current regression suites and testing/status evidence were inspected; this is a defect-class inventory, not a forensic audit of every diff or proof of every historical bug. Earlier feature commits may contain undocumented fixes. Fixed examples and targeted mutations remain mandatory.

| Historical repair/evidence | Generated invariant | Scope |
|---|---|---|
| 81bfd44, 38a1f31, 27752b7 | read-contract: identity, partial field evidence, pagination, finite geometry | pure response contracts; native context detection remains fixed integration coverage |
| e4661be, ff8771f, 6972a24, 25aaedf | cabinet-fabrication: finished/core sizes, coaxial blind drilling | planner; native clipping/boring behavior remains native-only |
| 0b4736e, 5700b6f, 8ff769a | hinge-drilling: translated left/right measured bores, permutation and duplicate rejection | independent contract; actual native mounting/owner transfer native-only |
| 2d33a5c | drawer-groove: width variation, wall intersections covered by grooves | planner |
| 8f0a3e6, 616015a | reference-width, batch-stop: absolute/incremental equivalence, rigid anchors, stop on failed recipe | planner and dispatcher |
| a1066ed | fixture-removal: preserve unrelated objects, reject modified fixture geometry | pure native fixture selector |
| b7855a3, 9d88f3a | numbering-identity: durable IDs independent of designation | pure identity; native arrangement options fixed regression |
| b961648, 59aa8d9, 790840a | hinged-depth, job-contract, queue-intent: rigid basis, finish, drilling, intent, invalid data | bounded synthetic oracle, combined-axis native behavior not newly accepted |
| 48e6fd6, ac2afda, 701d9d8, e2d085c, 6e4401b | composition-layout, native-composition, mesh-shape, local-layout: placement, repeated sources, lifecycle faults, mesh winding and vertices | stateful double and pure geometry, not a BAZIS tessellator |
| cab88ff, 0ebf403, 94707d2, 972531c | publication-exclusive, native-composition, queue-intent, job-contract | generated content/faults; exact artifact/provenance cases remain fixed |
| 1907804, 63516f8, 1e7f060 | source-oracle: independent accepted source cannot alias changed native readback | generated source corruption |
| 25bc2ae, 80664bc, f6b2cfd, 340e20b, 018d714 | bundle-eol, editor-formatting: independent normalized sources, AST/token equivalence, comment indentation | generated formatting; actual editor behavior separate |
| 699e253, 81b6a7f | mesh-shape plus existing calibrated lifecycle regression and two targeted mutations | exact original/fine settings remain fixed experiment, not a randomized accuracy guarantee |

## Second increment: additional historical repairs

| Historical repair/evidence | Generated invariant | Scope |
|---|---|---|
| b7a8261 | hinge-article-boundary: exactly one calibrated article each, reject word-adjacent lookalikes | extracted unchanged pure predicate used by native inspection |
| 29227ae, 04b1370, 5d90e67 | reference-catalog: exact MOVENTO family, reject ambiguous catalog and cross-unit bore links | compiler |
| bb78da6 | hinged-source: arbitrary translated geometry, native UID remapping, duplicate rejection | actual pure subtree association |
| b961648 | bridge-admission-error, depth-recipe-evidence: invalid depth is a confirmed rejection, unknown outcome stays unknown; exact recipe, durable status and contradictory evidence | loopback synthetic bridge and queue |
| b2b581d, 6e8804a, 4aaf1b3, 59aa8d9 | native-xml-through-blind-hierarchy: generated valid through/blind bores, material code and nested quantities; changed blind depth rejected | actual PowerShell reader and synthetic XML; fixed tests still check direction, material and finish corruption |
| 226d848, 340e20b, c009954 | resident-sequence: generated sequence length and partial-request polling, missing receipt halts without anchor restoration | stateful host double; no claim of actual direct startup |
| 505b3df, ee42a44, 94707d2 | local-bytes, artifact-bytes, operator-invariant-decimals: bounded reads, links, exact bytes and receipts, decimal localization | temporary files and actual PowerShell helper |
| 699e253, 81b6a7f | calibrated-lifecycle: both section orders, strict fine evidence, restored original setting and fault paths | synthetic setting-dependent mesh, not native tessellation |

## Remaining repair families not yet promoted to generated properties

- 61f9e73, e2494a8: actual native catalog selection and chooser fallback. Article boundary regression now has a generated predicate test.
- XML direction/finish mutations remain fixed regression cases; generated XML now exercises material identity, through/blind mode, blind depth and native hierarchy. Actual native export remains a separate acceptance.
- 89b96d6, 27ef3dd: mutation runner discovery and full mutation-catalog integrity; retain mutation gate, add standalone generator coverage for runner.
- 77e70ca, 9f2b825: explicit startup flag and actual native startup remain fixed tests/native-only; generated resident sequence now covers receipt and anchor state.
- 3f41479: registry eligibility and operator report selection remain fixed temporary-file cases; generated reads/bytes/receipt/decimal properties cover adjacent repairs.
- 99f7340, d9d030f, c3e5fc1: one-shot lab authorization, native transaction/save and independent reopen; fixed integration cases; needs generated command sequences.
- Full native hinged/MOVENTO subtree mounting, customized drawer and native history/elasticity are not simulated by the generated association and catalog invariants. Positive full native product simulations and native acceptance remain needed.
- Mixed TIP-ON BLUMOTION shaft tessellation: full native probe at 20b4cca, calibrated policy implementation; actual setting-dependent native behavior cannot be reproduced by a property runner. Do not repeat diagnostic or claim universal equivalence.

The list above is an open backlog, not complete coverage. Use exact commit diffs and source evidence to expand the inventory, and require every future defect fix to add a property or explicit native-only evidence. Seed replay: `BAZIS_PROPERTY_SEED=12648430` (PowerShell: `$env:BAZIS_PROPERTY_SEED='12648430'`); run `npm test`. Each named property uses independent deterministic cases; failing case index and seed are reported. No automatic shrinking. Keep the existing mutation gate.
