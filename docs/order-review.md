# Read-only order review

For an existing order without a recipe, start with the reference alone. For a measured release keep the original intact and first use `node scripts/Review-MeasuredBatch.mjs DIR` on its matching checkout. A failed, incomplete or uncertain package cannot serve as a baseline. Preserve the markers. Local review never opens a B3D in BAZIS or writes to the package.

## Capture once on a saved copy

Reuse an existing matching reference whenever it has the evidence needed. Legacy snapshots lacking semantic keys can still be audited. They cannot prove which measured parts survived.

For a separately authorized new capture, save a copy, stop the bridge and reopen that exact copy outside any worker session. Use `pwsh -File scripts/OrderReference.ps1` to prepare a disposable script and copy its path. Run only that copy in the script-owning document. Keep it isolated during capture. Preserve the private reference.json and matching copy together. Identical on-disk bytes during capture do not prove the absence of unsaved in-memory edits.

```powershell
node scripts/Review-Order.mjs COPY.b3d reference.json --compact
node scripts/Review-Order.mjs COPY.b3d reference.json recipe.json receipt.json next.json
```

The CLI checks the copy against the snapshot before and after review. Keep stdout private. Exit 1 indicates invalid input, 2 unresolved findings, 0 no blocking findings in the requested scope. Check reviewRequired even with exit 0. The MCP tool `bazis_review_order` takes the same in-memory JSON documents with no file arguments. It cannot check disk bytes. Use compact=true for a bounded preview with complete totals.

* Pass snapshot alone for an arbitrary order, optionally with an array of explicit bindings as in [reference audit](../scripts/reference-audit.mjs). No recipe or measured keys are needed. Panels and joints use local UIDs. A joint here is one native drilling carrier with its associated panels. A valid contradictory layer stack or failed measured dimension on a bound mechanism goes into defects. Duplicates and unmatched drilling go into ambiguities. Missing measurements, definitions or evidence go into missingData. Unknown is distinct from zero. An empirical pattern alone cannot prove a production defect.
* For reconciliation pass snapshot, base containing recipe and receipt, and optionally nextRecipe (a compiled measured recipe from the full plan or edit). The last CLI argument next.json is optional. The receipt may omit outputPath for MCP. The baseline record, numbering phases, approvals, project, geometry and machining are checked again. File authorization, host restoration records and the published bytes still require package review. The new recipe can have a different generated projectId. Only compare revisions of the same order.

## Read the changes

The two calls below use already loaded private JSON objects. The optional mechanism bindings follow the [reference review contract](measured-design.md#stage-7-reference-review).

```js
const audit = await callTool('bazis_review_order', {snapshot, compact:true})
const diff = await callTool('bazis_review_order', {snapshot, base:{recipe, receipt}, nextRecipe})
```

For example, if the original left side was a plain board, the designer changed it to oak and renumbered it, and the new intent calls for ash, its state is `conflict`. Its two field lists show `material`, while `numbering` retains the before and after positions. A move of a shelf with an independent material change in the new intent is `independent`. Neither result transfers a value to a different part.

Read rows by semanticId, the measured identity property. manual compares observed panels to receipt readback. intent compares the two plans. Each field shows before and after, with separate numbering changes. Hardware changes list affected fitting IDs. Axes and placement use the global frame, bores use the panel frame. Missing or duplicated keys prevent a guessed assignment. Reordered shelves or partitions and changed partition neighbors need human review. Repeated ArtPos values are allowed and never establish identity.

Each planned edge retains its attributes and `resolvedSide` in the panel frame. A change of front can move a band to the opposite side while its declaration still says `front`. The native comparison continues to use observed contour indices. Partition order follows world X along the first wing and Z on a quarter-turned return. Shelf order follows Y.

States are unchanged, manual, intent, converged, independent, conflict and ambiguous. Presence changes denote additions and removals. Matching additions still require review. A shared change to a comparable value can converge. The report conservatively flags coupled geometry and machining changes. Independent refers to the observed fields only. Always decide in the editor, then compile and verify a new release. No command merges changes.

The scope is measured panels and their observed operations. Native cuts use the metadata and triangle stream recorded by the receipt. A different tessellation is a discrepancy. A hidden program change with identical captured evidence cannot be inferred. Original receipts do not bind every optional band attribute, carrier adjustment or animation. Check hardware, closed XML, drawings and workshop requirements independently. The new capture fields require separate native acceptance. All four approvals remain false.
