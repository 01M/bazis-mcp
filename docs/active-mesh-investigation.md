# Active native blocker — mixed composition

## Known facts and exact scope

Reference sources are already local, eligible and verified; do not request new B3D/XML/customer exports. Native-accepted implementation 018d714 / CI #120. Mixed worker `movento-worker-06d1bc9b7984489d934040301045e28b`, job `accept-8169239a362142bba1e4ebf5eb3cd255`, stage `hinged-root-import`, `row.mesh.triangles`, section movento, row 2/1/1. Source IDs: hinged `hinged-0772740adb194dfb9cfcd6d59d4a4714`, MOVENTO `movento-113fb3fd24fc4df9b509275617bdabbe`. Failure before publication, `reopened-base-verified`, host stopped. See [resident acceptance](resident-acceptance-2026-12-15.md). Do not resubmit that job.

The problematic object is a circular synchronization shaft (TIP-ON BLUMOTION). Radius 3.5 mm, depth 550 mm, center/material/pose/flags unchanged. Mesh 44 -> 24 triangles, 3 surfaces. GSize 7 × 7 -> 6.65339103765848 × 6.824495385272767 mm. Bounds match a regular inscribed 7-gon; counts match typical closed 12/7-gon prisms, not a proof of complete triangle topology. Raw coordinates in this object's mesh agree with local extrusion coordinates. Original mesh fingerprint eab016b5ea0c607eae2b98f332feb8f4fbb575f5563d27e49654e9f28e141f11; after import 6ab697edbef9093310076a3b65dc5ea8eaab3fb33115412b3b5256a4074866d3. Analytic comparison alone is insufficient; no general mesh waiver. Prior 701d9d8 envelope exception was rejected.

Official [Script API](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html): TObject3D.DS, TDesigner3D.ModelAccuracy (0.001–1), TFurnArticle.BuildAccuracy, TObject3D.Build and LoadFileIntoCurrentModel. Documentation is not behavioral proof.

| Experiment | Observation |
| --- | --- |
| Coarse 83d1367 / CI #123 | ModelAccuracy 0.02711263857781887, BuildAccuracy 0.7. Baseline 44 -> 24. 0.05: 28 -> 16; 0.1: 20 -> 8; 0.12: 16 -> 8; 0.2: 12 -> 8; 0.3: 8 -> 12. Build() did not restore any original mesh. |
| Fine 784ed0e / CI #124 | Baseline 44 -> 24 -> 44 after changing accuracy -> 24 after restoring. At original/3 (0.00903754619260629), 76 -> 44 **exact SHA match** -> 24 on restoring original setting. Other finer settings did not match exactly. Post-adjust 44 count alone does not establish hash match. |
| Both probes | ProbeCompleted; restored true (original source reopened, exact mesh and original setting). No accepted mixed output. |
| Full 20b4cca / CI #125 | Six strategies implemented and CI passed; no native report received. Tests whole components, root/direct-owner import, original/finer before/after, strict geometry and private save/reload if matched. |

## Resume the pending experiment, not a new iteration

If an existing full probe is prepared, run it once on its private model if not attempted; if completed read its report. **Do not discard an existing prepared probe because main advanced.** Read-only `node scripts/SessionBrief.mjs` on new tooling locates latest records; otherwise use PowerShell `Get-Content $probe.ReportPath -Raw` from the existing shell. If the latest manifest lacks Mode/Revision (older prep), infer nothing from its existence: check result mode names.

Only if no full probe has been prepared, use the verified diagnostic revision, keep detached checkout, no customer model open, no active host/bridge:

```powershell
$probe = & {
    $ErrorActionPreference = 'Stop'
    git fetch origin | Out-Host
    if ($LASTEXITCODE) { throw 'Fetch failed' }
    git checkout --detach 20b4cca | Out-Host
    if ($LASTEXITCODE) { throw 'Checkout failed' }
    $json = node .\scripts\Prepare-MeshAccuracyProbe.mjs `
        movento-worker-06d1bc9b7984489d934040301045e28b `
        accept-8169239a362142bba1e4ebf5eb3cd255 --full
    if ($LASTEXITCODE) { throw 'Probe preparation failed' }
    $json | ConvertFrom-Json
}
Set-Clipboard $probe.ModelPath
```

Open the copied private model in BAZIS, `Set-Clipboard $probe.ScriptPath`, open the script and F5 once. Read `Get-Content $probe.ReportPath -Raw`. If already attempted without report, inspect native error and existing files; no automatic repeat. Do not save the modified probe source in the checkout. The probe may temporarily change application accuracy; the report must show restored=true. Do not use any candidate as an accepted asset.

## Decision tree after full report

- First inspect report status, restoration and each strategy's **actual** first mismatch (field/row/component/stage). `probe-error` is an execution error, not evidence that native geometry differs. Missing results are unknown.
- If a strategy is diagnostic-exact, inspect all stages (including readback after original accuracy restored), source invariance and global settings. Implement only that specific native route in the existing worker. No global setting changes in normal workflows unless scope, restoration and actual output evidence support them.
- If all strategies differ, classify whether only analytic extrusions are affected, or other panels/fasteners/bores/pose/mesh as well; use the complete report or the already saved mismatch evidence. Do not accept solely on shape name, radius, count or envelope. Investigate documented direct-native insertion/serialization or object-specific rebuild using observed facts. Any changed representation requires an independent geometric equivalence proof covering shape, topology, surface/material, pose, manufacturing semantics and appropriate rendered fidelity; until then fail closed.
- Add targeted regressions for the exact failed field, other geometry mutation, wrong settings/recovery, both import families, save/reload and publication. Keep the existing independent source/numbering/bores and 19-mutation gate. No production changes for a single shaft hash match.

After a tested correction, fresh native acceptance: two mixed layouts (29 panels, 358 bores, gaps 20/40, no inter-section joinery) using the above accepted directories, exact revision host; verify full geometry and published reload. Only then mark mixed accepted. Broader row sizes/repeats and shared carcasses remain separate features.
