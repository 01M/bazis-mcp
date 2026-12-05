# BAZIS MCP

A local, read-only MCP server for inspecting the model that owns the running bridge script in BAZIS-Mebelshchik. The longer-term goal is to automate custom furniture engineering from technical inputs while preserving native BAZIS models and manufacturing semantics.

Codex launches a strict TypeScript server over stdio. The server calls an authenticated HTTP bridge bound to `127.0.0.1:18765`. The bridge runs in the BAZIS script editor and uses Script API 9 directly. Persistent read-only operation and restart have been observed in BAZIS 2026.12.3 on saved scratch models. See the [native evidence](docs/native-results.md) for results and remaining checks.

## Install on Windows

From this checkout in PowerShell 7, with system Node.js 22.14 or newer and npm:

```powershell
npm ci
npm test
pwsh -NoProfile -File .\scripts\New-BridgeToken.ps1
```

Automated tests use OS-assigned loopback ports and synthetic tokens, independently of the actual BAZIS bridge. CI runs on Windows under Node.js 22.14.0 and 26.x. The token initializer writes a random 256-bit token once to `.bazis-mcp-token` in your Windows user profile. Run both processes as the same Windows user. Keep inherited profile permissions private.

## Start the bridge and connect Codex

1. Open a clean disposable model in BAZIS. Keep original customer models closed during native acceptance.
2. Open the BAZIS script editor and load [bridge/bazis-bridge.js](bridge/bazis-bridge.js) as a script. If opening the file directly is unavailable, paste the entire file into a fresh script. Run it once in the editor. Look for `BAZIS bridge ready at 127.0.0.1:18765`.
3. Run the native smoke test. Register the server in the local Codex desktop app after startup succeeds.

```powershell
pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1
(Get-Command node.exe).Source
(Join-Path $PWD 'dist\server.js')
```

In the local Codex desktop app, open Settings → MCP servers → Add server (see [official MCP setup](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)). Name the server `bazis`, choose STDIO, use the absolute Node executable path printed above as the command and the absolute `dist/server.js` path as its single argument. If the UI accepts one command line, quote each absolute path separately. Save and restart the app or its MCP session as prompted. No token belongs in MCP settings: both local processes read it from the Windows profile. Use the same Windows account and local execution host, not a cloud environment. The desktop connection itself is still pending native verification.

For advanced configuration, the equivalent entry in the local Codex `config.toml` is:

```toml
[mcp_servers.bazis]
command = 'C:\path\to\node.exe'
args = ['C:\path\to\bazis-mcp\dist\server.js']
```

Replace both example paths with the actual absolute paths; merge into the existing configuration rather than replacing it. The CLI is not required.

Start a new Codex session and invoke `bazis_ping`, then `bazis_get_environment`. Model inspection is local at the server layer. Tool results enter the OpenAI client context, so use approved data in Codex.

| MCP tool | Purpose |
| --- | --- |
| `bazis_ping` | Check bridge readiness |
| `bazis_get_environment` | Read protocol, API, and runtime versions |
| `bazis_get_model_info` | Read model basename, top-level count and modelContext |
| `bazis_get_model_tree` | Page through the hierarchy in depth-first order |
| `bazis_get_object` | Inspect an object using its current-model UID string |
| `bazis_list_panels` | Page through panels with material and geometry metadata |

Protocol v3 requires obtaining `modelContext` via `bazis_get_model_info` before tree, panel or UID requests. Pass that exact value to every request in the inspection. Tree and panel pages also accept `offset` and `limit` (default 25, max 100). Follow `nextOffset` until null. If `MODEL_CONTEXT_CHANGED` is returned, discard the previous results and start over. The context detects observed filename and structural changes, not all geometry edits or document reloads. Keep the saved script-owning model unchanged. Native observation showed that a request after an attempted document switch still returned the launch document. Treat the bridge as single-document: stop it, verify shutdown, activate the intended saved model, and start the bridge again. Verify the filename and expected counts before inspection. Changing the visible tab is not sufficient; modelContext is not a GUI-tab detector. Detailed objects and panels include `geometrySemantics` (mm; owner-local position, object-local size, global bounds) and `readIssues`. Null fields indicate unavailable data, not zero. Do not use partial geometry for manufacturing calculations. Restart the bridge after updating the server. Shutdown is deliberately available through the local smoke script so it remains under the operator's control.

```powershell
pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -Mode Shutdown
```

See [native acceptance](docs/native-acceptance.md) for the full checklist and [engineering notes](docs/engineering.md) for protocol, evidence, and limitations.
