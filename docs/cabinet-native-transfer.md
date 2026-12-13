# Cabinet native transfer — experimental plan

Base: 25aaedf, feat/offline-cabinet-plan. Windows CI #18 passed on Node 22.14.0 and 26; the offline planner did not access BAZIS. No native cabinet, band or drilling acceptance yet. Do not merge this work into main. The existing single-panel MCP write/save grant and its pending negative tests remain unchanged.

## Stage 1: nominal geometry probe (operator run)

Use the existing planner, not a second cabinet calculator. The fixed acceptance input is 800 × 720 × 560 mm, 16 mm, two shelves with 20 mm inset, 1 mm front band draft and D8×30 draft. The preparer imports the actual compiled planCabinet function, translates only the nominal panel boxes, and includes the fabrication draft in expected-plan.json for subsequent stages. It does NOT implement banding or holes yet.

The cabinet frame has X right, Y up, Z front-to-back. For this test use these numerical axes in the owner frame (not a claim about the default BAZIS viewing direction). Put the new block at +1000 mm X to avoid the existing synthetic fixture. Side local axes (+Z,+Y,-X) and horizontal local axes (+X,-Z,+Y) are right-handed. Their origins are adjusted for negative local axes. Verify native results using Orient, Position, ToGlobal, GSize, GabMin/GabMax and all contour endpoints; derive the front segment from the actual endpoints in the cabinet frame, never a fixed contour index.

After npm ci and npm test:
- Stop any running bridge, close customer documents, and use only a clean fresh laboratory copy. Run node scripts/Prepare-CabinetProbe.mjs <known synthetic fixture path> --authorize. The preparer accepts only the pinned 31158-byte SHA-256 fixture; makes a new cabinet-<GUID> directory in LocalAppData/BazisMcpLab; writes the copy, plan and private runtime script. No customer files or material database changes are intended. Do not open the tracked probe template in the BAZIS editor.
- Open the exact returned ModelPath and run ScriptPath within 15 minutes. The probe checks the canonical document, hash, baseline projection and unused marker, then reserves a one-attempt marker before native calls. It has no HTTP endpoint, arbitrary native code input, or save call. It may change active material selection; that application state is not assumed to roll back.
- Success logs CABINET GEOMETRY with local basis/positions validated, segment endpoints and uniquely identified front edge for each panel; 10 objects, 3 roots, 7 panels including the original synthetic panel. Commit is in memory only. Verify source SHA-256 remains unchanged; start ordinary read-only bridge on the same document without reopening and check counts and panel bounds. No B3D is produced in this stage. On failure, record logs and do not retry an uncertain operation; close without saving and prepare a fresh copy. The native rollback check covers the tested projection, not all hidden state.

## Stage 2: native edge probe (pending)

The official API documents materialData.CreateButtMaterialData and panelOperations.AddButt(panel, elemIndex, materialData), with TFurnButt.ClipPanel, Thickness, Width and Allowance. Test on a single rectangular synthetic panel first, both clipped and non-clipped behavior as separate experiments. Determine whether the native contour represents the finished envelope or the core and how the BAZIS manufacturing size is calculated. Avoid subtracting the band twice. For the cabinet, six front bands, no others; expected core depths 559/539 mm, finished depths 560/540 mm and zero allowance in the draft. Validate actual edge material, thickness, segment attachment, core and finished dimensions; save/reopen is a separate acceptance step. The 16 mm nominal strip width is not yet a real supplier article.

## Stage 3: native drilling probe (pending)

The documented route is objects3d.NewFastener with TFastener.Holes.NewHole(), then fastenerOperations.NewHoleDrilling() and the drill object's body/fastener registration and DrillHoles(); read per-body results using Bodies.FindBodyInfo. The actual hole-position/direction frames, blind depth interpretation, target intersections and persistence must be established in the installed runtime. Alternatively a verified local hardware fragment may be mounted through MountFurniture, but do not assume its drilling matches this synthetic preset.

Start with one seam, two coaxial holes, not an entire cabinet. Transform points and vectors separately; compare entry position, direction, diameter, actual depth and target panel. Then expand to 8 joints / 16 holes, four holes per side, top and bottom; none in shelves. A geometric bore draft is not proof of an actual dowel hardware item or production-ready fastening.

## Stage 4: save and integration (pending)

After separate native checks, create an explicitly authorized compound cabinet transaction on a new synthetic copy, verify all native postconditions, then introduce a separate one-attempt save using the established private output/publication mechanism and independently reopen. Only then consider an MCP endpoint that consumes a validated plan or recomputes from the spec. Do not relax the current bridge grant, expose arbitrary scripts, or allow customer models. No production claims before an engineer verifies the actual material, fit allowances, drilling and hardware.

Official reference: https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html (objects3d.NewPanel; TObject3D.Orient, ToGlobal; T2DElemList.Objects; panelOperations.AddButt; materialData.CreateButtMaterialData; TFastener.Holes; THoleList.NewHole; fastenerOperations.NewHoleDrilling). Documentation is not native execution evidence.
