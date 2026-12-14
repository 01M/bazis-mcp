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
