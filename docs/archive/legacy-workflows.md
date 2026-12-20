# Historical workflows — README snapshot

> **Historical snapshot, not current instructions.** Preserved from [the pre-consolidation README at e2d085c](https://github.com/01M/bazis-mcp/blob/e2d085c8e73c54a19df85def3807dbf35d85f2a2/README.md) to retain older laboratory commands, offline examples and engineering context. Its statements about then-pending milestones reflect their original dates; later sections can supersede earlier ones. For current setup, worker preparation, evidence and safety use [operator guide](../operator-guide.md), [status](../status.md) and [native acceptance](native-acceptance.md). Do not run these old experiments as prerequisites. In particular use disposable script copies, not tracked scripts, and use current exact-revision CI and acceptance gates.
**Development entry point:** [NEXT_SESSION.md](../../NEXT_SESSION.md) records the current accepted baseline and next implementation task. [Capability audit](../capability-audit.md) records underused native features and distinguishes technical unknowns from our own restrictions.

**Required target architecture:** [Native First V2](../native-first-v2.md) · [Delivery roadmap A–E](../native-first-roadmap.md). The accepted implementation remains the baseline; the target is an AI furniture designer with composable native components, production profiles, deterministic planning and independent validation. Historical lab documentation remains evidence, not the final architecture.

A local, read-only-by-default MCP server for inspecting the model that owns the running bridge script in BAZIS-Mebelshchik. The longer-term goal is to automate custom furniture engineering from technical inputs while preserving native BAZIS models and manufacturing semantics.

Codex launches a strict TypeScript server over stdio. The server calls an authenticated HTTP bridge bound to `127.0.0.1:18765`. The bridge runs in the BAZIS script editor and uses Script API 9 directly. Persistent read-only operation and restart have been observed in BAZIS 2026.12.3 on saved scratch models. See the [native evidence](native-results.md) for results and remaining checks.

## Install on Windows

From this checkout in PowerShell 7, with system Node.js 22.14 or newer and npm:

```powershell
npm ci
npm test
pwsh -NoProfile -File .\scripts\New-BridgeToken.ps1
```

Automated tests use OS-assigned loopback ports and synthetic tokens, independently of the actual BAZIS bridge. CI runs on Windows under Node.js 22.14.0 and 26.x. The token initializer writes a random 256-bit token once to `.bazis-mcp-token` in your Windows user profile. Run both processes as the same Windows user. Keep inherited profile permissions private.

## Offline cabinet layout

`bazis_plan_cabinet` calculates a draft from explicit dimensions without opening BAZIS, reading a bridge token, or connecting to the bridge. Build the server as usual (`npm ci`, `npm run build`); the tool is available over the same MCP stdio connection even with BAZIS closed. Example arguments:

```json
{
  "widthMm": 800,
  "heightMm": 720,
  "depthMm": 560,
  "panelThicknessMm": 16,
  "shelfCount": 2,
  "shelfFrontInsetMm": 20
}
```

- Full-height sides; top and bottom fit between them. The optional shelf front inset defaults to zero. Shelves touch both sides nominally and keep their back edges flush with the cabinet.
- The example yields six parts: two sides 720 × 560 mm, two top/bottom pieces 768 × 560 mm and two shelves 768 × 540 mm, all 16 mm thick. Clear openings are 219, 219 and 218 mm from bottom to top. If gaps cannot be equal at whole-millimetre resolution, the lower gaps get the extra millimetres first, at most 1 mm each.
- Part origins are minimum corners in a draft cabinet frame: X right, Y up, Z back from the lower-left front corner. These coordinates are not native BAZIS transforms. Cut dimensions are nominal face length × depth, not grain or manufacturing directions.
### Optional front edge treatment and test drilling

Add `"frontEdgeBandThicknessMm": 1` and/or `"carcassJoinery": "dowel8x30"` to the input. Omit both to get the original geometry-only result.

- Front banding covers the front edge of every panel, including recessed shelves. Available thicknesses are 0.5, 1 and 2 mm. The draft's `panels` and `cutList` retain finished nominal sizes; use `fabricationDraft.partCores` and `coreCutList` for pre-band geometry and `frontBands` for the nominal strips. With a 1 mm band the example's core depths are 559 mm for the carcass and 539 mm for the shelves; finished size is unchanged.
- The synthetic D8×30 preset places two dowels at each side-to-top/bottom seam, 40 mm from front and back. Each pair has a Ø8 mm blind hole 12 mm deep in the side and 20 mm deep in the horizontal panel's end. It requires thickness ≥16 mm, width between sides ≥44 mm and depth ≥120 mm. No holes are added to loose shelves. Here that gives eight pairs, 16 holes total.
- Hole centres and inward direction vectors use the same cabinet frame as the parts, even when a band shifts a core's front face. Coordinates and depth describe a draft fixture, not a CNC instruction, furniture strength certification, fastener vendor specification or tested native BAZIS transform.
- This is not a production cut list or a B3D export. Doors, back, plinth, shelf fit allowances, actual hardware selection, grain and nesting are not modelled. The native bridge and its authorization rules are unchanged.

## Experimental laboratory creation

Stop the bridge, close any dirty scratch model without saving, then run `scripts/Prepare-WriteLab.ps1 -SourceModel <known synthetic B3D> -Authorize`. It only accepts the independently verified synthetic fixture bytes. Open the returned ModelPath in BAZIS and run ScriptPath within 15 minutes. A valid preparation logs `Local write-lab preflight passed; one compound creation attempt authorized.`. Do not edit the GUI during this session. The experimental `bazis_create_panel_in_block` tool uses current modelContext, blockName, panelName, width and height in integer mm. It creates a root block with one panel of synthetic MDF 16 mm and commits native history, but does not save. Use `Test-NativeBridge.ps1 -ExpectWritable -ExpectedObjects 3 -ExpectedPanels 1` before creation. A persistent marker consumes authorization before native calls. Never retry a failed or uncertain write; stop, inspect, and prepare a fresh scratch session. Ordinary bridges deny writes. See [mutation design](../mutation-design.md). The positive native Codex creation test passed (800 × 450 × 16 mm). Remaining negative native tests are pending. To additionally authorize a separate one-attempt MCP save, pass `-AuthorizeSave` along with `-Authorize` when preparing a fresh session. After verified creation, call `bazis_save_lab_model` with only the new modelContext. The bridge selects a unique private output directory; no arbitrary path is accepted. `readOnly` remains false while the separate save is available. The response includes relativePath, bytes, sha256 and reopenRequired; independently reopen and verify before relying on the result. The independent native save/reopen probe and the end-to-end MCP save/publication/reopen experiment both passed on synthetic fixtures. Never open tracked script files directly in the editor: it may rewrite formatting and BOM; use a temporary runtime copy.

## Start the bridge and connect Codex

1. Open a clean disposable model in BAZIS. Keep original customer models closed during native acceptance.
2. Open the BAZIS script editor and load [bridge/bazis-bridge.js](../../bridge/bazis-bridge.js) as a script. If opening the file directly is unavailable, paste the entire file into a fresh script. Run it once in the editor. Look for `BAZIS bridge ready at 127.0.0.1:18765`.
3. Run the native smoke test. Register the server in the local Codex desktop app after startup succeeds.

```powershell
pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1
(Get-Command node.exe).Source
(Join-Path $PWD 'dist\server.js')
```

The verified Windows desktop configuration route in the unified ChatGPT app (operator build 26.1201.5006.0) is **Settings → Configuration → Codex → User configuration → Configuration file → Open**. UI labels may differ by language or build. This opens the existing Codex `config.toml`. Append the following standalone table, replacing the example paths with the actual absolute paths printed above:

```toml
[mcp_servers.bazis]
command = 'C:\path\to\node.exe'
args = ['C:\path\to\bazis-mcp\dist\server.js']
startup_timeout_sec = 30
tool_timeout_sec = 15
```

Preserve existing configuration and other MCP servers; do not duplicate an existing `[mcp_servers.bazis]` table. Save and restart the desktop app. The CLI is not required. No authentication token belongs in MCP settings: the bridge and server read the same local profile file. Use the same Windows account and a local Codex session, not a cloud environment. Start the bridge in the intended saved test document and verify `-Mode Ping` before invoking tools. If `BRIDGE_UNAVAILABLE` occurs, first check whether the bridge is listening and the PowerShell ping succeeds; the MCP server itself may already be connected. Do not relax sandbox or firewall settings merely to troubleshoot a stopped bridge.

Start a new local Codex session and invoke `bazis_ping`, then `bazis_get_environment`, `bazis_get_model_info`, `bazis_get_model_tree`, `bazis_list_panels`, and `bazis_get_object` for a panel UID using the returned modelContext. All six read calls have succeeded in the desktop app on the synthetic scratch panel; see [native results](native-results.md). Model inspection is local at the server layer. Tool results enter the OpenAI client context, so use approved data in Codex.

| MCP tool | Purpose |
| --- | --- |
| `bazis_ping` | Check bridge readiness |
| `bazis_get_environment` | Read protocol, API, and runtime versions |
| `bazis_get_model_info` | Read model basename, top-level count and modelContext |
| `bazis_get_model_tree` | Page through the hierarchy in depth-first order |
| `bazis_get_object` | Inspect an object using its current-model UID string |
| `bazis_list_panels` | Page through panels with material and geometry metadata |
| `bazis_create_panel_in_block` | Experimental one-attempt compound creation on authorized synthetic fixture; no save |
| `bazis_save_lab_model` | Separately authorized save of the committed laboratory creation; no path parameter |

For native inspection, protocol v3 requires obtaining `modelContext` via `bazis_get_model_info` before tree, panel or UID requests. Pass that exact value to every request in the inspection. Tree and panel pages also accept `offset` and `limit` (default 25, max 100). Follow `nextOffset` until null. If `MODEL_CONTEXT_CHANGED` is returned, discard the previous results and start over. The context detects observed filename and structural changes, not all geometry edits or document reloads. Keep the saved script-owning model unchanged. Native observation showed that a request after an attempted document switch still returned the launch document. Treat the bridge as single-document: stop it, verify shutdown, activate the intended saved model, and start the bridge again. Verify the filename and expected counts before inspection. Changing the visible tab is not sufficient; modelContext is not a GUI-tab detector. Detailed objects and panels include `geometrySemantics` (mm; owner-local position, object-local size, global bounds) and `readIssues`. Null fields indicate unavailable data, not zero. Do not use partial geometry for manufacturing calculations. Restart the bridge after updating the server. Shutdown is deliberately available through the local smoke script so it remains under the operator's control.

```powershell
pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -Mode Shutdown
```

See [native acceptance](native-acceptance.md) for the full checklist and [engineering notes](../engineering.md) for protocol, evidence, and limitations.

## Prepared cabinet MCP acceptance (experimental)

Standalone roundtrip passed for the default synthetic cabinet. Use `node scripts/Prepare-CabinetProbe.mjs <fixture> --authorize --mcp-cabinet --authorize-save [--spec <JSON>]` to generate a private bridge for an exact locally approved plan. Open ModelPath and run ScriptPath. Point local Codex to this checkout's dist/server.js. Call model info, bazis_build_prepared_cabinet, then bazis_save_prepared_cabinet with the new context. Stop bridge, reopen OutputPath, run VerifierPath, and collect scripts/Get-CabinetAcceptance.ps1. Ordinary bridge denies both new methods. No customer data or arbitrary RPC paths. Native MCP roundtrip pending; see cabinet-native-transfer.md.

Optional geometry drafts: add `"back":"overlay6"` and/or `"doors":"overlay-double16"` to the cabinet spec. depthMm is carcass depth. The external back adds 6 mm; double overlay doors add 18 mm including stand-off, use 2 mm perimeter/centre gaps, and receive four bands each with banding enabled. These are unmounted geometric parts, not completed hinged furniture. Native acceptance for these features is pending.

## Catalog hinge laboratory (experimental)
After a verified synthetic double-door cabinet roundtrip, run `node scripts/Prepare-HardwareLab.mjs <cabinet run directory> --authorize`. Open the fresh copy and run its generated script. Select an appropriate overlay hinge in the native chooser. The script tests four candidate installations and computes their actual native holes. No save, no modification of the verified source, no customer file or catalog upload. Hardware fit and mounting parameter semantics remain experimental.

## Operator workflow and acceptance cadence

The goal is to reduce the time required to deliver furniture orders in native BAZIS, not to maximize the number of isolated API probes. Work in feature-sized milestones on this branch. Existing successful native evidence is a regression baseline, not a reason to require the operator to rerun each primitive. Keep automatic assertions, isolated disposable copies, explicit separate save authorization and fail-closed handling of uncertain writes.

- Prefer a reusable runtime and a batch of representative complete products over new throwaway probes for each operation. Research the API and implement all reasonably related functionality and offline tests before requesting the next native run. Use a focused probe only when an unresolved native behavior blocks the milestone; collect enough diagnostics in that run to avoid guess-and-check interaction.
- Target one self-contained local preparation command (explicit ref, clean worktree, check every native process exit code, no reliance on previous shell variables), one native build/verify/save run and one independent reopen verification where persistence matters. Separate authorization and verification are internal gates, not separate chat turns. Do not promise unattended native operation until the document lifecycle and script execution mechanism are actually verified.
- Print compact machine-checked acceptance summaries and keep detailed JSON locally for failure analysis. No routine full report dumps or screenshots for assertions the code can verify. Do not require repeated local npm tests as a separate user task when CI already covers the exact revision; preparation still builds the exact local checkout and fails closed on errors.
- The next milestone after the successful Blum calibration is integrated hardware-enabled cabinet creation, with catalog identity/geometry/drilling validation, separate preauthorized save to a private output, independent reopen and compact acceptance. Include representative variants where practical; do not make persistence of the one successful calibration a separate mandatory operator experiment. Move toward a representative previously completed order (on a copy) and engineering review rather than indefinitely expanding synthetic cases. No production-ready claim before actual machining dimensions, hardware fit and relevant production documentation are verified.

Current evidence: four Blum 71B3550 hinges with 173L6100 plates installed natively; root mounting followed by verified owner transfer preserved geometry and twenty additional calculated holes, with sixteen previous holes unchanged. See [Stage 6a](cabinet-native-transfer.md). Hardware persistence and integrated construction were subsequently accepted in Stage 6b. The operator is not required to repeat the successful mount calibration solely for its own sake.

## Integrated furniture acceptance (experimental, one native build + one reopen)

Implemented after the verified Blum calibration. The standalone operator scenario now creates the carcass, back, two doors, bands and synthetic carcass drilling from the pinned original fixture, mounts the four calibrated Blum hinges, validates catalog identity and all 36 calculated holes, commits, then saves to an exclusive private output. A separately generated read-only script independently checks the reopened B3D, all planned panels/bands/bores, 56 fitting objects, articles and UID-free hardware hierarchy/pose/holes. The published B3D hash must match before and after readback. The cabinet build and fitting mount are two native history transactions in one script; neither is saved until the complete product passes. Original files are never overwritten. The standard read-only bridge and previous prepared-cabinet API retain their existing scope.

From the clean cabinet worktree, after switching to the exact tested branch revision:

```powershell
pwsh -NoProfile -File .\scripts\FurnitureAcceptance.ps1
````

This builds locally, locates a pinned fixture from a previous verified cabinet and the successful local hardware calibration, generates a fresh private session, and copies ModelPath. Open ModelPath in BAZIS and run the generated build-furniture.js. Use `-Action Script` with the same PowerShell script to copy ScriptPath if needed. The calibrated local fragment is hashed and loaded by filename via the documented CreateFurnitureInfo(filename) API; if this newly used route is unavailable, the chooser accepts only the same calibrated fragment before mounting. No repeated search of catalog categories should be necessary on the direct path.

After the build, `-Action Reopen` checks the saved file hash and copies OutputPath. Close the scratch model without manually saving it and open that exact published result. Use `-Action Verifier` to copy VerifierPath; run it once in the reopened document. Finally `-Action Summary` prints compact acceptance counts or a concise failure. Actions resolve the latest furniture session from disk; `-RunDirectory` explicitly selects a different session. No prior PowerShell variables or full JSON dump required. The detailed evidence is retained locally. A new spec can be supplied with `-SpecPath`, within the existing cabinet acceptance constraints and calibrated hinge layout. This is not a guarantee of engineering fit for every accepted draft.

Expected default case: 77 objects, 10 panels including original fixture, 14 bands / 8964 mm, 4 hinges, 20 new + 16 old calculated holes. The integrated default build/save/reopen was subsequently accepted (Stage 6b); its summary did not distinguish hinge filename loading from chooser fallback. Native document switching still requires an independent operator reopen; LoadModelFromFile is documented but its script-lifecycle behavior has not been established. No claim of production readiness or unattended native operation. The next distinct milestone after the accepted real MOVENTO module is dimensional adaptation; the integrated scenario is not yet a new MCP write endpoint.

## Reference-derived MOVENTO module (experimental)

The synthetic furniture roundtrip is accepted (61f9e73). For the next milestone, the reference compiler consumes a locally captured order report instead of inventing a construction style. It identifies a matching rectangular cabinet, customized six-panel drawer and MOVENTO TIP-ON BLUMOTION runner section by geometry and assembly membership, normalizes panel contour coordinates, preserves native material/edge/face finish, and rejects drilling crossing module boundaries. It supports the observed construction family only, not arbitrary orders or resizing yet. The initial TANDEM draft is separate and is not substituted for this MOVENTO construction.

The private native run rebuilds all module panels, imports a hash-matched reference B3D into a temporary staging block, clones only the actual matching hardware instances (matched by name, global pose, bounds and local bore definitions), removes the staging block, mounts the real local MOVENTO catalog section using its recorded box dimensions, and compares all calculated bores with the reference. No customer data is committed. A build may publish a new private B3D only after these checks; a second script verifies the independently reopened result. No production authorization or universal engineering/parametric rules are implied. Native import/clone, face veneer creation and MOVENTO parametric-section mounting were accepted together in Stage 7.

```powershell
.\scripts\MoventoAcceptance.ps1
````

The command locates the latest local reference report, the original B3D by size and SHA-256 in Downloads (or opens a file selector if not found), the known synthetic fixture and the local Antarion catalog. Optionally supply `-ReferencePath`, `-ReferenceModel` or `-UnitIndex`. All generated artifacts remain under LOCALAPPDATA/BazisMcpLab/movento-*; the customer B3D is read only, copied privately and hash-pinned. Open the prepared ModelPath and run the generated ScriptPath. Use the same command with `-Action Script`, `-Action Reopen`, `-Action Verifier`, and `-Action Summary` for clipboard handoff and a compact result. In case of failure, Summary prints the relevant native mismatch evidence; do not retry an uncertain session. No separate primitive calibration is required. Compiler selection and geometry are covered by offline tests; the original-size module roundtrip is accepted (Stage 7). The next task is a new-size product, not another original-size reconstruction.


### New-size MOVENTO draft

`MoventoAcceptance.ps1 -WidthMm 900 -AutoReopen` prepares a width-adapted draft (initial narrowing scope: 80–100% of reference, 0.1 mm increments). Native elasticity is tried first on the disposable assembly using two weighted planes, compared with an independent rigid-fitting/panel geometry oracle. A failed uncommitted candidate requires verified rollback before explicit geometry fallback. The build summary identifies the method. `-ExplicitGeometry` opts out of the elastic candidate. `-AutoReopen` attempts native load of the exact newly published B3D, then reacquires the model before inspection. If that path cannot continue, the existing Reopen and Verifier actions remain available. Native resize and reload were accepted together for the 900 mm draft at 1dd6abd (Stage 8): native-elastic, native-reload, 13 panels, 40 bands, 16 veneers, 76 genuine fittings and 174 calculated holes. The manual reopen remains a fallback, not a required step for this accepted case. Width screening is based on Blum catalogue 2027/28 p.520, https://publications.blum.com/2026/catalogue/en/520/; it does not certify load, motion or synchronization accessories. Production approval remains false.


### Batch from a saved elastic template (native acceptance: two jobs)

Run `.\scripts\MoventoBatch.ps1 -WidthsMm 850,800`. The local preparer selects an accepted wider native-elastic product and matching reference report, checks the saved template hash and compares incremental changes with the absolute reference oracle. Every job starts from an exclusive private copy of that saved product, not the historical order. The worker reuses the elastic carcass and drawer, remounts the catalog runner, checks the complete geometry and drilling, saves and reloads each product before proceeding. No native wrappers are retained across jobs. A failure stops the batch without retry; previously verified outputs remain available. Open the first prepared model, run the script from `-Action Script`, then use `-Action Summary`. The current batch scope is 2–8 distinct narrower widths within the original and incremental oracle constraints. This is not yet a persistent MCP worker or a clean fixture-free production template; repeated native resize and sequential document transitions were accepted for two jobs (850 and 800 mm) from the 900 mm template at 8f0a3e6, CI #68. The 2–8 job preparation range is not evidence that eight native jobs were tested. Existing single-job workflow remains available.


### Dedicated MCP product worker (native acceptance: two MCP jobs)

`.\scripts\MoventoBatch.ps1 -Worker -WidthsMm 800,850` prepares a 60-minute, eight-job local scope from an accepted wider elastic template and builds the stdio MCP server. Open the prepared private ModelPath and run the worker script (copy with `-Action Script -Worker`). Do not edit or switch the worker document manually; stop any old bridge first. The same authenticated IPv4 loopback protocol/port is used. Ordinary bridge remains read-only by default; dedicated worker rejects other model operations. `-Action Test -Worker` launches a real stdio MCP client and submits two distinct jobs, checks each verified status and duplicate-id behavior, and leaves the worker available. Use `bazis_product_worker`, `bazis_plan_product`, `bazis_submit_product`, `bazis_product_job`, `bazis_shutdown_product_worker` through MCP. Status may time out during a blocking native operation; query the same ID, never submit a replacement. Outputs are relative to the private BazisMcpLab directory. Local queued/running/terminal records survive process exit; consumed worker scope cannot be relaunched. No arbitrary paths, code or remote authority expansion. Persistent native operation was accepted for two separate stdio MCP submissions at 25bc2ae (CI #71). Both products verified and the worker remained idle with six unused job slots. This is a bounded session, not indefinite unattended service. Existing single/batch workflows remain unchanged; fixture removal and production specifications remain outstanding.


### Fixture-free product worker

New worker jobs remove only the verified original laboratory frame and test block from the private copy, retaining native product frames. Full semantic inspection and unchanged-survivor projection are required before commit, and fixture-free inspection is repeated after native reload. Clean outputs include native panel designation/position and production flags as evidence, not manufacturing approval. Older templates remain usable; clean templates can be reused with their saved inspection. The stdio acceptance now requires `fixtureFree=true`. Use the native specification XML command on a clean product for the manufacturing comparison described in `docs/native-specification.md`. Native fixture removal and export matching require operator acceptance.

Native clean product worker acceptance at 6e8804a: two verified fixture-free MCP products, worker idle afterward. Native XML export comparison remains pending. CI #74's synthetic XML comparison succeeded but its color-sensitive display assertion failed; the regression test now checks the actual JSON report.


### Native production positions and drawing preparation

Worker products now migrate internal DRAFT identities to a dedicated native user property, apply the reference's assembly and production flags, request assembly drawings/exploded views for source assembly units, arrange and check positions using the installed native arranger, then verify the saved/reloaded positions and complete geometry. This is native drawing preparation, not automatic drawing-file export. XML comparison additionally records material database IDs, edge/face inventory counts and native item hierarchy (with hole-only fittings identified separately), never a flat approved purchasing list. Native numbering acceptance remains pending.

Native Stage 13 acceptance at b7855a3 (CI #78 passed): two fixture-free, position-verified MCP products from a saved clean elastic template, with verified reload and worker still idle. Native numbering no longer requires a separate manual correction in the tested builder path; actual XML export of numbered output and drawing-file generation remain untested. No engineering or manufacturing approval implied.


### Hinged storage family (native acceptance passed)

`.\scripts\MoventoBatch.ps1 -Worker -Family hinged -WidthsMm 800,850` selects a complete rectangular two-door reference assembly with internal shelves and genuine source hardware. The existing typed MCP queue accepts an optional family selector, constrained to the local worker's family. The hinged builder associates the complete existing native subtree in a private hash-verified reference copy, transfers it to the model root using Owner/ReTransform with world-geometry checks, isolates and normalizes it, checks the complete baseline, applies two native elastic planes, checks independent panel/finish/hierarchy/rigid hardware/drilling geometry, numbers and saves/reloads. Unlike MOVENTO reuse, this initial hinged route loads the private full reference copy for each job; no claim of clean hinged-template reuse yet. Use `-Action Script -Worker`, then `-Action Test -Worker`. Output is `McpHingedProductWorkerVerified` if both jobs pass. Height/depth, arbitrary shelf count, material DB binding, load/clearance approval and actual drawings remain pending. A failed native job stops without uncertain retry.

Native Stage 14 acceptance at bb78da6 (CI #81 passed): two separate width variants from the hinged family returned verified, fixtureFree=true and positionsVerified=true, aggregate McpHingedProductWorkerVerified, worker idle. The earlier clone-based extraction failed before commit; the verified native owner-transfer replacement passed. Existing embedded hardware is used without separately installing Hettich or Blum applications or requiring a catalog mount for this family. This does not establish independent catalog availability, factory material binding, or engineering approval.
