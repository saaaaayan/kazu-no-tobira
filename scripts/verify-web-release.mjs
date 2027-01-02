import { RELEASE_VERSION,isReleaseVersion } from '../src/releaseVersion.ts';
import { responsiveWorldMapAssets,layeredWorldMapAssets,previousResponsiveWorldMapAssets,previousParchmentWorldMapAssets,previousFinalParchmentWorldMapAssets,previousDecember3WorldMapAssets,verifyResponsiveWorldMap } from './responsive-world-map-assets.mjs';
import { appManifest, appName, approvedAppIconAssets, environmentAppIconSets, previousApprovedAppIconAssets } from './approved-app-icons.mjs';
import { createHash } from 'node:crypto';

const fullSha=/^[a-f0-9]{40}$/;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

// Cloudflare Email Address Obfuscation rewrites this public support link on
// every request. Accept only this exact reversible transform and only when the
// reconstructed bytes match the published source digest. No other HTML changes
// (including unexpected scripts, markup or addresses) are accepted.
export function verifyAccountHtml(bytes,expectedHash,label='Learner account asset differs: index.html'){
 if(digest(bytes)===expectedHash)return bytes;
 const address='support@kazu-no-tobira.com';
 const html=bytes.toString('utf8');
 const pattern=/<a href="\/cdn-cgi\/l\/email-protection#([a-f0-9]+)"><span class="__cf_email__" data-cfemail="([a-f0-9]+)">\[email&#160;protected\]<\/span><\/a>/g;
 const links=[...html.matchAll(pattern)];
 const script=/<script data-cfasync="false" src="\/cdn-cgi\/scripts\/[a-f0-9]{8}\/cloudflare-static\/email-decode\.min\.js"><\/script>(?=<\/body>)/g;
 const scripts=[...html.matchAll(script)];
 const decode=hex=>{
  if(hex.length!==2*(address.length+1)||!/^[a-f0-9]+$/.test(hex))return null;
  const b=Buffer.from(hex,'hex');
  return Buffer.from(b.subarray(1).map(x=>x^b[0])).toString('utf8');
 };
 if(links.length!==1||scripts.length!==1||decode(links[0][1])!==address||decode(links[0][2])!==address)throw Error(label);
 const original=Buffer.from(html.replace(pattern,'<a href="mailto:'+address+'">'+address+'</a>').replace(script,''));
 if(digest(original)!==expectedHash)throw Error(label);
 return original;
}

export function verifyLearnerAccountMode(account,mode){
  if(!account.includes('no-referrer')||!account.includes("form-action 'none'")||!account.includes('id="login-form"'))throw new Error('Learner account security or login form missing.');
  if(mode==='free-registration-test'){
    if(!account.includes('開発中・無料アカウント登録テスト')||!account.includes('data-screen="signup"')||!account.includes('id="signup-form"')||account.includes('data-invite-only="true"'))throw new Error('Approved free registration test form missing.');
  }else if(mode===undefined||mode==='invite-only'){
    if(!account.includes('招待制・開発者限定テスト')||!account.includes('data-invite-only="true"')||account.includes('data-screen="signup"'))throw new Error('Learner pilot must remain invite-only.');
  }else throw new Error('Unknown learner account mode.');
}

// Only a timeout, a dropped connection or a temporary server status is tried again.
// A wrong status, wrong bytes or a redirect fails at once.
const temporaryStatus=new Set([429,500,502,503,504]);
const fetchReason=error=>error?.name==='TimeoutError'||error?.name==='AbortError'?'timeout'
  :error?.name==='TypeError'&&!/redirect/i.test(String(error.cause?.message))?'network':undefined;

// Releases from C70 say which app pictures they carry; it must agree with the kind of build and,
// on the production host, be production. Older releases say nothing and carry the production set.
export function releaseAppEnvironment(version,hostname){
  const built=version.profile==='local-dev'?'dev':version.stagingVersion?'stg':'prod';
  if(version.appEnvironment===undefined){
    if(version.adminAppIconSha256!==undefined)throw new Error('Admin app icons without an app environment.');
    return undefined;
  }
  if(version.appEnvironment!==built||(hostname==='game.kazu-no-tobira.com'&&built!=='prod'))
    throw new Error('Wrong app environment for this release.');
  return built;
}

// Every file must be the pinned one; the manifest must be the one this code writes.
async function verifyApp(get,hashes,set,folder,environment,kind,appIcons){
  const names=[...Object.keys(set),'manifest.webmanifest'];
  if(Object.keys(hashes).length!==names.length)throw new Error('Incomplete app icon manifest.');
  for(const file of names){
    if(!/^[a-f0-9]{64}$/.test(hashes[file]??'') || (file in set && hashes[file]!==set[file]))throw new Error('Invalid app icon digest: '+folder+file);
    const data=Buffer.from(await (await get(folder+file)).arrayBuffer());
    if(digest(data)!==hashes[file])throw new Error('Published app icon differs: '+folder+file);
    appIcons.push({file:folder+file,data});
  }
  const webManifest=JSON.parse(appIcons.find(item=>item.file===folder+'manifest.webmanifest').data.toString('utf8'));
  if(environment!==undefined){
    if(JSON.stringify(webManifest)!==JSON.stringify(appManifest(environment,kind)))throw new Error('Invalid web app manifest');
  }else if(webManifest.name!=='数のトビラ'||webManifest.start_url!=='./'||!['192x192','512x512'].every(size=>webManifest.icons.some(icon=>icon.sizes===size&&icon.src==='icon-'+size.split('x')[0]+'.png')))throw new Error('Invalid web app manifest');
}

export function releaseClient(address,{accessCredentials,retryDelays=[1000,3000]}={}) {
  const base=new URL(address);
  // Machine credentials must never be sent to production, previews, loopback,
  // third-party origins, or a redirected request. No ambient credential lookup.
  const headers={'Cache-Control':'no-cache','Pragma':'no-cache'};
  if(accessCredentials!==undefined){
    if(base.href!=='https://test-game.kazu-no-tobira.com/')throw Error('Access credentials restricted to the exact game staging origin');
    const {clientId,clientSecret}=accessCredentials??{};
    if(typeof clientId!=='string'||typeof clientSecret!=='string'||!clientId||!clientSecret||/\s/.test(clientId)||/\s/.test(clientSecret))throw Error('Both staging Access credentials are required');
    headers['CF-Access-Client-Id']=clientId;
    headers['CF-Access-Client-Secret']=clientSecret;
  }
  if ((base.protocol!=='https:' && !(base.protocol==='http:' && base.hostname==='127.0.0.1')) ||
      base.username || base.password || base.search || base.hash || !base.pathname.endsWith('/')) {
    throw new Error('Use an HTTPS or loopback site base URL ending in /.');
  }
  const cacheBust=crypto.randomUUID();
  async function get(path,bust=true) {
    const url=new URL(path,base);
    if (url.origin!==base.origin || !url.pathname.startsWith(base.pathname)) throw new Error('Entry escaped the site base.');
    if(bust)url.searchParams.set('release',cacheBust);
    for(let attempt=0;;attempt++){
      let failure;
      try{
        const response=await fetch(url,{cache:'no-store',headers,redirect:'error',signal:AbortSignal.timeout(7000)});
        if(response.ok){
          // Read the body here so that a timeout while downloading is tried again too.
          const body=await response.arrayBuffer();
          return new Response(body,{status:response.status,headers:response.headers});
        }
        failure=Object.assign(new Error('HTTP '+response.status+' for '+url.pathname),{reason:'http '+Number(response.status),temporary:temporaryStatus.has(response.status)});
      }catch(error){
        const reason=fetchReason(error);
        const message=accessCredentials!==undefined?'Authenticated staging fetch failed for '+url.pathname
          :'Fetch failed for '+url.pathname+': '+(error.cause?.message??error.message);
        failure=Object.assign(new Error(message,accessCredentials!==undefined?undefined:{cause:error}),{reason:reason??'fetch',temporary:Boolean(reason)});
      }
      if(!failure.temporary||attempt>=retryDelays.length)throw failure;
      await new Promise(resolve=>setTimeout(resolve,retryDelays[attempt]));
    }
  }
  let manifestHeaders={};
  const rawManifest=async()=>{
    const response=await get('version.json');
    manifestHeaders=Object.fromEntries(['server','cf-cache-status','age','cache-control','etag','x-cache','via'].map(name=>[name,response.headers.get(name)]));
    return response.json();
  };
  // Authenticated responses are untrusted. Never propagate their text, paths,
  // headers, parser errors or causes into diagnostics in this mode.
  // The step and the reason are fixed words of this file, never anything received.
  let step='manifest';
  const safe=async(label,operation)=>{
    step='manifest';
    try{return await operation();}
    catch(error){if(accessCredentials!==undefined)throw Error('Authenticated staging '+label+' failed (step: '+step+', reason: '+(error?.reason??'check')+')');throw error;}
  };
  const manifest=()=>safe('manifest verification',rawManifest);
  const verify=async(sha,profile,expectedReleaseVersion)=>{
    if (!fullSha.test(sha) || (profile && profile!=='ui-preview')) throw new Error('Invalid expected release.');
    const version=await manifest();
    if (version.version!==sha || (profile && version.profile!==profile)) {
      const received=fullSha.test(version.version)?version.version:'invalid SHA';
      const receivedRelease=isReleaseVersion(version.releaseVersion)?version.releaseVersion:'unknown';
      const receivedProfile=['ui-preview','production'].includes(version.profile)?version.profile:'unknown';
      throw new Error('Version manifest differs from the requested release. Expected '+sha+' / '+(profile??'any profile')+'; received '+received+' / '+receivedRelease+' / '+receivedProfile+'; HTTP '+JSON.stringify(manifestHeaders));
    }
    if(version.releaseVersion!==undefined&&!isReleaseVersion(version.releaseVersion))throw new Error('Invalid public Semantic Version.');
    if(expectedReleaseVersion!==undefined&&version.releaseVersion!==expectedReleaseVersion)throw new Error('Public Semantic Version differs from expected release.');
    step='page';
    const index=Buffer.from(await (await get('')).arrayBuffer());
    const html=index.toString('utf8');
    const appEnvironment=releaseAppEnvironment(version,base.hostname);
    if (!html.includes('<title>'+appName(appEnvironment??'prod','game')+'</title>')) throw new Error('The site entry has the wrong title.');
    const script=html.match(/<script\b[^>]*\bsrc="([^"]*\/_expo\/static\/js\/web\/[^"]+\.js)"/)?.[1];
    const entry=script && new URL(script,base);
    if (!entry || entry.origin!==base.origin || !entry.pathname.startsWith(base.pathname)) throw new Error('The Expo entry script was not found.');
    const rawEntryPath=entry.pathname.slice(base.pathname.length);
    const entryPath=base.pathname==='/' ? rawEntryPath.replace(/^kazu-no-tobira\//,'') : rawEntryPath;
    if (!/^_expo\/static\/js\/web\/[A-Za-z0-9._-]+\.js$/.test(entryPath)) throw new Error('Unexpected path for the Expo entry.');
    step='app-script';
    const bundle=Buffer.from(await (await get(script)).arrayBuffer());
    const js=bundle.toString('utf8');
    if (!js.includes(sha) || (profile && !js.includes('kazu-sample-only-preview'))) throw new Error('The served app bundle differs from the requested release.');
    if(version.releaseVersion!==undefined&&!js.includes(version.releaseVersion))throw new Error('Public Semantic Version missing from game bundle.');
    if (version.preschoolPlushPixelV2 === true &&
        !js.includes('preschool-plush-pixel-v2')) {
      throw new Error('The public bundle is missing the preschool pixel map view.');
    }
    if(version.preschoolFantasyTownV1===true&&!js.includes('preschool-fantasy-town-v1'))throw new Error('Missing published fantasy plush town map');
    if (version.toyIslandPixelV1 === true &&
        !js.includes('toy-island-pixel-v1')) {
      throw new Error('The public bundle is missing the grade-one toy pixel map.');
    }
    if (version.allIslandPixelThemesV1 === true &&
        !js.includes('all-16-island-pixel-themes-v1')) {
      throw new Error('The public bundle is missing the shared all-island pixel renderer.');
    }
    if (profile && (version.indexSha256!==digest(index) || version.entrySha256!==digest(bundle))) {
      throw new Error('The sample HTML or JavaScript differs from the verified build.');
    }
    step='art-review';
    let artReview;
    if(version.wildlifeReviewSha256!==undefined){
      const review=Buffer.from(await (await get('art-review/')).arrayBuffer());
      if(digest(review)!==version.wildlifeReviewSha256)throw new Error('The wildlife review differs from the verified artwork.');
      artReview=review;
    }
    // The currently approved title illustrations are content-addressed Expo assets.
    // Older manifests list only the desktop illustration hash; retain the exact
    // approved portrait and the legacy world maps as well in recovery snapshots.
    step='title-assets';
    const extraAssets=[];
    if(version.approvedEulerHeroSha256!==undefined){
      const approvedDesktop='1cc48410896328e54df0af7b3ab857cfa465d3894695c79b05269353d525eeef';
      if(version.approvedEulerHeroSha256!==approvedDesktop)throw Error('Unapproved title illustration manifest');
      const titleAssets=[
        [/uri:"([^"]*\/euler-math-title\.[a-f0-9]{32}\.png)"/g,approvedDesktop],
        ...(js.includes('kazu-title-portrait-20261203')?[[/uri:"([^"]*\/kazu-title-portrait-20261203\.[a-f0-9]{32}\.webp)"/g,'98b77117d5091f3f7db90f657452b4a3c41f79c985e81e9d71265901eef64085']]:[])
      ];
      for(const [pattern,hash] of titleAssets){
        const uris=[...new Set([...js.matchAll(pattern)].map(m=>m[1]))];
        if(uris.length!==1)throw Error('Missing or ambiguous approved title asset URI');
        const uri=new URL(uris[0],base);
        if(uri.origin!==base.origin||!uri.pathname.startsWith(base.pathname)||uri.search||uri.hash)throw Error('Title asset escaped the site base');
        const raw=uri.pathname.slice(base.pathname.length);
        const file=base.pathname==='/'?raw.replace(/^kazu-no-tobira\//,''):raw;
        if(!/^assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9._-]+\.(?:png|webp)$/.test(file))throw Error('Unexpected title asset path');
        const data=Buffer.from(await (await get(uris[0])).arrayBuffer());
        if(digest(data)!==hash)throw Error('Approved recovery asset differs: '+file);
        extraAssets.push({file,data});
      }
      if(version.responsiveWorldMapSha256!==undefined){
        for(const [file,hash] of [
          ['world-map-approved-20261122.png','5e91554bc4de79192d5a1b04994149e866c7c8e1b0f17963dc21f9cc88cddc2c'],
          ['world-map-rich-20261123.png','7f2573fe2850e626012d6d36c65d665e1e9a820d9f8ed2762663418abdfe564c']
        ]){
          const data=Buffer.from(await (await get(file)).arrayBuffer());
          if(digest(data)!==hash)throw Error('Approved recovery asset differs: '+file);
          extraAssets.push({file,data});
        }
      }
    }
    // Validate the original AVIF on previous releases, and the new exact PNG
    // on updated releases. This also allows recovery snapshots during migration.
    step='world-map';
    let approvedMap;
    if(version.approvedWorldMapSha256!==undefined){
      if(!/^[a-f0-9]{64}$/.test(version.approvedWorldMapSha256))
        throw new Error('The approved world map digest is invalid.');
      const imageFile=js.includes('world-map-rich-20261123.png')?'world-map-rich-20261123.png':
        js.includes('world-map-approved-20261122.png')?'world-map-approved-20261122.png':
        js.includes('world-map-approved.png')?'world-map-approved.png':
        js.includes('world-map-approved.avif')?'world-map-approved.avif':null;
      if(!imageFile)throw new Error('The game bundle does not use the approved world map.');
      const art=Buffer.from(await (await get(imageFile)).arrayBuffer());
      const valid=imageFile.endsWith('.png')
        ?art.subarray(0,8).toString('hex')==='89504e470d0a1a0a'
        :art.subarray(4,12).toString('ascii')==='ftypavif';
      if(!valid||digest(art)!==version.approvedWorldMapSha256)
        throw new Error('The published 16-island world map differs from the approved asset.');
      approvedMap={file:imageFile,data:art};
    }
    step='responsive-maps';
    const responsiveMaps=[];
    if(version.responsiveWorldMapSha256!==undefined){
      const hashes=version.responsiveWorldMapSha256;
      const approvedSet=[[...responsiveWorldMapAssets,...layeredWorldMapAssets],responsiveWorldMapAssets,previousDecember3WorldMapAssets,previousFinalParchmentWorldMapAssets,previousParchmentWorldMapAssets,previousResponsiveWorldMapAssets].find(set=>Object.keys(hashes).length===set.length && set.every(spec=>hashes[spec.filename]===spec.sha256));
      if(!approvedSet)throw new Error('Incomplete or unapproved responsive map manifest.');
      for(const spec of approvedSet){
        if(hashes[spec.filename]!==spec.sha256 || !js.includes(spec.filename))throw new Error('Invalid responsive map manifest or bundle: '+spec.filename);
        const data=verifyResponsiveWorldMap(Buffer.from(await (await get(spec.filename)).arrayBuffer()),spec);
        responsiveMaps.push({file:spec.filename,data});
      }
    }
    // For the 4,300-question public trial, verify that each of the 43 data
    // files is actually accessible at the hosted site, not merely in GitHub.
    if (version.pixelSceneryV2 === true &&
        (!js.includes('island-scenery-') || !js.includes('labyrinth-stone-walls'))) {
      throw new Error('The public bundle is missing the new themed scenery.');
    }
    step='title-music';
    let approvedTitleMusic;
    if(version.approvedTitleMusicSha256!==undefined){
      const file='title-infinity-v3.flac';
      if(version.approvedTitleMusicSha256!=='1a7afff5e8836510a138ae611308a481aef5543b4b25643b22b80d572b65a1aa' || !js.includes(file))
        throw new Error('Approved title BGM manifest or game bundle is invalid.');
      const data=Buffer.from(await (await get(file)).arrayBuffer());
      if(data.length!==6633014 || data.subarray(0,4).toString('ascii')!=='fLaC' || digest(data)!==version.approvedTitleMusicSha256)
        throw new Error('Published title BGM differs from approved asset.');
      approvedTitleMusic={file,data};
    }
    step='question-banks';
    const publishedBanks=[];
    if (version.bankSha256 !== undefined) {
      const entries=Object.entries(version.bankSha256);
      if (entries.length!==43 || version.publishedBankQuestions!==4300) {
        throw new Error('The hosted public bank manifest is incomplete.');
      }
      for (let offset=0;offset<entries.length;offset+=8) {
        await Promise.all(entries.slice(offset,offset+8).map(async([file,hash])=>{
          if(!/^(?:e1|sage)\.[a-z0-9]+\.v1\.json$/.test(file) ||
             !/^[a-f0-9]{64}$/.test(hash)) {
            throw new Error('Unexpected public bank file or digest.');
          }
          const data=Buffer.from(await (await get('question-banks/'+file)).arrayBuffer());
          if (digest(data)!==hash)throw new Error('The published question bank differs: '+file);
          publishedBanks.push({file,data});
          const bank=JSON.parse(data.toString('utf8'));
          if(bank.stageId!==file.slice(0,-'.v1.json'.length)||
             !Array.isArray(bank.questions)||bank.questions.length!==100||
             new Set(bank.questions.map(q=>q.id)).size!==100) {
            throw new Error('The published bank has invalid questions: '+file);
          }
        }));
      }
    }
    step='app-icons';
    const appIcons=[];
    if(version.approvedAppIconSha256!==undefined){
      const hashes=version.approvedAppIconSha256;
      // The production game accepts only the approved sets; test and development, their own one.
      const sets=appEnvironment===undefined?[approvedAppIconAssets,previousApprovedAppIconAssets]
        :appEnvironment==='prod'?[approvedAppIconAssets]:[environmentAppIconSets[appEnvironment+'-game']];
      const approvedSet=sets.find(set=>Object.entries(set).every(([file,hash])=>hashes[file]===hash));
      if(!approvedSet)throw new Error('Unapproved or mixed app icon set.');
      await verifyApp(get,hashes,approvedSet,'',appEnvironment,'game',appIcons);
      for(const file of ['favicon.ico','icon-192.png','icon-180.png','manifest.webmanifest']){
        if(!html.includes('href="'+base.pathname+file+'"')&&!html.includes('href="./'+file+'"')&&!(base.pathname==='/'&&html.includes('href="/kazu-no-tobira/'+file+'"')))throw new Error('Missing icon link: '+file);
      }
    }else if(appEnvironment!==undefined)throw new Error('Missing app icons.');
    step='admin';
    let admin;
    if (version.adminSha256 !== undefined) {
      admin = Buffer.from(await (await get('admin/')).arrayBuffer());
      if (digest(admin) !== version.adminSha256 ||
          !admin.toString('utf8').includes('src="' + script + '"') ||
          !js.includes('/kazu-no-tobira/admin')) throw new Error('The admin route differs from the verified build.');
    }
    step='admin-app';
    if(appEnvironment!==undefined && (admin!==undefined || version.adminAppIconSha256!==undefined)){
      if(admin===undefined || version.adminAppIconSha256===undefined)throw new Error('Incomplete admin app.');
      await verifyApp(get,version.adminAppIconSha256,environmentAppIconSets[appEnvironment+'-admin'],'admin/',appEnvironment,'admin',appIcons);
      for(const file of ['favicon.ico','icon-192.png','icon-180.png','manifest.webmanifest']){
        if(!admin.toString('utf8').includes('href="./'+file+'"'))throw new Error('Missing admin icon link: '+file);
      }
    }
    step='account';
    const learnerAccountFiles=[];
    if(version.learnerAccountSha256!==undefined){
      const names=['index.html','account.css','screen.mjs','client.mjs'];
      const hashes=version.learnerAccountSha256;
      if(Object.keys(hashes).length!==names.length)throw new Error('Incomplete learner account manifest.');
      for(const file of names){
        if(!/^[a-f0-9]{64}$/.test(hashes[file]??''))throw new Error('Invalid learner account hash.');
        const received=Buffer.from(await (await get(file==='index.html'?'account/':'account/'+file)).arrayBuffer());
        const data=file==='index.html'?verifyAccountHtml(received,hashes[file]):received;
        if(digest(data)!==hashes[file])throw new Error('Learner account asset differs: '+file);
        learnerAccountFiles.push({file,data});
      }
      const account=learnerAccountFiles[0].data.toString('utf8');
      verifyLearnerAccountMode(account,version.learnerAccountMode);
      if(version.learnerAccountVersioned===true){
        const prefix='account/'+sha+'/';
        // Verify the exact URLs opened by the actual title popup, not just
        // cache-busted copies of the root account page.
        for(const query of ['?modal=1','?modal=1&register=1']){
          const data=verifyAccountHtml(Buffer.from(await (await get(prefix+query,false)).arrayBuffer()),hashes['index.html'],'Account popup HTML differs: '+query);
          verifyLearnerAccountMode(data.toString('utf8'),version.learnerAccountMode);
        }
        for(const file of ['account.css','screen.mjs','client.mjs']){
          const data=Buffer.from(await (await get(prefix+file,false)).arrayBuffer());
          if(digest(data)!==hashes[file])throw new Error('Versioned account asset differs: '+file);
        }
        if(!account.includes('ver. '+(version.releaseVersion??sha.slice(0,8))+'</p>'))throw new Error('Account version label missing.');
      }else if(version.learnerAccountVersioned!==undefined)throw new Error('Invalid account version route flag.');
    }
    return {version,index,entryPath,bundle,admin,approvedMap,responsiveMaps,publishedBanks,approvedTitleMusic,appIcons,learnerAccountFiles,artReview,extraAssets};
  };
  return {manifest,verify:(...args)=>safe('asset verification',()=>verify(...args))};
}

if (import.meta.main) {
  const [address,sha,profile]=process.argv.slice(2);
  const {version}=await releaseClient(address).verify(sha,profile,sha===process.env.GITHUB_SHA?RELEASE_VERSION:undefined);
  console.log('Verified Web manifest and app bundle at '+(version.releaseVersion??sha)+' ('+sha+')');
}
