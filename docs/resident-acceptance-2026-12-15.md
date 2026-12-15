# Native resident acceptance — 2026-12-15

Native acceptance 2026-12-15: revision `018d7148286bb24ac0711b05d993894af6dcf503`, [CI #120](https://github.com/01M/bazis-mcp/actions/runs/49406095564) passed on both Windows runtimes. BAZIS 2026.12.3/API 9, one manually launched private resident host, two consecutive independent hinged sessions at 850 and 800 mm. Each of four jobs reported verified, fixtureFree and positionsVerified true, with 16 panels, 78 joinery, 184 calculated holes, 2 doors, 6 shelves and 12 hinges. Both workers returned idle, and both controllers emitted ResidentSessionVerified with anchorRestored true. No intervention between sessions. Engineering and manufacturing blank approval remain false. Direct application/script startup, cross-revision reuse, MOVENTO and mixed composition remain outside this acceptance.

Operator-supplied PowerShell transcript; private B3D files were not uploaded or independently inspected by the remote assistant. The controller's verified results are the evidence, not binary reproducibility or engineering approval.

| Worker | Width (mm) | Job | Output SHA-256 | Bytes |
|---|---:|---|---|---:|
| `movento-worker-77b9fd1e59ff46b2964d43c316471fd1` | 850 | `accept-555bf9cde5f74089941526c268c97378` | `5260a0cb039566fbaae9c2ae14fea5b280d8bc34848a5398582ae751209f9c6c` | 1569773 |
| same | 800 | `accept-2136367f59c74c3fbffe66a55a2f7472` | `b9ea5b132d208a9225731617b201dcb5f53aca5787df40a330edfffe5acfc2b3` | 1568701 |
| `movento-worker-3ee83cc8ee794536b135973cff88cf69` | 850 | `accept-b5d9dd3aa8fb4e29ba965f9554337bd5` | `c9e833116f8430424d5df3d7aa00544f61f5ac18acdb10623e241d64ce18b13e` | 1569772 |
| same | 800 | `accept-b9c5d24aab834275b8214705516f9c46` | `27282fc86cffb96c3b3dac0c535e512525297125cca0803f2d5a605be34b5cf3` | 1568701 |

Implementation fingerprint (both workers): `7ceef504974059efffb038d43471800c78368a39040a79c4360c257544a8ffe7`. File hashes differ between independently generated jobs of the same dimensions; no byte determinism claim. All four passed the existing job geometry/position and artifact gates. Next: MOVENTO on the same host, then composition.

## Subsequent sessions on the same host

Continuation on the same 018d714 resident host: MOVENTO widths 850/800 both verified (13 panels, 76 joinery and 174 calculated holes each); then two hinged-only version-2 row layouts [850,800] at gap 20 mm and [800,850] at gap 40 mm both verified (32 panels and 368 calculated holes each). Both workers returned idle, both sessions reported ResidentSessionVerified and anchorRestored true. Total: four sessions, eight successful jobs, all on the same native host. Mixed hinged+MOVENTO, repeated assets, 3–4 sections, shared carcasses and engineering/manufacturing approval remain unverified.

| Worker | Input | Job | Output SHA-256 | Bytes |
|---|---|---|---|---:|
| `movento-worker-d49d00ddd6a245aebcecb7647ffbca90` | MOVENTO 850 | `accept-d3b75e7124fc47fe8eed87489d86fa84` | `5d50d106853a6e84ee25afdf6fa9b53db8826880251ba11c68b5bcd730daa519` | 1753834 |
| same | MOVENTO 800 | `accept-6c1d9a6837ff46c8be9c27d8ca570cdf` | `1a2462ce89a837b8117259b46039df29d8daae51e18975c20aaeda904e41c40c` | 1755321 |
| `movento-worker-7f594359b64c45a7af9372b7b12e5f52` | hinged row 850,800 gap 20 | `accept-f88ca95e986b42c2957499bc78770892` | `765205231bc9cdb484c6852f002093c9d394037874e9eb375435ba4ba83e61d6` | 1617050 |
| same | hinged row 800,850 gap 40 | `accept-8d1d78a85e894d3abd6524ad95a50fdd` | `dcef169107bdea11ccd6455424b231cc27d6ce9242333be2b8dbd30720e3148f` | 1617284 |

MOVENTO implementation: `1b773647441b543c2227ac0e196f8e19e0bdc1ea64353b38fa39365173839841`; project implementation: `4a03d418b13315ed3b3b351a99f0fc45a0cfeb6f5fd11c8008597fabef170170`. Both sessions reported fixtureFree and positionsVerified true. The generic status McpMixedProjectVerified does not imply mixed-family acceptance; these layouts used hinged assets only. Operator transcript evidence, not independent remote inspection of private B3D files.

Mixed composition at 018d714 / CI #120 failed before publication, stage hinged-root-import, job accept-8169239a362142bba1e4ebf5eb3cd255, worker movento-worker-06d1bc9b7984489d934040301045e28b. Recovery reopened-base-verified; host correctly stopped reuse. Profile 2/1/1 is the TIP-ON BLUMOTION synchronization shaft, single circle radius 3.5 mm, depth 550 mm, unchanged contour/material/pose. Native mesh 44 triangles to 24, 3 surfaces both. Bounds 7 × 7 to 6.65339103765848 × 6.824495385272767 mm exactly match the axis-aligned bounding dimensions of a regular inscribed 7-gon with one vertex on +X (r*(1+cos(pi/7)), 2*r*cos(pi/14)); standard closed 12-gon and 7-gon prisms yield 44 and 24 triangles. Strong evidence of a tessellation change, not yet proof of all mesh vertices/topology or preservation of manufacturing semantics. Official API documents TObject3D.DS, TDesigner3D.ModelAccuracy (0.001–1), TFurnArticle.BuildAccuracy and TObject3D.Build. Probe temporary ModelAccuracy on isolated copies, restore setting, compare original exact mesh fingerprint, no save or publication. Do not waive strict mismatch. See https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html.

Native coarse accuracy probe 83d1367 / CI #123: ProbeCompleted, restored true. Initial ModelAccuracy 0.02711263857781887, BuildAccuracy 0.7. Exact source fingerprint eab016b5ea0c607eae2b98f332feb8f4fbb575f5563d27e49654e9f28e141f11, 44 triangles; transfer did not change it. Requested accuracy -> triangles before/after import: unchanged 44/24; 0.1 20/8; 0.12 16/8; 0.05 28/16; 0.2 12/8; 0.3 8/12. Build() after import did not change any of those results. Radius 3.5 mm, depth 550 mm, center unchanged. No exact mesh match after import or Build. Restored source copy and setting matched original. This establishes that ModelAccuracy affects tessellation, but not a safe production correction. The next one-shot probe uses finer relative settings and records the mesh after restoring original accuracy within the still-combined scratch model, plus a post-import setting change on the baseline. Do not treat mesh count or equal bounds alone as equivalence. No output publication, no composition validator changes.

Fine probe 784ed0e / CI #124 passed: baseline before/import/post-adjust/restore triangles 44/24/44/24. At original ModelAccuracy/3 (~0.0090375462), before/import/restore 76/44/24, ExactImport=true (full original mesh fingerprint). Other tested finer values did not match exactly. Original private source reopened and setting restored. The post-adjust 44 count alone does not establish exact hash (operator compact report did not include it). No safe setting-only solution demonstrated: restoring original accuracy within the imported model changes the mesh again. Next diagnostic --full compares complete native snapshots for both families under root vs direct-owner imports and accuracy changes before/after; only saves a strictly matched private candidate, checks numbering/reload/restored accuracy and never publishes an accepted artifact. No change to production validator or permission to waive any mesh mismatch.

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

## Calibrated mixed composition accepted — 2026-12-15

Operator PowerShell transcript at revision `74d2b60b776c9625315653e5bf46bc59c7f55a30`, [CI #136](https://github.com/01M/bazis-mcp/actions/runs/49425047520): 190/190 tests and 24/24 targeted mutations on each Windows runtime. One new manually started resident host ran a locally authorized `-CalibratedFine` session with the same accepted hinged and MOVENTO source assets as the earlier failed composition. Both distinct layouts passed the real stdio MCP worker and independent artifact gates.

| Layout | Gap (mm) | Panels | Calculated bores | Result |
| --- | ---: | ---: | ---: | --- |
| hinged + MOVENTO | 20 | 29 | 358 | verified |
| hinged + MOVENTO | 40 | 29 | 358 | verified |

Both jobs: fixtureFree=true, positionsVerified=true, diagnostic=null; distinct saved and reopened outputs; geometryQuality.policy=calibrated-fine-v1, originalAccuracy=0.02711263857781887, verificationAccuracy=0.00903754619260629, originalAccuracyRestored=true, originalAccuracyGeometryVerified=false. Worker returned idle with remainingJobs=0; controller emitted McpCalibratedProjectVerified (verifiedJobs=2) and ResidentSessionVerified (anchorRestored=true). Full independent source gate and strict calibrated snapshot/publication/reload evidence were required by this implementation. The transcript is operator evidence, not independent remote inspection of private B3D files. Private output identifiers/hashes remain local.

The prior mixed import blocker is resolved for this explicit two-section calibrated policy and tested assets. It is not universal accuracy-independent acceptance, reversed order, 3–4 mixed sections, shared carcass, fresh joint installation or factory approval. engineeringApproved=false, manufacturingBlankSizesVerified=false. Do not repeat the shaft diagnostic or these two layouts merely to advance the roadmap. Proceed to semantic role/opening contracts and a genuinely new native component operation, with independent validation. The new host was restored; its present liveness is unknown and revision-bound.

## Clean shared-carcass geometry accepted — 2026-12-15

Operator PowerShell transcript at exact revision `1cfab6eb079f7991fd8906a4c76d72eb878b81e5`, [CI #143](https://github.com/01M/bazis-mcp/actions/runs/49429644110) passed 200/200 tests, 26/26 mutations, zero skipped on Windows Node 22.14.0 and 26. The candidate passed the validation-branch gate before fast-forward to main.

One new resident host, two locally authorized version-three project drafts through the real stdio MCP worker. No accepted ready-made cabinet geometry was imported; the pinned synthetic starting file served only as a disposable fixture, removed before construction.

| Carcass dimensions W×H×D (mm) | Section clear widths (mm) | Shelf counts | Shelf front insets (mm) | Partitions | Panels | Calculated holes |
| --- | --- | --- | --- | ---: | ---: | ---: |
| 1000×800×400 | 400, 552 | 2, 1 | 20, 0 | 1 | 8 | 0 |
| 1400×900×450 | 280, 300, 340, 400 | 0, 1, 2, 2 | 0, 0, 20, 35 | 3 | 12 | 0 |

Both use synthetic MDF16 and 1 mm front band. Both jobs emitted state=verified, fixtureFree=true, positionsVerified=true, attachmentVerified=false, diagnostic=null; distinct B3D outputs (38121 and 36115 bytes), saved and reopened via independent artifact gates. Worker idle, remainingJobs=0. Controller emitted McpSectionDraftGeometryVerified (verifiedJobs=2) and ResidentSessionVerified (anchorRestored=true). This is operator transcript evidence, not remote inspection of private B3D files. No output IDs, private source paths or hashes required in tracked documentation.

Accepted scope: new common carcass geometry, stable panel identities, shared partitions, independently sized shelves (including empty section), native contour/edge evidence, native numbering and candidate/final reload, absence of unintended calculated holes, exact independent artifact checks and anchor recovery on success. The second case reaches the current eight-internal-panel limit. No actual fastening, internal joint drilling, real shop material/blank-size approval, finished cabinet, structural validation or production release. attachmentVerified=false, engineeringApproved=false, manufacturingBlankSizesVerified=false remain mandatory.

Do not repeat either layout simply to re-establish baseline. Next new capability is actual native joint/catalog mounting and independent bore association for the shared carcass, using confirmed local catalog evidence and existing trusted native operations, not synthetic drilling carriers or guessed vendor coordinates.


## Native bare-MDF16 dowel calibration accepted — 2026-12-15

Exact revision `cdbf840fba40d987d66f2c12fac008d2fea2a071`, [CI #155](https://github.com/01M/bazis-mcp/actions/runs/49437278307): 212/212 tests, 30/30 mutations, zero skipped on both Windows Node 22.14.0 and 26; validation branch passed before fast-forward.

Operator's complete private probe report confirms DowelCalibrationCompleted, policy bare-mdf16-dowel8x30-v1, restored=true, nativeMountVerified=true, physicalMeshVerified=false, published=false, engineeringApproved=false, manufacturingBlankSizesVerified=false. This accepts the native cloning, positioning and drilling primitive, not a joined product worker or production release. The private 39702-byte candidate was committed, saved and natively reopened before verified base restoration. Both donor objects have zero triangles/surfaces and two hole definitions. All 24 clones preserve the exact drilling-only representation, native name Шкант 8х30, datumMode 3, and local hole definitions; native GSize is [32,8,8] mm (the drilling envelope, not evidence that the nominal 30 mm dowel is a 32 mm physical solid). Do not use this object alone to certify physical shape, procurement identity or strength.

On the existing 1000×800×400 eight-panel carcass, all twelve edge-to-face panel pairs contain two dowels at the observed 72/296 mm seam offsets, preserving the measured ±0.25 mm transverse offsets. The actual inventory includes 24 blind 8 mm diameter × 10 mm face bores and 24 × 22 mm edge bores (mode 2); missing=[], extra=[]. Independent offline audit of the supplied report checked every fitting has exactly two distinct panel associations, one bore of each depth, all twelve pairs have exactly two fittings, all 48 conservative bore boxes remain inside their reported panels and none overlap on a common panel. Minimum transverse residual material in that bounding-box check is 3.75 mm; this is geometric clearance only, not a structural or manufacturing rule.

| Panel | Native calculated bores |
| --- | ---: |
| Left side | 8 |
| Right side | 6 |
| Bottom | 6 |
| Top | 6 |
| Partition | 10 |
| Left shelf 1 | 4 |
| Left shelf 2 | 4 |
| Right shelf 1 | 4 |
| Total | 48 |

Panel positions are nonempty and unique (1–8); all dowels share native article position 12. Do not equate numbering with a native BOM or purchasing verification. The supplied report, not a remotely opened B3D, is the evidence; raw paths, hashes and source IDs remain private.

Next: refactor the accepted mounting/readback primitive into the existing authorized section worker with independent artifact verification and native publication lifecycle. Keep geometry-only v3 behavior intact. Use explicit locally authorized joint policy, immutable pinned donor and calibration evidence; no blanket relaxation of strict thickness transfer or arbitrary 3D-mesh exemptions. Reject unresolved, unsupported or colliding contacts before native writes. Test different dimensions and asymmetric shelf heights with collision-negative cases; the fixed calibration's 72/296 sites are not a universally approved spacing rule. Group new native acceptance only for the integrated worker, not a repeat of the private probe. Real material/stock, other hardware, front/drawer composition, production documents and engineering approval remain open.


## Integrated shared-carcass joints accepted — 2026-12-15

Exact operator revision `1f49c68f30fc9bed55a5a3bcbf6425b3029d28dc`, [CI #165](https://github.com/01M/bazis-mcp/actions/runs/49444762544): 227/227 tests, 33/33 mutations, zero skipped on Windows Node 22.14.0 and 26. The exact candidate passed validation-branch CI before fast-forward to main.

Operator independently selected the existing successful private calibration by candidate SHA-256, recreated the schemaVersion 2 definition, prepared a worker with two schemaVersion 4 plans, checked their inventories, then started one new resident host and invoked Run-ResidentSession.mjs with the prepared worker directory. Both jobs verified:

| Dimensions W×H×D (mm) | Clear section widths (mm) | Shelf counts | Shelf front insets (mm) | Panels | Contacts | Dowels | Calculated bores |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| 1040×850×420 | 440, 552 | 2, 1 | 20, 0 | 8 | 12 | 24 | 48 |
| 1400×900×450 | 280, 300, 340, 400 | 0, 1, 2, 2 | 0, 0, 20, 35 | 12 | 20 | 40 | 80 |
| Total | | | | 20 | 32 | 64 | 128 |

Both jobs: state=verified, diagnostic=null, fixtureFree=true, positionsVerified=true, attachmentVerified=true, physicalMeshVerified=false. Distinct published B3D artifacts (39859 and 37999 bytes). The controller emitted McpCalibratedSectionJointsVerified (verifiedJobs=2, worker idle, remainingJobs=0) and ResidentSessionVerified (anchorRestored=true). EngineeringApproved and manufacturingBlankSizesVerified remain false. Evidence is the supplied operator transcript of the accepted runtime and independent artifact gates, not remote inspection of the private B3D or individual bore coordinates. No private output paths, IDs or hashes are committed.

Accepted scope: explicit calibrated-dowel8x30-v1, synthetic bare MDF16 with 1 mm front band, two measured seam sites 72/296 mm per full contact, actual drilling-only native fittings, 8 mm blind bores at 10/22 mm depth, two distinct new layouts including the current eight-internal-panel limit. Independent source admission, collision checks, native mounting/bores, explicit numbering transition, save/reload and publication passed. The numbering-boundary fix is now accepted for this scope; the exact property that caused the earlier failure is still unknown. Correct section selection and direct prepared-worker execution are natively evidenced; the empty-argument and wrong-route rejection branches are covered by the real PowerShell CI regression, not by this successful native run. Do not retry either failed job, reuse consumed hosts, or repeat the accepted calibration/geometry/joined cases merely to confirm the baseline.

This is not a production release: no physical solid mesh for the dowels, strength or universal spacing rule, real shop material/blank-size approval, actual native production documents, doors or drawer modules integrated into the common carcass, or measured throughput gain. Next incremental work: define native opening/interface contracts for front and drawer components on the accepted shared carcass, starting with grounded hinged-front mounting evidence and explicit collision/clearance constraints. In parallel establish actual native specification/part-list and drawing export evidence against the saved joined artifacts before claiming shop readiness. Do not invent vendor mounting coordinates, treat synthetic material as shop stock, or create a parallel family framework. Exact CI first, then one grouped native acceptance for new behavior only.

## Native hinged common carcass accepted; rear contour discrepancy — 2026-12-15

Exact revision `d8659f653bf6f9fa64e0873526e7b6d0fbaa1c76`, CI #184: 274/274 tests, 47/47 mutations on both Windows runtimes. Operator ran one fresh resident host. Two schemaVersion 5 jobs fully verified through native mounting, numbering, save/reopen and independent artifact gates: 1040×850×420, one outer front, two hinges, 9 panels/58 bores; 1148×900×450, two outer fronts, four hinges, 10 panels/68 bores. Both fixtureFree/positionsVerified/attachmentVerified/frontAttachmentVerified=true, remainingJobs=0, anchorRestored=true. No motion clearance, physical dowel mesh, manufacturing or engineering approval. Do not repeat these jobs.

The first private rear16 extension returned SectionExtensionCompleted, restored=true, nativeMountVerified=true, 9 panels/80 bores; native save/reopen completed. Independent acceptance rejected the unbanded rear contour: actual left line [0,0] -> [0,850], nominal expected reverse. Host stopped as designed, no publication or host reuse. Offline diagnostic on the exact reconstructed grant isolated the first mismatch. This candidate corrects only the analytic comparison of the four unbanded rear rectangle edges, requiring a one-to-one exact endpoint pair (either direction); retains strict actual indexed snapshots across numbering and reload, all source/finish/bores checks, adds regression and exhaustive reversal permutations plus mutation. Full historical independent read-only replay is still required; no re-run or alteration of the failed native request. Explicit historical CLI mode reconstructs the original d8659f6 native source/grant and checks the original native receipt/rejection, never writes a replacement acceptance receipt. Remaining new native cases: rear on both accepted hinged common carcasses. MOVENTO screening found 0/56 compatible pairs (four donors, fourteen openings); donor clear widths 767/817 mm vs existing 280–552 mm; source support Egger MDF16 with one veneer vs bare LAB-MDF16. Width adaptation and material/interface compatibility remain separate unresolved gates. No native export or production approval.

## Historical rear16 extension independently accepted — 2026-12-15

Operator transcript confirms `HistoricalPrivateSectionExtensionEvidenceVerified` under verifier d953d36 / [CI #186](https://github.com/01M/bazis-mcp/actions/runs/49468227514), 276/276 tests and 48/48 mutations on both Windows runtimes, zero skipped. Original native source revision d8659f6; no native repeat. Original candidate bytes, reconstructed grant and script, native receipt, rejection evidence, complete geometry and drilling readback checked by the historical verification route. 1040×850×420 common carcass plus 16 mm overlay rear: 9 panels, 80 calculated bores, 8 bands, 5966 mm band length, 0 veneers. Rear native size [1040,850,16], all nine article positions distinct (1–9). Private inspection packet produced successfully. This accepts the private rear extension and its inspection data for this one scope, not a published worker artifact, manufacturing blanks, native production documents or engineering approval. Original stopped host remains non-reusable; no old markers changed. Evidence is the operator transcript, not remote inspection of private B3D. Do not repeat this rear-only case or either accepted hinged common carcass. Next: prepare exactly two fresh private rear extensions on the already verified one-front and two-front v5 outputs; expected totals 10 panels/90 bores and 11 panels/100 bores, respectively. Execute both on one fresh d953d36 resident host, independently verify both packets, stop on uncertainty. Use the exact CI-green code revision even if a subsequent documentation-only main commit exists. MOVENTO width/stock mismatch remains separate.
