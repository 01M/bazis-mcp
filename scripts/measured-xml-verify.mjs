// Pure zero-dependency verifier cross-checking a compiled measured-draft recipe
// (and optional live BAZIS receipt) against parsed native BAZIS specification XML.
// Runs inside the source-only mutation sandbox (no external packages).

import {validateMeasuredDraftRecipe,verifyMeasuredDraftReadback} from './measured-draft-plan.mjs';
import {usesOperationSigns} from './panel-finish-geometry.mjs';
import { parseNum as num } from './specification-xml.mjs';
import { checkedReceiptPositions } from './measured-receipt-positions.mjs';
import { verifyReceiptRecord } from './measured-package-evidence.mjs';
import { requireCarcassContacts } from './carcass-contacts.mjs';

// XML can carry fractions of a micrometre. For those rows align the
// decimals of the parsed numbers without rounding either operand to µm.
function decimalParts(n) {
  const [mantissa, exponent = '0'] = String(n).split('e');
  const [whole, fraction = ''] = mantissa.split('.');
  return {digits:BigInt(whole + fraction), places:fraction.length - Number(exponent)};
}

function gridUm(n) {
  const u = Math.round(n * 1000);
  return Number.isSafeInteger(u) && u / 1000 === n ? u : NaN;
}

// Subtract plan datums on the grid before projecting onto signed local axes.
// Imported finer coordinates must retain their original resolution.
function relativeMm(value, block, origin) {
  if (![value, block, origin].every(Number.isFinite)) return NaN;
  const um = gridUm(value) - gridUm(block) - gridUm(origin);
  return Number.isSafeInteger(um) ? um / 1000 : value - block - origin;
}

// Signed comparison against a closed tolerance interval. Keep the common
// stock grid on the integer fast path, including both index boundaries.
function compareMm(a, b, limitUm = 1) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  const x = gridUm(a), y = gridUm(b);
  if (Number.isFinite(x) && Number.isFinite(y)) {
    return Math.abs(x - y) <= limitUm ? 0 : Math.sign(x - y);
  }
  const left = decimalParts(a), right = decimalParts(b);
  const places = Math.max(3, left.places, right.places);
  const scale = n => 10n ** BigInt(places - n);
  const delta = left.digits * scale(left.places) - right.digits * scale(right.places);
  const limit = BigInt(limitUm) * scale(3);
  return delta < -limit ? -1 : delta > limit ? 1 : 0;
}
const near = (a, b, limitUm) => compareMm(a, b, limitUm) === 0;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function baseMaterial(name) {
  const text = String(name ?? '');
  const end = text.search(/[\r\n]/);
  return (end < 0 ? text : text.slice(0, end)).trim();
}

// A stock article can be carried on the second line or in a separate XML code.
// Never let a matching display name override a missing or conflicting pin.
function articleMatches(spec, material, code) {
  if (!/[\r\n]/.test(spec) && !/[\r\n]/.test(material)) return true;
  const [, pin, extraPin] = String(spec ?? '').split(/\r\n?|\n/);
  const [, embedded, extraCode] = String(material ?? '').split(/\r\n?|\n/);
  if (extraPin !== undefined || extraCode !== undefined) return false;
  const article = embedded?.trim();
  if (article && code && article !== code) return false;
  return !pin?.trim() || pin.trim() === (code || article);
}

function expectedCutSizeMm(panel, quarterTurn) {
  let cutLen = panel.faceSizeMm[0];
  let cutWid = panel.faceSizeMm[1];
  // XML dimensions follow the stock axes, even when the grain is rotated.
  for (const band of panel.bands ?? []) {
    if (!band.clipPanel) continue;
    if (band.edge === 'left' || band.edge === 'right') cutLen -= band.thicknessMm;
    else if (band.edge === 'bottom' || band.edge === 'top') cutWid -= band.thicknessMm;
    else if (band.edge === 'front') {
      if (panel.localX?.[quarterTurn ? 0 : 2] !== 0) cutLen -= band.thicknessMm;
      else cutWid -= band.thicknessMm;
    }
  }
  return [Math.round(cutLen * 1000) / 1000, Math.round(cutWid * 1000) / 1000];
}

// Specification rows describe stock. Cross-check a lift's local blank
// against its finished world envelope before matching rows. Hinge motion
// requires separate evidence.
function liftStockMatches(p, {id,quarterTurn}, recipe) {
  const span = i => relativeMm(p.worldMaxMm?.[i], p.worldMinMm?.[i], 0);
  const width = span(quarterTurn ? 2 : 0), height = span(1), thickness = span(quarterTurn ? 0 : 2);
  if (p.role !== 'door' || !near(width,p.faceSizeMm[0]) || !near(height,p.faceSizeMm[1]) ||
      !near(thickness,p.finishedThicknessMm)) return false;
  const paint=recipe.paintedEdges?.filter(e=>e.identity===p.identity)??[];
  if (recipe.craft?.policies?.[id]?.door==='enamel')
    return p.bands?.length===0 && paint.length===1 && JSON.stringify(paint[0].edges)==='["L","R","B","T"]';
  if (paint.length || p.bands?.length !== 4) return false;
  return ['left','right','bottom','top'].every(edge => p.bands.some(b =>
    b.edge === edge && near(b.widthMm,thickness) &&
    near(b.lengthMm,edge === 'left' || edge === 'right' ? height : width)));
}

function indexBores(fittings) {
  const byPanel = new Map();
  for (const fitting of fittings ?? []) {
    for (const bore of fitting.bores ?? []) {
      if (!byPanel.has(bore.panelId)) byPanel.set(bore.panelId, []);
      byPanel.get(bore.panelId).push(bore);
    }
  }
  return byPanel;
}

function projectPanelBores(panel, blockOriginMm, bores) {
  return bores.map(b => {
    const rel = b.at.map((v, i) => relativeMm(v, blockOriginMm[i], panel.panelOriginMm[i]));
    return {
      x: dot(rel, panel.localX),
      y: dot(rel, panel.localY),
      z: dot(rel, panel.localZ),
      d: b.d,
      t: b.t,
      type: (b.calculatedDrillMode ?? b.drillMode) === 1 ? 'Сквозное' : 'Глухое',
      dx: dot(b.axis, panel.localX),
      dy: dot(b.axis, panel.localY),
      dz: dot(b.axis, panel.localZ)
    };
  });
}

function holeMatches(expected, actual) {
  const samePos = near(expected.x, actual.x) && near(expected.y, actual.y) && near(expected.z, actual.z);
  const sameDir = near(expected.dx, actual.dx) && near(expected.dy, actual.dy) && near(expected.dz, actual.dz);
  const sameType = String(actual.type ?? '').trim() === expected.type;
  const actualDepthMissing = actual.t === null || actual.t === undefined;
  const sameDepth = expected.type === 'Сквозное' && actualDepthMissing
    ? true
    : near(expected.t, actual.t);
  const sameSize = near(expected.d, actual.d) && sameDepth;
  return samePos && sameDir && sameSize && sameType;
}

function matchBores(expectedBores, actualBores) {
  if (expectedBores.length !== actualBores.length) {
    return { ok: false, reason: `bore count ${actualBores.length} !== ${expectedBores.length}` };
  }
  if (expectedBores.length === 0) return { ok:true };
  const used = new Array(actualBores.length).fill(false);
  for (const exp of expectedBores) {
    const idx = actualBores.findIndex((act, i) => !used[i] && holeMatches(exp, act));
    if (idx < 0) {
      return { ok: false, reason: `missing expected bore at [${exp.x},${exp.y},${exp.z}] d=${exp.d} t=${exp.t} ${exp.type}` };
    }
    used[idx] = true;
  }
  return { ok: true };
}

const edgeSlots = new Map([
  ['left', 'СписокКромок1'], ['right', 'СписокКромок2'],
  ['top', 'СписокКромок3'], ['bottom', 'СписокКромок4']
]);

// frontPlaneZ is a world datum, on X after a quarter turn. Project it onto
// the signed stock axis and require an endpoint, never just the nearer side.
function expectedBandSlot(edge, panel, assembly) {
  if (edge !== 'front') return edgeSlots.get(edge) ?? null;
  const axis = panel.frontAxis ?? (assembly.quarterTurn ? 0 : 2);
  const x = panel.localX?.[axis], y = panel.localY?.[axis];
  const block = assembly.blockOriginMm[axis], origin = panel.panelOriginMm[axis];
  if ((axis !== 0 && axis !== 2) || (assembly.quarterTurn && axis !== 0) ||
      panel.localZ[axis] !== 0 || !((Math.abs(x) === 1 && y === 0) || (x === 0 && Math.abs(y) === 1)) ||
      ![x, y, block, origin, panel.frontPlaneZ].every(Number.isFinite)) return null;
  const offset = relativeMm(panel.frontPlaneZ, block, origin) * (x || y);
  const span = panel.faceSizeMm[x ? 0 : 1];
  const low = near(offset, 0), high = near(offset, span);
  if (low === high || !Number.isFinite(span) || span <= 0) return null;
  return edgeSlots.get(x ? (low ? 'left' : 'right') : (low ? 'bottom' : 'top'));
}

function sameBand(exp, act) {
  return near(exp.thicknessMm, num(act.thicknessMm)) &&
    near(exp.lengthMm, num(act.lengthMm)) &&
    near(exp.widthMm, num(act.widthMm)) &&
    Boolean(exp.clipPanel) === act.clipPanel &&
    baseMaterial(exp.material) === baseMaterial(act.material) &&
    articleMatches(exp.material, act.material, act.code);
}

function matchBands(expectedBands, actualBands) {
  if (expectedBands.length !== actualBands.length) {
    return { ok: false, reason: `band count ${actualBands.length} !== ${expectedBands.length}` };
  }
  if (expectedBands.length === 0) return { ok:true };
  const used = new Array(actualBands.length).fill(false);
  let missing;
  for (const exp of expectedBands) {
    const idx = actualBands.findIndex((act, i) => !used[i] &&
      exp.slot !== null && exp.slot === act.slot && sameBand(exp, act));
    if (idx < 0) missing ??= exp;
    else used[idx] = true;
  }
  if (!missing) return { ok:true };
  // Reserve the other correct sides before identifying the displaced strip.
  const moved = actualBands.find((act, i) => !used[i] && sameBand(missing, act));
  if (moved) return { ok:false,
    wrongSlot:{ edge:missing.edge, expectedSlot:missing.slot, actualSlot:moved.slot ?? null },
    reason:`band ${missing.edge} slot ${moved.slot ?? 'missing'} !== ${missing.slot ?? 'unresolved'}` };
  return { ok:false, reason:`missing expected band ${missing.edge} len=${missing.lengthMm} t=${missing.thicknessMm}` };
}

function matchVeneers(expectedPlastics, actualPlastics, exact) {
  if (expectedPlastics.length !== actualPlastics.length) {
    return { ok: false, reason: `veneer count ${actualPlastics.length} !== ${expectedPlastics.length}` };
  }
  if (expectedPlastics.length === 0) return { ok:true };
  // Numbered XML groups map to native sides 0/1. Order is local to each face.
  const next = [0, 0];
  const textures = new Map([['Не задана', 0], ['Горизонтальная', 1], ['Вертикальная', 2]]);
  for (const exp of expectedPlastics) {
    const index = next[exp.side]++;
    const act = actualPlastics.find(layer => layer.side === exp.side && layer.layerIndex === index);
    const article = exp.material.split(/[\r\n]+/)[1]?.trim();
    if (!act || act.quantity !== 1 || !near(exp.thicknessMm, num(act.thicknessMm),exact?0:1) ||
        baseMaterial(exp.material) !== baseMaterial(act.material) ||
        (article && article !== act.code) ||
        (exp.textureOrientation !== undefined && (act.texture || exp.textureOrientation !== 0) &&
          textures.get(act.texture) !== exp.textureOrientation)) {
      return { ok: false, reason: `veneer mismatch side=${exp.side} layer=${index} t=${exp.thicknessMm}` };
    }
  }
  return { ok: true };
}

function matchGrooves(expectedGrooves, expectedMitreCuts, actualGrooves, meshVerified) {
  if (expectedGrooves.length === 0 && expectedMitreCuts.length === 0 && actualGrooves.length === 0) return { ok:true };
  const strict=usesOperationSigns(expectedGrooves);
  const expanded = [];
  for (const row of actualGrooves ?? []) {
    const qty = row.quantity === undefined ? 1 : num(row.quantity);
    if (!Number.isSafeInteger(qty) || qty <= 0 || qty > 64 || (strict && qty!==1)) {
      return { ok: false, reason: `invalid XML groove quantity ${row.quantity}` };
    }
    for (let k = 0; k < qty; k++) expanded.push(row);
  }
  const remaining = expanded.slice();
  // The freeForm declaration identifies a mitre. Only the independent native
  // mesh check establishes its geometry. XML overrun encoding is uncalibrated.
  for (const mc of expectedMitreCuts ?? []) {
    const idx = remaining.findIndex(g =>
      String(g.type).trim() === '0' && g.sign === mc.sign && g.name === mc.name &&
      num(g.lengthMm) > 0 && num(g.widthMm) === 0 && num(g.depthMm) === 0
    );
    if (idx < 0) return {ok:false, reason:`missing expected freeForm mitre ${mc.sign} ${mc.name}`};
    remaining.splice(idx, 1);
  }
  if (expectedGrooves.length !== remaining.length) {
    return { ok: false, reason: `groove count ${remaining.length} !== ${expectedGrooves.length}` };
  }
  const used = new Array(remaining.length).fill(false);
  for (const exp of expectedGrooves) {
    const expLen = Math.round((exp.endMm - exp.startMm) * 1000) / 1000;
    const idx = remaining.findIndex((act, i) => {
      if (used[i]) return false;
      if (strict) {
        // Reconstruct the role and coordinates independently of the
        // compiler. A FreeForm zero pair contains no geometry evidence.
        const {role,opId,axis,highFace,centerMm,startMm,endMm,widthMm,depthMm}=exp;
        const prefix=role==='gola'?(opId==='gola-L'?'GOLA-L-':'GOLA-C-'):'';
        const mark=prefix+[role,axis,highFace?'H':'L',centerMm,startMm,endMm,widthMm,depthMm,opId].join(':');
        const w=num(act.widthMm), d=num(act.depthMm);
        return act.name===exp.name && act.sign===mark && exp.sign===mark &&
          String(act.type).trim() === '0' && near(num(act.lengthMm),expLen) &&
          (w===0 || d===0 ? w===0 && d===0 && meshVerified : near(w,widthMm) && near(d,depthMm));
      }
      if (exp.through===true) {
        const width=act.widthMm, depth=act.depthMm;
        return String(act.type).trim()==='0' && act.sign===exp.sign && act.name===exp.name &&
          near(act.lengthMm, expLen) &&
          ((width===0 && depth===0) || (near(width,exp.widthMm) && near(depth,exp.depthMm)));
      }
      if (act.sign !== exp.sign || act.name !== exp.name) return false;
      const isFreeFormZero =
        String(act.type ?? '').trim() === '0' &&
        num(act.widthMm) === 0 &&
        num(act.depthMm) === 0;
      const lenOk = near(num(act.lengthMm), expLen, 50);
      const wOk = isFreeFormZero || near(num(act.widthMm), exp.widthMm, 50);
      const dOk = isFreeFormZero || near(num(act.depthMm), exp.depthMm, 50);
      return lenOk && wOk && dOk;
    });
    if (idx < 0) {
      return { ok: false, reason: `missing expected groove ${exp.sign || exp.name} ${expLen}x${exp.widthMm}x${exp.depthMm}` };
    }
    used[idx] = true;
  }
  return { ok: true };
}

function comparePanel(expected, xmlPanel, expectedArtPos, ignoreNames = false, issues) {
  const mismatches = [];
  if (!ignoreNames && expected.name !== xmlPanel.name) {
    mismatches.push(`name ${xmlPanel.name} !== ${expected.name}`);
  }
  if (expected.materialBase !== baseMaterial(xmlPanel.material)) {
    mismatches.push(`material ${baseMaterial(xmlPanel.material)} !== ${expected.materialBase}`);
  }
  if (!articleMatches(expected.material, xmlPanel.material, xmlPanel.materialCode)) {
    mismatches.push('missing or conflicting panel material article');
  }
  if (!near(expected.finishedLengthMm, num(xmlPanel.finishedLengthMm)) ||
      !near(expected.finishedWidthMm, num(xmlPanel.finishedWidthMm))) {
    mismatches.push(`finished size [${xmlPanel.finishedLengthMm},${xmlPanel.finishedWidthMm}] !== [${expected.finishedLengthMm},${expected.finishedWidthMm}]`);
  }
  if (!near(expected.cutLengthMm, num(xmlPanel.cutLengthMm)) ||
      !near(expected.cutWidthMm, num(xmlPanel.cutWidthMm))) {
    mismatches.push(`cut size [${xmlPanel.cutLengthMm},${xmlPanel.cutWidthMm}] !== [${expected.cutLengthMm},${expected.cutWidthMm}]`);
  }
  const total = num(xmlPanel.thicknessMm), material = num(xmlPanel.materialThicknessMm);
  if (expected.exactPack && (total!==expected.finishedThicknessMm || material!==expected.coreThicknessMm ||
      xmlPanel.rawThicknessMm!==undefined && num(xmlPanel.rawThicknessMm)!==expected.coreThicknessMm))
    mismatches.push('exact veneer pack thickness');
  if (!(total > 0 && near(expected.finishedThicknessMm, total))) {
    mismatches.push(`thickness ${xmlPanel.thicknessMm} !== ${expected.finishedThicknessMm}`);
  }
  // A panel can omit its own core gauge. If supplied it must agree
  // independently, even when the material and finished total are correct.
  if (xmlPanel.rawThicknessMm !== undefined) {
    const raw = num(xmlPanel.rawThicknessMm);
    if (!(raw > 0 && near(expected.coreThicknessMm, raw))) {
      mismatches.push(`panel thickness ${xmlPanel.rawThicknessMm} !== ${expected.coreThicknessMm}`);
    }
  }
  if (!(material > 0 && near(expected.coreThicknessMm, material))) {
    mismatches.push(`material thickness ${xmlPanel.materialThicknessMm} !== ${expected.coreThicknessMm}`);
  }
  // Curved plans are refused before matching. Machining and veneers do not
  // change the rectangular outline of the underlying blank.
  if (xmlPanel.rectangular !== 'Y') mismatches.push('expected rectangular panel');
  if (expectedArtPos !== undefined && String(xmlPanel.position ?? '').trim() !== String(expectedArtPos).trim()) {
    mismatches.push(`position ${xmlPanel.position} !== ${expectedArtPos}`);
  }
  const bandCheck = matchBands(expected.bands, xmlPanel.bands ?? []);
  if (!bandCheck.ok) mismatches.push(bandCheck.reason);
  if (bandCheck.wrongSlot) issues?.push({ code:'BAND_SLOT_MISMATCH', identity:expected.identity,
    path:xmlPanel.path, ...bandCheck.wrongSlot });
  const veneerCheck = matchVeneers(expected.plastics, xmlPanel.plastics ?? [],expected.exactPack);
  if (!veneerCheck.ok) mismatches.push(veneerCheck.reason);
  const boreCheck = matchBores(expected.bores, xmlPanel.holes ?? []);
  if (!boreCheck.ok) mismatches.push(boreCheck.reason);
  const grooveCheck = matchGrooves(expected.grooves ?? [], expected.mitreCuts ?? [], xmlPanel.grooves ?? [],expected.meshVerified);
  if (!grooveCheck.ok) mismatches.push(grooveCheck.reason);
  return mismatches;
}

// Only exact necessary conditions belong in the key. The length search
// and the full comparison must admit precisely the same closed interval.
function panelKey(panel, materialBase, boreCount, ignoreNames) {
  return JSON.stringify([ignoreNames ? null : panel.name, materialBase,
    panel.bands?.length ?? 0, panel.plastics?.length ?? 0, boreCount]);
}

function matchingPanels(exp, artPos, ignoreNames, buckets) {
  const key = panelKey(exp, exp.materialBase, exp.bores.length, ignoreNames);
  const bucket = buckets.get(key);
  const length = exp.finishedLengthMm;
  if (!bucket || !Number.isFinite(length)) return [];
  let lo = 0, hi = bucket.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (compareMm(length, bucket[mid].length) > 0) lo = mid + 1;
    else hi = mid;
  }
  const matches = [];
  for (let k = lo; k < bucket.length; k++) {
    const group = bucket[k];
    if (compareMm(length, group.length) < 0) break;
    if (!near(exp.finishedWidthMm, group.width) || !near(exp.finishedThicknessMm, group.thickness)) continue;
    if (comparePanel(exp, group.row, artPos, ignoreNames).length !== 0) continue;
    // The row identifies exactly one representative. Every other physical
    // member has passed the same geometry, machining and ArtPos checks above.
    const representative = !group.bindIdentity || (group.row.identity === exp.identity &&
      group.row.name === exp.name &&
      (!group.row.designation || group.row.designation === exp.designation));
    const begin = group.start + (representative ? 0 : 1);
    if (begin < group.end) matches.push(begin);
  }
  // Preserve XML order for augmenting paths and unmatched-row diagnostics.
  return matches.sort((a, b) => a - b);
}

// Only the bound nickel collar has this XML representation. Neither the
// numeric code nor the database-local material ID identifies an article alone.
const nickel = 'Полкодержатель D5 никель';

function boundGroups(recipe, bindings, donors, receipt, xml, readbackVerified, issues) {
  const bySite = new Map(), unpinned = new Map(), donorSites = new Map();
  const articles = new Map(), codes = new Set(), names = new Set();
  try {
    if (!receipt) throw Error('Missing hardware receipt');
    verifyReceiptRecord(receipt, recipe);
    // Verify every carrier, definition and calculated bore before using a
    // single XML representative for multiple native installations.
    if (!readbackVerified) throw Error('Missing or contradictory hardware readback');
    if (donors.length) requireCarcassContacts(recipe);
    const actual = new Map(receipt.inspection.fittings.map(item => [item.id, item]));
    for (const binding of bindings) {
      const owner = recipe.assemblies.find(a => a.panels.some(p => p.identity === binding.panelId));
      const sites = recipe.fittings.filter(f => f.kind === 'shelfSupport' && f.panelIds[1] === binding.panelId);
      const group = { owner:owner.id, sites:sites.map(f => f.id), used:false };
      if (sites.length !== 4) throw Error('Incomplete support group');
      for (const site of sites) {
        const observed = actual.get(site.id);
        if (observed?.name !== nickel + '\r16' || observed.resolvedDatumMode !== 'faceFace' ||
            !site.position.every((v,i) => near(v, observed.pose[0][i])))
          throw Error('Unexpected native support or seat');
        bySite.set(site.id, group);
      }
    }
    for (const f of donors) {
      const {donor} = f, observed = actual.get(f.id);
      const owner = observed.ownerAssemblyId;
      // The recipe compiler enforces a single card and pin per kind. Keep
      // identically numbered articles on different modules separate.
      const key = JSON.stringify([owner, f.kind]);
      if (!articles.has(key))
        articles.set(key, {owner, donor, positions:new Map(), consumed:new Set()});
      const group = articles.get(key);
      group.positions.set(f.id, observed.articlePosition.trim());
      donorSites.set(f.id, group);
      codes.add(donor.objectCode).add(donor.materialCode);
      names.add(donor.name);
    }
    if (xml.panels.some(p => bySite.has(p.identity) || donorSites.has(p.identity)))
      throw Error('Hardware identity on a panel');
    // If a mixed order also contains anonymous rigid fittings, constrain
    // those allowances to the actual unpinned instances of this readback.
    for (const f of recipe.fittings) {
      if (f.assembly !== 'composite' && !f.donor && !f.requiredMemberPatterns?.length)
        unpinned.set(f.id, actual.get(f.id).name);
    }
  } catch (err) {
    issues.push({code:donors.length?'DONOR_READBACK_MISMATCH':'D5_READBACK_MISMATCH', reason:err.message});
    bySite.clear();
    donorSites.clear();
  }
  const parents = new Map(xml.hardware.map(item => [item.path?.join('/'), item]));
  return { bySite, parents, unpinned, donorSites, articles, codes, names };
}

function takeUnpinned(item, bound) {
  const name = bound.unpinned.get(item.identity);
  return item.quantity === 1 && !!name &&
    name === item.name + (item.code ? '\r'+item.code : '') &&
    bound.unpinned.delete(item.identity);
}

// Material and object are parallel accounting records. An empty database
// unit delegates to the model. A conflicting unit may never be overridden.
function countedPieces(item) {
  const unit = item.materialUnit === '' ? item.materialModelUnit : item.materialUnit;
  if (item.hasMainMaterial !== true || item.code !== item.objectCode ||
      unit !== 'шт' || (item.unit !== undefined && item.unit !== 'шт') ||
      (item.materialModelUnit !== undefined && item.materialModelUnit !== 'шт') ||
      !Number.isSafeInteger(item.ownQuantity) || item.ownQuantity <= 0 ||
      !Number.isSafeInteger(item.parentMultiplier) || item.parentMultiplier <= 0 ||
      item.materialQuantity !== item.ownQuantity ||
      item.ownQuantity * item.parentMultiplier !== item.quantity)
    return false;
  return true;
}

function sameArticle(item) {
  return countedPieces(item) && !!item.objectCode && item.materialCode === item.objectCode &&
    !!item.name && item.materialName === item.name;
}

// Only the two handed objects in a verified TANDEM kit share a material article.
function tandemLockMaterial(item) {
  return item.hasMainMaterial === true && item.code === item.objectCode &&
    item.materialCode === 'T51.1700.04' && !!item.name && item.name === item.materialName &&
    item.ownQuantity === 1 && item.materialQuantity === 1 && item.parentMultiplier === 1 &&
    (item.unit === undefined || item.unit === 'шт') && item.materialModelUnit === 'шт' &&
    (item.materialUnit === '_' || item.materialUnit === 'шт');
}

function boundLeaf(item, group, parents) {
  if (item.type !== 'Фурнитура' || item.containerTag !== false ||
      item.hasChildren !== false || !countedPieces(item))
    return;
  // A top-level representative is normal. Never borrow another module's
  // wrapper or count a material record as a second copy of the group.
  const path = item.path;
  if (!Array.isArray(path) || path[0] !== 0 || !path.every(i => Number.isSafeInteger(i) && i >= 0)) return;
  if (path.length === 2) {
    if (item.parentMultiplier !== 1) return;
  } else {
    const parent = parents.get(path.slice(0,-1).join('/'));
    if (path.length !== 3 || parent?.type !== 'Блок' || !parent.hasChildren ||
        parent.identity !== 'assembly:' + group.owner || item.parentMultiplier !== parent.quantity) return;
  }
  return true;
}

function takeCollarGroup(item, bound) {
  const group = bound.bySite.get(item.identity);
  if (!group || group.used || !boundLeaf(item, group, bound.parents) ||
      item.objectCode !== '16' || item.materialCode !== '16' ||
      item.name !== nickel || item.materialName !== nickel || item.materialId !== '52' ||
      item.quantity !== group.sites.length) return;
  group.used = true;
  return group.sites;
}

function takeDonorGroup(item, bound) {
  const group = bound.donorSites.get(item.identity);
  if (!group || item.hasPanelOperations !== false || !boundLeaf(item, group, bound.parents)) return;
  const {donor, positions, consumed} = group;
  if (item.objectCode !== donor.objectCode || item.materialCode !== donor.materialCode ||
      item.name !== donor.name || item.materialName !== donor.name) return;
  // Either one row for this module's complete article, or individual rows
  // with distinct installed identities. The donor's source ID is never one.
  const sites = item.quantity === 1 ? [item.identity] : [...positions.keys()];
  if (sites.length !== item.quantity ||
      sites.some(id => consumed.has(id) || positions.get(id) !== item.position)) return;
  for (const id of sites) consumed.add(id);
  return sites;
}

export function verifyMeasuredXmlAgainstRecipe(recipe, parsedXml, options = {}) {
  if(recipe?.panelLab)throw Error('Panel lab does not support production XML verification');
  if (!recipe || !Array.isArray(recipe.assemblies)) {
    throw new TypeError('Expected compiled measured-draft recipe');
  }
  if (recipe.assemblies.some(a => (a.panels ?? []).some(p => p.curve !== undefined))) {
    throw new Error('Curved panel XML verification requires observed native curved XML semantics');
  }
  if (!parsedXml || !Array.isArray(parsedXml.panels) || !Array.isArray(parsedXml.hardware)) {
    throw new TypeError('Expected parsed BAZIS XML object with panels and hardware arrays');
  }

  const issues = [];
  const bindIdentity = parsedXml.panels.some(row => row.identity !== undefined) ||
    recipe.assemblies.some(a => a.displayName !== undefined ||
      a.panels.some(p => p.displayName !== undefined));
  const signed=recipe.assemblies.some(a=>a.spec?.ledChannels || a.spec?.ledDrivers ||
    a.panels.some(p=>usesOperationSigns(p.grooves)));
  const collarBindings = recipe.hardwareBindings?.filter(b => b.article === 'D5-collar') ?? [];
  const donors = recipe.fittings?.filter(f => f.donor !== undefined) ?? [];
  const hasDonors = donors.length > 0 || recipe.donorJoinery !== undefined;
  // An installed child of a module must never become quantity-only when
  // both declarations are stripped from the supplied recipe.
  const observed = options.receipt?.inspection?.fittings;
  if (!hasDonors && Array.isArray(observed) && observed.some(f => f?.ownerAssemblyId !== undefined))
    issues.push({code:'DONOR_PROFILE_MISMATCH'});
  // Renaming the profile must not demote a bound pin to a generic D5 token.
  if (recipe.hardwareBindings?.length && recipe.fittings?.some(f => f.kind === 'shelfSupport' &&
      f.requiredMemberPatterns?.includes('D5') && recipe.hardwareBindings.some(b =>
        b.panelId === f.panelIds[1] && b.article !== 'D5-collar')))
    issues.push({code:'D5_PROFILE_MISMATCH'});
  let meshVerified=false;
  if ((signed || collarBindings.length || hasDonors) && options.receipt?.inspection) {
    try {
      meshVerified=verifyMeasuredDraftReadback(recipe,options.receipt.inspection).ok;
      if (signed && !meshVerified) issues.push({code:'GROOVE_RECEIPT_MISMATCH'});
    } catch (err) { issues.push({code:signed?'GROOVE_RECEIPT_MISMATCH':hasDonors?'DONOR_RECIPE_MISMATCH':'D5_RECIPE_MISMATCH',reason:err.message}); }
  }
  const bound = collarBindings.length || hasDonors
    ? boundGroups(recipe, collarBindings, donors, options.receipt, parsedXml, meshVerified, issues) : null;
  // An export repeating a stale label is not evidence for a relocated notch.
  if (signed || recipe.wardrobeRails ||
      recipe.assemblies.some(a=>a.spec?.wardrobeRails || a.spec?.sections?.some(s=>s.wardrobeRails)) ||
      recipe.rearGrooveIdentity!==undefined || recipe.kitchenMotion ||
      recipe.assemblies.some(a=>a.spec?.back?.mode==='grooved' || a.spec?.gola || a.spec?.top ||
      a.spec?.applianceStack || a.spec?.dishwasher || a.panels.some(p=>p.sharedAssemblyIds ||
        /^(rail-|appliance-support-|stack-back-|dishwasher-)/.test(p.panelId) ||
        p.grooves?.some(g=>/^(GOLA|DW)-/.test(g.sign))))) {
    try { validateMeasuredDraftRecipe(recipe); }
    catch (err) { issues.push({code:'KITCHEN_RECIPE_MISMATCH',reason:err.message}); }
  }
  if (recipe.hardwareBindings?.some(b=>b.housingArticle || ['71B9550','560F5500B'].includes(b.article))) {
    try { validateMeasuredDraftRecipe(recipe); }
    catch (err) { issues.push({code:'HARDWARE_BINDING_MISMATCH',reason:err.message}); }
  } else if (recipe.assemblies.some(a=>a.panels.some(p=>p.veneerPolicy))) {
    try { validateMeasuredDraftRecipe(recipe); }
    catch (err) { issues.push({code:'VENEER_RECIPE_MISMATCH',reason:err.message}); }
  }
  const expectedPanels = [];
  // Older synthetic inventories omit slots throughout. A partial omission
  // in a numbered document must never switch off side matching.
  const numbered = parsedXml.panels.some(row => row.bands?.some(b => b.slot !== undefined));
  const bores = indexBores(recipe.fittings);
  for (const asm of recipe.assemblies) {
    for (const p of asm.panels) {
      if (p.hingeSide === 'top' && !liftStockMatches(p, asm, recipe))
        issues.push({code:'LIFT_STOCK_PROJECTION', identity:p.identity});
      const [cutLengthMm, cutWidthMm] = expectedCutSizeMm(p, asm.quarterTurn ?? (p.frontAxis === 0));
      const bands = p.bands ?? [];
      expectedPanels.push({
        identity: p.identity,
        designation: p.designation,
        meshVerified,
        name: p.displayName ?? p.name,
        material: p.material,
        materialBase: baseMaterial(p.material),
        finishedLengthMm: p.faceSizeMm[0],
        finishedWidthMm: p.faceSizeMm[1],
        finishedThicknessMm: p.finishedThicknessMm,
        coreThicknessMm: p.coreThicknessMm,
        cutLengthMm,
        cutWidthMm,
        bands: numbered ? bands.map(b => ({...b, slot:expectedBandSlot(b.edge, p, asm)})) : bands,
        exactPack:!!p.veneerPolicy,
        plastics: p.plastics ?? [],
        grooves: p.grooves ?? [],
        mitreCuts: p.mitreCuts ?? [],
        bores: projectPanelBores(p, asm.blockOriginMm, bores.get(p.identity) ?? [])
      });
    }
  }

  const receiptArtPos = checkedReceiptPositions(recipe, options.receipt, issues);
  if (bindIdentity) {
    const owners = new Map(recipe.assemblies.flatMap(a=>a.panels.map(p=>[p.identity,'assembly:'+a.id])));
    const names = new Map(recipe.assemblies.map(a=>['assembly:'+a.id,a.displayName ?? a.blockName]));
    const blocks = new Map();
    for (const row of parsedXml.hardware) {
      if (!row.identity?.startsWith('assembly:')) continue;
      blocks.set(row.path?.join('/'),row.identity);
      if (!names.has(row.identity) || row.name !== names.get(row.identity))
        issues.push({code:'XML_ASSEMBLY_NAME_MISMATCH',identity:row.identity,path:row.path});
    }
    for (const row of parsedXml.panels) {
      for (let depth=2; depth<row.path?.length; depth++) {
        const owner = blocks.get(row.path.slice(0,depth).join('/'));
        if (owner && owner !== owners.get(row.identity))
          issues.push({code:'XML_PANEL_OWNER_MISMATCH',identity:row.identity});
      }
    }
  }

  // Expand grouped XML panel rows by integer quantity.
  const ignoreNames = options.ignoreNames === true || recipe.numbering?.comparePanelNames === false;
  const buckets = new Map();
  const slots = [];
  let xmlPanelCount = 0;
  for (const row of parsedXml.panels) {
    const qty = num(row.quantity);
    if (!Number.isSafeInteger(qty) || qty <= 0 || qty > 10000) {
      issues.push({ code: 'INVALID_XML_PANEL_QUANTITY', name: row.name, quantity: row.quantity });
      continue;
    }
    xmlPanelCount += qty;
    // A corrupt hierarchy must not allocate an unbounded list of duplicate rows.
    const start = slots.length;
    const end = Math.min(start + qty, expectedPanels.length);
    if (start === end) continue;
    const length = num(row.finishedLengthMm);
    const group = {row, bindIdentity, start, end, length,
      width:num(row.finishedWidthMm), thickness:num(row.thicknessMm)};
    for (let j = start; j < end; j++) slots.push(group);
    if (!Number.isFinite(length)) continue; // Keep the row for mismatch details.
    const key = panelKey(row, baseMaterial(row.material), row.holes?.length ?? 0, ignoreNames);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(group);
  }
  for (const bucket of buckets.values()) bucket.sort((a, b) => a.length - b.length);

  if (xmlPanelCount !== expectedPanels.length) {
    issues.push({
      code: 'PANEL_COUNT_MISMATCH',
      expected: expectedPanels.length,
      actual: xmlPanelCount
    });
  }

  // Exact 1-to-1 panel bijection via greedy-then-augmenting matching so duplicate
  // part names across assemblies never alias mismatched geometry/bores.
  const adj = expectedPanels.map(exp =>
    matchingPanels(exp, receiptArtPos.get(exp.identity), ignoreNames, buckets));

  const matchXmlToExp = new Array(slots.length).fill(-1);
  const matchExpToXml = new Array(expectedPanels.length).fill(-1);
  function augment(i, attempt) {
    for (const begin of adj[i]) {
      const group = slots[begin];
      // Only the first slot can require a representative. The rest always
      // form a consecutive prefix of visited slots, even across recursion.
      if (group.attempt !== attempt) {
        group.attempt = attempt;
        group.seenFirst = false;
        group.next = group.start + 1;
      }
      const first = begin === group.start && !group.seenFirst;
      for (let j = first ? group.start : group.next; j < group.end; j = group.next) {
        if (j === group.start) group.seenFirst = true;
        else group.next = j + 1;
        if (matchXmlToExp[j] === -1 || augment(matchXmlToExp[j], attempt)) {
          matchXmlToExp[j] = i;
          matchExpToXml[i] = j;
          return true;
        }
      }
    }
    return false;
  }
  // One shared pass consumes only free slots. If any panel cannot be placed,
  // replay from the beginning with a fresh visited set per augmenting path.
  // Keeping a greedy prefix could change which row is reported as unmatched.
  for (let i = 0; i < expectedPanels.length; i++) {
    if (augment(i, 0)) continue;
    matchXmlToExp.fill(-1);
    matchExpToXml.fill(-1);
    for (let k = 0; k < expectedPanels.length; k++) augment(k, k + 1);
    break;
  }

  for (let i = 0; i < expectedPanels.length; i++) {
    if (matchExpToXml[i] !== -1) continue;
    const exp = expectedPanels[i];
    const expArtPos = receiptArtPos.has(exp.identity) ? receiptArtPos.get(exp.identity) : undefined;
    const candidate = (slots.find((group, j) => matchXmlToExp[j] === -1 && group.row.name === exp.name)
      ?? slots.find((_, j) => matchXmlToExp[j] === -1))?.row;
    const details = candidate ? comparePanel(exp, candidate, expArtPos, ignoreNames, issues) : ['missing XML panel'];
    if (candidate && bindIdentity && !details.length)
      details.push('Missing, conflicting or reused XML representative identity, name or designation');
    issues.push({
      code: 'PANEL_MISMATCH',
      identity: exp.identity,
      path: candidate?.path,
      details
    });
  }

  // Verify declared requiredMemberPatterns totals (composite & rigid) and rigid fitting totals against XML hardware.
  const expectedPatternTotals = new Map();
  let expectedRigidCount = 0;
  let unpinnedRigid = 0;
  for (const f of recipe.fittings ?? []) {
    if (Array.isArray(f.requiredMemberPatterns)) {
      for (const entry of f.requiredMemberPatterns) {
        const pattern = typeof entry === 'string' ? entry : entry.pattern;
        const count = typeof entry === 'string' ? 1 : entry.count;
        expectedPatternTotals.set(pattern, (expectedPatternTotals.get(pattern) ?? 0) + count);
      }
    }
    if (f.assembly !== 'composite') {
      expectedRigidCount++;
      if (!f.donor && !f.requiredMemberPatterns?.length) unpinnedRigid++;
    } else if (!f.requiredMemberPatterns?.length) {
      issues.push({code:'UNSPECIFIED_COMPOSITE_MEMBERS', id:f.id});
    }
  }

  // A row can discharge at most one expectation. An article takes precedence over
  // a free-form display name; preserve spaces in composite article numbers.
  const patterns = [...expectedPatternTotals].map(([pattern, expectedCount]) => {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const suffix = pattern === '70T3550' ? '\\.TLMB' : '';
    return { pattern, expectedCount, observedCount:0, re:new RegExp('(?:^|\\s)' + escaped + suffix + '(?=\\s|$)'),
      articles:new Map() };
  });
  // A native caption can include the complete catalog article after CR.
  // Preserve variants and multiplicity even when both XML records agree.
  for (const fitting of Array.isArray(observed) ? observed : []) {
    for (const member of Array.isArray(fitting?.members) ? fitting.members : [fitting]) {
      const [name,article] = String(member?.name ?? '').split('\r');
      if (!article) continue;
      const code = article.trim().replace(/\s+/gu,' ');
      for (const {re,articles} of patterns) {
        if (re.exec(code)?.index !== 0) continue;
        const key = name.trim()+'\r'+code;
        articles.set(key,(articles.get(key) ?? 0)+1);
      }
    }
  }
  const inventory = { expected: [], auxiliary: [], unexpected: [] };
  const collarPattern = collarBindings.length && patterns.find(p => p.pattern === 'D5');
  const wrappers = [];
  // The inspected TANDEM parent carries a different article. It is never
  // a purchased rail or an allowance for a lock in another assembly.
  const tandemCodes=['560F5500B TANDEM MP ZN','T51.1700.04KUPP L 100 OR','T51.1700.04KUPP R 100 OR'];
  const thickPlates=new Set((recipe.hardwareBindings??[]).filter(b=>b.article==='71B9550').map(b=>b.plateArticle));
  const tandemCount=expectedPatternTotals.get(tandemCodes[0])??0;
  const tandemGroups=new Map();
  if (tandemCount) {
    for (const row of parsedXml.hardware) {
      if (row.code!=='550H2700.03') continue;
      const key=row.path?.join('/');
      if (!key || tandemGroups.has(key) || !row.hasChildren ||
          row.type!=='Блок' || row.containerTag!=='Сборка' ||
          row.hasMainMaterial || row.position || row.quantity!==1 || row.hasPanelOperations)
        issues.push({code:'TANDEM_WRAPPER_MISMATCH'});
      else tandemGroups.set(key,new Set(tandemCodes));
    }
    if (tandemGroups.size!==tandemCount) issues.push({code:'TANDEM_WRAPPER_COUNT'});
    for (const panel of parsedXml.panels) {
      if (tandemGroups.has(panel.path?.slice(0,-1).join('/')))
        issues.push({code:'TANDEM_MEMBER_MISMATCH',path:panel.path});
    }
  }
  let observedRigidFasteners = 0, anonymous = 0;
  let profileBudget = patterns.filter(p => /^760H\d+S$/.test(p.pattern))
    .reduce((n,p) => n + p.expectedCount, 0);
  for (const item of parsedXml.hardware) {
    const q = num(item.quantity);
    const code = String(item.code ?? '').trim().replace(/\s+/gu, ' ');
    const label = code || String(item.name ?? '').trim().replace(/\s+/gu, ' ');
    const row = { path:item.path, type:item.type, code, quantity:q };
    if (!Number.isSafeInteger(q) || q <= 0) {
      issues.push({code:'INVALID_XML_HARDWARE_QUANTITY', row});
      continue;
    }
    const rigid = item.type === 'Фурнитура';
    const group=tandemCount && tandemGroups.get(item.path?.slice(0,-1).join('/'));
    const lock=code===tandemCodes[1] || code===tandemCodes[2];
    if (group || lock || (tandemCount && code===tandemCodes[0])) {
      if (!group || q!==1 || item.type!=='Сборка' || item.containerTag!==false ||
          item.hasChildren || item.hasPanelOperations || !group.delete(code)) {
        issues.push({code:'TANDEM_MEMBER_MISMATCH',row});
        continue;
      }
    }
    // Never let a foreign representative or conflicting material consume
    // an anonymous allowance, a generic article pattern or a service row.
    if (hasDonors && (bound.donorSites.has(item.identity) || bound.codes.has(item.objectCode) ||
        bound.codes.has(item.materialCode) || bound.codes.has(code) ||
        bound.names.has(item.name) || bound.names.has(item.materialName))) {
      const sites = takeDonorGroup(item, bound);
      if (!sites) inventory.unexpected.push({...row, reason:'donor-group-mismatch'});
      else {
        observedRigidFasteners += q;
        inventory.expected.push({...row, pattern:item.objectCode, materialCode:item.materialCode,
          representative:item.identity, sites});
      }
      continue;
    }
    if (collarBindings.length && (bound.bySite.has(item.identity) || code === '16' || item.materialCode === '16' ||
        item.name === nickel || item.materialName === nickel || collarPattern?.re.test(label))) {
      const sites = takeCollarGroup(item, bound);
      if (!sites || !collarPattern) inventory.unexpected.push({...row, reason:'D5-group-mismatch'});
      else {
        collarPattern.observedCount += q;
        observedRigidFasteners += q;
        inventory.expected.push({...row, pattern:'D5', representative:item.identity, sites});
      }
      continue;
    }
    const matches = patterns.filter(p => p.re.test(label));
    if (matches.length > 1) {
      inventory.unexpected.push({...row, reason:'ambiguous'});
    } else if (item.containerTag || item.hasChildren) {
      // A wrapper is never a member, even when its code resembles a pin.
      if (!item.hasChildren || !['Блок','Сборка','Фрагмент'].includes(item.type) ||
          item.hasMainMaterial || matches.length || (code && item.position)) {
        inventory.unexpected.push({...row, reason:'foreign'});
      } else if (code) {
        wrappers.push(row);
      } else {
        inventory.auxiliary.push({...row, reason:'container'});
      }
    } else if (matches.length === 1 && (rigid || item.type === 'Сборка' || item.type === 'Профиль')) {
      const match = matches[0];
      const key = item.name+'\r'+code;
      const available = match.articles.get(key) ?? 0;
      const variant=match.pattern==='71B9550' ? '71B9550 MB V250 NI' :
        thickPlates.has(match.pattern) ? match.pattern+' MPL V500 NI' :
        match.pattern==='2574 23' ? match.pattern : undefined;
      const articleMatches = lock ? tandemLockMaterial(item) : sameArticle(item);
      if (!articleMatches || match.re.exec(label).index !== 0 ||
          (!match.articles.size && variant && code!==variant) ||
          (match.articles.size ? available < q :
            match.pattern === '70T3550' && !/^70T3550\.TLMB(?: V50 NI)?$/.test(code))) {
        inventory.unexpected.push({...row, reason:'article-material-mismatch', materialCode:item.materialCode,
          ownQuantity:item.ownQuantity, materialQuantity:item.materialQuantity,
          materialUnit:item.materialUnit, materialModelUnit:item.materialModelUnit});
        continue;
      }
      if (match.articles.size) match.articles.set(key,available-q);
      match.observedCount += q;
      if (rigid) observedRigidFasteners += q;
      const excess = Math.min(q, Math.max(0, match.observedCount - match.expectedCount));
      if (q > excess) inventory.expected.push({...row, pattern:match.pattern, quantity:q-excess});
      if (excess) inventory.unexpected.push({...row, quantity:excess, reason:'excess'});
    } else if (label === '-Отв.' && (rigid || item.type === 'Профиль')) {
      inventory.auxiliary.push({...row, reason:'drilling'});
    } else if (item.type === 'Профиль' && code === 'T60.1125W' && item.widthMm === 0 && q <= profileBudget) {
      // Only the known MOVENTO zero-width companion; strict mode still rejects it.
      profileBudget -= q;
      inventory.auxiliary.push({...row, reason:'zero-width-companion'});
    } else if (rigid && anonymous + q <= unpinnedRigid && sameArticle(item) && (!bound || takeUnpinned(item, bound))) {
      anonymous += q;
      observedRigidFasteners += q;
      inventory.expected.push({...row, reason:'quantity-only'});
    } else {
      inventory.unexpected.push({...row, reason:'foreign'});
    }
  }
  // Credit only quantities actually assigned to a pin in this subtree.
  // Walk complete path segments so index 1 cannot borrow from index 10.
  if (wrappers.length) {
    const ancestors = new Set();
    for (const {pattern, path} of inventory.expected) {
      if (!pattern || !Array.isArray(path)) continue;
      for (let depth = path.length - 1; depth >= 2; depth--) {
        const key = path.slice(0, depth).join('/');
        if (ancestors.has(key)) break;
        ancestors.add(key);
      }
    }
    for (const row of wrappers) {
      if (ancestors.has(row.path?.join('/'))) inventory.auxiliary.push({...row, reason:'container'});
      else inventory.unexpected.push({...row, reason:'foreign'});
    }
  }
  for (const group of tandemGroups.values()) if (group.size)
    issues.push({code:'TANDEM_INCOMPLETE_ASSEMBLY'});
  const hardwareSummary = patterns.map(({pattern, expectedCount, observedCount}) => {
    if (observedCount !== expectedCount) {
      issues.push({ code: 'HARDWARE_PATTERN_COUNT_MISMATCH', pattern, expectedCount, observedCount });
    }
    return {pattern, expectedCount, observedCount};
  });
  for (const {owner,donor,positions,consumed} of bound?.articles.values() ?? []) {
    const summary = {owner, pattern:donor.objectCode, materialCode:donor.materialCode,
      expectedCount:positions.size, observedCount:consumed.size};
    hardwareSummary.push(summary);
    if (consumed.size !== positions.size) issues.push({code:'DONOR_COUNT_MISMATCH', ...summary});
  }
  if (inventory.unexpected.length > 0) {
    issues.push({code:'UNEXPECTED_HARDWARE', rows:inventory.unexpected.length});
  }
  if (observedRigidFasteners < expectedRigidCount || anonymous !== unpinnedRigid) {
    issues.push({
      code: 'RIGID_HARDWARE_COUNT_MISMATCH',
      expectedMinimum: expectedRigidCount,
      observed: observedRigidFasteners,
      expectedUnpinned:unpinnedRigid, matchedUnpinned:anonymous
    });
  }

  // Integrate auditSpecificationXml findings (fail closed on double-counting!).
  const audit = parsedXml.audit ?? { zeroWidth: [], possibleDuplicates: [] };
  const possibleDuplicates = Array.isArray(audit.possibleDuplicates) ? audit.possibleDuplicates : [];
  const zeroWidthProfiles = Array.isArray(audit.zeroWidth) ? audit.zeroWidth : [];
  if (possibleDuplicates.length > 0) {
    issues.push({
      code: 'POSSIBLE_DOUBLE_COUNTING',
      count: possibleDuplicates.length,
      entries: possibleDuplicates
    });
  }
  if (options.failOnZeroWidthProfiles === true && zeroWidthProfiles.length > 0) {
    issues.push({
      code: 'ZERO_WIDTH_PROFILE',
      count: zeroWidthProfiles.length,
      entries: zeroWidthProfiles
    });
  }

  const totalExpectedBores = expectedPanels.reduce((s, p) => s + p.bores.length, 0);
  const xmlTotal = fn => parsedXml.panels.reduce((s,p) => {
    const qty = num(p.quantity);
    return s + (Number.isSafeInteger(qty) && qty > 0 && qty <= 10000 ? qty * fn(p) : 0);
  },0);
  const totalXmlBores = xmlTotal(p => p.holes?.length ?? 0);
  const totalExpectedBands = expectedPanels.reduce((s, p) => s + p.bands.length, 0);
  const totalXmlBands = xmlTotal(p => p.bands?.length ?? 0);
  const totalExpectedGrooves = expectedPanels.reduce((s, p) => s + p.grooves.length + p.mitreCuts.length, 0);
  const totalXmlGrooves = xmlTotal(p => (p.grooves ?? []).reduce((acc, g) => acc + (Number.isSafeInteger(num(g.quantity)) && num(g.quantity) > 0 ? num(g.quantity) : 1), 0));

  return {
    ok: issues.length === 0,
    totals: {
      expectedPanels: expectedPanels.length,
      xmlPanels: xmlPanelCount,
      matchedPanels: matchExpToXml.filter(j => j !== -1).length,
      expectedBands: totalExpectedBands,
      xmlBands: totalXmlBands,
      expectedBores: totalExpectedBores,
      xmlBores: totalXmlBores,
      ...(totalExpectedGrooves > 0 || totalXmlGrooves > 0 ? { expectedGrooves: totalExpectedGrooves, xmlGrooves: totalXmlGrooves } : {}),
      rigidHardware: observedRigidFasteners,
      zeroWidthProfiles: zeroWidthProfiles.length,
      possibleDuplicates: possibleDuplicates.length
    },
    productQuantity: parsedXml.productQuantity ?? null,
    ...(expectedPanels.some(p => p.mitreCuts.length) ? {mitreGeometryVerified:false} : {}),
    edgeSideStatus: numbered
      ? (xmlPanelCount === expectedPanels.length && !matchExpToXml.includes(-1) ? 'verified' : 'mismatch')
      : totalXmlBands || totalExpectedBands ? 'unmapped' : 'not-applicable',
    edgeSlots: parsedXml.panels.filter(p => p.bands?.length)
      .map(p => ({path:p.path, slots:p.bands.map(b => b.slot ?? null)})),
    hardwareInventory: inventory,
    hardwareIdentityStatus: unpinnedRigid ? 'quantity-only' : 'by-pattern',
    hardwarePatterns: hardwareSummary,
    zeroWidthProfiles,
    issues,
    engineeringApproved: false,
    productionApproved: false,
    manufacturingBlankSizesVerified: false,
    attachmentVerified: false
  };
}

export { projectPanelBores, matchBores };
