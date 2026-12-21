# Development handoff — 2026-12-21

First live API 9 run at 27e0c7d stopped at numbering-check. Anchor verified, no commit or publication. Never replay the consumed attempt. After exact green CI and integration, prepare one fresh directory using the same private input and provisional profile, with `--veneer 0.5 --shelf-gap 1.25 --band 1`. Inspect numberingEvidence for all four calls, both raw reloads, publication and anchor recovery. Stop on failure or uncertainty. See [status](docs/status.md).

Active branch: `main` (universal measured-carcass native draft generator implemented on top of `1f492e4` — check exact latest green CI run on `main` before operator launch).

Available offline & draft preparation workflows (after `npm run build`):
- Offline layout + compliance review: `node scripts/Inspect-Measured.mjs INPUT.json NEW_PRIVATE_DIR [SHOP_PROFILE.json]`
- Universal native BAZIS draft generator: `node scripts/Prepare-MeasuredDraft.mjs --input INPUT.json --out NEW_PRIVATE_DIR [--shop-profile SHOP_PROFILE.json] [--veneer 0.5] [--shelf-gap 1.25]`
- Offline MCP standards check: `bazis_check_production_rules` (GOST 16371-2014 / 13025.1-85 / 2.302-68 + shop `ProductionProfile`)

Keep all private shop profiles, customer PDFs, B3D outputs and tokens strictly outside Git.

References: [measured design](docs/measured-design.md) and [docs index](docs/README.md).
