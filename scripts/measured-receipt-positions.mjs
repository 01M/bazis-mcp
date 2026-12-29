// Check identity before comparing either XML or drawings to a supplied native receipt.
// Without a receipt, neither offline output can establish native numbering.
export function checkedReceiptPositions(recipe, receipt, issues) {
  const identities = new Map();
  for (const assembly of recipe.assemblies) for (const panel of assembly.panels ?? []) {
    if (typeof panel.identity !== 'string' || !panel.identity.trim() || identities.has(panel.identity))
      issues.push({code:'INVALID_RECIPE_PANEL_IDENTITY'});
    identities.set(panel.identity, {assembly,panel});
  }
  // ArtPos may repeat for identical parts. Semantic identities may not.
  const receiptArtPos = new Map();
  if (receipt != null) {
    const { projectId, inspection } = receipt;
    if (recipe.projectId !== undefined && recipe.projectId !== projectId) {
      issues.push({code:'RECEIPT_PROJECT_MISMATCH'});
    }
    if (!Array.isArray(inspection?.assemblies)) {
      issues.push({code:'INVALID_RECEIPT_INSPECTION'});
    } else for (const asm of inspection.assemblies) {
      if (!Array.isArray(asm?.panels)) {
        issues.push({code:'INVALID_RECEIPT_ASSEMBLY'});
        continue;
      }
      for (const p of asm.panels) {
        const id = p?.identity;
        const expected = identities.get(id);
        if (expected && (expected.panel.displayName !== undefined || expected.assembly.displayName !== undefined)) {
          const {assembly,panel} = expected;
          if (asm.id !== assembly.id || asm.blockName !== (assembly.displayName ?? assembly.blockName) ||
              p.name !== (panel.displayName ?? panel.name) || p.designation !== panel.designation)
            issues.push({code:'RECEIPT_DISPLAY_BINDING_MISMATCH', identity:id});
        }
        if (!identities.has(id) || receiptArtPos.has(id)) {
          issues.push({code:'INVALID_RECEIPT_PANEL_IDENTITY', identity:id});
        } else if (typeof p.articlePosition !== 'string' || !p.articlePosition.trim()) {
          issues.push({code:'INVALID_RECEIPT_POSITION', identity:id});
        } else receiptArtPos.set(id, p.articlePosition.trim());
      }
    }
    for (const id of identities.keys()) {
      if (!receiptArtPos.has(id)) issues.push({code:'MISSING_RECEIPT_PANEL', identity:id});
    }
  }
  return receiptArtPos;
}
