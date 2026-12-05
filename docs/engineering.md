# Engineering notes

## Architecture and trust

Codex launches the MCP stdio server as a child process. The server calls a fixed IPv4 loopback endpoint via a direct Node HTTP agent. The bridge listens exclusively on that address and requires a timing-safe bearer token check. An in-runtime guard and exclusive port binding cover duplicate starts. Both processes read the same token from the Windows user profile. The bridge reads it once at startup, so restart it after deliberate rotation. Same-user processes with access to the profile can use this token.

Only the bridge invokes BAZIS functions. Native reads run synchronously in one event loop, with no await points or retained native wrappers. Each request resolves the current model anew. The HTTP handler accepts up to 16 simultaneous connections, with 4 KiB request headers and bodies, a four-second body deadline, and a six-second inactivity timeout. The external client bounds HTTP operations to five seconds and responses to 1 MiB. Traversals check a one-second monotonic work budget between object visits and limit depth and visits to 128 and 100,000. A blocking native call can stall the editor and cannot be preempted by these JavaScript limits.

The only bridge-side file read is the fixed token path. No tool accepts filesystem paths. There are no model writers, arbitrary script endpoints, or model export operations. The model basename, names, designations, materials, dimensions, and other metadata may be confidential even when no file is transferred. Use the local PowerShell smoke test for production-derived scratch copies and keep any detailed output outside Git. Only send approved data through Codex. Fastener classification identifies a native object class and cannot be used directly for procurement totals.

## HTTP protocol v2

Send `POST /rpc` to `http://127.0.0.1:18765` with `Content-Type: application/json` and `Authorization: Bearer <local token>`. The envelope has exactly three fields.

```json
{"version":2,"method":"model","params":{}}
```

Successful responses contain `version`, `ok: true`, and `result`. Errors contain `version`, `ok: false`, and `error` with a stable `code` and sanitized `message`. HTTP/parser/socket failures can occur outside the JSON envelope. The MCP server returns tool errors for bridge failures.

| Method | Parameters | Result |
| --- | --- | --- |
| `ping` | Empty | Readiness |
| `environment` | Empty | Bridge, protocol, API, Node, platform, architecture, read-only status |
| `model` | Empty | Basename, direct child count and opaque modelContext |
| `tree` | modelContext, offset and limit | Flat depth-first page with parent UID, depth, native classification, and name |
| `object` | modelContext and UID string | Object metadata, bounding vectors, and panel metadata when applicable |
| `panels` | modelContext, offset and limit | Detailed panel page with native material and feature counts |
| `shutdown` | Empty | Stop accepting requests, drain connections, then end script execution |

Both page operations report `modelContext`, `total`, `offset`, `items`, and nullable `nextOffset`. Object lookup returns its modelContext too. Totals exclude the model root. Panels are filtered before pagination. Each model-scoped request scans the ordered tree. The bridge hashes the full private filename, root count, ordered UID/parent/depth/type/name/list summaries and rejects duplicate UIDs. It retains only the hash and a random 256-bit opaque context, renewed on observed structural change, observed absence, structural read failure or bridge restart. All tree, panel and object requests require the context from model info. A mismatch returns HTTP 409 / MODEL_CONTEXT_CHANGED without returning objects. Restart the entire inspection. No path or hash is returned. This is a structural observation, not a native document ID or complete geometry revision: identical unsaved documents, reloads with identical exposed metadata, unobserved switch-away-and-back and geometry-only changes can be indistinguishable. Keep the saved document fixed and unedited; never use this context as sole authorization for writes. Names and other string metadata are capped at 256 UTF-16 code units. Coordinate vectors use native property semantics without conversion. A failure reading a native property fails the operation with `NATIVE_ERROR`. Non-finite vectors, negative sizes, inverted bounds, nonpositive thickness, and invalid native feature counts are rejected before serialization. Missing vectors remain explicitly null; null is not a measured zero. The external client independently validates each operation's result, including page length, continuation offset, unique UIDs within a page, and the requested UID. The client additionally checks that returned context matches the request. Native document identity and complete revision tracking remain unverified. Coordinate fields retain their original API meanings; transformations and coordinate-frame metadata remain a separate milestone.

## Automated test isolation

The synthetic VM intercepts the HTTP listener's port only in its test harness. The real BAZIS bridge remains bound to 127.0.0.1:18765. Tests allocate OS-assigned ports, inject those ports into the external client and MCP stdio harness, and pass an explicit test port to the PowerShell smoke script. The default production server does not read a port override from the environment. The smoke script defaults to 18765. CI exercises synthetic checks on Windows, not the native application.

## Compatibility and evidence

- **Documented.** BAZIS documents the current model, object/list properties, type predicates, and lifecycle methods. `ContinueExecution()` keeps a script active after its main body returns. `FinishExecution()` saves unsaved changes as it ends execution. `CancelExecution()` ends execution and cancels unsaved changes. This bridge uses cancellation because it performs no script writes. The scope of cancellation and behavior after document switches need native verification. Start with saved disposable models and avoid unsaved edits while the bridge runs. [BAZIS API reference](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html) · [Vendor examples](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_examples.html)
- **Previously observed in BAZIS.** The project brief records BAZIS 2026.12.3, API 9, embedded Node 22.14.0, access to the model from an async one-shot loopback HTTP callback, and successful one-shot teardown using `FinishExecution()`. A prior read-only inspection traversed 270 unique UIDs including 18 panels with zero reported property-read errors. A separate scratch experiment created a 600 × 400 mm panel, added veneer, saved a BZ85 file, and visually verified it after reopening. The initial viewport did not show the geometry until reopening.
- **Verified in this workspace.** The external server builds under strict TypeScript and passed the synthetic and mock tests on system Node 26.12.1. Codex CLI 0.174.0 discovered all six tools through its app server. SDK 2.4.0 is a stable v2 release. Its stdio helper serves legacy 2025 clients as well as the current SDK protocol, and the test harness exercised legacy initialization and invocation against a mock bridge. [Official SDK](https://github.com/modelcontextprotocol/typescript-sdk) · [SDK stdio guide](https://ts.sdk.modelcontextprotocol.io/v2/serving/stdio) · [Codex MCP setup](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)
- **Pending in BAZIS.** Verify startup with the complete script, persistence, responsiveness, object classification/counts, document context and no-model behavior, shutdown via cancellation, and repeated restart. The vendor's historical [Scripts repository](https://github.com/BazisSoft/Scripts) and [node-delphi repository](https://github.com/BazisSoft/node-delphi) are supplemental references. Prefer the installed version and official API reference when APIs differ.

## Roadmap

Complete read-only acceptance first. The next milestone will verify scratch-model isolation and lifecycle, then implement explicitly authorized block and panel creation, safe saves, and reopening tests. Later milestones will cover transforms, contour geometry and arcs, material and edge treatments, machining and drilling, hardware databases, reusable assemblies, drawings, specifications, DXF, and manufacturing validation. Use authorized scratch copies of historical projects for reconstruction after those capabilities are verified.
