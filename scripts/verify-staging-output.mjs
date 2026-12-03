// Run after a staging build and BEFORE Cloudflare publishes its output.
import { readdirSync, readFileSync, lstatSync, realpathSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
const target=process.argv[2];
if(!target || process.argv.length!==3) throw new Error('Usage: node scripts/verify-staging-output.mjs <output-directory>');
if(process.env.CF_PAGES_BRANCH!=='staging') throw new Error('Only the staging branch can publish this output.');
const root=realpathSync(target);
if(root===realpathSync('.')) throw new Error('Refusing to publish repository root.');
const blocked=['jxitjcfgavemddlbygzx','sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT','game.kazu-no-tobira.com','saaaaayan.github.io','kazu-no-tobira.pages.dev'];
const allowed='https://tigjrzwwnqzqmwduaubm.supabase.co';
let hasBackend=false, hasOrigin=false;
const issues=[];
function visit(dir){
 for(const name of readdirSync(dir)){
  const file=join(dir,name), st=lstatSync(file);
  if(st.isSymbolicLink()) throw new Error('Symlink in output: '+relative(root,file));
  if(st.isDirectory()){visit(file);continue;}
  if(!st.isFile()) throw new Error('Unexpected output entry: '+relative(root,file));
  if(!/\.(?:html?|[cm]?js|css|json|map|svg|txt|xml|webmanifest)$/i.test(name)&&!/^_(?:headers|redirects|routes\.json)$/.test(name))continue;
  const raw=readFileSync(file,'utf8').toLowerCase();
  // The staging game host contains the production hostname as a suffix.
  const body=raw.replaceAll('test-game.kazu-no-tobira.com','');
  for(const value of blocked)if(body.includes(value.toLowerCase()))issues.push(relative(root,file)+': '+value);
  for(const host of raw.matchAll(/https?:\/\/([a-z0-9-]+)\.supabase\.co\b/g))if(host[1]!=='tigjrzwwnqzqmwduaubm')issues.push(relative(root,file)+': unexpected Supabase project');
  hasBackend ||= raw.includes(allowed);
  hasOrigin ||= raw.includes('https://test-game.kazu-no-tobira.com');
 }
}
visit(root);
if(issues.length)throw new Error('Blocked production references:\n'+issues.slice(0,30).join('\n'));
if(!hasBackend||!hasOrigin)throw new Error('Staging backend or game origin missing; refusing release.');
if(!lstatSync(join(root,'index.html')).isFile())throw new Error('Missing game entry.');
// HTTP policy supplements the source scan; it cannot be loosened by a meta CSP.
const headers=join(root,'_headers');
if(existsSync(headers))throw new Error('Existing _headers requires review before enabling staging policy.');
writeFileSync(headers,"/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n  Content-Security-Policy: connect-src 'self' "+allowed+"; form-action 'self'; object-src 'none'; base-uri 'self'\n");
console.log('Staging game output isolation checks passed.');
