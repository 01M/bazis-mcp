# Drawing centre diagnostics

Use `node scripts/drawing-centres.mjs <private-json-path>` offline. Keep the input and output outside Git. Supply one panel per file. A synthetic example follows.

```json
{
  "frame": "finished-panel-xy-mm",
  "reference": [{"id":"a","x":10.25,"y":8}],
  "view": [{"id":"a","x":9.75,"y":8}],
  "table": [{"id":"a","x":9.8,"y":8}]
}
```

Derive reference centres from verified specification evidence. Extract view geometry separately from printed table cells. Use the same finished panel origin, orientation and units throughout. Resolve identities independently using part identity, bore type, face, axis, diameter and applicable depth. Reject ambiguity before projecting to XY. Never pair by array index alone or align origins by fitting disputed holes. The CLI trusts this preparation and does not decode CAD files, check hashes or establish completeness against the model.

Optional `before` and `after` arrays use the same schema and identity set. Only supply actual paired reads from the same panel in the same model session across one drawing command. Check owner, pose, contour, unchanged file and full bore semantics separately. Retain the raw snapshots. Do not round native reads to printed precision.

- `viewChanges` reports view minus reference. `tableChanges` reports table minus view beyond half a one-decimal display step with a floating point guard. All non-display comparisons use exact numerical equality.
- `memory.state` is `unobserved` without both snapshots. A single snapshot is invalid. With both, a mismatched baseline takes precedence. Otherwise results distinguish unchanged endpoints, a change to the view, and other changes. A transient change between reads remains possible.
- Exit 1 indicates invalid input. Exit 2 indicates differences or missing paired evidence. Exit 0 means these projected centres agree under the display rule with unchanged endpoints. All outcomes are diagnostic only. No automatic correction, CAD call or production authorization follows.
