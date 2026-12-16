// Read-only independent check of an exact private extension.
// The single historical source revision is explicitly supported using its exact
// committed native planner source and the current independent verifier.
import path from 'node:path';
import {check,read} from './local-preparation.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {verifyExtensionArtifact} from './section-extension-artifact.mjs';
const historicalRevision='d8659f653bf6f9fa64e0873526e7b6d0fbaa1c76';
const [id,...rest]=process.argv.slice(2),packet=rest.includes('--packet'),historical=rest.includes('--historical-d8659f6');
check(process.platform==='win32'&&/^extension-probe-[a-f0-9]{32}$/.test(id??'')&&
 rest.length===Number(packet)+Number(historical),'Specify exact extension-probe ID, optionally --packet and --historical-d8659f6.');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),revision=currentCleanRevision(),dir=path.join(lab,id);
const sourceRevision=historical?historicalRevision:revision;
const {reportSha256,candidateSha256,grantSha256,...result}=verifyExtensionArtifact(lab,dir,sourceRevision,{packet,historical});
if(historical){
 const json=n=>JSON.parse(read(path.join(dir,n),128*1024*1024,{singleLink:true}).toString('utf8'));
 const native=json('host-native-complete.json'),terminal=json('resident-result.json'),rejected=json('host-extension-rejected.json');
 check(native.extensionId===id&&native.revision===sourceRevision&&native.anchorRestored===true&&
 native.reportSha256===reportSha256&&native.grantSha256===grantSha256&&native.candidateFile?.sha256===candidateSha256&&
 terminal.extensionId===id&&terminal.status==='ResidentSessionFailedOrUncertain'&&terminal.stage==='independent-extension-acceptance'&&
 terminal.retryAllowed===false&&rejected.extensionId===id&&rejected.revision===sourceRevision&&rejected.retryAllowed===false,
 'Historical native receipt or rejection evidence differs.');
}
console.log(JSON.stringify(packet?(historical?{...result.packet,verificationRevision:revision,historicalReinspection:true,hostReuseAuthorized:false}:result.packet):
 {status:historical?'HistoricalPrivateSectionExtensionEvidenceVerified':'PrivateSectionExtensionEvidenceVerified',...result,revision,
 ...(historical?{sourceRevision,hostReuseAuthorized:false}:{})}));
