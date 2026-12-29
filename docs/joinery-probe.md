# Standalone connector probe records

Use [the operator guide](operator-guide.md) for authorization and preparation. Keep all cards, catalog fragments, attempts, measurements and exports outside Git. Run the CLIs from the private bench with the exact clean checkout used for preparation. None of these records grants permission to start a session.

## Before preparation

Create one UTF-8 `cards.json` in the bench root from two individually witnessed catalog entries. The following illustrates **synthetic data only**. Replace all example names, codes, labels and source notes with observed values. Preserve the literal `article` fields. Use the exact dialog label for `label`, the separate object and material name for `name` and the actual inventory code for `code`. The native name can be the name alone or the name followed by a carriage return and the same code. Both records must use pieces. The two names, labels and codes must distinguish the entries.

```json
{
  "connector": {
    "article": "KON 7x50 IB",
    "label": "KON 7x50 IB",
    "name": "Example KON 7x50 IB",
    "code": "EXAMPLE-S",
    "nativeName": "Example KON 7x50 IB\rEXAMPLE-S",
    "unit": "шт",
    "source": "Synthetic card S",
    "witnessed": true
  },
  "dowel": {
    "article": "8x30",
    "label": "8x30",
    "name": "Example wood dowel 8x30",
    "code": "EXAMPLE-D",
    "nativeName": "Example wood dowel 8x30",
    "unit": "шт",
    "source": "Synthetic card D",
    "witnessed": true
  }
}
```

Keep the original card file byte-for-byte for transfer. Confirm the connector variant, wooden dowel length, drilling directions, tool depths and countersinks with the shop. Missing or contradictory data stops preparation.

## Closed export and witness

For each attempt use its own `evidence/<probeId>/`. Read the attempt marker and receipt before touching the published copy. Keep the original ID and stop on failure, revocation, missing completion, inconsistent records or uncertainty. Never recreate a missing receipt by hand.

1. After successful restoration and shutdown, hash the closed `export/<probeId>.b3d`. Open that exact file for native export without edits. Preserve identity properties, panel designations, dimensions, local drilling, materials, piece units and article codes. Export `export.xml` in UTF-8. Close the unchanged model. Hash both files and record the actual warning count.
2. Record all eight observed external head seats separately, including position, axis, diameter, depth, flush seating and a short observation identifying the actual section or other evidence. Keep the evidence even if there is a mismatch. A triangle count or a target dimension alone cannot establish a countersink. If the native calculation includes separate Ø10 × 1.5 mm blind bores, all eight must also be present in XML. A partial set fails. Without a separate operation the comparison requires 32 bores and all eight independent seat observations.
3. Write `witness.json` alongside the XML. Use lowercase hexadecimal SHA-256 values. The following **incomplete example** shows the first seat only. Supply every observed seat, including both hands and depths. `at` and `axis` refer to world coordinates in the probe, with positions measured in mm. Each `id` ends in `/connector/1` or `/connector/2` under `D187L`, `D187R`, `D219L` or `D219R`. Do not fill observations from the plan.

```json
{
  "probeId": "<attempt ID>",
  "revision": "<exact checkout SHA>",
  "route": "reference",
  "modelBeforeExportSha256": "<closed model before export>",
  "modelAfterExportSha256": "<closed model after export>",
  "xmlSha256": "<closed XML>",
  "exportWitnessed": true,
  "exportWarnings": 0,
  "noInsideCups": true,
  "countersinks": [
    {
      "id": "D187L/connector/1",
      "panelId": "D187L/side-left",
      "at": [0,8,150],
      "axis": [1,0,0],
      "d": 10,
      "t": 1.5,
      "flush": true,
      "observation": "<observed section and evidence>"
    }
  ],
  "engineeringApproved": false,
  "productionApproved": false,
  "manufacturingBlankSizesVerified": false,
  "attachmentVerified": false
}
```

Run `node <checkout>/scripts/Review-JoineryProbe.mjs --id <probeId>` from the bench. A successful reference review is required before a separately authorized transfer. Repeat the export and review for that new ID with `route` set to `f3d`. A transfer review rechecks the pinned reference, both sources and the native comparisons. Hardware must be eight connectors and eight dowels, with one grouped row of eight or eight distinct individual rows per article. The main material mirrors the object quantity. It contributes no additional pieces. Any foreign representative, missing article, additional row or body mismatch blocks the result.

## Edited transfer copy

After reviewing the transfer, copy its unchanged published model to `edited/result.b3d` under the transfer ID. Preserve the input digest. Use native properties on that copy to move only `D219L/dowel/2` from 133 to 101 mm from the front, changing world Z from 86 to 118 mm. Save, close and reopen that copy. Run the generated `edited/Inspect-Edited.js` on it once within the authorized time. The script reads the saved geometry and records `edited/receipt.json`. It never edits or saves the model. Stop if evidence is missing or the authorization expired.

Repeat the closed export procedure in `edited/` using the changed model. Its own `witness.json` uses the transfer ID, the same revision, `route` equal to `edited`, and four additional fields.

| Field | Required observation |
| --- | --- |
| `inputSha256` | SHA-256 of the unchanged transfer before editing |
| `editedOnSeparateCopy` | `true` after confirming only the copy changed |
| `propertiesEditable` | `true` after a native property edit |
| `savedAndReopened` | `true` after saving and reopening that copy |

Run `node <checkout>/scripts/Review-JoineryProbe.mjs --id <transferId> --edited`. This checks all three exports, both relocated holes, unchanged remaining geometry, links and article quantities. Any nonzero exit blocks the comparison. Even a match leaves automatic redistribution, physical seating, stock strength, drill-point allowance and production approval open.
