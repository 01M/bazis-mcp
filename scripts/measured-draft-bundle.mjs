// Pure zero-dependency bundler and local directory preparer for universal
// measured-carcass native BAZIS draft scripts (LF/CRLF safe, syntax verified).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {requireNativeCalibration} from './measured-fittings.mjs';
import {requireCarcassContacts} from './carcass-contacts.mjs';
import { canonical as assertCanonical, localLabPath, privateDirectory, readSingleLinkFile } from './local-files.mjs';
import { emptySeedPin } from './empty-seed.mjs';
import {
  MEASURED_IDENTITY_KEY,
  PINNED_SYNTHETIC_FIXTURE,
  requiresThickHinge,
  validateMeasuredDraftRecipe
} from './measured-draft-plan.mjs';

const GRANT_MARKER = 'const measuredDraftGrant = null; // BAZIS_MEASURED_DRAFT_GRANT';
const STANDALONE_ENTRY = '\n(() => {\n  const measuredDraftGrant = null; // BAZIS_MEASURED_DRAFT_GRANT';

function toLf(text) {
  if (typeof text !== 'string') throw new TypeError('Expected string source');
  return text.replace(/\r\n?/g, '\n');
}

function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

function stripEsmSyntax(source) {
  return toLf(source)
    .replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\n?/gm, '')
    .replace(/^export\s+(?=(?:const|let|var|function|class)\b)/gm, '');
}

export function loadMeasuredDraftSources() {
  const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
  return {
    craftSource: read('./craft-defaults.mjs'),
    hardwareLayoutSource: read('./hardware-layout.mjs'),
    machiningSource: read('./machining-web.mjs'),
    deflectionSource: read('./shelf-deflection.mjs'),
    engineeringSource: read('./craft-engineering.mjs'),
    ledSource: read('./led-channels.mjs'),
    railSource: read('./wardrobe-rails.mjs'),
    roomSource: read('./room-envelope.mjs'),
    deliverySource: read('./delivery-erection.mjs'),
    carcassSource: read('./kitchen-carcass.mjs'),
    golaSource: read('./kitchen-gola.mjs'),
    dishwasherSource: read('./dishwasher.mjs'),
    cornerSource: read('./measured-corner.mjs'),
    semanticsSource: read('./measured-panel-semantics.mjs'),
    curveSource: read('../bridge/curved-panel.js'),
    curveSpecSource: read('./curved-panel.mjs'),
    meshSource: read('./mesh-collisions.mjs'),
    placementSource: read('./catalog-fitting-check.mjs'),
    fittingSource: read('./measured-fittings.mjs'),
    bindingSource: read('./measured-hardware-bindings.mjs'),
    runnerSource: read('./measured-runner-binding.mjs'),
    joinerySource: read('./measured-joinery.mjs'),
    contactSource: read('./carcass-contacts.mjs'),
    kinematicsSource: read('./opening-kinematics.mjs'),
    gostSource: read('./gost-rules.mjs'),
    finishSource: read('./panel-finish-geometry.mjs'),
    complianceSource: read('./measured-compliance.mjs'),
    planSource: read('./measured-draft-plan.mjs'),
    runtimeSource: read('../bridge/measured-draft-runtime.js')
  };
}

// One entry, keyed by the complete normalized source fingerprint. Nothing
// grant-specific (paths, catalog, recipe, authorization) enters the cache.
let cachedTemplate;

function buildMeasuredDraftCore({
  craftSource,engineeringSource,hardwareLayoutSource,machiningSource,deflectionSource,
  ledSource,railSource,
  roomSource, deliverySource,
  carcassSource, golaSource, dishwasherSource,
  cornerSource, semanticsSource, curveSource, curveSpecSource, bindingSource, runnerSource,
  meshSource, placementSource, fittingSource, joinerySource, contactSource, kinematicsSource,
  gostSource,
  finishSource,
  complianceSource,
  planSource,
  runtimeSource
}) {
  const normalizedRuntime = toLf(runtimeSource);
  const runtimeParts = normalizedRuntime.split(GRANT_MARKER);
  if (runtimeParts.length !== 2) {
    throw new Error('Missing or ambiguous measured draft grant marker.');
  }

  const implementationSha256 = sha256(JSON.stringify([
    ['craft',toLf(craftSource)],['engineering',toLf(engineeringSource)],
    ['hardwareLayout',toLf(hardwareLayoutSource)],['machining',toLf(machiningSource)],
    ['deflection',toLf(deflectionSource)],
    ['led',toLf(ledSource)], ['rails',toLf(railSource)],
    ['room',toLf(roomSource)], ['delivery',toLf(deliverySource)],
    ['carcass',toLf(carcassSource)], ['gola',toLf(golaSource)], ['dishwasher',toLf(dishwasherSource)],
    ['corner',toLf(cornerSource)],
    ['semantics',toLf(semanticsSource)],
    ['curves',toLf(curveSource)], ['curveSpec',toLf(curveSpecSource)],
    ['mesh',toLf(meshSource)], ['placement',toLf(placementSource)], ['fittings',toLf(fittingSource)],
    ['bindings',toLf(bindingSource)], ['runners',toLf(runnerSource)], ['joinery',toLf(joinerySource)],
    ['contacts',toLf(contactSource)],
    ['kinematics', toLf(kinematicsSource)],
    ['gost', toLf(gostSource)],
    ['finish', toLf(finishSource)],
    ['compliance', toLf(complianceSource)],
    ['plan', toLf(planSource)],
    ['runtime', normalizedRuntime]
  ]));
  if (cachedTemplate?.implementationSha256 === implementationSha256) return cachedTemplate;

  const planBundle = [
    'const measuredDraftPlan = (() => {',
    stripEsmSyntax(cornerSource),
    stripEsmSyntax(semanticsSource),
    '  const {validateBeamPolicy,assessShelves} = (() => {',
    stripEsmSyntax(deflectionSource),'return {validateBeamPolicy,assessShelves}; })();',
    '  const auditPanelMachining = (() => {',
    stripEsmSyntax(machiningSource),'return auditPanelMachining; })();',
    '  const workshopLayout = (() => {',
    stripEsmSyntax(hardwareLayoutSource),'return workshopLayout; })();',
    '  const {craftProfile,craftPanel,craftEvidence,validateCraftInventory,wetZoneIssues,hingeLimits,hingeSpacing,glassShelfIds} = (() => {',
    stripEsmSyntax(craftSource),'return {craftProfile,craftPanel,craftEvidence,validateCraftInventory,wetZoneIssues,hingeLimits,hingeSpacing,glassShelfIds}; })();',
    '  const {evaluateCraftEngineering,observedBoreIssues} = (() => {',
    stripEsmSyntax(engineeringSource),'return {evaluateCraftEngineering,observedBoreIssues}; })();',
    stripEsmSyntax(curveSource), stripEsmSyntax(curveSpecSource),
    '  const prepareMesh = (() => {',stripEsmSyntax(meshSource),'return prepareMesh; })();',
    '  const verifyCatalogFittingPlacement = (() => {',stripEsmSyntax(placementSource),'return verifyCatalogFittingPlacement; })();',
    '  const {validateDonorCard,fittingArticles,hingeDrillingError,shelfBearing,checkBoreSubstrate,requireNativeCalibration,verifyCompositeMembers,validateFittingLayout,resolveFittingMesh,verifyFittingEvidence} = (() => {',
    stripEsmSyntax(fittingSource),'return {validateDonorCard,fittingArticles,hingeDrillingError,shelfBearing,checkBoreSubstrate,requireNativeCalibration,verifyCompositeMembers,validateFittingLayout,resolveFittingMesh,verifyFittingEvidence}; })();',
    '  const {runnerSite,runnerCalibration,validateRunnerBinding} = (() => {',
    stripEsmSyntax(runnerSource),'return {runnerSite,runnerCalibration,validateRunnerBinding}; })();',
    '  const {avoidShelfLevels,MAX_HARDWARE_BINDINGS,PLATE_173L6100_SETBACK_MM,compileHardwareBindings,bindingOwns} = (() => {',
    stripEsmSyntax(bindingSource),'return {avoidShelfLevels,MAX_HARDWARE_BINDINGS,PLATE_173L6100_SETBACK_MM,compileHardwareBindings,bindingOwns}; })();',
    '  const {validateJoinerySpec,compileCarcassJoinery,resolveSeamFrame} = (() => {',
    stripEsmSyntax(joinerySource),'return {validateJoinerySpec,compileCarcassJoinery,resolveSeamFrame}; })();',
    '  const {resolveShelfRoles,carcassContacts,requireCarcassContacts,surfaceMap,headExposure,narrowSeam,edgeLimits} = (() => {',
    stripEsmSyntax(contactSource),'return {resolveShelfRoles,carcassContacts,requireCarcassContacts,surfaceMap,headExposure,narrowSeam,edgeLimits}; })();',
    '  const {analyzeOpeningKinematics,resolveDoorAngleDeg,movingEnvelope,analyzeWardrobeMotion,doorBlocksService} = (() => {',
    stripEsmSyntax(kinematicsSource),'return {analyzeOpeningKinematics,resolveDoorAngleDeg,movingEnvelope,analyzeWardrobeMotion,doorBlocksService}; })();',
    '  const __finish = (() => {',
    stripEsmSyntax(finishSource),
    '    return { visibleVeneer, computePanelCutSizeMm, resolveVeneeredThickness, grooveRole, operationSign, usesOperationSigns, verifyGrooveLayout, rearGrooveSign, verifyRectangularFaces, verifyMitreBevelMesh, verifyGrooveMesh, verifyMirroredBevelSeparation };',
    '  })();',
    '  const __gost = (() => {',
    '    const { resolveVeneeredThickness } = __finish;',
    stripEsmSyntax(gostSource),
    '    return { evaluateProductionCompliance, checkStorageCompartment, validateDoorGapSpec };',
    '  })();',
    '  const __compliance = (() => {',
    '    const { evaluateProductionCompliance, validateDoorGapSpec } = __gost;',
    stripEsmSyntax(complianceSource),
    '    return { evaluateMeasuredCompliance, installedDoorGaps };',
    '  })();',
    '  const { visibleVeneer, computePanelCutSizeMm, resolveVeneeredThickness, grooveRole, operationSign, usesOperationSigns, verifyGrooveLayout, rearGrooveSign, verifyRectangularFaces, verifyMitreBevelMesh, verifyGrooveMesh, verifyMirroredBevelSeparation } = __finish;',
    '  const { evaluateMeasuredCompliance, installedDoorGaps } = __compliance;',
    '  const { checkStorageCompartment, validateDoorGapSpec, evaluateProductionCompliance } = __gost;',
    '  const {verifyKitchenHardware,roofDropMm,verifyKitchenCarcass,kitchenKeepouts,verifyKitchenClearances} = (() => {',
    stripEsmSyntax(carcassSource),'return {verifyKitchenHardware,roofDropMm,verifyKitchenCarcass,kitchenKeepouts,verifyKitchenClearances}; })();',
    '  const {verifyGola,golaObstacles,verifyGolaClearance} = (() => {',
    stripEsmSyntax(golaSource),'return {verifyGola,golaObstacles,verifyGolaClearance}; })();',
    '  const {dishwasherDoor,dishwasherViews,verifyDishwasherVolume} = (() => {',
    stripEsmSyntax(dishwasherSource),'return {dishwasherDoor,dishwasherViews,verifyDishwasherVolume}; })();',
    '  const {workshopFiller,installedPanelBounds,coversReturnOutlet,revealStop,roomMotionInputs,assessRoomEnvelope,verifyRoomEnvelope} = (() => {',
    stripEsmSyntax(roomSource),'return {workshopFiller,installedPanelBounds,coversReturnOutlet,revealStop,roomMotionInputs,assessRoomEnvelope,verifyRoomEnvelope}; })();',
    '  const {evaluateDelivery,verifyDelivery} = (() => {',
    stripEsmSyntax(deliverySource),'return {evaluateDelivery,verifyDelivery}; })();',
    '  const {compileLedChannels,verifyLedChannels,verifyLedClearance,socketForLed} = (() => {',
    stripEsmSyntax(ledSource),'return {compileLedChannels,verifyLedChannels,verifyLedClearance,socketForLed}; })();',
    '  const {compileWardrobeRails,verifyWardrobeRails,wardrobeObstacles,wardrobeMotion} = (() => {',
    stripEsmSyntax(railSource),'return {compileWardrobeRails,verifyWardrobeRails,wardrobeObstacles,wardrobeMotion}; })();',
    stripEsmSyntax(planSource),
    '  return { buildCurvedPanel, inspectCurvedPanel, isLabRoundCommit, isRoundCommitTransition, unnumberedSnapshot, donorNumberingTransition, donorReloadTransition, resolveFittingMesh, requireNativeCalibration, verifyCompositeMembers, verifyFittingEvidence, MEASURED_DRAFT_SCHEMA_VERSION, MEASURED_IDENTITY_KEY, PINNED_SYNTHETIC_FIXTURE, compileMeasuredDraftRecipe, validateMeasuredDraftRecipe, verifyMeasuredDraftReadback };',
    '})();'
  ].join('\n');

  const [before, after] = runtimeParts;
  cachedTemplate = {
    normalizedRuntime, planBundle, implementationSha256,
    prefix: `${planBundle}\n${before}const measuredDraftGrant = `,
    suffix: `; // BAZIS_MEASURED_DRAFT_GRANT${after}\n`
  };
  return cachedTemplate;
}

export function bundleMeasuredDraftLibrary(sources) {
  const { normalizedRuntime, planBundle, implementationSha256 } = buildMeasuredDraftCore(sources);
  const entry = normalizedRuntime.lastIndexOf(STANDALONE_ENTRY);
  if (entry <= 0 || normalizedRuntime.indexOf(STANDALONE_ENTRY) !== entry) {
    throw new Error('Missing or ambiguous measured draft standalone entry.');
  }
  const runtime = normalizedRuntime.slice(0, entry);
  const code = `${planBundle}\n${runtime}\n`;
  new vm.Script(code, { filename: 'MeasuredDraftLibrary.js' });
  return { code, runtime, planBundle, implementationSha256 };
}

export function bundleMeasuredDraftScript({grant,...sources}) {
  const { prefix, suffix, implementationSha256 } = buildMeasuredDraftCore(sources);
  const script = prefix + JSON.stringify(grant) + suffix;
  // Fail closed on any syntax error before writing a single byte to disk.
  new vm.Script(script, { filename: 'Build-MeasuredDraft.js' });

  return {
    script,
    scriptSha256: sha256(script),
    implementationSha256
  };
}

// 'rebuilt' always comes from this checkout's bundler, never the manifest.
export function exactMeasuredDraftScript(actual, rebuilt) {
  return sha256(actual) === rebuilt.scriptSha256 && actual.equals(Buffer.from(rebuilt.script));
}

export function pinMeasuredCatalog(fittings, manifest) {
  const pins = new Map();
  for (const f of fittings) {
    const pin=pins.get(f.catalogId);
    if (pin && (pin.sha256!==f.sha256 || pin.donor!==!!f.donor)) throw Error('Conflicting catalog pin');
    pins.set(f.catalogId,{sha256:f.sha256,donor:!!f.donor});
  }
  if (!Array.isArray(manifest) || manifest.length !== pins.size) throw Error('Catalog manifest inventory mismatch');
  return manifest.map(item=>{
    const {catalogId,filename} = item;
    const pin=pins.get(catalogId);
    if (!pins.has(catalogId) || typeof filename !== 'string' || !path.isAbsolute(filename) ||
        !(pin.donor?/^\.b3d$/i:/^\.(f3d|fr3d)$/i).test(path.extname(filename)) || /^[/\\\\]{2}/.test(filename) ||
        filename.slice(2).includes(':')) throw Error('Invalid local catalog entry');
    assertCanonical(filename);
    const st = fs.statSync(filename);
    if (!st.isFile() || st.nlink!==1 || st.size<=4 || st.size>64*1024*1024) throw Error('Invalid catalog file');
    const data = readSingleLinkFile(filename,st.size,{exactSize:true,nativeSpelling:false});
    if (pin.donor && data.toString('latin1',0,4)!=='BZ85') throw Error('Invalid donor header');
    const digest = sha256(data);
    if (data.length !== st.size || digest !== pin.sha256) throw Error('Catalog SHA-256 mismatch');
    pins.delete(catalogId);
    return {catalogId,filename,bytes:data.length,sha256:digest};
  });
}

// The offline planner and the explicit panel lab can use sample finishes.
// A real order needs a sheet selection and a deliberate edge treatment.
export function requireMeasuredMaterials({materialName,materialByPanel,frontEdgeBand,veneerByPanel,veneer,doorVeneer,drawerVeneer}) {
  if (!materialName?.trim() && !materialByPanel) throw Error('Supply a sheet material or a complete panel material map.');
  if (frontEdgeBand !== null && (!frontEdgeBand?.material?.trim() || !Number.isFinite(frontEdgeBand.thicknessMm)))
    throw Error('Supply edge thickness and material or explicitly select no band.');
  for (const layer of [veneer,doorVeneer,drawerVeneer,...Object.values(veneerByPanel??{})]) {
    if (layer && !layer.material?.trim()) throw Error('Supply the veneer material.');
  }
}

export function prepareMeasuredDraftDirectory({
  outDir,
  plan,
  recipe,
  compliance,
  kinematics = null,
  materialCatalogReport = null,
  fixtureBytes,
  emptySeedBytes,
  catalogManifest = [],
  expectedFixture,
  expiresMinutes = 60,
  complianceOverride = false,
  allowPartial = false,
  resident = false,
  revision = null,
  sources = loadMeasuredDraftSources()
}) {
  validateMeasuredDraftRecipe(recipe);
  requireCarcassContacts(recipe,plan);
  const empty = emptySeedBytes !== undefined;
  let start;
  if (empty) {
    if (fixtureBytes !== undefined || expectedFixture !== undefined) throw Error('Conflicting start documents.');
    if (typeof revision !== 'string' || !/^[a-f0-9]{40}$/.test(revision)) throw Error('Missing empty seed checkout revision.');
    if (outDir !== path.join(localLabPath(), recipe.projectId)) throw Error('Empty seed requires the exact private measured directory.');
    privateDirectory(path.dirname(outDir));
    start = {emptySeed:emptySeedPin(emptySeedBytes)};
  } else {
    if (!Buffer.isBuffer(fixtureBytes) || fixtureBytes.length === 0) throw Error('Expected non-empty synthetic fixture buffer.');
    const pin = expectedFixture === undefined ? PINNED_SYNTHETIC_FIXTURE : expectedFixture;
    const fixture = {bytes:fixtureBytes.length, sha256:sha256(fixtureBytes)};
    if (fixture.bytes !== pin.bytes || fixture.sha256 !== pin.sha256)
      throw Error('Fixture digest mismatch. Never substitute a customer B3D.');
    start = {fixture};
  }
  if (!Number.isInteger(expiresMinutes) || expiresMinutes < 1 || expiresMinutes > 480) {
    throw new Error('expiresMinutes must be an integer between 1 and 480.');
  }
  if (resident === true) {
    if (typeof revision !== 'string' || !/^[a-f0-9]{40}$/.test(revision)) {
      throw new Error('Resident measured draft requires a clean 40-hex Git revision.');
    }
    if (expiresMinutes > 60) {
      throw new Error('Resident measured draft expiresMinutes must be between 1 and 60.');
    }
    if (!/^measured-[a-f0-9]{32}$/.test(recipe.projectId)) {
      throw new Error('Resident measured draft requires projectId matching measured-<32hex>.');
    }
  }
  if (!compliance || typeof compliance !== 'object') {
    throw new Error('Missing compliance report.');
  }
  const verdict = recipe.verdict;
  requireNativeCalibration(recipe.fittings??[]);
  if (requiresThickHinge(recipe.assemblies,recipe.hardwareBindings)) throw Error('thick-door-95 catalogCalibrationRequired');
  if (recipe.doorHardware) throw Error('Calculated door hardware requires a calibrated binding before native preparation.');
  if (recipe.workshopHardware) throw Error('Calculated workshop hardware requires a calibrated binding before native preparation.');
  if (verdict?.issues.length || verdict?.kinematicsOk === false || kinematics?.ok === false) {
    throw Error('Measured design conflicts: ' + JSON.stringify(verdict?.issues ?? kinematics.conflicts));
  }
  if (verdict?.partial && allowPartial !== true) {
    throw Error('Incomplete measured zones. Review the verdict and explicitly select --allow-partial.');
  }
  if (!compliance.ok && complianceOverride !== true) {
    throw new Error(
      `Compliance failed (${compliance.gostIssues?.length ?? 0} GOST issues, ${compliance.shopIssues?.length ?? 0} shop issues). Fix issues or explicitly pass --allow-compliance-warnings.`
    );
  }
  if (materialCatalogReport) {
    if (materialCatalogReport.ok !== true) {
      const sample = (materialCatalogReport.issues ?? []).slice(0, 5)
        .map(i => `${i.code}:${i.targetId}(${i.material})`).join(', ');
      throw new Error(
        `Workshop material catalog check failed (${materialCatalogReport.issues?.length ?? 0} issues: ${sample}).`
      );
    }
  }

  const catalog = pinMeasuredCatalog(recipe.fittings ?? [],catalogManifest);
  const resolvedOut = path.resolve(outDir);
  if (resident === true && path.basename(resolvedOut).toLowerCase() !== recipe.projectId.toLowerCase()) {
    throw new Error('Resident measured draft directory basename must match recipe.projectId.');
  }
  const parent = path.dirname(resolvedOut);
  assertCanonical(parent);
  fs.mkdirSync(resolvedOut);
  assertCanonical(resolvedOut);

  const startModelPath = path.join(resolvedOut, 'Start-MeasuredDraft.b3d');
  const scriptPath = path.join(resolvedOut, 'Build-MeasuredDraft.js');
  const outputPath = path.join(resolvedOut, 'export', `${recipe.projectId}.b3d`);
  const expiresAt = Date.now() + expiresMinutes * 60 * 1000;

  const grant = {
    schemaVersion: 1,
    mode: 'measured-carcass-draft',
    ...(resident === true ? { resident: true } : {}),
    ...(catalog.length ? {catalog} : {}),
    identityKey: MEASURED_IDENTITY_KEY,
    runDirectory: resolvedOut,
    startModelPath,
    outputPath,
    ...start,
    ...(empty ? { revision } : {}),
    expiresAt,
    recipe
  };

  const bundled = bundleMeasuredDraftScript({ ...sources, grant });
  const grantText = resident === true || empty ? JSON.stringify(grant) : null;

  fs.writeFileSync(startModelPath, empty ? emptySeedBytes : fixtureBytes, { flag: 'wx' });
  if (empty && !readSingleLinkFile(startModelPath,start.emptySeed.bytes,{exactSize:true}).equals(emptySeedBytes))
    throw Error('Empty seed copy differs.');
  fs.writeFileSync(scriptPath, bundled.script, { flag: 'wx' });
  if (resident === true) {
    fs.writeFileSync(path.join(resolvedOut, 'measured-grant.json'), grantText, { flag: 'wx' });
  }
  fs.writeFileSync(path.join(resolvedOut, 'plan.json'), JSON.stringify(plan, null, 2), { flag: 'wx' });
  fs.writeFileSync(path.join(resolvedOut, 'compliance-report.json'), JSON.stringify(compliance, null, 2), { flag: 'wx' });
  if (kinematics) {
    fs.writeFileSync(path.join(resolvedOut, 'kinematics-report.json'), JSON.stringify(kinematics, null, 2), { flag: 'wx' });
  }
  if (materialCatalogReport) {
    fs.writeFileSync(path.join(resolvedOut, 'material-catalog-report.json'), JSON.stringify(materialCatalogReport, null, 2), { flag: 'wx' });
  }
  fs.writeFileSync(path.join(resolvedOut, 'recipe.json'), JSON.stringify(recipe, null, 2), { flag: 'wx' });

  const manifest = {
    schemaVersion: 1,
    ...(resident === true ? {resident:true} : {}),
    ...(grantText !== null ? {revision,grantSha256:sha256(grantText)} : {}),
    projectId: recipe.projectId,
    runDirectory: resolvedOut,
    startModelPath,
    scriptPath,
    outputPath,
    ...start,
    scriptSha256: bundled.scriptSha256,
    implementationSha256: bundled.implementationSha256,
    expiresAt,
    ...(verdict ? {ok:verdict.ok && compliance.ok,verdict,partialAccepted:verdict.partial && allowPartial === true} : {}),
    complianceOk: compliance.ok,
    complianceOverride: complianceOverride === true,
    gostIssueCount: compliance.gostIssues?.length ?? 0,
    shopIssueCount: compliance.shopIssues?.length ?? 0,
    ...(kinematics ? {
      kinematicsOk: kinematics.ok,
      kinematicsConflictCount: kinematics.conflicts?.length ?? 0
    } : {}),
    ...(materialCatalogReport ? {
      materialCatalogOk: materialCatalogReport.ok,
      materialCatalogVerified: materialCatalogReport.materialCatalogVerified === true,
      materialMatchLevel: materialCatalogReport.matchLevel,
      materialCatalogSourceMode: materialCatalogReport.sourceMode
    } : {}),
    totals: recipe.totals,
    unresolved: recipe.unresolved,
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false
  };
  fs.writeFileSync(path.join(resolvedOut, 'manifest.json'), JSON.stringify(manifest, null, 2), { flag: 'wx' });

  return manifest;
}
