import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const screen=fs.readFileSync(new URL('../account/screen.mjs',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../account/index.html',import.meta.url),'utf8');

test('begin again is inside each player\'s edit screen, not in the guardian menu',()=>{
  const menu=html.slice(html.indexOf('<section id="parent-menu"'),html.indexOf('<section id="add-player"'));
  assert.ok(menu&&!menu.includes('最初からやり直す'));
  const start=html.indexOf('<section id="edit-player"'),edit=html.slice(start,html.indexOf('<section id="delete-player"'));
  assert.ok(edit.indexOf('id="open-restart"')>edit.indexOf('id="birth-date-form"'),'kept apart below the other changes');
  assert.match(screen,/byId\('restart-settings'\)\.hidden=!\(player\.relation!==null&&player\.state==='active'&&!player\.start_pending\)/);
  assert.match(screen,/byId\('open-restart'\)\.textContent=player\.nickname\+' の冒険を最初からやり直す'/);
  assert.match(screen,/byId\('open-restart'\)\.addEventListener\('click',\(\)=>openRestart\(editPlayerId\)\)/);
});
