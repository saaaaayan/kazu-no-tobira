// Read-only probe for the Access-protected staging custom domain.
// Not wired to any workflow until a separately approved service identity exists.
import {releaseClient} from './verify-web-release.mjs';
import {validStagingManifest,stagingManifestMatches} from './check-staging-promotion.mjs';
import {RELEASE_VERSION} from '../src/releaseVersion.ts';
export async function verifyAuthenticatedStaging(sha,version,credentials){
 if(!/^[a-f0-9]{40}$/.test(sha)||typeof version!=='string')throw Error('Invalid staging candidate');
 if(!credentials)throw Error('Staging Access credentials required');
 const client=releaseClient('https://test-game.kazu-no-tobira.com/',{accessCredentials:credentials});
 const before=await client.manifest();
 if(!validStagingManifest(before,sha,version))throw Error('Staging manifest does not identify candidate');
 const actual=await client.verify(sha,'ui-preview',version);
 if(!stagingManifestMatches(before,actual.version,sha,version)||!actual.index.toString('utf8').includes('id="kazu-staging-banner"'))throw Error('Staging bytes or environment marker differ');
 const after=await client.manifest();
 if(!stagingManifestMatches(before,after,sha,version))throw Error('Staging changed during authenticated verification');
 return {sha,version,indexSha256:after.indexSha256,entrySha256:after.entrySha256};
}
if(import.meta.main){
 if(process.env.GITHUB_EVENT_NAME!=='push'||process.env.GITHUB_REF!=='refs/heads/staging'||process.env.GITHUB_REPOSITORY!=='saaaaayan/kazu-no-tobira')throw Error('Authenticated staging probe is restricted to staging push CI');
 const result=await verifyAuthenticatedStaging(process.env.GITHUB_SHA,RELEASE_VERSION,{clientId:process.env.STAGING_ACCESS_CLIENT_ID,clientSecret:process.env.STAGING_ACCESS_CLIENT_SECRET});
 console.log('PASS: authenticated staging manifest and public assets '+result.sha+' / '+result.version);
}
