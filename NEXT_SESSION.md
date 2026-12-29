# Development handoff

**Stage 9 — calibrate one connector pair after separate authorization.** Identify `Verify grouped D5 supports and bind required contacts to planned panels` by its sole parent `c3c0552`. Check the [exact revision and both Windows logs](docs/status.md#workshop-canon-v1). Preserve all attempts outside Git. A, B3 and [C4](docs/archive/native-results.md#c4-shelf-supports) are closed for their tested scopes. Do not rerun these models. C4 passed both native reloads on the parent. The unchanged export passed a separate strict comparison on this revision.

```powershell
node scripts/SessionBrief.mjs
git rev-parse HEAD origin/main
gh run list --commit (git rev-parse HEAD) --event push
node --test tests/d5-xml.test.mjs tests/carcass-contacts.test.mjs tests/finish-policy.test.mjs
```

Run the private offline verifier and inspection self-test from the launch plan bound to the integrated revision. Review the [required contacts](docs/measured-design.md#required-carcass-contacts). Native preparation of a full order must list every unresolved contact even when the remaining geometry passes. Preserve the separate calculated and native totals. Do not add holes for spare positions.

1. **Reference** · Confirm the shop card, exact KON 7×50 IB and wood dowel 8×30 on 16 mm MDF. Use one separate, authorized laboratory session outside the resident host. Capture both hands at depths 187 and 219 mm. Verify the outward Ø8 passage, countersink, observed Ø5 pilot depth, paired dowel holes, links, tree, two reloads and closed XML.
2. **Transfer** · Compare a verified fragment or clean synthetic donor without a second dialog. On a copy after shutdown, check that an edit relocates both holes and preserves article quantities. If only the dialog works, retain the reference and keep automated mounting blocked.

Require independent readback, restoration and a clean stop. Stop on failure or uncertainty. Retain the ID and all evidence. No retries. Physical travel, adhesion, drill point and residual wall, shelf load, fixings, blanks and site fit require separate evidence.

`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
