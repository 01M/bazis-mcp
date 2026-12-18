# Research audit for measured furniture

Reviewed 2026-12-18. Each row distinguishes an observed result, an offline calculation, a vendor feature or an open hypothesis. Vendor UI documentation alone does not establish a callable Script API 9 operation. See the [native evidence matrix](status.md) and [capability audit](capability-audit.md) for accepted configurations.

| # | Claim | Evidence and next decision |
| --- | --- | --- |
| 1 | Document extraction | Private analysis recovered numeric text from drawings. Bind each chosen dimension to its document revision, sheet, role and units before importing it. |
| 2 | Handwritten surveys | Open. Retain the source region and alternative readings. Require review when a reading affects fit. |
| 3 | Room reconstruction | [Measured design](measured-design.md) represents a straight elevation. Establish floor, wall planes, obstacles and survey uncertainty before claiming site fit. |
| 4 | Work before final survey | Offline levels can remain unresolved. Advance only nodes whose dependencies are reviewed and invalidate them when their inputs change. |
| 5 | Runs over 3 m | The 3000 mm bound belongs to [individual cabinet planning](../src/cabinet-plan.ts). Wider measured runs are possible. Check joint placement, transport and sheet limits before splitting parts. |
| 6 | Section count | The shared cabinet schema accepts two to four explicit sections. [Measured runs](../scripts/measured-design.mjs) allow up to 64 siblings. Keep bounds and compose modules with explicit interfaces. |
| 7 | Curved parts | The [script catalog](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html) documents T2DElemList.AddArc and AddArc3. Verify radius, winding, finish placement and machining after native reload before releasing a curved part. |
| 8 | Automatic fastening | The [manual, chapter 29](https://cdn.bazissoft.ru/documentation/ru/Bazis.pdf#page=456) excludes panels inside composite objects from UI auto-placement. Evaluate placement before grouping. Verify each fixing and bore independently of documented fastenerOperations. |
| 9 | Parametric drawers | The [drawer wizard manual](https://cdn.bazissoft.ru/documentation/ru/MasterBox.pdf#page=30) describes runner sizes and catalog matching. Verify installed wizard access, persistence and exact runner compatibility before replacing any accepted component. API 9 invocation remains open. |
| 10 | Height changes | Existing X and X/Z elasticity evidence does not establish Y resizing. Isolate constraints on one copied component and verify attachment datums after a controlled height change. |
| 11 | Collision analysis | The [manual](https://cdn.bazissoft.ru/documentation/ru/Bazis.pdf#page=72) shows a native intersection list. Confirm what the installed version includes using known overlap and contact cases inside and outside purchased assemblies. |
| 12 | Moving fronts | The [script catalog](https://cdn.bazissoft.ru/documentation/ru/BAZIS-Script_functions.html) describes TFurnAnimation. The [overlay screen](drawer-overlay.md) checks translating boxes. Still verify the physical path, end stops, hinged sweep and hardware clearances. |
| 13 | Resident execution | Multiple jobs per authorized host were observed. Reuse bounded sessions and stop on unknown outcomes. Startup remains interactive. |
| 14 | XML export | [Vendor notes](https://bazissoft.ru/updates/sys/2022/2022-05-16) list a menu script. [On-demand UI evidence](native-specification.md) supports a scoped export. Check installed script availability and output equivalence before switching routes. |
| 15 | Shop drawings | The [manual](https://cdn.bazissoft.ru/documentation/ru/Bazis.pdf#page=29) describes assembly and detail drawings. [Centre checks](drawing-centres.md) cover one diagnostic. Validate scale, orientation, dimensions and machining on actual exported sheets. |
| 16 | Offline validation | [Drawer joints](drawer-joints.md) and measured geometry can reject inconsistent inputs offline. Retain native readback, independent reload, shop checks and engineering approval. |

For a first build, prioritize dimension provenance, unresolved interfaces and module boundaries (1–6). Reuse accepted native operations where applicable. Group only new native uncertainties that affect the selected design in a revision-bound session. Keep all source documents and generated evidence private.
