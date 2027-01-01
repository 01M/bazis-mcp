import {createHash} from 'node:crypto';
import {donorAccess, donorJoinery} from './measured-donors.mjs';
import {pin} from './measured-fittings.mjs';
import {makeAssemblyTransfer} from './measured-transfer.mjs';
import {compileMeasuredDraftRecipe} from '../scripts/measured-draft-plan.mjs';

export const donorBytes = Buffer.from('BZ85 synthetic joinery');
const donorPin = createHash('sha256').update(donorBytes).digest('hex');

// Each variant is valid on its own. Neither the panel IDs nor the cabinet
// specification change when the shelf or the entire module moves.
export function geometryPair(kind, variant, frontFacing) {
  const shelf = kind === 'shelf';
  const plan = {
    source: 'Synthetic', width: shelf ? 600 : 700, height: 800, depth: 187,
    orderScope: 'full-order', assemblyAccess: donorAccess(), joinery: donorJoinery('a/b', donorPin),
    transfer: [makeAssemblyTransfer({
      id: 'a/b', depthMm: 187, originMm: [shelf ? 0 : variant * 50, 0, 0],
      clearHeights: shelf ? [[300, 452], [332, 420]][variant] : null
    })]
  };
  if (shelf) plan.hardwareBindings = [{
    id: 'smooth', panelId: 'a/b/shelf-1', article: 'FLIPPER', diagnosticStud: '2574 50',
    catalogId: 'support_sample', sha256: pin
  }];
  const {recipe, compliance, kinematics} = compileMeasuredDraftRecipe(plan, {
    frontFacing, displayNames: 'ru', materialName: 'МДФ 16', frontEdgeBand: null,
    ...(shelf && {removableShelfSideGapMm: 1})
  });
  return {plan, recipe, compliance, kinematics};
}
