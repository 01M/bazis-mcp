# Integrated development package: furniture, production and batch execution

## What the candidate adds

- Read-only MCP `bazis_plan_furniture`: combines explicit shared-carcass openings with outer overlay front intent, measured 71B3550/173L6100 candidate bore envelopes, TANDEM geometry in opening coordinates, exact MOVENTO source requests, and optional 6 mm rear overlay. Reject duplicate or unknown openings, internal hinge variants without evidence, drawer-behind-hinged-front requests without motion proof, and invalid geometry. No native build authorization.
- Local `Inspect-FurnitureIntent.mjs`: resolve MOVENTO by exact registered accepted component hash (never select latest implicitly), then screen the existing native runner/drawer frame sizes against the selected opening. A passed dimensional screen is not verified mounting, bore compatibility or travel clearance.
- Extend the existing XML reader with exact joined section worker/job identity, independently checked artifact and actual bore-coordinate projection to panel-local axes. Expand actual assembly quantities for joined exports; compare actual XML holes/geometry/material/counts, retain uncoated dimensions and hierarchy. Native XML must still be exported by BAZIS. No generated fake specification, drawing or approved procurement list.
- `Run-ResidentBatch.mjs`: explicitly select 2–8 prepared worker IDs for one fresh revision-matched host (4–16 jobs). Check all manifests, reconstructed trusted source, route, base and section calibration before first request, recheck each before use, call existing resident controller sequentially, verify receipt and anchor restoration. Stop at uncertainty, never resubmit; consumed workers and a failed batch host are not eligible for reuse. Individual workers retain their independent native and external source checks. This is orchestration code, not a new native acceptance result.

## Remaining integrated implementation

Actual native shared-carcass front mounting (reuse the already accepted calibrated local hinge fragment and root/reparent method), back fastening, drawer/runner placement and new combined machining conflict checks still need implementation and new native verification. The local resolver does not prove that the selected asset can be mounted in this carcass. Actual licensed native drawing export, real material database binding, stock allowance, shop rules, numbering equivalence and engineering approval remain unresolved. Existing schemaVersion 4 joined-carcass native acceptance remains the baseline, not proof of these new routes.

## Acceptance and operator burden

Do not start a manual run for this code package alone. Require exact dual Windows CI including mutation integrity, preserve main until then. Continue integrating native adapters before a consolidated acceptance of genuinely new cases. One host launch for the grouped supported cases, one consolidated result, stop on the first failure. Never repeat the accepted dowel calibration, joined carcasses or old hinge calibration just to establish the same baseline. No performance gain has been measured yet.

## Validation regression

CI #170 (8966f2e) failed TypeScript compilation on both Windows runtimes before tests or mutations. The conditional `planCabinet` return shape needs an actual `sectionLayout` property guard before the combined planner reads it. Corrected with explicit union narrowing, no assertion or weakened compiler options. Generated legacy-carcass regression checks the typed rejection. Full exact-candidate CI still required before integration.
