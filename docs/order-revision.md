# Local order revision

A passport freezes one release of one order in a new private directory. It is never refreshed by a check. Keep the inputs and original package read-only. Use a separate saved copy for [manual review](order-review.md). Do not put the passport, observations, catalog manifests, drawings, measurements or other private data in Git.

## Issue once

For a complete order with a workshop catalogue use [Run-Order.mjs](order-workflow.md#one-input-for-the-whole-order). The same `ORDER.json` also drives offline preview and `Prepare-MeasuredDraft.mjs --order`. Put the exact drawing survey in `measurements.siteSurvey` if used. It participates in the album source check. A local `.b3d` fitting file requires a validated donor entry for that ID, and issue checks its header, extension and pinned bytes. Other fittings retain their `.f3d` or `.fr3d` requirement. The individual commands below remain available for partial records and later checks.

Build with `npm run build`. Prepare the order JSON locally. The example shows the shape only. Replace the synthetic `codeRevision` with the actual 40-character generating Git SHA and supply the original measured plan inputs. Use a stable orderId, a new revisionId for each issue and the prior revisionId as parentRevisionId (null for the first). The generated measured projectId is a separate package identifier.

```json
{
  "orderId": "example-44",
  "revisionId": "R3",
  "parentRevisionId": "R2",
  "codeRevision": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "measurements": {"widthMm": 650, "heightMm": 810, "depthMm": 390},
  "openQuestions": ["Confirm the wall clearance"],
  "catalogVersion": "2026.1",
  "shopProfileVersion": "shop.2",
  "intent": {
    "measured": {
      "source": "example", "width": 650, "height": 810, "depth": 390,
      "runs": [{"id": "one", "width": 650, "levels": [
        {"id": "cab", "height": 810, "cabinet": {"depthMm": 390, "panelThicknessMm": 16, "shelfCount": 1}}
      ]}]
    },
    "options": {}
  }
}
```

Keep all compiler options, including material maps, edges, orientation and hardware, in intent.options. Preserve measured and options from a **full** edit. The package projectId takes precedence on recompilation. The local profile and any embedded profile must agree. Record the original survey and unresolved decisions explicitly. No automated check can recover omitted site observations.

Use the matching checkout and a completed measured package. Use its own recipe and receipt, the actual shop profile JSON and the current generator for the album. Use fresh private output directories. An existing album without the new source and rendered-file hashes remains readable by the legacy workflow. Generate a new one before including it in a passport.

The nested `intent` above is the passport format. To replan with `bazis_plan_measured_project`, pass `measured` and the supported option fields at the top level of the request. For a three-way comparison supply only the full planner response's `recipe` as `nextRecipe`.

```powershell
node scripts/Generate-MeasuredDrawings.mjs --recipe PACKAGE/recipe.json --receipt PACKAGE/receipt.json --shop-profile PROFILE.json --out ALBUM
node scripts/OrderRevision.mjs issue ORDER.json PACKAGE CATALOG.json PROFILE.json ALBUM NEW_DIRECTORY
node scripts/OrderRevision.mjs check ORDER.json PACKAGE CATALOG.json PROFILE.json ALBUM NEW_DIRECTORY/order-revision.json --compact
node scripts/OrderRevision.mjs check ORDER.json PACKAGE CATALOG.json PROFILE.json ALBUM NEW_DIRECTORY/order-revision.json COPY.b3d
node scripts/OrderRevision.mjs observe ORDER.json PACKAGE CATALOG.json PROFILE.json ALBUM COPY.b3d
```

* For a fitted project append `--fittings MANIFEST.json` on all three revision commands. Only `check` accepts `--compact`, which must come last. Use only a trusted local catalog manifest, the same array of catalogId and absolute filename pairs supplied to preparation. Hardware files are reread, including when only their contents change. No file path comes from MCP or the saved passport.
* Use the actual local catalog file. Its entire byte content and declared version are pinned. If the package or options include workshop material checks, supply the matching workshop catalog JSON. The material report must reproduce. Other catalogs are opaque byte evidence. Referenced external resources beyond the explicit fitting manifest are outside the check.
* Issue checks the original package with Review-MeasuredBatch including its candidate, publication, receipt, resident markers and any single closed XML. The intent must reproduce the recipe with the selected profile. Resident and empty-seed packages require the code SHA to match the manifest. For standalone legacy packages the code SHA is an operator declaration. Lineage, survey and questions are also declarations. Check uses fresh observations, including after an edit. An explicit COPY.b3d replaces only the model being compared. It never becomes a published model.
* A dash in place of ALBUM or no XML in the original package supports a partial passport. Unissued artifacts cannot turn current when files appear. Issue a new revision with a new directory. XML provenance still needs a witnessed export. For strict zero-width review use the separate [measured batch workflow](measured-design.md#private-xml-reports).
* The private directory holds order-revision.json. The checksum detects accidental changes to the record. It is not a signature. Keep the original safe. Issue checks drawing report status, project, the generating recipe, receipt and shop profile, page inventory and exact rendered bytes. Use the same JSON input files for generation. The report and all SVG, HTML and optional DXF files participate in the album pin. A declared `workshopFile` binds exactly `workshop.json`, including its byte digest. When the report declares `albumPdf`, the single canonical `album.pdf` and its exact SHA-256 also participate. An alias, a stale digest, a missing declared PDF or any additional file fails issue. Earlier HTML-only inventories remain valid. Keep extra viewer-generated PDFs outside this directory.
* `observe` prints a private current observation for the read-only MCP tool `bazis_check_order_revision`. Pass `{passport, current, compact: true}` as JSON objects. The tool uses supplied observations only. Never substitute the passport's issued section for a fresh observation. Compact omits identifiers and question text. Keep inputs below the 16 MiB passport limit. Linked files, ambiguous inventories and unstable reads fail closed.

## Deterministic interpretation

For example, changing both the profile and the model produces the following entry for XML in either response format.

```json
{"status":"stale","reasons":["shopProfile.changed","b3d.changed"]}
```

| Change | Artifacts affected |
| --- | --- |
| Different orderId or invalid passport | Reject the comparison |
| Revision or parent, measurements, intent, shop profile, catalog version or bytes, fitting pins | Recipe, B3D, receipt, XML and album |
| Recipe bytes | Recipe and all four downstream artifacts |
| B3D bytes | B3D modified, receipt binding stale, XML and album stale |
| Receipt bytes | Receipt, XML and album |
| XML only or a drawing file only | Only that document or album |
| Code SHA alone or open questions | Requires review, no automatic geometry change |

Each artifact has a status (current, stale, modified, missing or unissued) and all applicable reasons. For example, changing the model and a profile yields both b3d.changed and shopProfile.changed on XML. Missing files are explicit. JSON object key order in intent is immaterial, array order is significant. Files are byte-exact. Exit 2 means the set is incomplete or out of date. Exit 1 means verification could not finish. A current set may still have open questions. Neither freshness nor a successful issue grants any of the four approvals.
