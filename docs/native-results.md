# Native protocol v3 observations

Date: 2026-12-06 (operator's local date). Tested source: `27752b7`.
BAZIS-Mebelshchik 2026.12.3 (64-bit), Script API 9, embedded Node v22.14.0.
Evidence: operator-provided PowerShell outputs and earlier scratch-panel creation experiment. No customer files, names, model paths, material records or tokens are included here.

## Results

| Check | Observation |
| --- | --- |
| Local build and automated tests | 17 passed, 0 failed or skipped; npm reported 0 known vulnerabilities |
| Startup and persistence | Authenticated repeated requests succeeded |
| Authentication | Native smoke test passed anonymous rejection and authenticated readiness |
| Synthetic saved panel model A | 2 root objects, 3 total objects, 1 panel |
| Panel readback | 600 × 400 × 16.5 mm overall local dimensions, 16 mm base thickness, 4 contour elements, 1 plastic; empty readIssues |
| Document scope | After an attempted switch, the bridge still reported A, identical context and counts. Visible GUI state was not independently confirmed. |
| Shutdown A | Acknowledged, port released |
| Restart on saved model B | New context; previous A context rejected |
| Production-derived scratch model B | 4 root objects, 270 total objects, 18 panels; native smoke test passed pagination, UID lookup, and expected counts; no panel readIssues printed |
| Shutdown B | Acknowledged, port released |

## Desktop Codex integration

Operator-reported end-to-end results on the synthetic saved model A, using the local unified ChatGPT desktop app and the user Codex configuration file. All six MCP tools succeeded with protocol 3, bridge 0.1.0, Script API 9, embedded Node v22.14.0, win32/x64 and readOnly true. The model info returned two roots; the tree returned three objects; panel listing and object lookup returned the same panel and no readIssues. Geometry, base thickness, designation, contour count and veneer count agreed with the independent native readback. The operator reported no changes to the model.

An earlier invocation returned BRIDGE_UNAVAILABLE while the local port was not listening and the independent PowerShell ping also failed. Starting the native bridge resolved the failure without a reported configuration or sandbox change. This distinguishes stdio MCP availability from native bridge readiness.

## Timing

30 sequential PowerShell Invoke-RestMethod panel-list calls on model B (default page limit 25, all 18 panels; structural traversal of 270 objects per call). Timed via Measure-Command, not isolated native execution time. Operator reported no request errors.

| Metric | Milliseconds |
| --- | ---: |
| Minimum | 8.6561 |
| Mean | 16.29857 |
| Maximum | 28.8626 |

Raw per-call samples were not retained in the report. No percentiles, concurrency or long-duration stability claims.

## Supported workflow and pending checks

Operate one saved, unedited scratch document per bridge session. Verify model info and expected counts; shut down and restart from the intended document when changing targets. The structural context is not a native document identifier, GUI-focus detector, or full geometry revision.

Outstanding: GUI responsiveness, no-model behavior, editor termination and absence of unexpected dialogs, pre/post file hashes, repeated same-document restarts, native duplicate start where applicable. Desktop Codex read-only integration has passed. Do not assume cancellation preserves unsaved user edits. Mutation remains unauthorized and unimplemented.
