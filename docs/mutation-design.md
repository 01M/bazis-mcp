# Safe Mutation API — staged design

Status: proposed, MCP remains read-only. Native evidence: [native-results.md](native-results.md).

## Scope

One saved synthetic scratch document per session. Initial write capabilities will be limited to creating named blocks and rectangular panels with explicitly specified material and dimensions. No arbitrary script execution, free filesystem paths, customer models, deletion, bulk edits, or manufacturing export. No editing in the GUI while an authorized write session is active.

## Gates

1. Run the independent compound transaction probe on a fresh lifecycle scratch copy. Verify a block plus panel created in an asynchronous callback, a deliberate failure followed by rollback, and a separately committed creation that survives script cancellation. Verify the source B3D hash is unchanged and compare the committed result in memory through the read-only bridge.
2. Implement an operator-controlled local opt-in for one exact scratch file and a bounded session. Default startup must be read-only; a remotely callable tool must not be able to grant write access. Verify canonical path and scratch provenance, expected baseline, and scope before entering write mode. A directory name or modelContext alone is not authorization. Reject reparse points, unexpected paths, mismatched authorization or stale state. Decide the concrete opt-in mechanism and its expiration before implementing.
3. Validate complete inputs, ownership and current context before a native operation. Run synchronously inside one bridge callback; verify native postconditions; commit only after successful verification. On failure revert current changes and verify the tested projection. If rollback or commit outcome is uncertain, disable further writes and require operator recovery. No automatic retries after timeout/disconnection: the operation might have committed.
4. Rotate structural context after structural changes; always return and validate the new context. Distinguish stale context, invalid input, native failure, verified rollback, and unknown outcome. Mark mutation tools as non-read-only and non-idempotent unless a later implementation actually guarantees otherwise.
5. Native acceptance must include authorized success, denied authorization, stale context, invalid owner/dimensions, injected failure, verified rollback, and independent readback. Test on disposable synthetic files only.
6. Treat save as a separate explicitly authorized operation, with unique non-overwriting output, canonical dedicated output directory, containment checks, safe publication and independent reopen verification. Never write the original customer file.

## Known limitations

Native history is not a general database transaction. Active material selection may be application/runtime state rather than a history-tracked model property. No claim that model rollback restores it. Structural context is not a complete geometry revision. GUI interaction is possible while scripts run, so operator isolation is mandatory until reliable native change detection is established. Do not use CancelExecution to erase pre-existing user edits.

The first laboratory probe is intentionally independent of HTTP/MCP. It tests the embedded asynchronous callback and native object/history APIs without exposing new remote operations. No save or export is performed.
