import {createHash} from 'node:crypto';
import {runnerBinding} from './measured-runner-binding.mjs';
import {magnet,autoConnector} from './measured-magnetic.mjs';

// These deliberately non-CAD bytes and test offsets are for the offline replay only.
export function syntheticCatalogBytes(catalogId) {
  return Buffer.from('synthetic acceptance fragment ' + catalogId);
}

export function legacyAcceptancePins() {
  const pin=({article,catalogId,calibration,frontInsetMm,rearInsetMm})=>({
    article,catalogId,sha256:createHash('sha256').update(syntheticCatalogBytes(catalogId)).digest('hex'),
    ...(calibration ? {calibration} : {}),...(frontInsetMm ? {frontInsetMm,rearInsetMm} : {})
  });
  return {
    hinge71:pin({article:'71B3550',catalogId:'sprung'}),
    hinge70:pin({article:'70T3550',catalogId:'unsprung',
      calibration:{cupOffsetMm:8.5,pilotOffsetMm:18,pilotPitchMm:45,platePitchMm:32}}),
    flipper:pin({article:'FLIPPER',catalogId:'support'}),
    tipBottom:pin(magnet()),tipSide:pin(magnet('left',false)),
    runner350:pin(runnerBinding(350)),runner400:pin(runnerBinding(400)),
    pad:pin(autoConnector()),target:pin(autoConnector(false))
  };
}

// Keep the full historical calibration as a negative control. The synthetic
// preparation may only contain pins admitted by current engineering checks.
export function syntheticAcceptancePins() {
  const {tipBottom,tipSide,...pins}=legacyAcceptancePins();
  Object.assign(pins.hinge70.calibration,{cupOffsetMm:6.5,pilotOffsetMm:16});
  return pins;
}
