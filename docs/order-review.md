# Read-only order review

Keep the original release intact. First use `node scripts/Review-MeasuredBatch.mjs DIR` on its matching checkout. A failed, incomplete or uncertain package is not a baseline. Preserve the markers. The local order review never opens a B3D in BAZIS or writes to the package.

## Capture once on a saved copy

Follow [reference capture](order-workflow.md) using the current OrderReference.ps1 and a disposable runtime. Save a separate copy first. Reopen that exact copy, stop the bridge and keep the document isolated during capture. The script reads the script-owning document. Do not run it in a worker session or on an unsaved order. Preserve the private reference.json and the matching copy together. Identical on-disk bytes during capture do not prove the absence of unsaved in-memory edits.

```powershell
node scripts/Review-Order.mjs COPY.b3d reference.json --compact
node scripts/Review-Order.mjs COPY.b3d reference.json recipe.json receipt.json next.json
```

The CLI checks the copy against the snapshot before and after review. Keep stdout private. Exit 1 indicates invalid input, 2 unresolved findings, 0 no blocking findings in the requested scope. Check reviewRequired even with exit 0. The MCP tool `bazis_review_order` takes the same in-memory JSON documents with no file arguments. It cannot check disk bytes. Use compact=true for a bounded preview with complete totals.

* Pass snapshot alone for an arbitrary order, optionally with an array of explicit bindings as in [reference audit](../scripts/reference-audit.mjs). No recipe or measured keys are needed. Panels and joints use local UIDs. A joint here is one native drilling carrier with its associated panels. A valid contradictory layer stack or failed measured dimension on a bound mechanism goes into defects. Duplicates and unmatched drilling go into ambiguities. Missing measurements, definitions or evidence go into missingData. Unknown is distinct from zero. An empirical pattern alone cannot prove a production defect.
* For reconciliation pass snapshot, base containing recipe and receipt, and optionally nextRecipe (a compiled measured recipe from the full plan or edit). The last CLI argument next.json is optional. The receipt may omit outputPath for MCP. The baseline record, numbering phases, approvals, project, geometry and machining are checked again. File authorization, host restoration records and the published bytes still require package review. The new recipe can have a different generated projectId. Only compare revisions of the same order.

## Read the changes

Read rows by semanticId, the measured identity property. manual compares observed panels to receipt readback. intent compares the two plans. Each field shows before and after, with separate numbering changes. Hardware changes list affected fitting IDs. Axes and placement use the global frame, bores use the panel frame. Missing or duplicated keys prevent a guessed assignment. Reordered shelves or partitions and changed partition neighbors need human review. Repeated ArtPos values are allowed and never establish identity.

States are unchanged, manual, intent, converged, independent, conflict and ambiguous. Presence changes denote additions and removals. Matching additions still require review. A shared change to a comparable value can converge. The report conservatively flags coupled geometry and machining changes. Independent refers to the observed fields only. Always decide in the editor, then compile and verify a new release. No command merges changes.

The scope is measured panels and their observed operations. Native cuts use the metadata and triangle stream recorded by the receipt. A different tessellation is a discrepancy. A hidden program change with identical captured evidence cannot be inferred. Original receipts do not bind every optional band attribute, carrier adjustment or animation. Check hardware, closed XML, drawings and workshop requirements independently. The new capture fields require separate native acceptance. All four approvals remain false.
