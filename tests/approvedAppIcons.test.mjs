import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { approvedAppIconAssets, installApprovedAppIcons } from '../scripts/approved-app-icons.mjs';

test('approved Euler icons and manifest are exported without changing the game HTML', () => {
  const target=mkdtempSync(join(tmpdir(),'kazu-icons-'));
  try {
    const entry=join(target,'index.html');
    writeFileSync(entry,'<!doctype html><html><head><title>数のトビラ</title><link rel="icon" href="old.ico"></head><body><div id="root"></div></body></html>');
    const hashes=installApprovedAppIcons(target,'/kazu-no-tobira/');
    for(const [name,hash] of Object.entries(approvedAppIconAssets)){
      const bytes=readFileSync(join(target,name));
      assert.equal(createHash('sha256').update(bytes).digest('hex'),hash);
      assert.equal(hashes[name],hash);
      if(name.endsWith('.png')){
        const size=Number(name.match(/\d+/)[0]);
        assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
        assert.equal(bytes.readUInt32BE(16),size);
        assert.equal(bytes.readUInt32BE(20),size);
      } else assert.equal(bytes.readUInt16LE(2),1);
    }
    const manifest=JSON.parse(readFileSync(join(target,'manifest.webmanifest'),'utf8'));
    assert.equal(manifest.name,'数のトビラ');
    assert.equal(manifest.scope,'./');
    assert.equal(manifest.start_url,'./');
    assert.deepEqual(manifest.icons.map(icon=>[icon.src,icon.sizes]),[['icon-192.png','192x192'],['icon-512.png','512x512']]);
    assert.equal(hashes['manifest.webmanifest'],createHash('sha256').update(readFileSync(join(target,'manifest.webmanifest'))).digest('hex'));
    const html=readFileSync(entry,'utf8');
    assert.ok(!html.includes('old.ico'));
    for(const name of ['favicon.ico','icon-192.png','icon-180.png','manifest.webmanifest'])assert.ok(html.includes('href="/kazu-no-tobira/'+name+'"'));
    assert.ok(html.includes('<title>数のトビラ</title>'));
    assert.ok(html.includes('<div id="root"></div>'));
  } finally { rmSync(target,{recursive:true,force:true}); }
});
