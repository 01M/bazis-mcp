// Read-only independent check of an exact private extension.
import path from 'node:path';
import {check} from './local-preparation.mjs';
import {currentCleanRevision} from './product-worker-bundle.mjs';
import {verifyExtensionArtifact} from './section-extension-artifact.mjs';
const [id,...rest]=process.argv.slice(2);
check(process.platform==='win32'&&/^extension-probe-[a-f0-9]{32}$/.test(id??'')&&!rest.length,'Specify exact extension-probe ID.');
const lab=path.join(process.env.LOCALAPPDATA,'BazisMcpLab'),revision=currentCleanRevision();
const {reportSha256,candidateSha256,grantSha256,...result}=verifyExtensionArtifact(lab,path.join(lab,id),revision);
console.log(JSON.stringify({status:'PrivateSectionExtensionEvidenceVerified',...result,revision}));
