# Windows operator guide

Use [NEXT_SESSION.md](../NEXT_SESSION.md) to decide **whether** a native run is needed. This is the command reference, not a request to repeat already-accepted scenarios. Exact acceptance status and open blockers live in [status.md](status.md).

## Grouped acceptance for BAZIS 2026.12.3

Use PowerShell 7 in the clean, CI-verified checkout with dependencies installed. Both modes only prepare files. Neither starts BAZIS or dispatches a request. All four approvals stay false.

Rehearse with `npm run build && node scripts/Prepare-ResidentAcceptance.mjs --dry-run`. Expect `SyntheticPreflightOnly`, seven scenarios and eight script checks. The temporary host and packages are removed. The command preview uses placeholders.

The synthetic rehearsal omits `tipBottom` and `tipSide`. The current 956A1002 binding requires a 2 mm gap while the adhesive plate check requires at least 2.6 mm. Supplied conflicting pins block preparation. Keep the magnetic cases open until the actual mount and clearance have been verified. Also check the remaining overlay adjustment for 70T3550. Never transfer synthetic calibration to the shop.

### Private inputs

On a clean PC, save **one** new empty `.b3d` in BAZIS 2026.12.3 using **Файл → Создать → Модель → Сохранить**. Close it without adding a frame, hidden panel or other object. Keep it outside Git and outside the disposable lab. Set `BAZIS_EMPTY_SEED` to its full local path and `BAZIS_ACCEPTANCE` to your private input directory in the PowerShell session. Use ordinary local directories without junctions, symlinks or cloud redirects, and single-link files. Keep all paths, files, hashes and generated commands private.

- `--empty-seed` creates `%LOCALAPPDATA%\BazisMcpLab` if absent. One read supplies separate copies for `anchor.b3d` and each `Start-MeasuredDraft.b3d`. No saved job or numbered family is required. Offline preparation checks the binary `BZ85` header, size (5 bytes through 64 MiB) and SHA-256. Only the live script can establish `currentFileData.model.Count === 0`. Stop on any mismatch. Never use a customer file.
- `--inputs` selects the directory containing these three UTF-8 JSON files.
  - `acceptance.json` contains `pins`, `cores` and `edge`. Omit `fixture` and all seed or anchor fields.
  - `catalog.json` is an array of `{catalogId, filename}` records, exactly one per distinct `catalogId`. Use absolute local paths to the corresponding `.f3d` or `.fr3d` files.
  - `materials.json` uses the [workshop catalog](../scripts/workshop-catalog.mjs) format with `schemaVersion: 1`, `sourceMode` of `manual` or `xml-export`, `engineeringApproved: false` and a `materials` array. Supply exact `name`, `article`, `kind` (`sheet` or `edge`) and measured `thicknessMm`. In `acceptance.json`, map each required sheet thickness (16 and 38, plus 18, 19 or 22 as used) under `cores` to the JSON string `"name\rarticle"`. Use the same syntax for `edge` and supply an edge record with thickness 1 mm and confirmed roll `widthMm` covering at least 38 mm. Inferred gauges and name-only matches block preparation.

Each entry in the `pins` object contains its exact `article`, local `catalogId` and independently verified lowercase `sha256`. The generator supplies all site and panel IDs. Use only confirmed [mount measurements](measured-design.md#additional-calibrated-bindings) in millimetres. Omit unavailable optional entries and check `omitted` before proceeding. A missing pin leaves its scope open. Never copy synthetic offsets into a local pin.

| Pin key | Article | Additional fields |
| --- | --- | --- |
| `hinge71` (required) | `71B3550` | Optional `endOffsetMm` |
| `flipper` (required) | `FLIPPER` | Optional `frontInsetMm`, `rearInsetMm` |
| `runner350` or `runner400` (at least one) | `760H3500S` or `760H4000S` | `calibration` with `bodyDepthMm`, `drawerHeightMm`, `bottomRecessMm`, `boxHeightMm`, `boxDepthMm`, `offsetYmm`, `offsetInwardMm`, `boreYmm`, `frontBoreMm`, `rearBoreMm` |
| `hinge70` | `70T3550` | `calibration` with `cupOffsetMm`, `pilotOffsetMm`, `pilotPitchMm`, `platePitchMm`. Optional `endOffsetMm` |
| `tipBottom`, `tipSide` | `956A1002` | Separate bottom and closing-side `calibration` objects with `doorInsetMm`, `boreFromInnerMm`, `mountFromInnerMm`, `mountFromDoorRearMm` |
| `pad`, `target` | `2 16230 10 BL`, `TARGETJ10/P16/M6` respectively | Explicit `frontInsetMm`, `rearInsetMm` per kit |

Check the runner against the laboratory envelope. The 350 uses a 380 mm body and 18 mm overlay. The 400 uses a 480 mm body with a 16 mm inset front, or a 461–479 mm body with a 19 mm overlay and a gap of `500 − 19 − bodyDepthMm`. Confirm those datums locally.

### Prepare once, then run and review

```powershell
npm run build && node scripts/Prepare-ResidentAcceptance.mjs --authorize --empty-seed "$env:BAZIS_EMPTY_SEED" --inputs "$env:BAZIS_ACCEPTANCE"
```

1. Require `ResidentAcceptancePrepared` and `startMode: "empty-seed"` and inspect the revision, `expiresAt`, selected cases and private `acceptance-report.json`. The new host and 5–8 measured packages share a revision. Each grant lasts at most 60 minutes. Skip the individual preparation commands in §3.3.
2. Only with separate live authorization, stop the ordinary bridge. In a dedicated BAZIS session open the **generated** `anchor.b3d`, run its `host.js` once and wait for `host-ready.json`. Run the printed `commands.run` (`Run-ResidentBatch.mjs`) once in PowerShell. Never run a measured script manually, edit a model or switch tabs during dispatch.
3. Require `ResidentBatchVerified`, independent readback and restored host anchor for every ID. Stop the host and confirm `host-stopped.json` as in §3.3. Reopen each published copy separately. Inspect the paired 400 × 350 mm through cuts in the 38 mm worktop and 16 mm roof. Require all reveal faces and reject spanning triangles. Check both corner filler joints, seam bearing, rotated pilots and hinges, opposite drawer travel, horizontal axes of the whole and section lifts, opening direction and 90°/95° stops. Lift hardware and loads remain unverified.
4. Close all animated fronts and drawers. Export one witnessed XML per package into the corresponding `measured-*` root. Run the printed `commands.review` (`Review-MeasuredBatch.mjs` with `--require-xml --strict-zero-width`). Require `allReopened: true` and every XML check. Compare the resized mounts, bores, `frameMm`, `outlineMm`, grain and edge indices after numbering and both reloads.
5. For each single-band control in `rows[].calibration`, match its semantic key and local side to the receipt, then locate the same numbered part and band in `СписокКромок1..4` in the closed XML. Record the witnessed slot privately for each orientation. Leave uncertain sides unmapped. Four identical bands alone cannot establish a mapping.

Stop on blocked preparation, expiry, ambiguous evidence, a strict XML failure or unexpected drift. Retain all files, claims, attempt and revocation markers. For timeouts or unknown outcomes inspect the same job ID. Never dispatch a replacement or assume draft recovery proves host restoration.

## One saved copy

After separate approval and verified shutdown, retain the intact baseline and edit one separate saved copy. Group the shelf move, equal ArtPos on distinct panels, renumbering, copied and lost keys, one changed groove and one drilling change. Save and reopen that copy. With the bridge stopped, use `pwsh -File scripts/OrderReference.ps1` and run its disposable script once in the copy's document. Keep the matching `reference.json` with those exact bytes.

Run `node scripts/Review-Order.mjs COPY.b3d reference.json recipe.json receipt.json next.json` using the verified original recipe and receipt and a separately revised intent. Check [manual review](order-review.md), including frame samples, carriers, triangles and all changed fields. Resolve missing keys, duplicate identities, conflicts or ambiguous matches manually. Never match by ArtPos alone.

## 1. Environment & preflight

Requirements: Windows, PowerShell 7 (`pwsh`), external Node `>=22.14.0`, and BAZIS-Mebelshchik 2026.12.3 / Script API 9 (observed). Development happens on `main`.

- Run native acceptance only from a clean checkout of an exact CI-green revision (`npm ci`, `npm test`, `npm run test:mutations`).
- Keep the same Windows user account for BAZIS and the local MCP server.
- All private scratch artifacts live outside Git under `$env:LOCALAPPDATA\BazisMcpLab` or a dedicated private workspace folder.
- Customer originals must remain closed and untouched during mutation runs. Never open a tracked `.js` file directly in the BAZIS script editor (the editor reformats source and may add UTF-8 BOM).

## 2. Workshop catalog & read-only `.f3d`/`.fr3d` inspection

Export real workshop material names, codes and thicknesses from a local `.FDB` or material XML export (read-only, private output outside Git):

```powershell
node scripts/Export-WorkshopCatalog.mjs --fdb "C:\private\materials.fdb" --out "C:\private\workshop-materials.json"
```

For a new fitting, use the same empty seed for an isolated in-memory inspection. Set `BAZIS_ITEMS` to the private JSON list of 1–16 local `.f3d` or `.fr3d` items. With the bridge and host stopped, open only the generated `Start-CatalogInspect.b3d` under `catalog-<32hex>` and run `Inspect-Catalog.js` once after separate authorization. Check every item and `anchorRestored` in `catalog-inspect.json`. No B3D is saved.

```powershell
node scripts/Prepare-CatalogInspect.mjs --items "$env:BAZIS_ITEMS" --empty-seed "$env:BAZIS_EMPTY_SEED"
```

## 3. Universal Measured Draft workflow (recommended)

### 3.1 Offline inspection (zero BAZIS writes)

Validate micrometre dimensional chains, clearances, fractional shelves, GOST 16371-2014 / 13025.1-85 / 2.302-68 rules and shop `ProductionProfile` before preparing a native bundle:

```powershell
node scripts/Inspect-Measured.mjs "C:\private\order.json" "C:\private\new-review-dir"
```

### 3.2 Standalone single-draft package (manual script launch)

Prepare a self-contained, syntax-checked, pinned API 9 draft bundle (default orientation `+Z` face-forward, configurable TTL up to `480` min):

```powershell
node scripts/Prepare-MeasuredDraft.mjs `
  --input "C:\private\order.json" `
  --empty-seed "$env:BAZIS_EMPTY_SEED" --panel-materials "$env:BAZIS_PANEL_MATERIALS" `
  --band "$env:BAZIS_BAND_MM" --band-material "$env:BAZIS_BAND_MATERIAL" `
  --material-catalog "C:\private\workshop-materials.json" `
  --catalog-manifest "C:\private\catalog.json" `
  --joinery "C:\private\joinery.json" `
  --shop-profile "C:\private\shop-profile.json" `
  --animate --group-by-geometry --expires-minutes 480
```

The command creates a new `measured-<32hex>` directory. For an order supply `--material` or `--panel-materials` for a complete per-panel map. Supply both band options, or use `--no-band` where the design permits. With `--veneer` supply `--veneer-material`. Use confirmed shop data. The diagnostic `--panel-lab` is explicitly synthetic.

Open the generated `Start-MeasuredDraft.b3d` in BAZIS, load and run `Build-MeasuredDraft.js` once without editing the model or switching tabs. Confirm `MeasuredDraftReopened` and `anchorRestored: true` in `receipt.json`.

### 3.3 Resident Host batch workflow (Stage 7.2 — single manual anchor launch)

For the grouped scenarios use the [single preparation command](#prepare-once-then-run-and-review). For a custom batch use one host and 1–8 distinct packages with the same seed bytes and clean revision. The host admits only measured drafts in this mode. `--launch-empty` separately authorizes loading the prepared anchor from an unsaved empty document. Leave it off for the normal manual launch.

Legacy packages retain their original checkout and start mode. Only legacy hosts use a numbered hinged or MOVENTO run. The old grouped selector is `--anchor RUN_DIRECTORY` and the old draft selector is `--fixture FILE` or digest discovery. Keep these separate from `--empty-seed`.

A resident grant is valid only on its authorized host route. Keep the script copy for evidence. Never run it manually, convert it to standalone, clear a marker or replace a job after a timeout. Stop the ordinary bridge before either route.

#### One real order

Use one PowerShell 7 session. Set `BAZIS_EMPTY_SEED` as [above](#private-inputs). Set `BAZIS_ORDER`, `BAZIS_PANEL_MATERIALS`, `BAZIS_SHOP_PROFILE`, `BAZIS_MATERIAL_CATALOG` and `BAZIS_CATALOG_MANIFEST` to absolute private JSON paths for the measured design, complete panel map, shop rules, materials and exact fitting files. This example uses a front band with confirmed thickness `BAZIS_BAND_MM` and material `BAZIS_BAND_MATERIAL` (name, carriage return, article). Resolve calculated hardware to calibrated sites for this order before preparation. Listing a file alone cannot turn a calculated site into a native fitting.

```powershell
$resident = node scripts/Prepare-ResidentHost.mjs --authorize --empty-seed "$env:BAZIS_EMPTY_SEED" | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $resident.AnchorMode -ne 'empty-seed') { throw 'Host preparation failed' }
$draft = node scripts/Prepare-MeasuredDraft.mjs --resident --empty-seed "$env:BAZIS_EMPTY_SEED" `
  --input "$env:BAZIS_ORDER" --shop-profile "$env:BAZIS_SHOP_PROFILE" `
  --panel-materials "$env:BAZIS_PANEL_MATERIALS" --material-catalog "$env:BAZIS_MATERIAL_CATALOG" `
  --band "$env:BAZIS_BAND_MM" --band-material "$env:BAZIS_BAND_MATERIAL" `
  --catalog-manifest "$env:BAZIS_CATALOG_MANIFEST" | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or !$draft.resident -or !$draft.materialCatalogVerified -or
    $draft.revision -ne $resident.Revision) { throw 'Check the prepared order and catalog' }
$resident.ModelPath
$resident.ScriptPath
$draft.runDirectory
```

Inspect the package and expiry (60 minutes maximum). With separate live authorization, open only the printed private `anchor.b3d` in a dedicated session and run its generated `host.js` once. Wait for `host-ready.json`. BAZIS 2026.12.3 reformats the script. The controller checks its AST against the clean checkout. Leave the model and tabs untouched throughout dispatch.

```powershell
node scripts/Run-ResidentBatch.mjs $resident.RunDirectory $draft.projectId
if ($LASTEXITCODE -ne 0) { throw 'Inspect the existing ID. Do not retry.' }
```

Require `ResidentMeasuredDraftVerified` with independent readback, followed by `ResidentBatchVerified` with `verifiedMeasuredDrafts: 1`, the same ID and `anchorRestored: true`. The legacy worker counter `verifiedJobs` stays zero. For additional orders append their distinct prepared IDs to the same command. Stop dispatch on any refusal or uncertainty. Keep all claims, failure records and `batch-stopped.json` if present. Inspect the same ID and never resubmit.

After success request shutdown once. A preflight refusal or an absent request alone cannot certify shutdown.

```powershell
if (Test-Path -LiteralPath (Join-Path $resident.RunDirectory 'request.json')) { throw 'Pending request' }
New-Item -Path (Join-Path $resident.RunDirectory 'stop.json') -ItemType File -Value '{}' -ErrorAction Stop
```

Wait for `host-stopped.json` with `{"status":"stopped"}` and verify that no request or failure remains. Only then open `$draft.outputPath`, close all animated fronts and drawers and export exactly one witnessed XML into `$draft.runDirectory`.

```powershell
node scripts/Review-MeasuredBatch.mjs $draft.runDirectory --require-xml --strict-zero-width
if ($LASTEXITCODE -ne 0) { throw 'Inspect the private package and XML report' }
```

Require `allReopened: true` and one row with `artifactState: "reopened"`, `residentState: "verified"` and `xmlChecked: true`. Review checks both candidate and published reloads and the anchor receipts. Check host shutdown and export provenance separately. All four approvals stay false.

*(Note: direct CLI startup of BAZIS via `-Launch` remains unaccepted on 2026.12.3 because the script editor opens without a ready handshake while the model picker stays visible. Use the single manual anchor launch above.)*

### 3.4 Closed production XML verification & batch review

Export XML from the reopened **closed** `.b3d` model (do not export while doors/drawers are open in Animation mode — open doors omit hinge bores in BAZIS XML), then verify 1-to-1 against the compiled recipe and receipt:

```powershell
node scripts/Verify-MeasuredXml.mjs `
  --recipe "<run-dir>\recipe.json" `
  --xml "<run-dir>\export.xml" `
  --receipt "<run-dir>\receipt.json" `
  --strict-zero-width
```

The XML comparator uses the optional receipt for article positions. It does not open the model or prove where the XML came from. For package acceptance, put one closed XML in each run directory and use the matching checkout. Review verifies the sources, policy reports, full numbering sequence, model digests and readback. For resident packages `artifactState` describes the draft and `residentState` describes the host. A `reopened` artifact alone cannot produce a successful session. The verified chain includes the claim, native restoration of `anchor.b3d`, independent acceptance, host completion and terminal result. A preflight-only success grants no permission to run.

```powershell
node scripts/Review-MeasuredBatch.mjs "<run-dir-1>" "<run-dir-2>" --require-xml --strict-zero-width
```

### 3.5 ESKD 2D drawing album, panel drilling cards & DXF export (offline)

Generate a preliminary A3 or A4 drawing pack using the supported GOST 2.302-68 scales and title blocks (title sheet, material-grouped BOM/cut-list & hardware summary, overall front + top plan with door arcs, vertical cross-sections, per-module assembly sheets with isometric callouts, and deduplicated collision-free panel drilling/machining cards) in vector SVG, printable 1:1 HTML album (`album.html` → PDF), and layered AutoCAD/BAZIS DXF R12:

```powershell
node scripts/Generate-MeasuredDrawings.mjs `
  --recipe "<run-dir>\recipe.json" `
  --receipt "<run-dir>\receipt.json" `
  --title-block "C:\private\title-block.json" `
  --out "C:\private\drawings-out" `
  --paper A3
```

Choose a **new directory** for each album. An existing `--out` is refused even when empty. The CLI writes the complete set in a temporary sibling directory before publishing it. A diagnostic preview can be published with `ok: false`. Exit 0 requires independent drawing verification and a positive design verdict when present. Exit 2 means the album needs review. Exit 1 means generation or publication failed. Inspect `verdict` and `verification` separately in `drawings-report.json`. A historical recipe may have no verdict. Absence of that evidence never proves design approval.

You can also pass `--input "C:\private\order.json"` (with optional `--panel-materials`, `--joinery`, `--shop-profile`, `--animate`) directly before launching BAZIS. Independent verification (`drawings-report.json`) enforces `labelOverlaps: 0`, `outOfBounds: 0`, GOST 2.302-68 scales and 1-to-1 panel/bore/groove/BOM accounting while keeping all four approval flags `false`.

## 4. Read-only MCP bridge & local client setup

```powershell
npm run build
.\scripts\New-BridgeToken.ps1
$readScript = Join-Path $env:TEMP ('bazis-read-' + [guid]::NewGuid().ToString('N') + '.js')
Copy-Item .\bridge\bazis-bridge.js $readScript
Set-Clipboard $readScript
```

Open the saved disposable model in BAZIS, run the copied script once, wait for `127.0.0.1:18765`, and verify:

```powershell
.\scripts\Test-NativeBridge.ps1 -Mode Ping
.\scripts\Test-NativeBridge.ps1
```

For a saved reference or a completed measured order, see [read-only review](order-review.md) and [local passports](order-revision.md). Neither MCP tool needs a live bridge. Use the local CLI to check file bytes.

Configure the local MCP stdio server (29 tools, no token in config — token is read from `~/.bazis-mcp-token`):

```toml
[mcp_servers.bazis]
command = 'C:\path\to\node.exe'
args = ['C:\path\to\bazis-mcp\dist\server.js']
startup_timeout_sec = 30
tool_timeout_sec = 15
```

- Read tools obtain `modelContext` from `bazis_get_model_info` and pass it unchanged to tree/panels/object queries. On `MODEL_CONTEXT_CHANGED`, restart inspection.
- To switch models, stop the read-only bridge first (`.\scripts\Test-NativeBridge.ps1 -Mode Shutdown`), confirm the port is released, activate the target saved model and start a fresh copy of `bazis-bridge.js`.
- Start the MCP server with `BAZIS_EMPTY_SEED` set locally. Restart it after changing the checkout or local configuration. Call `bazis_prepare_measured_draft` with `emptySeed: true`, `authorizeLocalLabWrite: true` and optionally `resident: true`. Pass the measured order or an existing handle with materials already selected. Use `materialName` or `materialByPanel` and `frontEdgeBand: {thicknessMm, material}` or `null`. A seed path and raw seed bytes are never MCP parameters. The legacy `fixtureBase64` option is mutually exclusive.

## 5. Resume & failure diagnosis

Inspect current checkout revision and recent local `$env:LOCALAPPDATA\BazisMcpLab` records read-only (never launches BAZIS, consumes grants or claims liveness):

```powershell
node scripts/SessionBrief.mjs
```

Failure safety rules:
- SessionBrief shows measured claims, rejection, draft receipt presence, terminal status, host restoration markers and host revocation. These observations cannot prove liveness or authorize execution.
- Check `failure.json`, `receipt.json`, `resident-result.json` or `host-stopped.json` for exact stage, field mismatch and recovery status (`reopened-anchor-verified`).
- Keep private full paths, hashes and model bytes outside Git.
- Never delete consumption/attempt markers, overwrite customer models, or retry a failed/uncertain native run. A `.b3d` file on disk alone never establishes acceptance.

## 6. Legacy single-family & shared-carcass compatibility workers

For project preparation or dispatch use `-Worker -Family project` with `-ProjectDefinition` or the supported component directory options. `-SectionDraftDefinition` has its own exclusive project scope. A worker-linked seed must have a matching durable verified job and no failed record. Historical standalone seeds without a queue remain subject to family-specific evidence checks.

Historical family-scoped workflows (`MoventoBatch.ps1 -Action Prepare|Script|Test|Summary|Host|Library|Run`, `FurnitureAcceptance.ps1`, `Read-MoventoSpecification.ps1`) remain supported for backward compatibility and regression checks. See [archive/legacy-workflows.md](archive/legacy-workflows.md), [native-specification.md](native-specification.md) and [archive/status-history-2026-12.md](archive/status-history-2026-12.md) for historical command details.
