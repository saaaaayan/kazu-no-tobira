// Staging-only wrapper around the common Pages build.
// The production sources, art and question banks remain unchanged.
// Only public environment coordinates in generated text artifacts are replaced.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,readdirSync,lstatSync,existsSync,rmSync,cpSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve('.expo/pages-staging');
if(process.env.CF_PAGES_BRANCH!=='staging')throw Error('Staging deployment only.');
if(!/^24\./.test(process.versions.node))throw Error('Use Node 24 for the existing production build.');
import {stagingText as rewrite,verifyProduction,immutableInventory,posixPath} from './release-environment.mjs';
import {stagingBannerScript,stagingBannerAssets} from './staging-banner.mjs';
import {installAdminAppIcons,installApprovedAppIcons} from './approved-app-icons.mjs';

const node=(script,...args)=>execFileSync(process.execPath,[script,...args],{stdio:'inherit'});
node('scripts/verify-approved-baseline.mjs');
execFileSync('pnpm',['typecheck'],{stdio:'inherit'});
execFileSync('pnpm',['test'],{stdio:'inherit'});
if(existsSync(root))throw Error('Staging output directory must be empty.');
node('scripts/export-ui-preview.mjs',root,'--pages');
// Verify the production-ready artifact before applying staging-only settings.
const productionManifest=verifyProduction(root);
const originalInventory=immutableInventory(root);
if(process.env.REHEARSE_PRODUCTION_RELEASE==='true'){
 const rehearsal=resolve('.expo/pages-production-rehearsal');
 if(existsSync(rehearsal))throw Error('Production rehearsal directory must be empty');
 cpSync(root,rehearsal,{recursive:true,errorOnExist:true,force:false});
 verifyProduction(rehearsal);
}
function visit(dir){
 for(const name of readdirSync(dir)){
  const path=join(dir,name),stat=lstatSync(path);
  if(stat.isSymbolicLink())throw Error('Unexpected output symlink');
  if(stat.isDirectory()){visit(path);continue;}
  if(!stat.isFile())throw Error('Unexpected output file');
  if(!/\.(?:html?|[cm]?js|css|json|map|svg|txt|xml|webmanifest)$/i.test(name))continue;
  // Question data and image bytes must stay exactly as in the approved build.
  if(posixPath(path).includes('/question-banks/'))continue;
  const before=readFileSync(path,'utf8'),after=rewrite(before);
  if(before!==after)writeFileSync(path,after);
 }
}
visit(root);
// Add a visible, noninteractive environment strip outside the React root.
// The separate CSS file also works with the account page's strict CSP.
const stagingCommit=execFileSync('git',['rev-parse','--short=8','HEAD'],{encoding:'utf8'}).trim();
const stagingRun=process.env.GITHUB_RUN_NUMBER??'0';
if(!/^[0-9a-f]{8,40}$/.test(stagingCommit)||!/^\d+$/.test(stagingRun))throw Error('Invalid staging build identifier');
const baseRelease=JSON.parse(readFileSync(join(root,'version.json'),'utf8')).releaseVersion;
if(!/^\d+\.\d+\.\d+$/.test(baseRelease))throw Error('Invalid staging release version');
const stagingVersion=baseRelease;
const banner='<div id="kazu-staging-banner" data-environment-strip role="note">テスト環境 ／ ver. '+stagingVersion+'</div>';
// Only the top-level browsing context owns the environment strip.
const bannerCss='#kazu-staging-banner,.kazu-staging-dialog-banner{box-sizing:border-box;position:sticky;top:0;z-index:2147483647;flex:0 0 32px;min-height:32px;width:100%;background:#9a3412;color:#fff;font:700 14px/32px system-ui,sans-serif;text-align:center;letter-spacing:.06em;border-bottom:1px solid #fbbf24;pointer-events:none}.kazu-staging-dialog-banner{display:block;height:32px}.kazu-staging-dialog-banner[hidden]{display:none!important}dialog[data-kazu-staging-fullscreen]>iframe{height:calc(100% - 32px)!important}body.kazu-staging-game{display:flex!important;flex-direction:column!important}body.kazu-staging-game>#root{flex:1 1 0%!important;min-height:0!important;height:auto!important}';
writeFileSync(join(root,'staging-environment.css'),bannerCss);
writeFileSync(join(root,'staging-environment.js'),stagingBannerScript);
const bannerAssets=stagingBannerAssets(stagingCommit);
function addEnvironmentBanner(dir){
 for(const name of readdirSync(dir)){
  const path=join(dir,name),stat=lstatSync(path);
  if(stat.isDirectory()){addEnvironmentBanner(path);continue;}
  if(!/\.html$/i.test(name))continue;
  let html=readFileSync(path,'utf8');
  // The approved art-review atlas intentionally omits optional HTML head/body tags.
  // Normalize only this known document, leaving every sprite and its styling intact.
  if(posixPath(path).endsWith('/art-review/index.html')&&!/<\/head>/i.test(html)){
   if(!/<html\b[^>]*>/i.test(html)||!/<main\b/i.test(html)||!/<\/html>/i.test(html))throw Error('Unexpected art-review page shell');
   html=html.replace(/<html\b[^>]*>/i,tag=>tag+'<head>').replace(/<main\b/i,'</head><body><main').replace(/<\/html>/i,'</body></html>');
  }
  if(!/<\/head>/i.test(html)||!/<body(?:\s[^>]*)?>/i.test(html))throw Error('Missing page shell for staging marker: '+path);
  html=html.replace(/<\/head>/i,bannerAssets.link+'</head>');
  const gamePage=path===join(root,'index.html')||path===join(root,'kazu-no-tobira/index.html');
  html=html.replace(/<body(?:\s[^>]*)?>/i,tag=>{
   if(gamePage)tag=/\bclass\s*=\s*["']/i.test(tag)?tag.replace(/\bclass\s*=\s*(["'])/i,(_match,quote)=>'class='+quote+'kazu-staging-game '):tag.replace(/>$/,' class="kazu-staging-game">');
   return tag+banner+bannerAssets.script;
  });
  if(gamePage&&!html.includes('kazu-staging-game'))throw Error('Unexpected game body markup');
  writeFileSync(path,html);
 }
}
addEnvironmentBanner(root);
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
function refreshManifest(dir){
 const file=join(dir,'version.json'),manifest=JSON.parse(readFileSync(file,'utf8'));
 const scripts=readdirSync(join(dir,'_expo/static/js/web')).filter(n=>n.endsWith('.js'));
 if(scripts.length!==1||manifest.profile!=='ui-preview')throw Error('Unexpected game release manifest');
 manifest.stagingVersion=stagingVersion;
 manifest.stagingBuild={run:stagingRun,commit:stagingCommit};
 manifest.indexSha256=digest(join(dir,'index.html'));
 manifest.entrySha256=digest(join(dir,'_expo/static/js/web',scripts[0]));
 if(manifest.adminSha256)manifest.adminSha256=digest(join(dir,'admin/index.html'));
 for(const name of Object.keys(manifest.learnerAccountSha256??{}))manifest.learnerAccountSha256[name]=digest(join(dir,'account',name));
 if(manifest.wildlifeReviewSha256)manifest.wildlifeReviewSha256=digest(join(dir,'art-review/index.html'));
 writeFileSync(file,JSON.stringify(manifest)+'\n');
}
refreshManifest(root);
refreshManifest(join(root,'kazu-no-tobira'));
if(JSON.stringify(immutableInventory(root))!==JSON.stringify(originalInventory))throw Error('Staging modified a shared image, binary or question bank.');
// Only after the check above: the test site swaps in its own app pictures and names (C70),
// exact pinned files, so that an installed test app is told apart from the production one.
for(const dir of [root,join(root,'kazu-no-tobira')]){
 const file=join(dir,'version.json'),manifest=JSON.parse(readFileSync(file,'utf8'));
 manifest.approvedAppIconSha256=installApprovedAppIcons(dir,'/kazu-no-tobira/','stg');
 manifest.adminAppIconSha256=installAdminAppIcons(dir,'stg');
 manifest.appEnvironment='stg';
 writeFileSync(file,JSON.stringify(manifest)+'\n');
 refreshManifest(dir);
}
if(productionManifest.releaseVersion!==baseRelease)throw Error('Environment release version mismatch');
node('scripts/verify-staging-output.mjs',root);
console.log('Staging artifact built; live authentication, API and visual parity still require verification.');
