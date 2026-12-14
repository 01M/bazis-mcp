// Explicit local scopes; the default and legacy probes never save.
export function parseCabinetProbeOptions(args) {
  const [source, authorize, ...extra] = args;
  if (!source || authorize !== '--authorize') throw new Error('Explicit --authorize required.');
  if (extra[0] === '--accept-cabinet' || extra[0] === '--mcp-cabinet') {
    if (extra[1] !== '--authorize-save' ||
        !(extra.length === 2 || (extra.length === 4 && extra[2] === '--spec' && extra[3]))) {
      throw new Error('Acceptance requires --accept-cabinet --authorize-save [--spec <JSON file>].');
    }
    return { source, stage: extra[0] === '--mcp-cabinet' ? 'mcp' : 'acceptance', authorizeSave: true, specPath: extra[3] ?? null };
  }
  if (extra.length > 1 || (extra.length && !['--edge-calibration','--banded-cabinet',
      '--drilling-calibration','--drilled-cabinet'].includes(extra[0]))) {
    throw new Error('Unknown or incompatible probe options.');
  }
  return { source, stage: extra[0] ?? 'geometry', authorizeSave: false, specPath: null };
}
