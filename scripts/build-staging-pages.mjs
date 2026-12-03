// Staging-only wrapper around the approved v0.1.4 Pages build.
// The production sources, art and question banks remain unchanged.
// Only public environment coordinates in generated text artifacts are replaced.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,readdirSync,lstatSync,existsSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve('.expo/pages-staging');
if(process.env.CF_PAGES_BRANCH!=='staging')throw Error('Staging deployment only.');
if(!/^24\./.test(process.versions.node))throw Error('Use Node 24 for the existing production build.');
const stagingKey="sb_publishable_ZeDCttz4ZTTl92ZiXh-TOw_4WavvxsD";
const replacements=[
 ['jxitjcfgavemddlbygzx','tigjrzwwnqzqmwduaubm'],
 ['sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT',stagingKey],
 ['game.kazu-no-tobira.com','test-game.kazu-no-tobira.com'],
 ['saaaaayan.github.io','test-game.kazu-no-tobira.com'],
 ['kazu-no-tobira.pages.dev','test.kazu-no-tobira.com'],
 ['https://www.kazu-no-tobira.com','https://test.kazu-no-tobira.com'],
 ['https://kazu-no-tobira.com','https://test.kazu-no-tobira.com'],
];
// Replace simultaneously, so a replacement cannot itself be replaced.
const escape=s=>s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
const map=new Map(replacements);
const pattern=new RegExp(replacements.map(([s])=>escape(s)).join('|'),'g');
const rewrite=s=>s.replace(pattern,v=>map.get(v));
const node=(script,...args)=>execFileSync(process.execPath,[script,...args],{stdio:'inherit'});
node('scripts/verify-approved-baseline.mjs');
execFileSync('pnpm',['typecheck'],{stdio:'inherit'});
execFileSync('pnpm',['test'],{stdio:'inherit'});
if(existsSync(root))throw Error('Staging output directory must be empty.');
node('scripts/export-ui-preview.mjs',root,'--pages');
function visit(dir){
 for(const name of readdirSync(dir)){
  const path=join(dir,name),stat=lstatSync(path);
  if(stat.isSymbolicLink())throw Error('Unexpected output symlink');
  if(stat.isDirectory()){visit(path);continue;}
  if(!stat.isFile())throw Error('Unexpected output file');
  if(!/\.(?:html?|[cm]?js|css|json|map|svg|txt|xml|webmanifest)$/i.test(name))continue;
  // Question data and image bytes must stay exactly as in the approved build.
  if(path.includes('/question-banks/'))continue;
  const before=readFileSync(path,'utf8'),after=rewrite(before);
  if(before!==after)writeFileSync(path,after);
 }
}
visit(root);
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
function refreshManifest(dir){
 const file=join(dir,'version.json'),manifest=JSON.parse(readFileSync(file,'utf8'));
 const scripts=readdirSync(join(dir,'_expo/static/js/web')).filter(n=>n.endsWith('.js'));
 if(scripts.length!==1||manifest.profile!=='ui-preview')throw Error('Unexpected game release manifest');
 manifest.indexSha256=digest(join(dir,'index.html'));
 manifest.entrySha256=digest(join(dir,'_expo/static/js/web',scripts[0]));
 if(manifest.adminSha256)manifest.adminSha256=digest(join(dir,'admin/index.html'));
 for(const name of Object.keys(manifest.learnerAccountSha256??{}))manifest.learnerAccountSha256[name]=digest(join(dir,'account',name));
 if(manifest.wildlifeReviewSha256)manifest.wildlifeReviewSha256=digest(join(dir,'art-review/index.html'));
 writeFileSync(file,JSON.stringify(manifest)+'\n');
}
refreshManifest(root);
refreshManifest(join(root,'kazu-no-tobira'));
node('scripts/verify-staging-output.mjs',root);
console.log('Staging artifact built; live authentication, API and visual parity still require verification.');
