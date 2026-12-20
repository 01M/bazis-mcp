# Native specification and production evidence

## Current scope

BAZIS-Mebelshchik command **Мебель → Спецификация XML** produced a real specification at Stage 12 after manual Fix Positions. Direct scripted specification/drawing export is not established in the inspected API. Use native production commands where supported; verify installed licensed facilities, not guessed API calls. The original MOVENTO reader now also has a joined-section comparison adapter (schemaVersion 4 only), selected with both explicit SectionWorkerId and SectionJobId. It is not a generic hinged/mixed-project exporter. Synthetic checks are not native evidence. The newer native export observations below apply to their specific verified models and paths.

## Verified local UI export without operator clicks (2026-12-18)

This is a **native BAZIS UI export driven by an explicitly started local helper**, not a headless Script API method, an MCP endpoint, or a new resident-worker capability. Tested once on BAZIS-Mebelshchik 2026.12.3 with portable [AutoHotkey v2.0.34](https://github.com/AutoHotkey/AutoHotkey/releases/tag/v2.0.34), in the existing interactive Windows session, with no administrator rights.

**Why use a separate helper:** Windows exposes the visible `TFormMain`, but Codex Computer Use can omit it because it is owned by a zero-size `TApplication` ([open upstream report and independent reproducer](https://github.com/openai/codex/issues/57734)). Do not change window ownership, window styles, permissions, or UAC. The helper identified the existing working form by process/executable and class instead of matching the zero-size application window by title.

1. Begin in a logged-in, unlocked Windows session with BAZIS already running and no native build in progress. Use only a disposable copy of a previously verified B3D. Check the copy against the accepted bytes and confirm that exact copy is the active document; stop on ambiguity.
2. Locate one visible `TFormMain` belonging to the expected `Bazis.exe`; recheck ownership and document identity before sending input. If the matching copy is already open and BAZIS offers to reload it, decline the reload. Resume only the known BAZIS-Online inactivity dialog during an authorized session. Stop on any unexpected dialog; never use a generic “press OK” loop.
3. Identify the toolbar action by the **Спецификация XML** tooltip, not by stored coordinates or a hard-coded window handle. In the native save dialog, set a new private XML path, read it back, verify the target does not exist, then save. For this reference only, the expected comparison warning identified two equivalent shelves with distinct positions (8 and 9). Choose **Продолжить**, not **Исправить** or **Расставить заново**; any other warning needs its own review. Do not save or renumber the B3D.
4. Wait for a complete and stable XML file after closing the comparison dialog. Verify the copy and original B3D are unchanged, then compare the real file with the independent native reopen evidence. An absent, partial, already existing, or mismatching XML is not a successful export. Do not replay an uncertain write blindly or substitute a synthesized XML file.

**Evidence:** The fresh export from a disposable MOVENTO 552 P1 copy was byte-identical to the independently checked manual export: 14 panels, 160 bores (158 blind, 2 through), and nine face-veneer layers on five panels. Shelf positions 8 and 9 remained separate in this export. The B3D bytes were unchanged. This establishes the export path for that tested model/session only; it does not establish exact shop finish placement, mechanical fit/travel, drawings, or production approval.

**Run on demand only.** No installation, Startup folder, scheduled startup task, registry autorun, elevated helper, or lock-screen automation. Cold start, restart recovery, other layouts, and routine MCP integration are not verified. Local UI scripts, private CAD files, XML, screenshots and artifact hashes are not included in Git.

## Operator workflow

Only when required by [native acceptance](archive/native-acceptance.md), use a verified clean numbered MOVENTO result, not a customer original or failed candidate. If the worker prevents UI access, stop it while idle and verify termination. Export XML for that one product using the standard application command; do not overwrite or modify the accepted B3D. Prefer explicit run directory to prevent comparing an unrelated export.

```powershell
.\scripts\Read-MoventoSpecification.ps1 -SpecificationPath 'C:\path\to\specification.xml' -RunDirectory 'C:\path\to\accepted-movento-run'
```

Omit RunDirectory only when the latest eligible run is deliberately intended. This script reads private XML with .NET XML parsing, DTD and external resolution disabled, checks source B3D and XML evidence, expands grouped quantity, compares names, material name/code where provided by the plan, core/finished thickness and finished face dimensions, then matches per-panel local hole coordinates, directions, diameter, drill mode and blind depth. Native through holes explicitly omit depth; missing blind depth is an error. Position/size comparisons use 0.101 mm export rounding tolerance; direction components use 0.001. Finish counts must match. Actual uncoated dimensions are recorded, not inferred from GSize. Native material IDs and hierarchical item rows are preserved; hole-only `-Отв.` entries are distinguished. Missing expected local geometry cannot receive a full comparison status. The v2 MOVENTO runtime produces the necessary local bore evidence; old manifests lack this detail and must not be retrospectively promoted.

Read the typed report: `NativeSpecificationCompared` or `NativeSpecificationNeedsReview` and Issues, not display color or a count alone. The comparison does not establish full edge/veneer placement, material database binding, blank allowances, procurement approval, drawing output or engineering approval. `FinishPlacementVerified=false`, `MaterialDatabaseBindingVerified=false`, `ManufacturingBlankSizesVerified=false`, `EngineeringApproved=false`, `ProcurementApproved=false` remain explicit. Keep XML and JSON reports local.

For the new joined-section route, supply both `-SectionWorkerId` and `-SectionJobId` instead of `-RunDirectory`. The reader verifies the existing artifact and projects the observed drilling to each verified local panel frame. Actual XML from the joined route remains pending; synthetic tests are not export evidence.

## Historical real export (Stage 12)

The operator supplied genuine XML after manually fixing positions. A private independent reference comparison matched 13/13 panels (finished dimensions, base material names and core/finished thickness), 174/174 calculated bore entries with local XYZ, directions, diameter, mode and blind depth; 14 through holes omit depth and 160 blind holes carry depth. All 40 bands and 16 face veneers were present by count; uncoated dimensions present for all 13 panels. This establishes the export schema and observed match for that product only. The actual XML is private, not in Git. Neither native uncoated dimensions nor matching hole axes are proof of correct stock allowances or toolpath.

## Native numbering (Stage 13 and later)

The clean worker uses durable internal identity (`bazis-mcp.identity` for MOVENTO; separate hinged identity), reference production flags and the native arranger (`NewArranger`, `LoadFromSettings`, `allObjects`, `check`). Machining/finish comparison at 0.001 mm; user-property comparison disabled so internal IDs do not split otherwise identical parts. This excludes other user properties as well, so shop numbering rules still require review. Assembly units are marked for native assembly drawing/exploded view as an explicit policy, not proof drawings exist.

At b7855a3, CI #78, two clean MOVENTO products passed native numbering and reload; subsequent hinged variants also report positionsVerified. New numbered XML output and actual drawings have not been independently verified. Hardened candidate/reload and v2 evidence reader pass current CI; no new native run has been established by those changes.

## Remaining production work

Version and confirm actual shop profile: material DB binding, stock sizes, cut/blank allowances, edge/face placement, real hardware quantities and procurement identity, machining tolerances, hinge loading/clearance and native documentation settings. Investigate standard native XML/drawing/assembly/BOM/PDF/DXF/CNC/cutting/estimate outputs and revision linkage, then compare actual files. Do not issue machine-ready manufacturing data without appropriate engineering review. See [roadmap C/D/E](native-first-roadmap.md).

References: [XML structure](https://cdn.bazissoft.ru/documentation/ru/XML_structure.pdf), printed pp. 5–9 and 15–16; [2025 XML toolbar update](https://bazissoft.ru/updates/sys/2025/2025-12-25); [Script API](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html), modelIOOperations and arrangePositions.


## Integrated development package

See [current package and outstanding native gates](integrated-development-package.md). Component intent, source screening, joined XML comparison and batch orchestration are candidates pending exact validation and actual new native evidence. No operator acceptance requested at this intermediate point.


### Integrated package: native outer fronts and drawer transfer

See [current integrated package](integrated-development-package.md). Candidate v5 native front path and MOVENTO transfer admission are implemented but not natively accepted. CI #171 accepted the preceding offline foundation. Actual drawer mounting, rear wall mounting, licensed native production export and shop approval remain pending. No repeat of existing accepted native cases.


### Integrated extension and production inspection package

See [third integrated package](integrated-development-package.md). Private rear16 and exact MOVENTO extension candidates require real native acceptance. The v4/v5 verified artifact inspection packet (`Read-SectionSpecificationEvidence.mjs --packet`, with explicit worker and job IDs) contains finished geometry, native edge placement and local drilling, not approved blank sizes, native production documents or a CNC program. Baseline CI #174: 254 tests / 39 mutations. Candidate full Windows CI remains pending. No new manual acceptance requested.

## Audit follow-up

Prefer one genuine XML export from an already accepted numbered schemaVersion 5 shared carcass, using a private copy/read-only native export and explicit worker/job comparator. No repeat build. The independent section production projection rejects different manufacturing profiles under one article position; identical local geometry/finish/drilling may group. This does not certify native XML numbering/quantity semantics or shop machining rules. Native export still pending.


## Second independent audit — integration blocked on 318099b (2026-12-16)

CI #189 passed 282 tests and 54 targeted mutations per runtime, but was not sufficient: the strict TypeScript job response omitted the newly returned v5 front fields. Candidate follow-up extends only the strict paired verified project status, exercises actual queue -> authenticated native-script HTTP bridge -> TypeScript client -> real MCP stdio tools (both status aliases and idempotent resubmission; native build is stubbed). Neither v4 nor an incomplete job can claim partial or contradictory front evidence.

Resident startup now requires an exclusive controller-ready acknowledgement bound to the exact worker/revision/start deadline, before any RPC dispatch. Missing acknowledgement expires; controller stop is observed while active; revocation closes HTTP listener without successful reuse callback and queued native execution checks admission again. Native synchronous work already entered is not preemptible. Host/source-only tests cover delayed ready, acknowledgement timeout, revocation after acknowledgement and deferred job cancellation; actual HTTP closure tested offline. No live BAZIS race reproduced.

Hinged-seed blind bore verification independently requires residual >0.001 mm along the actual ray (face, edge, angled), while through mode remains separate. Current independent section artifact acceptance now also invokes local production projection/group validation. Historical d8659f6 rear script reconstruction reads the exact committed historical planner only for explicit read-only historical mode, never admits an old grant; new planner still validates current evidence.

Section XML comparator requires explicit matching native panel position, recognized representative name, quantity, material, geometry, drilling and finish counts. A grouped row may use one representative name across verified identical local manufacturing profiles, including different internal IDs. Tests use synthetic direct grouped rows and ancestor quantities, reject mismatched/missing position and different expected positions. NativePanelPositionsMatched is scoped to panels; full numbering, actual XML behavior, material DB, blank sizes and production approvals remain unverified. First native step is one genuine XML export from a disposable copy of an already accepted v5 model, no rebuild. Exact candidate CI and review required before main; no native handoff yet.


## Third independent audit — integration blocked on daff574 (2026-12-16)

CI #190 was green (287/287 tests and 58/58 mutations per runtime), including real HTTP/MCP v5 with a synthetic native builder. The subsequent independent review found a near-unit direction counterexample in legacy hinged-seed, first observation of a stale controller ACK, missing revocation recheck after anchor restoration, and XML scope/multiplicity and row-order weaknesses. This candidate normalizes the accepted direction for both blind tip and exit distance calculations without altering observed source data; adds signed/angled near-unit regressions and mutation. Resident first host ACK observation must itself precede the deadline; the same already-admitted ACK may remain valid past the deadline. Recheck revocation after native restoration and immediately before worker/extension completion. Tests cover late published ACK with earlier timestamp, timely ACK continuing after deadline, and revocation during anchor restore. No claim of live BAZIS race reproduction.

The XML reader now requires explicit product quantity 1, exactly one product, and panel rows within the same recursive native item hierarchy used for inventory. Reject unexpected outside panels and unsupported nonempty edge lists (including drawing/СМЧертеж lists). Reserve individual identities before grouped quantities; prefer matching machining/finish/name; test mixed row orders, direct grouped rows and ancestor quantities. Missing native product quantity is deliberately unsupported rather than assumed to be one; actual export schema remains to be confirmed. Native numbering export, blank dimensions, finish placement, production documents and engineering approvals remain unverified.

Next native step after review and exact Windows CI: inspect the two already accepted v5 production packets and their ArtPos groups. Choose one existing verified cabinet, preferably with duplicate positions of equivalent parts if available. If neither has a repeat ArtPos, clearly scope the one real XML comparison to geometry, materials, quantities, drilling and observed positions, not proof of grouped row semantics. Use a disposable B3D copy, no rebuild, no renumbering of the accepted model, no old host reuse. The remaining rear/front combinations and parameterized MOVENTO are separate later gates.


## First real v5 native XML — export grouping differs from model numbering (2026-12-16)

Operator reports actual XML export from disposable copy of previously accepted two-front v5: 10 panels / 68 bores; exact 2fd01d2 comparator returned NeedsReview, 8/10 matched. Native export grouped two identical shelves under new position 20 with quantity 2, whereas their model positions were 8 and 9. Operator independently compared local machining. No private model/XML bytes, hashes or paths committed. This is operator-reported native evidence, not a remote inspection or production approval. CI #191 had 290/290 tests and 62/62 mutations on each runtime.

Candidate correction: project complete verified local model manufacturing profiles (material, size, contour, texture/face, native band parameters and placement, zero veneers, full local drilling). The section XML reader uses named representative identity, optional stable designation and measured XML material/dimensions/finish counts/complete local bore bijection, not equality of ArtPos. It reserves all unique representatives, finds a full one-to-one allocation of remaining equivalent model parts to group quantities, tests alternate row/part allocations for ambiguity, and requires pairwise profile equivalence within each group/export position. No arbitrary first match or reuse. Report original model positions separately from XML position, actual renumbered quantity, grouped rows, and scoped mapping/profile flags. XML contour geometry, edge/veneer material and exact placement, full numbering, blank allowances, material DB, hardware procurement and engineering approval are explicitly not verified. Legacy MOVENTO route retained.

Synthetic regression 8+9 -> 20 x2 plus negative profile/finish/machining/ambiguity/reuse/quantity tests and seeded order/renumber checks; Windows XML adapter regression verifies changed model positions and output reporting. Next step: exact CI-green candidate on the already saved private XML; no native rebuild, renumber or repeated export. Do not integrate main pending owner review.
