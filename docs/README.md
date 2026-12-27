# Documentation index

[Repository overview](../README.md) · [Development instructions](../AGENTS.md)

Start with [NEXT_SESSION.md](../NEXT_SESSION.md) for Stage 9 and [status.md](status.md) for the authoritative acceptance matrix. For a first run see [Windows setup](operator-guide.md#1-environment--preflight) and [one resident order](operator-guide.md#one-real-order).

## Active architecture and order workflow

| Document | Purpose |
| --- | --- |
| [native-first-v2.md](native-first-v2.md) | Owner-approved target architecture and 2026-12-18 hybrid execution decision |
| [order-workflow.md](order-workflow.md) | Four-stage delivery sequence from survey to editable order and reuse |
| [order-review.md](order-review.md) | Read-only reference audit and three-way review of edits to a separate copy |
| [order-revision.md](order-revision.md) | Private order passports, drawing provenance and staleness by artifact |
| [measured-design.md](measured-design.md) | Input schema, edits, built-ins, kitchens, equipment, installation, hardware and drawings |
| [Engineering audit](engineering-audit.md) | Adversarial examples for readback, motion, XML, BOM and machining cards, with reproductions and limits (Russian) |
| [workshop-standards.md](workshop-standards.md) | Workshop decisions, gaps, 3D bore checks, hinge travel, shelf loads and drawing review (Russian) |
| [gost-rules.md](gost-rules.md) | Deterministic `ГОСТ 16371-2014`, `ГОСТ 13025.1-85`, `ГОСТ 2.302-68` and shop `ProductionProfile` checks |
| [native-api9-observations.md](native-api9-observations.md) | Sanitized BAZIS Script API 9 findings (veneer/mitre, numbering, `.f3d` mesh datums, XML audit) |
| [research-audit.md](research-audit.md) | 16 measured-furniture research claims separating vendor docs, offline checks and open native work |
| [native-first-roadmap.md](native-first-roadmap.md) | Full delivery roadmap A–E |

## Verification, safety and operations

| Document | Purpose |
| --- | --- |
| [status.md](status.md) | Canonical implementation, CI and native acceptance matrix plus active blockers |
| [testing.md](testing.md) | CI modes, Windows tests, source-only mutations and verification limits |
| [historical-property-coverage.md](historical-property-coverage.md) | Defect-class inventory of seeded property tests and mutation targets |
| [mutation-design.md](mutation-design.md) | Trust boundaries, local write grants, scratch isolation and recovery rules |
| [engineering.md](engineering.md) | Loopback HTTP protocol v3, read semantics and worker lifecycle |
| [capability-audit.md](capability-audit.md) | Observed vs documented BAZIS API 9 capabilities and vendor links |
| [operator-guide.md](operator-guide.md) | Windows setup, empty-seed single and grouped runs, shutdown and closed XML review |
| [native-specification.md](native-specification.md) | Native XML specification structure and comparison evidence |

## Component and subsystem specifications

| Document | Purpose |
| --- | --- |
| [shared-carcass-components.md](shared-carcass-components.md) | Shared-carcass open sections (v3–v5) and naming/opening contracts |
| [reference-joints.md](reference-joints.md) | Reference dowel/joint transfer contract and bare-MDF16 calibration |
| [integrated-development-package.md](integrated-development-package.md) | Integrated section fronts, rear16 and MOVENTO screening status |
| [drawer-joints.md](drawer-joints.md) | Offline drawer joint geometry checks |
| [drawer-overlay.md](drawer-overlay.md) | Offline translating front/drawer overlay collision screen |
| [drawing-centres.md](drawing-centres.md) | Drawing centre-drift diagnostic |

## Historical evidence archives

| Document | Purpose |
| --- | --- |
| [status-history-2026-12.md](archive/status-history-2026-12.md) | December 15–27 checkpoints, native stages, offline evidence, CI run IDs and timings |
| [native-results.md](archive/native-results.md) | Single cabinet, six-model empty-seed run, closed XML, bridge and earlier native observations |
| [cabinet-native-transfer.md](archive/cabinet-native-transfer.md) | Chronological MOVENTO and hinged native transfer history |
| [resident-acceptance-2026-12-15.md](archive/resident-acceptance-2026-12-15.md) | Resident host and calibrated mixed/shared-carcass acceptance records |
| [active-mesh-investigation.md](archive/active-mesh-investigation.md) | Historical `ModelAccuracy` tessellation investigation and calibrated resolution |
| [native-acceptance.md](archive/native-acceptance.md) | Operator acceptance checklist and evidence rules |
| [workshop-replays.md](archive/workshop-replays.md) | Workshop and kitchen replay procedures, expected findings and print checks through `f66663b` |
| [legacy-workflows.md](archive/legacy-workflows.md) | Preserved legacy single-family laboratory workflows |
