# Development handoff

**Stage 9 · donor reloads.** Resolve `Verify donor through depths across measured reloads and replay receipt transitions` by sole parent `5fb3e73780cc064ead4e3c1ac0b34c04fea699d3`. Confirm both Windows logs and main reuse using [donor reloads](docs/status.md#donor-reloads). Preserve both stopped transfers, their hosts and the [end-first reference](docs/archive/native-results.md#end-first-reference). Never resume a consumed attempt.

```powershell
node scripts/SessionBrief.mjs
git rev-parse HEAD origin/main
gh run list --commit (git rev-parse HEAD) --event push
node --test tests/measured-draft-runtime.test.mjs tests/donor-xml.test.mjs tests/measured-batch.test.mjs
```

**Reference on `904e37f`.** In BAZIS 2026.12.3, 16 installations and 32 holes matched four linked pairs. Both reloads, independent readback, restored anchor and clean stop passed. [Closed XML](docs/joinery-probe.md#closed-end-first-reference) had zero warnings, four congruent pairs and distinct object and material codes. No inside cups or separate countersinks. The pin gives `dowelBottomClearanceMm: 0`.

**Next step.** Check the private package against clean main with `evidence.mjs --self-test` and `verify-offline.mjs`. Expect a fresh unused slot, a blocked site assessment and partial catalogue coverage, four resolved contacts, nine named panels, 32 installations, 80 bores and two face pivots shifted by the working gap. Require four compact and fourteen detailed A3 sheets with eight distinct machining cards and no layout errors. Stop on input, revision or evidence drift. No live grant is implied.

The [last transfer](docs/archive/native-results.md#donor-reload-diagnostic) passed numbering, commit, save and initial candidate readback. The comparison stopped before the candidate numbering check. On a fresh authorized run review any `donorReloadTransitions` and `donorNumberingTransition` independently. Require exact commit and save, unchanged bore bytes throughout reload and identical candidate and published snapshots at each corresponding step. Retain the first difference, both identity maps and the original job on failure. Keep [site scenarios separate](docs/measured-design.md#site-survey) until the finished survey and physical samples settle wall returns, stone, lift travel, mounting clips, support pockets and adhesive landing.

After separate authorization use the private launch plan once. Compare the prepared recipe with the reviewed one except for its new ID before dispatch. Use one empty-seed resident host. Check both hands, module ownership, no staging, drilling, links on four pairs, numbering, both reloads, restored anchor and clean stop. Witness the eight outside through entries and distinguish the six hinge cups from connector cups. Check opening and names, close both doors, stop playback, then export once. Preserve the original XML and compare the model hashes before and after. A failed or uncertain step stops dispatch. Retain the ID and both diagnostics without retrying. Physical head seating, glue clearance, adhesive travel, door mass, shelf load, removal, wall attachment, blanks and site fit remain open.

`engineeringApproved`, `productionApproved`, `manufacturingBlankSizesVerified` and `attachmentVerified` remain `false`.
