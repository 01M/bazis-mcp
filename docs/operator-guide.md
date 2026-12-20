# Windows operator guide

Use the [current handoff](../NEXT_SESSION.md) to decide **whether** a native run is needed. This is the command reference, not a request to repeat historical tests. Exact code status is in [status](status.md).

The existing command entrypoints share local selection and initialization helpers in `scripts/operator-common.ps1` and session preparation in `scripts/local-preparation.mjs`; command arguments and evidence formats remain unchanged. Current code baseline passes CI #115; no new native acceptance is implied. Use a newly prepared worker for the selected revision.

## 1. Prepare the checkout

PowerShell 7, Windows, external Node >=22.14.0, BAZIS-Mebelshchik 2026.12.3 / Script API 9 (observed). Development now takes place on `main`. For native acceptance, use a clean checkout of the exact approved revision, including a detached checkout when supplied by the developer. Do not equate the latest main with a native-accepted or production-approved release. Do not discard unrelated edits. Run `npm ci` when dependencies need installation. Preparation builds the server; verify exact CI before starting native acceptance. Current provenance requires a clean tracked checkout.

Keep the same Windows profile for the bridge and MCP process. All prepared private artifacts live under `$env:LOCALAPPDATA\BazisMcpLab`. Customer originals must remain unchanged and closed for mutation runs. Never open a tracked JS in the native editor; it may rewrite formatting/BOM.

## 2. Read-only MCP and local Codex

```powershell
npm run build
.\scripts\New-BridgeToken.ps1
$readScript = Join-Path $env:TEMP ('bazis-read-' + [guid]::NewGuid().ToString('N') + '.js')
Copy-Item .\bridge\bazis-bridge.js $readScript
Set-Clipboard $readScript
```

Open the intended saved disposable model in BAZIS. Open the copied script in its script editor and run once. Wait for readiness at 127.0.0.1:18765. From PowerShell:

```powershell
.\scripts\Test-NativeBridge.ps1 -Mode Ping
.\scripts\Test-NativeBridge.ps1
(Get-Command node.exe).Source
(Join-Path $PWD 'dist\server.js')
```

Use expected object/panel counts with the smoke script when known. In local Codex configuration, preserve existing tables and add or update this one using actual absolute paths:

```toml
[mcp_servers.bazis]
command = 'C:\path\to\node.exe'
args = ['C:\path\to\bazis-mcp\dist\server.js']
startup_timeout_sec = 30
tool_timeout_sec = 15
```

The observed desktop UI route was Settings → Configuration → Codex → User configuration → Configuration file → Open; current UI labels may differ. Restart the client. No token in TOML. Model metadata returned to the AI enters its context, so only use approved data. Read tools obtain modelContext from `bazis_get_model_info`, then use that exact value for tree/panels/object. Pages default to 25, max 100; follow nextOffset until null. Null detailed values have readIssues, not zero. On MODEL_CONTEXT_CHANGED restart inspection.

A different visible tab is not sufficient. To inspect another saved model, stop the read-only bridge, confirm the editor returned and the port is released, activate the intended model and launch a fresh script.

```powershell
.\scripts\Test-NativeBridge.ps1 -Mode Shutdown
```

Never use cancellation on unsaved customer work. If the bridge is unavailable, check the script, expected document, local ping and configuration before changing anything else.

## Resident host (native reuse accepted; automatic initial startup blocked)

Use only a dedicated private BAZIS session, not a customer's active workspace. Stop old bridges first. Native observation on 2026.12.3: the direct script argument started BAZIS and opened host.js in the editor, but the initial model picker remained open and the host-ready handshake timed out. Run now refuses to launch a new process by default if no same-revision host is ready. Direct startup is experimental and requires explicit -Launch. It resolves the executable from the vendor registry key or an explicit local `-BazisExecutable` path, refuses an already-running executable name, passes only the generated script path and waits for exact revision readiness. The host may open its anchor only from a new empty unnamed document or if already on that anchor. No automatic retry or process termination. For a new host, prepare without -Launch and perform the one-time manual startup. If an already running host matches the checked-out revision, skip preparation and startup:

```powershell
.\scripts\MoventoBatch.ps1 -Action Host
```

Open its copied anchor model (not a recent customer file), and load/run its generated host.js once in the native editor without saving changes to the generated script. Keep the host running for both acceptance sessions. BAZIS 2026.12.3 was observed to reformat the entire script. On the exact private anchor the host may enter a waiting state but cannot accept a job without a digest-bound verified request. The external Run controller reconstructs the original source from the clean checkout, verifies its original SHA-256, parses both versions and compares the complete syntax/token tree (including literal spelling and ASI-sensitive structure). JSDoc nodes may differ only by CRLF and indentation before leading stars, as observed in the two actual native comments; comment text and executable tokens remain checked. It binds the actual file digest to the request and native ready record. Formatting alone is allowed; changed executable tokens/structure, invalid syntax, changed anchor or digest fail closed. This is trusted local evidence, not attestation of code in native editor memory. Automatic empty-document startup still requires a precomputed exact byte representation. The path is printed as ScriptPath. The host uses fixed compiled-in adapters and accepts only local data requests for newly prepared worker grants from the same revision. Then use:

```powershell
.\scripts\MoventoBatch.ps1 -Action Run -Worker -Family project
```

Existing width/depth and ProjectDefinition parameters work with Run. It prepares, waits for the exact native worker, runs the existing stdio acceptance, requests shutdown and verifies anchor restoration. Reuse additionally requires a durable independent acceptance receipt binding both verified job IDs and hashes; a failed external check cannot silently advance to another session. It does not copy paths to the clipboard. A fault/uncertain result stops or blocks reuse; the controller writes a compact resident-result.json and emits original job IDs, known failure stage, diagnostic field and recovery status. Never clear request/claim records to retry. New revisions require a new host; no automatic code updates in the native process. The [official BazisSoft debugger source](https://github.com/BazisSoft/vscode-bazis-debug2/blob/0cbccd68d0aba3c834a676cc1e62c5dbcb316672/src/nodeDebugAdapter.ts#L81-L166) passes the script as a normal program argument in noDebug mode. This is the basis for the automatic startup candidate, not proof of compatibility with the installed 2026 Node 22/API 9 build. The native ready handshake is mandatory. Native resident reuse passed at 018d714 on two consecutive hinged sessions (four jobs, both anchors restored). Keep the exact checkout for reuse; do not restart merely for documentation changes. Initial application/script startup and other product families are not accepted by this result. For ordinary manual launches use the existing commands below.

## 3. Prepare one dedicated worker

Stop any previous bridge/idle worker and confirm native script termination. Select **one** of the commands below for the feature under acceptance. These examples describe historical accepted dimensions, not universal availability or acceptance of current code. Use explicitly selected local directories if automatic selection would choose the wrong seed.

| Operation | Preparation command |
| --- | --- |
| MOVENTO width | `./scripts/MoventoBatch.ps1 -Action Prepare -Worker -WidthsMm 850,800` |
| Hinged width (historical full reference copy) | `./scripts/MoventoBatch.ps1 -Action Prepare -Worker -Family hinged -WidthsMm 850,800` |
| Hinged clean-seed depth, fixed seed width | `./scripts/MoventoBatch.ps1 -Action Prepare -Worker -Family hinged -DepthsMm 360,340` |
| Hinged clean-seed combined width/depth | `./scripts/MoventoBatch.ps1 -Action Prepare -Worker -Family hinged -WidthsMm 780,760 -DepthsMm 360,340` |
| Mixed project, native blocked / diagnostic acceptance only | `./scripts/MoventoBatch.ps1 -Action Prepare -Worker -Family project` |

Product workers use an accepted wider seed or matching authorized historical reference and local catalog as appropriate. For clean hinged depth, omit WidthsMm to keep the seed width; explicitly supplied widths must be narrower. The examples require suitable existing seeds (800 mm width for the depth examples) and the actual oracle must accept the requested range. The preparer may need `-TemplateDirectory`, `-ReferencePath`, `-ReferenceModel` or `-UnitIndex`. Project selection accepts `-HingedDirectory` and `-MoventoDirectory`; it registers existing accepted component files with hashes and prepares two non-contact layouts. Do not run project mode as a supported production path while the profile discrepancy remains unresolved.

Preparation outputs RunDirectory, ModelPath and ScriptPath, and copies ModelPath to clipboard. Record the exact RunDirectory. Open the copied private model in BAZIS. Copy its script:

```powershell
.\scripts\MoventoBatch.ps1 -Action Script -Worker
```

Use `-RunDirectory '<exact prepared worker directory>'` for Script/Test/Summary when more than one session exists; otherwise these select the latest matching worker session. Load worker.js in the editor and run it once, without editing the model or switching tabs.

### Custom local row layout (version 2; native acceptance pending)

Discover available locally eligible assets first (read-only; no BAZIS launch, bridge token or worker preparation):

```powershell
.\scripts\MoventoBatch.ps1 -Action Library
```

This lists nominal X/Y/Z dimensions, counts, source digest, run directory and evidence type. It rejects missing or mismatched files and failed worker-linked runs. A historical native-reload entry is not a new verification or factory approval.

Supply a private JSON file outside Git with two distinct layouts, each 2–4 ordered sections, gapMm 10–100, and 1–8 existing accepted asset directories. Every asset must be used. Sections may repeat a registered asset. Example (replace directories with actual accepted local run directories):

```json
{
  "schemaVersion": 1,
  "assets": [
    {"id": "tall", "family": "hinged", "runDirectory": "C:/private/BazisMcpLab/hinged-<actual-id>"},
    {"id": "drawer", "family": "movento", "runDirectory": "C:/private/BazisMcpLab/movento-<actual-id>"}
  ],
  "layouts": [
    {"sections": ["tall", "drawer", "tall"], "gapMm": 20},
    {"sections": ["drawer", "tall"], "gapMm": 35}
  ]
}
```

```powershell
.\scripts\MoventoBatch.ps1 -Action Prepare -Worker -Family project -ProjectDefinition 'C:\private\project.json'
```

The definition is local authorization, not a remote MCP path parameter. The worker exposes only prepared IDs and component digests; existing Plan/Build/Job methods and two-job budget remain. No automatic hardware resizing, shared walls or new joints. The MOVENTO profile discrepancy is still a native blocker. Use this only for an explicitly scheduled diagnostic/acceptance run after exact CI.

## 4. Submit and verify

```powershell
.\scripts\MoventoBatch.ps1 -Action Test -Worker
```

This real stdio acceptance submits two distinct jobs, polls the original IDs, checks duplicate-ID status, current worker provenance and private artifact evidence, then reports an aggregate. It verifies script and Git revision, persisted queued/running/verified states, plan, exact B3D SHA/size, saved/reopened manifests and inventory. It must not be run against an older prepared worker. A successful current run requires `verifiedJobs=2`, `fixtureFree=true`, `positionsVerified=true`, distinct outputs and idle worker with two fewer job slots. Status names: McpNumberedProductWorkerVerified, McpHingedProductWorkerVerified, McpHingedSeedDepthVerified, McpHingedSeedWidthDepthVerified, McpMixedProjectVerified (not yet natively observed). Product grants normally have 8 jobs / 60 minutes; project grants 2 jobs / 60 minutes. These are limits, not endurance guarantees.

Direct MCP flow: `bazis_product_worker` → `bazis_plan_product` with widthMm, optional family and depthMm only for depth-scoped workers → `bazis_submit_product` with the same intent and unique stable jobId → `bazis_product_job`. Prepared project flow uses a projectId from worker status with `bazis_plan_project` / `bazis_build_project` / `bazis_get_job`. Job IDs accept lowercase ASCII letters, numbers, underscores and hyphens, 1–48 chars, beginning with a letter/number. Status may time out while native code blocks; retry only status with the original ID, not submission under a new ID. An identical ID returns existing state; a different intent conflicts. Never retry a failed or uncertain native mutation.

Use `bazis_shutdown_product_worker` when idle; verify actual native script termination/port release, not just RPC acknowledgment. No automatic document close. Ordinary read-only shutdown is a separate command.

## 5. Failure diagnosis

```powershell
.\scripts\MoventoBatch.ps1 -Action Summary -Worker
```

The worker job directory contains queued/running/verified/failed JSON and a location record pointing to its private job run. Project failures are printed by Test when available. For other families or additional details, inspect the job's `hinged-failure.json`, `build-failure.json`, `reopen-failure.json`, or for project `composition-failure.json`. Geometry mismatches can have detailed local snapshots and `composition-envelope-evidence.json`. Report the compact stage, field mismatch, recovery and publication outcome; keep private full geometry and paths local. Candidate files are diagnostic drafts. All worker families share publication and recovery: report failures during publication also trigger recovery and attempted removal of the hash-matching unverified output. A later evidence/queue failure can leave a B3D; neither that file nor a partial report is sufficient for acceptance. Do not delete consumption markers, restart an old scope or manually save over an original. If recovery is not verified, stop and inspect before a newly authorized run. A failed job is not a new acceptance even if a B3D exists.

## 6. Production and legacy workflows

Use [native specification](native-specification.md) for the actual XML command and comparator. Drawing flags do not create drawings. See [legacy workflows](archive/legacy-workflows.md) for retained synthetic lab, reference extraction, one-shot and batch instructions; use those only for specific regression/diagnostic work, not as the primary current worker path.

## Resume without rebuilding

Run `node scripts/SessionBrief.mjs` from the checkout to inspect local revision, most recent host/worker records and probe summaries. It does not initialize tokens, run npm, launch BAZIS, write files or reverify models. Ready markers alone are not liveness. Keep an existing prepared probe on its original revision; a newer docs/tooling commit does not require rerunning it. See [active mesh investigation](archive/active-mesh-investigation.md) for the pending experiment.


## Explicit section route guard (2026-12-15)

CI #162 at 9f75e83 passed 226/226 tests and 33/33 mutations, both Windows versions. Subsequent operator attempt requested SectionDraftDefinition but returned schemaVersion 1 mixed component plan, 29 panels/358 bores, instead of schemaVersion 4. It failed at the already known uncalibrated mixed import triangle mismatch. No joined numbering evidence from that attempt; recovery reopened-base-verified, not-published, host stopped. An explicitly bound empty string previously bypassed the truthiness check in MoventoBatch.ps1 and selected the default composition. The exact variable value in the operator shell was not captured; this is a demonstrated route defect, not proof of the particular shell state. Reject null/empty/whitespace definition parameters before preparation; require an existing section file, schema and intended plan version; bind the exact raw definition SHA-256 to prepared session metadata and check the returned route and plan identities in Prepare and again in recursive Run before controller invocation. Default composition remains available when deliberately invoked without a definition. Real PowerShell regression with stub Node/build actions exercises missing parameters, wrong route/hash/version and correct geometry/joined intent. No native mount, numbering or mesh rule changed. Exact CI required before main; fresh host and fresh session only, recreate the definition explicitly rather than rely on an earlier shell variable. Do not repeat calibration or retry the failed mixed job.


## Integrated development package

See [current package and outstanding native gates](integrated-development-package.md). Component intent, source screening, joined XML comparison and batch orchestration are candidates pending exact validation and actual new native evidence. No operator acceptance requested at this intermediate point.


### Integrated package: native outer fronts and drawer transfer

See [current integrated package](integrated-development-package.md). Candidate v5 native front path and MOVENTO transfer admission are implemented but not natively accepted. CI #171 accepted the preceding offline foundation. Actual drawer mounting, rear wall mounting, licensed native production export and shop approval remain pending. No repeat of existing accepted native cases.
