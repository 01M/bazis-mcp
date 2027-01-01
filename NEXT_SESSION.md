# Development handoff

**Stage 9 · measured preflight.** Resolve `Verify measured XML, align swing axes and issue checked A3 drilling albums` by sole parent `93fed23f32e42ea9c98a64d569cca026fd98a485`. Confirm both Windows logs and main reuse using [Package 2C](docs/status.md#package-2c). Preserve the previous attempts and [end-first reference](docs/archive/native-results.md#end-first-reference). Do not repeat the accepted native cases.

```powershell
node scripts/SessionBrief.mjs
git rev-parse HEAD origin/main
gh run list --commit (git rev-parse HEAD) --event push
node --test tests/measured-material-xml.test.mjs tests/drawing-preflight.test.mjs tests/workshop-fronts.test.mjs tests/measured-draft-runtime.test.mjs
```

**Reference on `904e37f`.** In BAZIS 2026.12.3, 16 installations and 32 holes matched four linked pairs. Both reloads, independent readback, restored anchor and clean stop passed. [Closed XML](docs/joinery-probe.md#closed-end-first-reference) had zero warnings, four congruent pairs and distinct object and material codes. No inside cups or separate countersinks. The pin gives `dowelBottomClearanceMm: 0`.

**Next step.** Review the open design decisions and physical samples with the engineer. From this clean revision run the private package's read-only `verify-offline.mjs`. Expect four resolved contacts, nine named panels, 32 installations, 80 bores and two face pivots shifted by the working gap. Require four compact and fourteen detailed A3 sheets with eight distinct machining cards and no layout errors. Stop on input, revision or evidence drift. No live grant is implied.

After separate authorization use the private launch plan once. Compare the prepared recipe with the reviewed one except for its new ID before dispatch. Use one empty-seed resident host. Check both hands, module ownership, no staging, drilling, links on four pairs, numbering, both reloads, restored anchor and clean stop. Witness the eight outside through entries and distinguish the six hinge cups from connector cups. Check opening and names, close both doors, stop playback, then export once. Preserve the original XML and compare the model hashes before and after. A failed or uncertain step stops dispatch. Retain the ID and both diagnostics without retrying. Physical head seating, glue clearance, adhesive travel, door mass, shelf load, removal, wall attachment, blanks and site fit remain open.

`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
