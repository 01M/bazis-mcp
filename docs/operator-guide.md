# Windows operator guide

Use [NEXT_SESSION.md](../NEXT_SESSION.md) to decide **whether** a native run is needed. This is the command reference, not a request to repeat already-accepted scenarios. Exact acceptance status and open blockers live in [status.md](status.md).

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

Inspect local `.f3d` / `.fr3d` catalog fittings in BAZIS without saving any `.b3d` (verifies live `FindDatumMode()`, member articles, triangle counts and bore definitions, then restores the pinned anchor):

```powershell
node scripts/Prepare-CatalogInspect.mjs --items "C:\private\catalog-items.json" --out "C:\private\inspect-run"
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
  --out "C:\private\run-dir" `
  --material-catalog "C:\private\workshop-materials.json" `
  --catalog-manifest "C:\private\catalog.json" `
  --joinery "C:\private\joinery.json" `
  --shop-profile "C:\private\shop-profile.json" `
  --animate --group-by-geometry --expires-minutes 480
```

Open `Start-MeasuredDraft.b3d` in BAZIS, load and run `Build-MeasuredDraft.js` once without editing the model or switching tabs. Confirm `MeasuredDraftReopened` and `anchorRestored: true` in `receipt.json`.

### 3.3 Resident Host batch workflow (Stage 7.2 — single manual anchor launch)

Use a single host for 2–8 distinct packages on the same CI-green revision. First check `./scripts/MoventoBatch.ps1 -Action Library` for an eligible numbered hinged or MOVENTO component. Even measured-only sessions and `--launch-empty` need that verified anchor source. The pinned synthetic start fixture is separate. Local discovery checks `cabinet-*` and `measured-*` copies by size, link count and digest. A missing anchor blocks host preparation.

A resident grant is valid only on its authorized host route. Keep the script copy for evidence. Never run it manually, convert it to standalone, clear a marker or replace a job after a timeout. Stop the ordinary bridge before either route.

1. **Prepare one dedicated Resident Host** (creates `$env:LOCALAPPDATA\BazisMcpLab\host-<32hex>` with private `anchor.b3d` and bundled `host.js`):
   ```powershell
   node scripts/Prepare-ResidentHost.mjs --authorize
   ```
2. **Start the host once manually:** open the host's private `anchor.b3d` in a dedicated BAZIS session, load its generated `host.js` in the script editor and click Run once (do not edit or save over customer files). BAZIS 2026.12.3 reformats `host.js`; `Run-ResidentBatch.mjs` independently verifies the reformatted file against a clean-checkout reconstruction via TypeScript AST (`verifyResidentSource`) before dispatching any job.
3. **Prepare a distinct `--resident` package for each draft** (strict 60-minute max TTL, written under `$env:LOCALAPPDATA\BazisMcpLab\measured-<32hex>`):
   ```powershell
   node scripts/Prepare-MeasuredDraft.mjs --input "C:\private\item1.json" --material-catalog "C:\private\workshop-materials.json" --catalog-manifest "C:\private\catalog.json" --joinery "C:\private\joinery.json" --animate --resident
   ```
4. **Dispatch sequentially and verify independent readback + anchor restoration:**
   ```powershell
   node scripts/Run-ResidentBatch.mjs "<host-dir>" "measured-<id1>" "measured-<id2>"
   ```
5. **Stop the host cleanly** when finished by writing `stop.json` in `<host-dir>` and confirming `host-stopped.json` reports `{"status":"stopped"}`. An initial preflight refusal, including a source mismatch, stops dispatch. It does not certify host shutdown. Once dispatch starts, any uncertain result blocks reuse. Keep `batch-stopped.json`, all claims and failure records, and inspect the same job. Only `host-stopped.json` records actual host termination.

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
- Measured MCP tools (`bazis_plan_measured_project`, `bazis_verify_measured_xml`) are pure read-only in-memory tools; `bazis_prepare_measured_draft` requires `authorizeLocalLabWrite: true` and writes only to a fresh `$env:LOCALAPPDATA\BazisMcpLab\measured-<32hex>` using the pinned synthetic fixture.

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
