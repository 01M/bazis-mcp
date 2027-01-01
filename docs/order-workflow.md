# From survey to an editable furniture order

This delivery sequence applies the [Native First roadmap](native-first-roadmap.md) to a representative order. Keep all source files, site dimensions, order identifiers and outputs outside Git. Progress independently on verified subassemblies while recording unresolved dependencies.

1. **Audit native capabilities.** Maintain the [16 research findings](research-audit.md). Separate UI, documented API, observed native results and engineering approval. Prefer a demonstrated native operation. Group genuinely new probes.
2. **Build the shared engineering workflow.** Interpret drawings, surveys and photographs with provenance. Establish common datums, room constraints, residuals and reviewed decisions. Compose mechanisms and panels. Reject conflicting dimensions before transferring affected geometry. See [measured design](measured-design.md).
3. **Complete one real item.** Resolve carcasses, fronts, supports, hardware and drilling. Use the existing authorized worker on private copies. The milestone is an editable B3D with independent reload, geometry, fitting and production evidence plus a clear list for expert review. Keep production blocked pending approval.
4. **Transfer to other items.** Demonstrate reuse across contrasting designs. Record operator time, commands, launches and rework. Measure gains against actual orders and document remaining manual work.

## One input for the whole order

Use the [local revision format](order-revision.md#issue-once) from the start. Keep one private `ORDER.json` with the source measurements and open questions. Put the interpreted design in `intent.measured` and all compiler options in `intent.options`. Include an explicit sheet selection or complete panel map, and either a specified edge material and thickness or an intentional `frontEdgeBand: null`. Supply a [site survey](measured-design.md#site-survey) in `measurements.siteSurvey` when available. It is separate from the planned dimensions. The short example in the revision guide alone lacks resolved construction and stock.

Use absolute private paths outside Git. Keep the profile, workshop material catalogue and fitting manifest as separate files. The manifest contains only the required catalogue IDs and local filenames. Omit the two fitting flags below for an order without fittings. Use a fresh directory for each output. Run `npm run build` once on the selected checkout.

### Before BAZIS

```powershell
$inputs = @($order, $profile, $catalog)
node scripts/Run-Order.mjs plan @inputs $preview --fittings $fittings
```

Open `review.html` for the layout and `preview.html` for the A3 sheets. Start with `result.json`. Inspect the complete `checks.json`, `plan.json` and `recipe.json` for site issues, unverified assumptions, missing stock, fitting pins, access and individual `carcass.unresolved` IDs. A complete design can still have blocked contacts. Exit 2 reports failed checks. Exit 1 means processing could not complete. Preserve partial evidence and investigate. A passing preview confers no authority. The preview ID is a placeholder.

### Authorized preparation

Use the existing [one real order](operator-guide.md#one-real-order) procedure for the host, permissions, dispatch, stop and recovery. Once authorized, substitute this one draft preparation command for its `--input` example. Keep the same manifest and revision checks.

```powershell
$draft = node scripts/Prepare-MeasuredDraft.mjs --resident --empty-seed $env:BAZIS_EMPTY_SEED `
  --order $order --shop-profile $profile --material-catalog $catalog --catalog-manifest $fittings | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or !$draft.ok -or !$draft.resident -or !$draft.materialCatalogVerified -or
    $draft.revision -ne $resident.Revision) { throw 'Check the prepared order and catalog' }
```

`--order` requires full scope, the clean checkout matching `codeRevision` and exact material evidence. Design overrides, partial preparation and compliance overrides are rejected. The order cannot choose a path, grant, expiry or project ID. Review the prepared ID and expiry before the single authorized dispatch. Stop on failure or uncertainty and retain the original job. After verified reloads and clean stop, witness the [closed XML export](operator-guide.md#34-closed-production-xml-verification--batch-review) with playback stopped.

### After the closed export

```powershell
node scripts/Run-Order.mjs finish @inputs $output --package $draft.runDirectory --fittings $fittings
```

This single offline command reproduces the intent, checks the package and strict zero-width XML, saves `xml/xml-01.json`, generates verified PDF, SVG, HTML and DXF in `album`, issues `revision/order-revision.json` and checks it against fresh disk observations. A failed XML comparison retains its discrepancy report and stops before the album. Missing, ambiguous or unreadable evidence can stop earlier. Require a completed `result.json` with `ok: true` and no changes. Inspect the drawings, outstanding questions and site status. Keep all four approvals false. Use `--layout compact-rd` on both commands for a supported straight assembly if the short album is desired.

`startedAt`, `durationMs` and `elapsedMs` cover each offline invocation internally. For the whole-order comparison, record the start of source interpretation, actual operator actions, commands, launches, corrections and rework, and the end of human drawing review. Compare with a manual baseline on equivalent scope. Keep every attempt separate, including time spent correcting failed checks.

## Keep the issued package and working copy separate

For an existing or unfamiliar order start with the [panel and joint audit](order-review.md). Preserve the observed defects, ambiguous associations and missing evidence separately. For a verified measured package, [record the release](order-revision.md) before editing any copy. Keep survey evidence, open questions and the exact compiler options with the order.

After a designer saves a changed copy, compare its fresh reference with the reviewed baseline and optional next intent. Resolve each conflict, identity ambiguity and dependent machining decision explicitly. Check the existing passport against the working copy before reusing any documentation. Compile and independently verify the agreed changes in a new release. Never overwrite an earlier passport or infer acceptance from a freshness check.
