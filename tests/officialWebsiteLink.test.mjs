import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('official website is a real fixed HTTPS link with an independent new tab',()=>{
 const home=read('src/components/AdventureHome.tsx');
 assert.match(home,/const OFFICIAL_WEBSITE_URL = 'https:\/\/kazu-no-tobira\.com\/';/);
 assert.match(home,/<a href=\{OFFICIAL_WEBSITE_URL\} target="_blank" rel="noopener noreferrer"/);
 assert.doesNotMatch(home,/window\.open\(OFFICIAL_WEBSITE_URL/);
 assert.match(home,/await Linking.openURL\(OFFICIAL_WEBSITE_URL\)/);
});
test('only normal adventure frame permits new independent tabs; preparation stays restricted',()=>{
 const screen=read('account/screen.mjs');
 const start=screen.indexOf('async function launchPlayer(');
 assert.ok(start>=0);
 assert.match(screen.slice(start),/frame\.setAttribute\('sandbox','allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox'\)/);
 assert.match(screen.slice(0,start),/frame\.setAttribute\('sandbox','allow-scripts allow-same-origin'\)/);
 assert.doesNotMatch(screen.slice(0,start),/allow-popups/);
 assert.doesNotMatch(screen,/allow-top-navigation|allow-forms/);
});
