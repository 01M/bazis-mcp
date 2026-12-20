# Native acceptance on BAZIS 2026.12.3

**Current gate:** 018d714 / CI #120 passed four consecutive resident sessions (eight verified jobs: four hinged, two MOVENTO, two hinged-only row layouts; all anchors restored). Do not repeat these gates. Mixed composition mesh diagnostics still require fresh native observation. Mixed project composition has not passed. Direct CLI startup failed on 2026.12.3 (editor opened, no ready handshake). The 018d714 host stopped on the failed mixed job; do not reuse it. Complete [the active private diagnostic](active-mesh-investigation.md), then create a fresh exact-revision host only when a corrected native acceptance is ready. Do not conflate automatic startup with proof of headless execution. The next row-layout acceptance is mixed hinged + MOVENTO after a verified correction; use already verified source directories. Repeated assets and 3–4 sections remain separate unverified scope. A failed job still consumes the session; do not retry. Read [status](../status.md) and [NEXT_SESSION](../../NEXT_SESSION.md) before scheduling a run. Do not repeat previously accepted primitive checks as prerequisites.

## Grouped product/project acceptance

1. Finish the software increment and verify the exact code revision, `npm test` and `npm run test:mutations` in CI. Use known private accepted inputs, no duplicate exports. Keep tracked checkout clean.
2. Stop old scripts, open the fresh prepared scratch model, launch its private generated worker and run the existing `MoventoBatch.ps1 -Action Test -Worker` once for the prepared session. Exact commands and scopes: [operator guide](../operator-guide.md). No GUI edits, no original writes, no token/customer data in output.
3. Require both intended distinct jobs, original immutable source, valid geometry/finish/hierarchy/hardware/drilling against independent plan, correct dimensions/placement, native positions/check, private candidate reload before publication, final native reload/check, complete reports, verified hashes and local durable evidence. Confirm scope and implementation provenance. Do not equate reported summary counts with independently verified detailed geometry.
4. Confirm aggregate verifiedJobs=2, fixtureFree and positionsVerified true, no diagnostic, distinct outputs, idle worker and correct remaining budget. Current operator acceptance also checks local reports and exact file bytes. Keep native details private.
5. For composition, require strict native geometry for the profile and all components, including actual mesh evidence (API availability and coordinate frame need observation), no unexplained envelope change, no cross-component bore and expected gap. If any mismatch occurs, inspect compact failure/recovery report and stop. No waiver or replacement job. Where a controlled fault test is explicitly authorized, observe the common publication/recovery behavior and distinguish an unverified leftover file from an accepted result. The previously observed empty document makes verified recovery a required diagnostic outcome; do not claim recovery if it is unverified.
6. Verify actual new numbered native XML and available drawings only as relevant to the feature, per [native specification](../native-specification.md). Separate manufacturing/engineering approval from B3D verification.

Scope claims must identify exact implementation, native version, operator actions, inputs/variant, observed success/failure, what was not checked and approval flags. Native acceptance does not establish general headless operation, universal geometry or factory release. Synthetic tests and native outcomes must remain separately recorded.

## Legacy read-only lifecycle regression

Use this checklist only for a relevant transport/lifecycle change or unresolved native behavior. It is not a prerequisite for each product increment. The historical positive tests are recorded in [native-results](native-results.md). Use two saved disposable models of independently known counts, same Windows profile and private copied bridge script; no unsaved data.

1. Before native acceptance, with the bridge stopped, run `npm ci`, `npm test`, and `pwsh -NoProfile -File .\scripts\New-BridgeToken.ps1` from the repository. Confirm no other listener is using the local bridge port.
2. In BAZIS, open scratch model A and load a disposable copy of `bridge/bazis-bridge.js` in the script editor. Run it once and wait for `BAZIS bridge ready at 127.0.0.1:18765`. Confirm the editor did not report script errors.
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
9. Register the server via the local desktop app as shown in the [operator guide](../operator-guide.md). Use only a synthetic scratch model for Codex acceptance. With the native script ready in a disposable model, start a new Codex session and invoke `bazis_ping`, `bazis_get_environment`, and a small tree page. Confirm the results match the PowerShell check, then exercise panel listing and object lookup with the same modelContext. All six tools have succeeded on model A (see native results). Stop the native bridge when finished.

See [native results](native-results.md) for completed observations and outstanding acceptance checks. Native acceptance is not fully complete.
