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
