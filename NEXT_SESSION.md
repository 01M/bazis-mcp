# Development handoff

**Stage 9 — one fresh B → C batch, only with separate authorization.** Identify `Verify outward leaf motion, calibrate shelf supports and split the empty host` by its sole parent `75b5301`. Check the [exact revision and both Windows logs](docs/status.md#workshop-canon-v1). Preserve [prior results](docs/archive/native-results.md#zero-seat-and-support-calibration) outside Git. A passed both reloads, outward playback and strict closed XML. Do not repeat A or reuse any consumed job.

```powershell
node scripts/SessionBrief.mjs
git rev-parse HEAD origin/main
gh run list --commit (git rev-parse HEAD) --event push
node --test tests/shelf-support-calibration.test.mjs tests/measured-draft-runtime.test.mjs tests/resident-host.test.mjs tests/resident-source-evidence.test.mjs
```

Use the private offline verifier and launch plan bound to the integrated revision. Keep the [empty host](docs/operator-guide.md#compact-empty-host) and its verified plan together. Open only the generated entrypoint. Record editor load and handshake times separately. The native VM dependency is still unverified.

1. **B** · Keep the cross plate, −Z front and open insert. Require 0 mm model seat, 3 mm installed air, aligned working faces and 37/76 mm drilling. Verify the [signed axis](docs/measured-design.md#signed-native-rotation), zero shift and outward playback without clipping the side. Close for strict XML with 16 bores.
2. **C** · Verify smooth 2574 50 at +7 mm, Ø5 × 13. With 1 mm side clearance the housing and Ø15 × 12 pocket must follow the shelf and the stud must remain at the carrier. Reject any remaining intersection. Check the D5 collar, support and 1.25 mm side clearance, all four edges on each shelf, 12 native bores and eight virtual ±32 mm positions excluded from XML.

Require both reloads, independent readback, anchor restoration, a clean stop and witnessed closed exports. Stop on failure or uncertainty. Retain the ID and all evidence. Draft recovery alone cannot establish host restoration. No retries. Physical travel, adhesion, drill point and residual wall, shelf load, fixings, blanks and site fit require separate evidence.

`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
