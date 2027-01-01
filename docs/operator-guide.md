# Windows operator guide

Start with [NEXT_SESSION.md](../NEXT_SESSION.md) and the [acceptance matrix](status.md). Stage 9 uses the existing [live cabinet evidence](archive/native-results.md#tall-two-door-cabinet). Do not repeat accepted runs. Preparation, live dispatch and editing a separate saved copy each require their own scope.

| Task | Route |
| --- | --- |
| Check a design offline | [Survey and shop rules](#31-offline-inspection-zero-bazis-writes) · [Preliminary drawings](#35-eskd-2d-drawing-album-panel-drilling-cards--dxf-export-offline) |
| Prepare a measured order | [Empty seed](#private-inputs) · [One real order](#one-real-order) · [Closed XML](#34-closed-production-xml-verification--batch-review) |
| Check a group of new scenarios | [Grouped preparation](#grouped-acceptance-for-bazis-2026123) · [Separate saved copy](#one-saved-copy) |
| Label measured parts or check a connector pair | [Display names](#display-names) · [Standalone probe](#standalone-joinery-probe) · [Cards and witnesses](joinery-probe.md) |
| Inspect a session | [Read-only bridge](#4-read-only-mcp-bridge--local-client-setup) · [Failure diagnosis](#5-resume--failure-diagnosis) |

`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` stay `false` for measured drafts, including those that pass native and XML checks.

## Display names

Measured drafts keep the original names by default. Use `--display-names ru` for Russian panel roles, shelf numbers and module labels. Optional `--display-name-by-panel` and `--display-name-by-assembly` each take a JSON file. The corresponding compiler and measured MCP options are `displayNames`, `displayNameByPanel` and `displayNameByAssembly`.

```json
{
  "displayNames": "ru",
  "displayNameByAssembly": {"a/b": "Шкаф у окна"},
  "displayNameByPanel": {"a/b/top": "Крыша шкафа"}
}
```

Use exact keys from the plan. Maps can be partial and work independently of the Russian defaults. Supply a trimmed single line of 1–64 characters. Preview the A3 pack for text fit. Only the native name and drawing caption change. Keep `bazis-mcp.measured.identity`, designations and positions in the export. With labels enabled, each XML panel row must identify its representative. A supplied designation must match that panel. `--group-by-geometry` (`comparePanelNames: false`) permits a shared position for identical parts. Every represented unit must match the manufacturing geometry, local drilling and any witnessed position. Repeated names confer no identity.

## Standalone joinery probe

**Preparation requires new local authorization.** Keep BAZIS closed during preparation. Use a clean integrated revision, a private working directory outside Git, a verified zero-root `empty-seed.b3d` and the two [witnessed cards](joinery-probe.md#before-preparation). Set `$repo` to the clean checkout, `$revision` to the approved commit and `$seedPin` to the independently recorded lowercase SHA-256. Use a local drive with hard-link support. The controller accepts no input or output path options.

```powershell
node "$repo\scripts\Prepare-JoineryProbe.mjs" --mode reference --revision $revision --seed-sha256 $seedPin --authorize-lab --authorize-save
if ($LASTEXITCODE) { throw 'Stop preparation' }
```

The two lines are the new `Start-JoineryProbe.b3d` and `Run-JoineryProbe.js`. Retain the containing directory name as the probe ID. The grant expires after 60 minutes. Open just that start file and the generated entry under API 9. **Never open either `joinery-body.js` in the editor.** The same rule applies to the sibling of `edited/Inspect-Edited.js`. Leave the editor's formatting intact for [Node source review](joinery-probe.md#editor-and-source-verification).

Do not run a bridge or resident host, change tabs or edit the document. Run once. The script selects synthetic MDF 16, checks every panel and restores the previous active material. Choose the connector and then the dowel. Each raw choice is saved before validation. Only individual `faceButt` placements proceed. See the [vendor API](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html) for the dialog and mounting interfaces.

If no dialog opens on the reference run, check `failure.json` first, including stages `loader` and `preflight`. For copy inspection check both the root and `edited/`. Stop even if no attempt marker was written. Preserve earlier diagnostic attempts separately.

Check the original ID for `probe-attempted`, `save-attempted`, both selections, the candidate, the published file, `receipt.json`, restored empty `anchor.b3d` and actual shutdown. Any failure, missing or contradictory evidence, timeout or revocation stops work. Preserve all files including partial results and `failure.json`. Never retry or clear a marker. To revoke locally create `revoked.json` in the attempt directory. A synchronous native operation may still finish before the next guard.

Follow [closed export and witness](joinery-probe.md#closed-export-and-witness) before using a separately authorized transfer. For that route put only the two approved fragments at `connector.f3d` and `dowel.f3d` beside the original cards. Supply the reviewed ID and independently verified fragment digests.

```powershell
node "$repo\scripts\Prepare-JoineryProbe.mjs" --mode f3d --revision $revision --seed-sha256 $seedPin --authorize-lab --authorize-save --reference $referenceId --connector-sha256 $connectorPin --dowel-sha256 $dowelPin
if ($LASTEXITCODE) { throw 'Stop transfer preparation' }
```

Use the two new paths once. No chooser is expected. Require two reloads, anchor restoration, shutdown and a separate witnessed export. Only then perform the [authorized copy edit](joinery-probe.md#edited-transfer-copy). Without the fragments or a fully matched reference, keep automated mounting blocked. No donor, commercial order or shop approval is in scope.

## 1. Environment & preflight

Use Windows, PowerShell 7 (`pwsh`) and external Node `>=22.14.0`. Live evidence covers BAZIS-Mebelshchik 2026.12.3 / Script API 9. Development happens on `main`.

- Start with `node scripts/SessionBrief.mjs`. Require a clean checkout including untracked files and check [CI for the exact SHA](testing.md#automated-gates). Install with `npm ci` and compile with `npm run build`. Keep the same clean revision for preparation, dispatch and package review, even across documentation updates.
- Keep the same Windows user account for BAZIS and the local MCP server.
- All private scratch artifacts live outside Git under `$env:LOCALAPPDATA\BazisMcpLab` or a dedicated private workspace folder.
- Keep originals closed and untouched during writes. The BAZIS editor reformats source and may add a UTF-8 BOM. Open only generated or disposable scripts.

### Private inputs

On a clean PC, save **one** new empty `.b3d` in BAZIS 2026.12.3 using **Файл → Создать → Модель → Сохранить**. Close it without adding a frame, hidden panel or other object. Keep it outside Git and outside the disposable lab. Set `BAZIS_EMPTY_SEED` to its full local path in the PowerShell session. Use ordinary local directories without junctions, symlinks or cloud redirects, and single-link files. Keep all paths, files, hashes and generated commands private.

`--empty-seed` creates `%LOCALAPPDATA%\BazisMcpLab` if absent. Grouped preparation reads once and supplies separate copies for `anchor.b3d` and each `Start-MeasuredDraft.b3d`. No saved job or numbered family is required. Offline preparation checks the binary `BZ85` header, size (5 bytes through 64 MiB) and SHA-256. Only the live script can establish `currentFileData.model.Count === 0`. Stop on any mismatch. Never use an existing order as a seed.

## 2. Workshop catalog & read-only `.f3d`/`.fr3d` inspection

Choose a fresh private output file. Use `--fdb` for a read-only database scan or `--xml` for a material XML export. A database text scan is provisional. For exact matching supply confirmed names, articles and thicknesses in the [materials format](#group-inputs).

```powershell
node scripts/Export-WorkshopCatalog.mjs --fdb "C:\private\materials.fdb" --out "C:\private\workshop-materials.json"
```

For a new fitting, use the same empty seed for an isolated in-memory inspection. Set `BAZIS_ITEMS` to the private JSON path for 1–16 records, each with a unique `catalogId` and an absolute local `filename` ending in `.f3d` or `.fr3d`. With the bridge and host stopped, open only the generated `Start-CatalogInspect.b3d` under `catalog-<32hex>` and run `Inspect-Catalog.js` once after separate authorization. Check every item and `anchorRestored` in `catalog-inspect.json`. No B3D is saved by the inspection script.

```powershell
node scripts/Prepare-CatalogInspect.mjs --items "$env:BAZIS_ITEMS" --empty-seed "$env:BAZIS_EMPTY_SEED"
```

## 3. Universal Measured Draft workflow (recommended)

### 3.1 Offline inspection (zero BAZIS writes)

Validate micrometre dimensional chains, clearances, fractional shelves, GOST 16371-2014 / 13025.1-85 / 2.302-68 rules and shop `ProductionProfile` before preparing a native bundle:

```powershell
node scripts/Inspect-Measured.mjs "C:\private\order.json" "C:\private\new-review-dir" "C:\private\shop-profile.json"
```

The profile is the optional third argument. Read `transfer-review.json` and `compliance-report.json` even after exit 0. A blocked verdict or unresolved zone needs review. For `standard-rf` check the recorded `appliedDefaults` against actual conditions.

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

The command creates a new `measured-<32hex>` directory. Use `--material` for a single material or `--panel-materials` for a complete per-panel map. Supply both band options, or use `--no-band` where the design permits. With `--veneer` supply `--veneer-material`. Use confirmed shop data. The diagnostic `--panel-lab` is explicitly synthetic and does not support XML review.

For a separately authorized standalone run, stop the bridge and host. Open the generated `Start-MeasuredDraft.b3d` in BAZIS, load and run `Build-MeasuredDraft.js` once without editing the model or switching tabs. Confirm `MeasuredDraftReopened` and `anchorRestored: true` in `receipt.json`. Continue with [closed XML review](#34-closed-production-xml-verification--batch-review).

### 3.3 Resident Host batch workflow (Stage 7.2 — single manual anchor launch)

For the grouped scenarios use the [single preparation command](#prepare-once-then-run-and-review). For custom designs use one host and **1–8 distinct prepared IDs** with the same seed bytes and clean revision. The [batch validator](../scripts/resident-batch.mjs) accepts a single ID. An empty-seed host admits only measured drafts. `--launch-empty` separately authorizes loading the prepared anchor from an unsaved empty document. Leave it off for the normal manual launch.

Legacy packages retain their original checkout and start mode. Only legacy hosts use a numbered hinged or MOVENTO run. The old grouped selector is `--anchor RUN_DIRECTORY` and the old draft selector is `--fixture FILE` or digest discovery. Keep these separate from `--empty-seed`.

A resident grant is valid only on its authorized host route. Keep the script copy for evidence. Never run it manually, convert it to standalone, clear a marker or replace a job after a timeout. Stop the ordinary bridge before either route.

#### Compact empty host

For a fresh `empty-seed` package open only the generated anchor and `host.js`. Leave the adjacent `measured-plan.js` untouched. It contains the complete measured library without private grants. The controller reconstructs both files from the checkout. Editor changes to the entrypoint require the existing AST comparison and exact running digest. The library must match byte for byte. The host checks the pinned size and SHA-256 and compiles that same buffer with the built-in VM before claiming a draft. No request can supply a source path. A missing library, failed check or unavailable VM stops the attempt. Preserve all evidence and do not retry.

BAZIS 2026.12.3 ran the split `empty-seed` package on [`a62efeb`](archive/native-results.md#outward-motion-and-carrier-referenced-pockets). The operator reported under one second each for opening the editor and starting the host. The 75 kB entrypoint compiled the separate 612,698-byte plan via `vm.Script`. These timings apply to that launch only. The legacy anchor keeps its workers and embedded library.

Preserve the accepted A, B3 and [C4](archive/native-results.md#c4-shelf-supports) results. Do not repeat these jobs. A recovered draft with a failed host does not authorize a retry. The next connector experiment requires a separate authorized probe outside the resident host. Never open a catalog selection dialog in the host.

#### One real order

For an order with `intent.measured` and `intent.options`, use [one input for the whole order](order-workflow.md#one-input-for-the-whole-order). Run `plan` first, use `--order` for draft preparation and run `finish` after the witnessed closed export. Keep the host, run and stop checks below. Choose only one draft preparation route.

Leave `orderScope` at `full-order`. Before any host preparation, review [the contact list](measured-design.md#required-carcass-contacts) in `recipe.carcass`. Resolve each entry in `unresolved`, including absent connectors, unknown tool access and unbound removable shelf supports. The offline design verdict can pass while native preparation remains blocked. Neither partial preparation nor a compliance override releases these contacts. Use `diagnostic` or `calibration` only for a separately scoped sample. Historical recipes without scope remain available for offline review.

Use one PowerShell 7 session after [preflight](#1-environment--preflight). Set `BAZIS_EMPTY_SEED` as described under [private inputs](#private-inputs). Set `BAZIS_ORDER`, `BAZIS_PANEL_MATERIALS`, `BAZIS_SHOP_PROFILE`, `BAZIS_MATERIAL_CATALOG` and `BAZIS_CATALOG_MANIFEST` to absolute private JSON paths for the measured design, complete panel map, shop rules, materials and exact fitting files. This example uses a front band with confirmed thickness `BAZIS_BAND_MM` and material `BAZIS_BAND_MATERIAL` (name, carriage return, article).

Resolve calculated hardware to calibrated sites before preparation. Listing a file alone cannot turn a calculated site into a native fitting. Add `--animate` for moving fronts if the design does not already request `kinematics.nativeAnimation`. Omit `--shelf-gap` to inherit the profile or pass an explicit value in millimetres, including zero. Its long name is `--removable-shelf-side-gap`.

```powershell
$resident = node scripts/Prepare-ResidentHost.mjs --authorize --empty-seed "$env:BAZIS_EMPTY_SEED" | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $resident.AnchorMode -ne 'empty-seed') { throw 'Host preparation failed' }
$draft = node scripts/Prepare-MeasuredDraft.mjs --resident --empty-seed "$env:BAZIS_EMPTY_SEED" `
  --input "$env:BAZIS_ORDER" --shop-profile "$env:BAZIS_SHOP_PROFILE" `
  --panel-materials "$env:BAZIS_PANEL_MATERIALS" --material-catalog "$env:BAZIS_MATERIAL_CATALOG" `
  --band "$env:BAZIS_BAND_MM" --band-material "$env:BAZIS_BAND_MATERIAL" `
  --catalog-manifest "$env:BAZIS_CATALOG_MANIFEST" | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or !$draft.ok -or !$draft.resident -or !$draft.materialCatalogVerified -or
    $draft.revision -ne $resident.Revision) { throw 'Check the prepared order and catalog' }
$resident.ModelPath
$resident.ScriptPath
$draft.runDirectory
```

Inspect the package and expiry (60 minutes maximum). For several orders, prepare all drafts on that revision **before** dispatch. With separate live authorization, stop the ordinary bridge, open only the printed private `anchor.b3d` in a dedicated session and run its generated `host.js` once. Wait for `host-ready.json`. BAZIS 2026.12.3 reformats the script. The controller checks its AST against the clean checkout. Leave the model and tabs untouched throughout dispatch.

Run the command once. For multiple orders append their distinct prepared IDs to this same invocation.

```powershell
node scripts/Run-ResidentBatch.mjs $resident.RunDirectory $draft.projectId
if ($LASTEXITCODE -ne 0) { throw 'Inspect the existing ID. Do not retry.' }
```

Require `ResidentMeasuredDraftVerified` with independent readback for each ID, followed by `ResidentBatchVerified` with matching IDs, `anchorRestored: true` and the exact draft count (`verifiedMeasuredDrafts: 1` for one order). The legacy worker counter `verifiedJobs` stays zero. Stop dispatch on any refusal or uncertainty. Keep all claims, failure records and `batch-stopped.json` if present. Inspect the same ID and never resubmit.

After success request shutdown once. A preflight refusal or an absent request alone cannot certify shutdown.

```powershell
if (Test-Path -LiteralPath (Join-Path $resident.RunDirectory 'request.json')) { throw 'Pending request' }
New-Item -Path (Join-Path $resident.RunDirectory 'stop.json') -ItemType File -Value '{}' -ErrorAction Stop
```

Wait for `host-stopped.json` with `{"status":"stopped"}` and verify that no request or failure remains. Only then open `$draft.outputPath`, check playback, close all animated fronts and drawers and stop playback. Export exactly one witnessed XML into `$draft.runDirectory` without resaving the model. For multiple orders repeat the export per published copy and pass all corresponding directories to [batch review](#34-closed-production-xml-verification--batch-review).

```powershell
node scripts/Review-MeasuredBatch.mjs $draft.runDirectory --require-xml --strict-zero-width
if ($LASTEXITCODE -ne 0) { throw 'Inspect the private package and XML report' }
```

Require `allReopened: true` and one row with `artifactState: "reopened"`, `residentState: "verified"` and `xmlChecked: true`. Review checks both candidate and published reloads and the anchor receipts. Check host shutdown and export provenance separately. All four approvals stay false.

Direct startup via `MoventoBatch.ps1 -Launch` remains unaccepted on 2026.12.3. The script editor opened without a ready handshake while the model picker remained visible. Use the single manual anchor launch above.

### 3.4 Closed production XML verification & batch review

Export XML from the reopened `.b3d` with **all fronts and drawers closed and playback stopped**. The [open-door diagnostic](archive/native-results.md#measured-donor-cabinet) on `5957770a` omitted all 18 holes on the two fronts. Require one-to-one verification against the compiled recipe and receipt.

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

The reviewer accepts 1–32 package directories. With `--require-xml` it writes private reports in a fresh sibling directory per parent. Use `--xml-reports NEW_ABSOLUTE_DIR` for one fresh destination outside checkouts and packages. Keep `--strict-zero-width` for acceptance.

### 3.5 ESKD 2D drawing album, panel drilling cards & DXF export (offline)

Generate a preliminary A3 or A4 drawing pack using the supported GOST 2.302-68 scales and title blocks (title sheet, material-grouped BOM/cut-list & hardware summary, overall front + top plan with door arcs, vertical cross-sections, per-module assembly sheets with isometric callouts, and deduplicated collision-free panel drilling/machining cards) in vector SVG, printable 1:1 HTML album (`album.html` → PDF), and layered AutoCAD/BAZIS DXF R12:

```powershell
node scripts/Generate-MeasuredDrawings.mjs `
  --recipe "<run-dir>\recipe.json" `
  --receipt "<run-dir>\receipt.json" `
  --title-block "C:\private\title-block.json" `
  --out "C:\private\drawings-out" `
  --paper A3 --layout detailed --pdf
```

For a straight installation, `--paper A3 --layout compact-rd --pdf` selects the [compact working album](measured-design.md#workshop-drawings). The reviewed example has four sheets. Long schedules can continue onto more sheets. Keep the default `detailed` layout for A4, corners and individual machining cards. The CLI also accepts `--no-panel-sheets`, `--no-dxf` and `--no-pdf`.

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

Configure the local MCP stdio server with absolute paths. The default profile exposes [30 tools](../src/mcp-server.ts). Append `'--profile=measured'` to `args` for the eight measured tools alone. Keep credentials out of the configuration. The bridge client reads `~/.bazis-mcp-token`.

```toml
[mcp_servers.bazis]
command = 'C:\path\to\node.exe'
args = ['C:\path\to\bazis-mcp\dist\server.js']
startup_timeout_sec = 30
tool_timeout_sec = 15
```

- Verify the script-owning document with `bazis_get_model_info`. It can differ from the visible tab. Pass `modelContext` unchanged to tree, panel and object queries. It is a structural check only. On `MODEL_CONTEXT_CHANGED`, restart inspection.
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
- Never delete consumption/attempt markers, overwrite original models or retry a failed or uncertain native run. A `.b3d` file on disk alone never establishes acceptance.

## 6. Legacy single-family & shared-carcass compatibility workers

For project preparation or dispatch use `-Worker -Family project` with `-ProjectDefinition` or the supported component directory options. `-SectionDraftDefinition` has its own exclusive project scope. A worker-linked seed must have a matching durable verified job and no failed record. Historical standalone seeds without a queue remain subject to family-specific evidence checks.

Historical family-scoped workflows (`MoventoBatch.ps1 -Action Prepare|Script|Test|Summary|Host|Library|Run`, `FurnitureAcceptance.ps1`, `Read-MoventoSpecification.ps1`) remain supported for backward compatibility and regression checks. See [archive/legacy-workflows.md](archive/legacy-workflows.md), [native-specification.md](native-specification.md) and [archive/status-history-2026-12.md](archive/status-history-2026-12.md) for historical command details.

## Grouped acceptance for BAZIS 2026.12.3

Use this generator for fixed laboratory surveys. For **1–8 distinct measured IDs** including a single order, use the [resident procedure](#one-real-order). Preparation never starts BAZIS or dispatches a request.

Rehearse with `npm run build && node scripts/Prepare-ResidentAcceptance.mjs --dry-run`. Expect `SyntheticPreflightOnly`, seven scenarios and eight script checks. For the [two modern kitchens](archive/workshop-replays.md#grouped-kitchen-verification) place `--modern-kitchen` **before** `--dry-run` or `--authorize`. Expect two scenarios and three script checks. Dry runs remove the temporary host and packages and show only placeholder commands.

The standard rehearsal omits `tipBottom` and `tipSide`. Its fixed doors have 2 mm of air, below the 2.6 mm adhesive plate minimum. Conflicting pins block preparation. Check the remaining 70T3550 overlay adjustment as well. Never transfer synthetic calibration to the shop.

For a separate measured design the 70T3550 and 956A1002 bindings support 2 or 3 mm. Match `gapMm` on the doors and each binding. The [3 mm bottom installation](archive/native-results.md#tall-two-door-cabinet) passed both reloads and strict closed XML. Strike contact and pilot setback still need engineering review. Side mounting remains unverified.

### Group inputs

Set `BAZIS_ACCEPTANCE` to your private input directory. For the standard group, `--inputs` selects the directory containing these three UTF-8 JSON files. The kitchen selector uses only `acceptance.json` (cores for 6, 16, 18 and 38 mm plus edge) and `materials.json`. It uses no catalog pins.

- `acceptance.json` contains `pins`, `cores` and `edge`. Omit `fixture` and all seed or anchor fields.
- `catalog.json` is an array of `{catalogId, filename}` records, exactly one per distinct `catalogId`. Use absolute local paths to the corresponding `.f3d` or `.fr3d` files.
- `materials.json` uses the [workshop catalog](../scripts/workshop-catalog.mjs) format with `schemaVersion: 1`, `sourceMode` of `manual` or `xml-export`, `engineeringApproved: false` and a `materials` array. Supply exact `name`, `article`, `kind` (`sheet` or `edge`) and measured `thicknessMm`. In `acceptance.json`, map each required sheet thickness (16 and 38, plus 18, 19 or 22 as used) under `cores` to the JSON string `"name\rarticle"`. Use the same syntax for `edge` and supply an edge record with thickness 1 mm and confirmed roll `widthMm` covering at least 38 mm. Inferred gauges and name-only matches block preparation.

Each entry in the `pins` object contains its exact `article`, local `catalogId` and independently verified lowercase `sha256`. The generator supplies all site and panel IDs. Use only confirmed [mount measurements](measured-design.md#additional-calibrated-bindings) in millimetres. Omit unavailable optional entries and check `omitted` before proceeding. A missing pin leaves its scope open. Never copy synthetic offsets into a local pin.

| Pin key | Article | Additional fields |
| --- | --- | --- |
| `hinge71` (required) | `71B3550` | Optional `endOffsetMm` |
| `flipper` (required) | `FLIPPER` | Optional `frontInsetMm`, `rearInsetMm`, diagnostic `reserveLevels` (−30/+30 or −32/+32 mm) |
| `runner350` or `runner400` (at least one) | `760H3500S` or `760H4000S` | `calibration` with `bodyDepthMm`, `drawerHeightMm`, `bottomRecessMm`, `boxHeightMm`, `boxDepthMm`, `offsetYmm`, `offsetInwardMm`, `boreYmm`, `frontBoreMm`, `rearBoreMm` |
| `hinge70` | `70T3550` | `calibration` with `cupOffsetMm`, `pilotOffsetMm`, `pilotPitchMm`, `platePitchMm`. Optional `endOffsetMm` |
| `tipBottom`, `tipSide` | `956A1002` | Separate bottom and closing-side `calibration` objects with `doorInsetMm`, `boreFromInnerMm`, `mountFromInnerMm`, `mountFromDoorRearMm` |
| `pad`, `target` | `2 16230 10 BL`, `TARGETJ10/P16/M6` respectively | Explicit `frontInsetMm`, `rearInsetMm` per kit |

Check the runner against the laboratory envelope. The 350 uses a 380 mm body and 18 mm overlay. The 400 uses a 480 mm body with a 16 mm inset front, or a 461–479 mm body with a 19 mm overlay and a gap of `500 − 19 − bodyDepthMm`. Confirm those datums locally.

### Prepare once, then run and review

```powershell
npm run build && node scripts/Prepare-ResidentAcceptance.mjs --authorize --empty-seed "$env:BAZIS_EMPTY_SEED" --inputs "$env:BAZIS_ACCEPTANCE"
```

1. Require `ResidentAcceptancePrepared` and `startMode: "empty-seed"`. Inspect the revision, `expiresAt`, selected cases and private `acceptance-report.json`. The standard group includes the built-in, shared sections, both corners and at least one resized drawer. Additional cases depend on the pins and admission checks. All packages share the host revision. Each grant lasts at most 60 minutes. Skip individual preparation in §3.3.
2. Only with separate live authorization, stop the ordinary bridge. In a dedicated BAZIS session open the **generated** `anchor.b3d`, run its `host.js` once and wait for `host-ready.json`. Run the printed `commands.run` (`Run-ResidentBatch.mjs`) once in PowerShell. Never run a measured script manually, edit a model or switch tabs during dispatch.
3. Require `ResidentBatchVerified`, independent readback and restored host anchor for every ID. Stop the host and confirm `host-stopped.json` as in §3.3. Reopen each published copy separately. For the standard group inspect paired 400 × 350 mm through cuts in the 38 mm worktop and 16 mm roof. Require all reveal faces and reject spanning triangles. Check both corner filler joints, seam bearing, rotated pilots and hinges, opposite drawer travel, horizontal axes of the whole and section lifts, opening direction and 90°/95° stops. Lift hardware and loads remain unverified. For the kitchen selector use the [kitchen checks](archive/workshop-replays.md#grouped-kitchen-verification).
4. Close all animated fronts and drawers and stop playback. Export one witnessed XML per package into the corresponding `measured-*` root. Run the printed `commands.review` (`Review-MeasuredBatch.mjs` with `--require-xml --strict-zero-width`). Require `allReopened: true` and every XML check. Compare the resized mounts, bores, `frameMm`, `outlineMm`, grain and edge indices after numbering and both reloads.
5. For each single-band control in `rows[].calibration`, match its semantic key and local side to the receipt, then locate the same numbered part and band in `СписокКромок1..4` in the closed XML. Record the witnessed slot privately for each orientation. Leave uncertain sides unmapped. Four identical bands alone cannot establish a mapping.

Stop on blocked preparation, expiry, ambiguous evidence, a strict XML failure or unexpected drift. Retain all files, claims, attempt and revocation markers. For timeouts or unknown outcomes inspect the same job ID. Never dispatch a replacement or assume draft recovery proves host restoration.

## One saved copy

After separate approval and verified shutdown, retain the intact baseline and edit one separate saved copy. Group the shelf move, equal ArtPos on distinct panels, renumbering, copied and lost keys, one changed groove and one drilling change. Save and reopen that copy. With the bridge stopped, use `pwsh -File scripts/OrderReference.ps1` and run its disposable script once in the copy's document. Keep the matching `reference.json` with those exact bytes.

Run `node scripts/Review-Order.mjs COPY.b3d reference.json recipe.json receipt.json next.json` using the verified original recipe and receipt and a separately revised intent. Check [manual review](order-review.md), including frame samples, carriers, triangles and all changed fields. Resolve missing keys, duplicate identities, conflicts or ambiguous matches manually. Never match by ArtPos alone.
