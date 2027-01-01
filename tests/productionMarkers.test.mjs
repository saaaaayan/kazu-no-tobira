// The production output check rejects test coordinates and the test strip. Screen sources are bundled into
// that output, so they must not spell them; the strip is found by a neutral attribute instead.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {coordinates,walk} from '../scripts/release-environment.mjs';

test('screen sources do not carry test environment markers', () => {
  const markers=[...coordinates.map(([,staging])=>staging),'kazu-staging-banner'].map(text=>text.toLowerCase());
  for(const path of walk('src')){
    const text=readFileSync(path,'utf8').toLowerCase();
    for(const marker of markers)assert.ok(!text.includes(marker),path+': '+marker);
  }
});

test('both environment strips carry the attribute the screens look for', () => {
  for(const file of ['scripts/build-staging-pages.mjs','scripts/development-banner.mjs'])
    assert.match(readFileSync(file,'utf8'),/id="kazu-staging-banner" data-environment-strip/);
});
