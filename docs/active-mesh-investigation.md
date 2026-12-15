# Mixed composition — calibrated native acceptance

## Known facts and exact scope

Reference sources are already local, eligible and verified; do not request new B3D/XML/customer exports. Native-accepted implementation 018d714 / CI #120. Mixed worker `movento-worker-06d1bc9b7984489d934040301045e28b`, job `accept-8169239a362142bba1e4ebf5eb3cd255`, stage `hinged-root-import`, `row.mesh.triangles`, section movento, row 2/1/1. Source IDs: hinged `hinged-0772740adb194dfb9cfcd6d59d4a4714`, MOVENTO `movento-113fb3fd24fc4df9b509275617bdabbe`. Failure before publication, `reopened-base-verified`, host stopped. See [resident acceptance](resident-acceptance-2026-12-15.md). Do not resubmit that job.

The problematic object is a circular synchronization shaft (TIP-ON BLUMOTION). Radius 3.5 mm, depth 550 mm, center/material/pose/flags unchanged. Mesh 44 -> 24 triangles, 3 surfaces. GSize 7 × 7 -> 6.65339103765848 × 6.824495385272767 mm. Bounds match a regular inscribed 7-gon; counts match typical closed 12/7-gon prisms, not a proof of complete triangle topology. Raw coordinates in this object's mesh agree with local extrusion coordinates. Original mesh fingerprint eab016b5ea0c607eae2b98f332feb8f4fbb575f5563d27e49654e9f28e141f11; after import 6ab697edbef9093310076a3b65dc5ea8eaab3fb33115412b3b5256a4074866d3. Analytic comparison alone is insufficient; no general mesh waiver. Prior 701d9d8 envelope exception was rejected.

Official [Script API](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html): TObject3D.DS, TDesigner3D.ModelAccuracy (0.001–1), TFurnArticle.BuildAccuracy, TObject3D.Build and LoadFileIntoCurrentModel. Documentation is not behavioral proof.

| Experiment | Observation |
| --- | --- |
| Coarse 83d1367 / CI #123 | ModelAccuracy 0.02711263857781887, BuildAccuracy 0.7. Baseline 44 -> 24. 0.05: 28 -> 16; 0.1: 20 -> 8; 0.12: 16 -> 8; 0.2: 12 -> 8; 0.3: 8 -> 12. Build() did not restore any original mesh. |
| Fine 784ed0e / CI #124 | Baseline 44 -> 24 -> 44 after changing accuracy -> 24 after restoring. At original/3 (0.00903754619260629), 76 -> 44 **exact SHA match** -> 24 on restoring original setting. Other finer settings did not match exactly. Subsequent full shaft report confirmed the exact original SHA-256 after post-import adjustment. |
| Both probes | ProbeCompleted; restored true (original source reopened, exact mesh and original setting). No accepted mixed output. |
| Full 20b4cca / CI #125 | Six strategies completed natively; three exact at fine accuracy through save/reopen, none after restoring original accuracy. See results below. |

## Full native probe completed (20b4cca, CI #125)

Operator report from private `mesh-probe-6b9aa8b3d82e4e7c91134f7cc74e7c54`, 2026-12-15: ProbeCompleted, restored=true, finalDifference=null, originalAccuracy=0.02711263857781887, fineAccuracy=0.00903754619260629. Both source copies verified unchanged. All differences reported were MOVENTO row 2/1/1 mesh triangle count. A first-mismatch report does not prove that no later mismatch exists at the original accuracy.

| Mode | Import/adjusted | Placement and numbering | Commit | Saved/reopened at fine accuracy | Restored setting/reopen |
| --- | --- | --- | --- | --- | --- |
| root-baseline | 44 -> 24 | mismatch | not run | not run | not run |
| direct-baseline | exact | exact | 44 -> 24 | not run | not run |
| root-fine-before | exact | exact | exact | exact | 44 -> 24 |
| root-fine-after | 44 -> 24, adjusted exact | exact | exact | exact | 44 -> 24 |
| direct-fine-before | 44 -> 76 | mismatch | not run | not run | not run |
| direct-fine-after | exact | exact | exact | exact | 44 -> 24 |

Diagnostic candidates (private only, no publication or worker acceptance):
- root-fine-before.b3d: 2621995 bytes, a003ffd817024cf3288615739c7eda19409bced1f550f42e7c73eb2a3fb9872c.
- root-fine-after.b3d: 2621995 bytes, a15527e3af5a4621d73eb7130956402fa067b4bfc064dd111b5f62f43633636c.
- direct-fine-after.b3d: 2617369 bytes, 4d7706fdac10bba62e94c69323207e4f5bd7fbc3fab97d36d9ec587aa6c6529b.

All three saved candidates matched the full existing native comparator at fine accuracy, including their numbered snapshots and native reopen. After restoring the original setting, each first mismatch is again 44 -> 24, both in memory and on reopening. The original source itself reopens exactly with original accuracy. The fine shaft report additionally confirms the post-import adjustment has the exact original SHA-256, not just 44 triangles.

Conclusion: strong evidence of native setting-dependent tessellation; a complete working mixed geometry path at one calibrated accuracy exists. No setting-independent exact mesh acceptance yet. The original coarse profile is not a suitable implicit invariant for every representation, but the strict full comparison remains mandatory at the declared verification accuracy. Official API describes ModelAccuracy as detail of objects during construction (0.001–1), not a per-file guarantee.

## Next implementation decision

Do not repeat shaft or six-mode probes. Prefer the already demonstrated root-fine-after route over adding an unnecessary new import path. Separate analytic/production semantics from rendered mesh and explicitly record the verification accuracy. Do not silently change the operator's installed accuracy, add a blanket mesh exception, treat 44 triangles alone as equivalence, or publish a candidate as unconditionally verified.

Two possible product policies: an explicitly authorized dedicated high-detail workflow with the output's required verification/view setting recorded, or a setting-independent validation contract that independently proves equivalent analytic shape/topology/material and compares full exact mesh at a calibrated common accuracy while reporting any lower-detail representation. The latter requires evidence for all affected objects, not just first mismatch. Neither policy has been implemented or approved for general use. Keep the existing strict validator until the policy is chosen. If high-detail workflow is selected, source checks must run before changing accuracy; whole-source fidelity and both layouts must be verified, and the original setting and anchor must be restored on every failure/success path. Do not claim unconditional geometry acceptance from the current diagnostic files.

Current CI baseline: 1e7f060 / CI #129 passed on Node 22.14 and 26, 144 tests and 20 targeted mutations; the new independent source-plan gate has not yet been natively accepted. The old host stopped on the failed mixed job; do not reuse it. Full probe is completed, no more manual launch for it.

## Implementation increment — explicit calibrated workflow

Owner-approved direction: use the demonstrated root-fine-after route, without a permanent global accuracy change. The local project preparation switch `-CalibratedFine` explicitly selects policy `calibrated-fine-v1`; default project behavior is unchanged. The policy is limited to two mixed sections and the observed original accuracy. Full independent source checks run before changing detail. Strict full snapshot checks at the calibrated accuracy remain mandatory after owner transfer, placement, numbering, commit, save, candidate reload and published reload. Restore original accuracy before recording completion, reopen at the original setting and require that readback to match the restored in-memory snapshot; retain the full original-setting readback and strict first differences from the fine snapshot in the private quality report. The output is not saved again at original accuracy. Any failure stops the job and attempts original-setting recovery. A verified calibrated job includes explicit geometryQuality with originalAccuracyGeometryVerified=false; the original-setting representation is not certified against the accepted source. This does not establish general setting-independent geometry equivalence or production approval. Exact revision CI #136 and both native mixed layouts passed on 74d2b60; see the acceptance below.

## Resolution and remaining scope

Operator PowerShell transcript at revision `74d2b60b776c9625315653e5bf46bc59c7f55a30`, [CI #136](https://github.com/01M/bazis-mcp/actions/runs/49425047520): 190/190 tests and 24/24 targeted mutations on each Windows runtime. One new manually started resident host ran a locally authorized `-CalibratedFine` session with the same accepted hinged and MOVENTO source assets as the earlier failed composition. Both distinct layouts passed the real stdio MCP worker and independent artifact gates.

| Layout | Gap (mm) | Panels | Calculated bores | Result |
| --- | ---: | ---: | ---: | --- |
| hinged + MOVENTO | 20 | 29 | 358 | verified |
| hinged + MOVENTO | 40 | 29 | 358 | verified |

Both jobs: fixtureFree=true, positionsVerified=true, diagnostic=null; distinct saved and reopened outputs; geometryQuality.policy=calibrated-fine-v1, originalAccuracy=0.02711263857781887, verificationAccuracy=0.00903754619260629, originalAccuracyRestored=true, originalAccuracyGeometryVerified=false. Worker returned idle with remainingJobs=0; controller emitted McpCalibratedProjectVerified (verifiedJobs=2) and ResidentSessionVerified (anchorRestored=true). Full independent source gate and strict calibrated snapshot/publication/reload evidence were required by this implementation. The transcript is operator evidence, not independent remote inspection of private B3D files. Private output identifiers/hashes remain local.

The prior mixed import blocker is resolved for this explicit two-section calibrated policy and tested assets. It is not universal accuracy-independent acceptance, reversed order, 3–4 mixed sections, shared carcass, fresh joint installation or factory approval. engineeringApproved=false, manufacturingBlankSizesVerified=false. Do not repeat the shaft diagnostic or these two layouts merely to advance the roadmap. Proceed to semantic role/opening contracts and a genuinely new native component operation, with independent validation. The new host was restored; its present liveness is unknown and revision-bound.
