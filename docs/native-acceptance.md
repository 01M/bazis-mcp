# Native acceptance on BAZIS 2026.12.3

Run these checks manually with BAZIS Script API 9 under the Windows profile used for the bridge token. Use two different saved disposable B3D models with independently known, distinguishable counts. Include a nested group and at least one panel. Keep customer originals closed and avoid unsaved edits during the run, including in other models. Record BAZIS version, check outcomes, and sanitized error codes locally.

1. Before native acceptance, with the bridge stopped, run `npm ci`, `npm test`, and `pwsh -NoProfile -File .\scripts\New-BridgeToken.ps1` from the repository. Confirm no other listener is using the local bridge port.
2. In BAZIS, open scratch model A and load the repository's `bridge/bazis-bridge.js` in the script editor. Run it once and wait for `BAZIS bridge ready at 127.0.0.1:18765`. Confirm the editor did not report script errors.
3. Run the following in a separate PowerShell terminal. Replace the sample counts with those independently verified for A. This submits multiple sequential requests, checks unauthenticated rejection, pages through the real tree and panels, verifies unique UIDs and root count consistency, and exercises lookup.

   ```powershell
   pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -ExpectedObjects 3 -ExpectedPanels 1
   ```

4. If authorized, repeat on a saved, unchanged scratch copy of the previously inspected headboard using `-ExpectedObjects 270 -ExpectedPanels 18`. Keep detailed object/material data private. Inspect the detailed panel geometry semantics and any reported readIssues; record unexpected unavailable fields. Observe GUI responsiveness while the script runs and while repeated model requests are active. Note stalls or blocked UI operations.
5. Treat the bridge as scoped to the launch document. The observed attempt to switch documents without restart still returned A. Do not use GUI switching as a context check. Capture A's context, stop the bridge, confirm shutdown in the GUI, activate saved B, restart the bridge from B and check B's independently known counts. Verify the old context is rejected. Context is only structural, not a complete native revision identifier.

   In the same PowerShell session, with A active, capture its context:

   ```powershell
   $contextA = pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -Mode Context
   ```

   Shut down the bridge with `-Mode Shutdown`, verify the script ended, activate saved B in the GUI, restart the bridge, then run:

   ```powershell
   pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -Mode RejectContext -PreviousContext $contextA
   ```

   Verify model info and the expected counts for B. To return to A, stop and restart again from A, then confirm that the original context is still rejected. Do not infer the GUI-selected document from the bridge context.
6. Close the scratch documents if the editor permits it while the script runs. Run `pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -Mode NoModel`. Readiness must still work. Model operations should return `NO_MODEL` when BAZIS actually exposes no model. If BAZIS retains an empty document, inspect its actual counts (it may contain a dimensional frame) and record that behavior. If closing documents terminates the script or native reads fail, record it as an outstanding acceptance issue.
7. With no pending edits, run `pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -Mode Shutdown`. Confirm the shutdown acknowledgment, port release, return to the editor, and absence of unexpected saves or changes. Compare scratch file timestamps or hashes taken before and after the test. The loopback check alone does not establish that the BAZIS script ended.
8. Start the script again with A active, run the count check and shut down again. Repeat once more to detect stale guards or port leaks. If the editor supports a second independent script runtime, attempt a duplicate start with both using disposable models and confirm the first listener still serves requests.
9. Register the server via the local desktop app as shown in the [README](../README.md). Use only a synthetic scratch model for Codex acceptance. With the native script ready in a disposable model, start a new Codex session and invoke `bazis_ping`, `bazis_get_environment`, and a small tree page. Confirm the results match the PowerShell check, then exercise panel listing and object lookup with the same modelContext. All six tools have succeeded on model A (see native results). Stop the native bridge when finished.

See [native results](native-results.md) for completed observations and outstanding acceptance checks. Native acceptance is not fully complete.
