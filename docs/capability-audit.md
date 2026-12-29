# Native capability audit — current boundaries

## Drawings and Script API 9

The [vendor API catalogue](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html) documents `TObject3D.MakeAssemblyDrawing` and `MakeExplodedView` as Boolean flags. `bridge/build-reference-movento.js` sets and checks them, `bridge/hinged-product.js` sets them, and the project composition readback inspects the numbering metadata. Model file operations and mesh export cover models and polygonal formats. Panel contours and cuts describe product geometry. None of these contracts establishes a callable assembly-sheet generator, a layout editor or direct `.ldw`/PDF/DXF publication in the audited API.

[BAZIS-Mebelshchik](https://bazis-center.ru/system/mebelschik/) offers automatic working drawings and assembly diagrams. The [user manual](https://cdn.bazissoft.ru/documentation/ru/Bazis.pdf#page=88) describes native 2D drawing documents saved as `.ldw`. Keep native drawing output, configured styles, numbering and manufacturing exports with the licensed installation. Evidence would require a witnessed export tied to the saved model, settings, file and revision. Absence of a documented script entry point here does not establish impossibility in other versions. The independent local album covers design review only.

The 2026-12-14 review after CI #109 assessed `da1ba8f`, Stage 6b/7, vendor API and implementation constraints. The table includes subsequent native observations through `ba1e51a`. The chronology of observed changes is retained in [native transfer history](archive/cabinet-native-transfer.md); [status](status.md) is the current evidence matrix. A current restriction is not proof of technical impossibility. **Observed** means native evidence in our tested scope, **documented** means vendor contract but not necessarily native acceptance, **candidate** means further investigation, **policy** means deliberate safety boundary.

## Native animation

The [Script API 9 catalogue](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html) describes `TAnimBlock3D.SalonType` as capable of assigning a default animation. Call `HasAnimation()` before reading `Animation`, which creates one if missing. For rotation `TFurnAnimation.AxisStart` and `AxisEnd` define a normalized direction. For translation the vector gives the displacement. `DoorAngle`, `DoorShift` and `Duration` control angle, shift and time.

The reference does not specify a mirrored cabinet frame, an automatically chosen hinge depth or an outward sign for each hand. Block-local axes, degree values and the right-hand sign convention in [our checks](measured-design.md#signed-native-rotation) are based on [observed poses and playback](archive/native-results.md#zero-seat-and-support-calibration). Opening in the native application remains an independent check.

## Capability matrix

| Capability | Current evidence | Remaining use / limitation |
| --- | --- | --- |
| Native elasticity | Observed MOVENTO X, hinged X/Z from clean seed; weighted planes, rigid anchors | Height blocked by length-dependent correctors; nested/general multi-axis behavior and exact plane metadata need further validation |
| Native model load/reopen | Observed same-script reload, sequential jobs and both candidate and published reloads on six drafts and [one later order](archive/native-results.md#tall-two-door-cabinet) | Concurrent documents, headless operation, arbitrary active-tab tracking and untested recovery branches remain open |
| Native component reuse | Observed clean MOVENTO templates, numbered hinged seed, intact Owner/ReTransform extraction and two calibrated mixed layouts (`74d2b60`) | A general component library, arbitrary fragments and mixed equivalence at the original accuracy remain unverified |
| Native catalog mounting | Observed Blum 71B3550 + 173L6100 on a synthetic cabinet, MOVENTO box section, reference fastener reuse and [resized fittings](archive/native-results.md#accepted-live-scenarios-6-models-104-panels-113-bands-6-through-cutouts-27-fittings-96-bores-12-animated-blocks) | Parametric count/spacing, fresh joint schemes, untested fittings, pilot offsets and actual procurement identity need acceptance |
| Native material/finish | Observed bands, veneer, reference material, thickness and historical read-only `.FDB` binding | Current material codes and thicknesses, real stock and allowance rules, full finish placement and production approval |
| Native positions/assembly flags | Observed native arrange/check and durable identity in clean numbered products | Factory numbering policy, real documentation output |
| Native specification XML | [Manual and interactive exports](native-specification.md), independent local bore comparison, grouped shelf reconciliation and strict closed `MeasuredDraft` review | Verify each new export separately. Direct scripted document export remains open |
| Native mesh / extrusion | Documented extrusion and vertex API, synthetic fingerprints, scoped native readback of solid mitres, R60 rounds, R600 and R1330 bends | Check frame, vertex availability and retessellation per case. Keep the veneered sharp-tip discrepancy open. Mesh evidence alone cannot prove solid equivalence |
| Persistent MCP worker | Observed two jobs per legacy session with bounded product/project scope. The separate Resident Host also ran measured drafts | Arbitrary project intent, multiple component grants and unattended long-running operation not established |

## Underused native capabilities to investigate alongside features

- Fasteners and joints: documented `fastenerOperations.FindConnectedFasteners(obj1,obj2)`, CreateFurnitureInfo(filename), MountFurniture(info,params), MountParams.boxSize / datumMode.box and joint datum with basePlane/basePoint. Use actual local catalog/scheme assets; verify dimensions, axes, variable counts, actual drilling and mating surfaces. Do not assume scheme behavior, vendor load approval or catalog availability from embedded hardware.
- Complex panels: the legacy reference compiler rejects unsupported nonrectangular, bent or cut shapes. The measured path has scoped native evidence for bends, rounds, grooves, solid mitres and paired through cuts. TFurnPanel exposes Contour, Cuts, BentContour, BentDirection and InterlayerThickness; geometry2d and T2DElemList describe contour operations; AddCut and NewCustomGroove/ApplyCustomGrooves are documented examples. Use native machining and verified reconstruction, not mesh substitutes. New variants still require native proof.
- Other solids and assembly geometry: objects3d native extrusion/assembly/block construction and documented mesh import/export. TTriMesh triangle access is used conservatively in the current composition diagnostic; vertex fingerprint and analytic envelope cannot justify waiving observed geometry changes. ExportModelMeshFormat is a candidate for local preview, not production machining evidence.
- Materials/metadata: materialData.SetupObjectMaterial, GetActiveMaterial/GetActiveButtMaterial and corresponding setup methods, objectData user properties/notes/additional materials, production flags and ObjectArranger. Active selection can be application state; history rollback does not prove it restored. DB mutation is not authorized by default.
- Manufacturing: native XML distinguishes finished/uncoated dimensions, quantities and machining/finish. Native document and PDF/DXF/CNC/cutting/estimate facilities depend on installed licenses/settings. Direct scripted specification/drawing export is not established; investigate standard commands or documented events. No substitute guessed exporter or machine-ready data.
- Throughput: existing local serial worker is the starting point. Dedicated licensed VM/instance may become a candidate for native test isolation only with explicit environment evidence and authorization. Ordinary CI has no BAZIS; no native engine access from this chat is established.

## Priority and permanent boundaries

Follow [NEXT_SESSION](../NEXT_SESSION.md) and [required roadmap A–E](native-first-roadmap.md). Prioritize Stage 9 engineering review. Keep composition/profile integrity, runtime tests, native component contracts, height and fitting adaptation, internal joints and production outputs in scope. Do not create another prerequisite project or repeat accepted primitive experiments. Prefer verified native functionality over speculative reconstruction.

The ordinary bridge stays read-only. Dedicated writes require local authorization, immutable private inputs, bounded serial work, exclusive publication, native reload and verified evidence. No arbitrary path/code, writes to original files, uncertain retries, licensing bypass or implied procurement/engineering approval. Native synchronous functions are not preemptible by JavaScript timeouts; no guarantee of universal rollback or GUI-focus tracking. Documented capability is not tested availability.

## Vendor references (retrieved 2026-12-14)

- API catalog: https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html — elasticTransformation, ElasticPlane, modelIOOperations, execution, fastenerOperations, MountParams, panelOperations, TFurnPanel, T2DElemList, geometry2d, objectData, materialData, TObject3D, ObjectArranger, objects3d.
- Official examples: https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_examples.html — save/load, mesh import/export, custom groove.
- 2026 release notes (file operations in event scripts): https://bazissoft.ru/updates/sys/2026/bazis2026
- Automatic script events and production output availability: https://bazis-center.ru/support/limfunc and https://bazissoft.ru/updates/sys/11/2019-10-08
- Native elastic block and scheme behavior: https://bazissoft.ru/updates/sys/9/2015-06-24 and https://bazissoft.ru/updates/sys/9/2014-12-25
- Native drawings and manufacturing integration: https://bazis-center.ru/system/mebelschik/
- XML specification structure, printed pages 5–6: https://cdn.bazissoft.ru/documentation/ru/XML_structure.pdf
- Local acceptance records are in [native results](archive/native-results.md) and [transfer history](archive/cabinet-native-transfer.md).
