# Standalone connector probe records

Use [the operator guide](operator-guide.md) for authorization and preparation. Keep all cards, catalog fragments, attempts, measurements and exports outside Git. Run the CLIs from the private bench with the exact clean checkout used for preparation, except for the closed review below. None of these records grants permission to start a session.

## Closed end-first reference

The [accepted standalone model](archive/native-results.md#end-first-reference) on `904e37f` supplies 16 installations, 32 bores, four verified pairs, both reloads, a restored anchor and clean stop. The closed export had no warnings, no inside cups and no separate Ø10 bore. The 20 mm pin depth gives `dowelBottomClearanceMm: 0`. Keep all four approvals false.

From its bench run `node <checkout>/scripts/Review-JoineryProbe.mjs --id <probeId>`. Only this standalone read-only reference review can replay that specific prior SHA on a newer clean checkout. It still reconstructs the original manifest, loader and body, verifies the grant and evidence, and requires unchanged closed bytes. Preparation, fragment transfer and edited-copy review retain their revision checks.

* Preserve the granted cards. If the main material uses another code, add `"materialCodes":{"connector":"MAT-S","dowel":"MAT-D"}` to the witness with the two actual observed strings. Future cards may declare `materialCode` directly. Conflicting declarations fail. With no declaration the material must use the object code. An explicit mapping requires one eight-piece row per mapped article. Check both names, codes, quantities, representative and piece units separately.
* Accept eight individual designated panels or four groups of two with an explicit empty designation. For each pair require the representative identity and its exact local holes. Match the sole eligible partner by size on the same plain stock under one half-turn about the depth axis, transforming every origin and direction together. No tape, grooves, laminates or residual pieces. An asymmetric edit prevents grouping. Verify 32 operations, or 40 with the separately witnessed seats.

## Before preparation

Create one UTF-8 `cards.json` in the bench root from two individually witnessed catalog entries. The following illustrates **synthetic data only**. Replace all example names, codes, labels and source notes with observed values. Use the literal connector article `7x50` for a confirmed generic screw or `KON 7x50 IB` for the specifically marked variant. The dowel article is always `8x30`. A different size, a conflicting article or an unconfirmed choice blocks the probe.

Keep `name` and `code` separate for both XML object and main material. Pin `label` to the exact `Params.Name` and `nativeName` to the exact mounted `o.Name`. Supported spellings are `Name`, `Name\rCode` (one carriage return) and `Name (Артикул Code)`. A distinct plain dialog label is also permitted. Each observation must match its own declared string, including case, spaces and the choice of `x`, `х` or `×`. Only size checks fold these characters. The two cards must have distinct labels, codes and native names and use pieces.

The [API reference](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html) describes both name fields as strings. A catalog string alone cannot establish their live formatting. The controller writes each raw selection before article comparison. On mismatch keep `selection-connector.json`, `selection-dowel.json` and any mounted tree in the same attempt. Cancellation stops at the current choice. A pre-mount stop leaves the object name unobserved.

```json
{
  "connector": {
    "article": "7x50",
    "label": "Example screw 7x50 (Артикул EXAMPLE-S)",
    "name": "Example screw 7x50",
    "code": "EXAMPLE-S",
    "nativeName": "Example screw 7x50\rEXAMPLE-S",
    "unit": "шт",
    "source": "Synthetic card S",
    "witnessed": true
  },
  "dowel": {
    "article": "8x30",
    "endDepthMm": 20,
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

Keep the original card file byte-for-byte for transfer. The screw requires an Ø8 passage through 16 mm and an Ø5 × 35 mm end pilot. Each dowel has an Ø8 × 10 mm face hole. Its Ø8 end hole must match the card in local definitions, calculated drilling, both reloads, XML and the edited copy. Only the two numeric depths below are supported. Omission retains the original 22 mm expectation.

| `dowel.endDepthMm` | `dowelBottomClearanceMm` in receipt and review | Meaning |
| --- | --- | --- |
| 20 | 0 | No bottom clearance. This misses the shop allowance by 2 mm. |
| 22 or omitted | 2 | Nominal +2 mm allowance for the 20 mm remaining length. |

The review compares calibration evidence only. Physical head seating, drill point, adhesive space and shop acceptance remain open.

## Selection and mounted datums

The controller and the independent review require `accepted === true`, an empty `errors` array and a string `FileName`. Both `datum` and `FindDatumMode` record the result of `FindDatumMode()` and must equal numeric `3` (`faceButt`). The [live dowel selection](native-api9-observations.md#выбор-евровинта-и-шканта) returned this result even though `Params.DatumMode` was zero.

| Card | Required `Params.FastType` | Allowed `Params.DatumMode` | Allowed mounted `o.DatumMode` in the snapshot |
| --- | --- | --- | --- |
| Connector | `1` (screw) | `3` | `3` or `null` |
| Dowel | `3` (pin) | `0` or `3` | `0`, `3` or `null` |

Each reference choice requires `Params` with the exact card label in `Params.Name` and numeric values from its row. Only a pinned `.f3d` transfer may return `Params === null`. If it returns parameters, the same checks apply.

The runtime records an unavailable mounted datum as `null`. For every allowed value, verify the exact `nativeName`, local hole definitions, calculated bores from `DrillHoles()` and panel links from `FindConnectedFasteners` after mounting and on both reloads. A change of datum across reloads fails comparison.

## faceButt panel order

For these two parametric fittings, pass the end panel as `panel1` and the side face as `panel2` to `MountFurniture`. Keep `site.panelIds`, receipt pairs and `FindConnectedFasteners` in the original order `[side, butt]`. The [independent review](../scripts/joinery-review.mjs) checks each pair, seam and carrier UID against the plan.

| Coupons | Native panel1 | Native panel2 | Expected screw direction |
| --- | --- | --- | --- |
| D187L, D219L | bottom | side-left | +X |
| D187R, D219R | top | side-right | −X |

The [side-first diagnostic](native-api9-observations.md#порядок-панелей-facebutt) returned 16 objects with the expected names and mounted datum 3. It produced eight 128 mm through holes along ±Y and no linked carriers. Stop on any such result. The corrected order passed on the [closed reference](#closed-end-first-reference).

## Editor and source verification

Open only `Run-JoineryProbe.js` in the script editor. For inspection of the changed transfer copy use only `edited/Inspect-Edited.js`. Each has its own adjacent `joinery-body.js`. Leave both bodies closed. The inspection body contains the moved dowel prediction.

* Each entry pins the exact size and SHA-256 of the root `manifest.json`. Its `grant`, `body` and, for transfer, `editBody` records bind byte counts and SHA-256 values. The loader checks canonical single-link files and passes the verified body buffer directly to `vm.Script`. It never reopens the body to execute it or hashes the editor file.
* The Node review rebuilds the package from the clean checkout, grant and cards. It requires exact manifest and body bytes, even if a changed digest accompanies a changed body. For each changed editor file [verifyFormatting](../scripts/resident-source-evidence.mjs) compares JavaScript syntax trees and token spellings without executing the file. A BOM, indentation, spacing and mixed line endings may pass. A changed literal, operator or line break that changes parsing fails. This check occurs during review. It cannot authorize execution of an untrusted entry.
* Check `failure.json` in the relevant directory even if there is no attempt marker. A loader or preflight failure can precede the first dialog. Preserve the first diagnostic, including any recovery error. A missing diagnostic is inconclusive if the directory was unsafe or unwritable. Never restart that ID.

## Closed export and witness

For each attempt use its own `evidence/<probeId>/`. Read the attempt marker and receipt before touching the published copy. Keep the original ID and stop on failure, revocation, missing completion, inconsistent records or uncertainty. Never recreate a missing receipt by hand.

1. After successful restoration and shutdown, hash the closed `export/<probeId>.b3d`. Open that exact file for native export without edits. Preserve identity properties, panel designations, dimensions, local drilling, materials, piece units and article codes. Export `export.xml` in UTF-8. Close the unchanged model. Hash both files and record the actual warning count.
2. Verify the outside heads and absence of inside cups. For **32 bores without separate countersinks**, after witnessing that absence, use `"noSeparateCountersink": true` and `"countersinks": []`. This records no flush-seat claim. If eight Ø10 × 1.5 mm external seats are actually observed, keep the original eight-seat witness instead. This also applies to **40 bores**, where all eight separate operations must appear in native drilling and XML. A partial set, a missing observation or contradictory absence fails.
3. Write `witness.json` alongside the XML. Use lowercase hexadecimal SHA-256 values. The **incomplete example** shows one seat for the eight-seat case. For that case supply all eight observations, including both hands and depths. For the absence case replace the whole array with the two fields above. `at` and `axis` refer to world coordinates in the probe, with positions measured in mm. Each `id` ends in `/connector/1` or `/connector/2` under `D187L`, `D187R`, `D219L` or `D219R`. Do not fill observations from the plan.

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
