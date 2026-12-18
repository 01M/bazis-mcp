// Diagnostic only. Callers establish identity, orientation and units independently.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

function requireInput(ok, message) {
  if (!ok) throw new Error(message);
}

function index(rows, name, reference) {
  requireInput(Array.isArray(rows) && rows.length > 0, 'Missing ' + name);
  const result = new Map();
  for (const row of rows) {
    requireInput(row && typeof row.id === 'string' && row.id.trim() === row.id &&
      row.id.length > 0 && !result.has(row.id), 'Invalid or duplicate identity in ' + name);
    requireInput(Number.isFinite(row.x) && Number.isFinite(row.y), 'Invalid centre in ' + name);
    if (reference) requireInput(reference.has(row.id), 'Unknown identity in ' + name);
    result.set(row.id, row);
  }
  if (reference) requireInput(result.size === reference.size, 'Missing centre in ' + name);
  return result;
}

function differences(from, to, limit = 0) {
  const changes = [];
  for (const [id, point] of from) {
    const other = to.get(id);
    const dx = other.x - point.x;
    const dy = other.y - point.y;
    requireInput(Number.isFinite(dx) && Number.isFinite(dy), 'Invalid displacement');
    if (Math.abs(dx) > limit || Math.abs(dy) > limit) changes.push({id, dx, dy});
  }
  return changes.sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function compareCentres(input) {
  requireInput(input?.frame === 'finished-panel-xy-mm', 'Expected finished panel XY in mm');
  const reference = index(input.reference, 'reference');
  const view = index(input.view, 'view', reference);
  const table = index(input.table, 'table', reference);
  const viewChanges = differences(reference, view);
  // One-decimal table only. Allow binary representation noise on half steps.
  for (const {x, y} of table.values()) {
    requireInput(Number.isSafeInteger(x * 10) && Number.isSafeInteger(y * 10),
      'Expected one-decimal table');
  }
  const tableChanges = differences(view, table, 0.05 + 1e-10);
  let memory = {state: 'unobserved'};
  if (Object.hasOwn(input, 'before') || Object.hasOwn(input, 'after')) {
    const before = index(input.before, 'before', reference);
    const after = index(input.after, 'after', reference);
    const baselineChanges = differences(reference, before);
    const changes = differences(before, after);
    const afterVsView = differences(view, after);
    const state = baselineChanges.length ? 'baseline-differs'
      : !changes.length ? 'unchanged'
      : afterVsView.length ? 'changed-other' : 'changed-to-view';
    memory = {state, baselineChanges, changes, afterVsView};
  }
  return {diagnosticOnly: true, count: reference.size, viewChanges, tableChanges, memory};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    requireInput(process.argv.length === 3, 'Expected one local JSON file');
    const result = compareCentres(JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, '')));
    console.log(JSON.stringify(result, null, 2));
    if (result.viewChanges.length || result.tableChanges.length ||
        result.memory.state !== 'unchanged') process.exitCode = 2;
  } catch {
    console.error('Invalid drawing centre evidence or unreadable input');
    process.exitCode = 1;
  }
}
