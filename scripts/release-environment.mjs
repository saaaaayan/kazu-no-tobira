// One public build is used for both environments. Staging changes only these public coordinates.
import {readdirSync,readFileSync,lstatSync,realpathSync} from 'node:fs';
import {basename,join,relative,sep} from 'node:path';
import {createHash} from 'node:crypto';
export const coordinates=[
 ['jxitjcfgavemddlbygzx','tigjrzwwnqzqmwduaubm'],
 ['sb_publishable_RS7TMRvjDnDhUpxlKBJ3sA_-hmDryOT','sb_publishable_ZeDCttz4ZTTl92ZiXh-TOw_4WavvxsD'],
 ['game.kazu-no-tobira.com','test-game.kazu-no-tobira.com'],
 ['saaaaayan.github.io','test-game.kazu-no-tobira.com'],
 ['kazu-no-tobira.pages.dev','test.kazu-no-tobira.com'],
 ['https://www.kazu-no-tobira.com','https://test.kazu-no-tobira.com'],
 ['https://kazu-no-tobira.com','https://test.kazu-no-tobira.com']
];
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const map=new Map(coordinates);
const pattern=new RegExp(coordinates.map(([s])=>escape(s)).join('|'),'g');
export const stagingText=s=>s.replace(pattern,v=>map.get(v));
// Path rules below are written with '/', so normalize Windows separators before matching.
export const posixPath=p=>p.split(sep).join('/');
export const textFile=p=>/\.(?:html?|[cm]?js|css|json|map|svg|txt|xml|webmanifest)$/i.test(p)||/^_(?:headers|redirects|routes\.json)$/.test(basename(p));
export function walk(root){
 root=realpathSync(root);
 if(root===realpathSync('.'))throw Error('Refusing repository root');
 const paths=[];
 function visit(dir){for(const name of readdirSync(dir)){const path=join(dir,name),st=lstatSync(path);
 if(st.isSymbolicLink())throw Error('Public symlink: '+relative(root,path));
 if(st.isDirectory())visit(path);else if(st.isFile())paths.push(path);else throw Error('Unexpected entry');}}
 visit(root);return paths.sort();
}
export function immutableInventory(root){
 return Object.fromEntries(walk(root).filter(p=>!textFile(p)||posixPath(p).includes('/question-banks/')).map(p=>[posixPath(relative(root,p)),createHash('sha256').update(readFileSync(p)).digest('hex')]));
}
export function verifyProduction(root){
 const forbidden=[...new Set(coordinates.map(x=>x[1])),'kazu-staging-banner','staging-environment.css','staging-environment.js','kazu-no-tobira-game-test'];
 const paths=walk(root);
 const errors=[];
 for(const p of paths){const name=posixPath(relative(root,p));
 if(/(?:^|\/)(?:\.git|\.github|scripts|tests|docs|staging-url-check|node_modules)(?:\/|$)/.test(name)||name==='staging-environment.css')errors.push(name+': private or staging file');
 if(!textFile(p))continue;
 const text=readFileSync(p,'utf8').toLowerCase();
 for(const f of forbidden)if(text.includes(f.toLowerCase()))errors.push(name+': staging coordinate or marker');
 }
 const manifest=JSON.parse(readFileSync(join(root,'version.json'),'utf8'));
 if(!/^[0-9a-f]{40}$/.test(manifest.version)||!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:[-+][0-9A-Za-z.+-]+)?$/.test(manifest.releaseVersion)||!['ui-preview','production'].includes(manifest.profile)||manifest.stagingVersion)errors.push('Invalid production manifest');
 if(errors.length)throw Error('Production artifact rejected:\n'+errors.slice(0,30).join('\n'));
 return manifest;
}
