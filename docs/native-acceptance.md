# Native acceptance on BAZIS 2026.12.3

Run these checks manually with BAZIS Script API 9 under the Windows profile used for the bridge token. Use two different saved disposable B3D models with independently known, distinguishable counts. Include a nested group and at least one panel. Keep customer originals closed and avoid unsaved edits during the run, including in other models. Record BAZIS version, check outcomes, and sanitized error codes locally.

1. Before native acceptance, with the bridge stopped, run `npm ci`, `npm test`, and `pwsh -NoProfile -File .\scripts\New-BridgeToken.ps1` from the repository. Confirm no other listener is using the local bridge port.
2. In BAZIS, open scratch model A and load the repository's `bridge/bazis-bridge.js` in the script editor. Run it once and wait for `BAZIS bridge ready at 127.0.0.1:18765`. Confirm the editor did not report script errors.
3. Run the following in a separate PowerShell terminal. Replace the sample counts with those independently verified for A. This submits multiple sequential requests, checks unauthenticated rejection, pages through the real tree and panels, verifies unique UIDs and root count consistency, and exercises lookup.

   ```powershell
   pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -ExpectedObjects 4 -ExpectedPanels 2
   ```

4. If authorized, repeat on a saved, unchanged scratch copy of the previously inspected headboard using `-ExpectedObjects 270 -ExpectedPanels 18`. Keep detailed object/material data private. Inspect the detailed panel geometry semantics and any reported readIssues; record unexpected unavailable fields. Observe GUI responsiveness while the script runs and while repeated model requests are active. Note stalls or blocked UI operations.
5. Without restarting the bridge, switch to B and repeat the count check using B's known counts. Switch back to A and repeat. Obtain modelContext from A before switching, and verify that a tree request with that old context is rejected while B is active. After observing B, verify the old context is also rejected when switching back to A. Context is only structural, not a complete native revision identifier.

   In the same PowerShell session, with A active, capture its context:

   ```powershell
   $contextA = pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -Mode Context
   ```

   Switch to B manually, then run:

   ```powershell
   pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -Mode RejectContext -PreviousContext $contextA
   ```

   Switch back to A and run the same RejectContext command again. If the editor pins the script to A or blocks switching, record the observed behavior and avoid cross-document use.
6. Close the scratch documents if the editor permits it while the script runs. Run `pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -Mode NoModel`. Readiness must still work. Model operations should return `NO_MODEL` when BAZIS actually exposes no model. If BAZIS retains an empty document, verify zero counts using the regular model check and record that behavior. If closing documents terminates the script or native reads fail, record it as an outstanding acceptance issue.
7. With no pending edits, run `pwsh -NoProfile -File .\scripts\Test-NativeBridge.ps1 -Mode Shutdown`. Confirm the shutdown acknowledgment, port release, return to the editor, and absence of unexpected saves or changes. Compare scratch file timestamps or hashes taken before and after the test. The loopback check alone does not establish that the BAZIS script ended.
8. Start the script again with A active, run the count check and shut down again. Repeat once more to detect stale guards or port leaks. If the editor supports a second independent script runtime, attempt a duplicate start with both using disposable models and confirm the first listener still serves requests.
9. Register the server as shown in the [README](../README.md). With the native script ready in a disposable model, start a new Codex session and invoke `bazis_ping`, `bazis_get_environment`, and a small tree page. Confirm the results match the PowerShell check and stop the native bridge when finished.

Native acceptance remains pending until these checks have actual BAZIS results.
