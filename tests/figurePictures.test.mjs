import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { figureSources, figuresDir, withPicture } from '../scripts/figure-pictures.mjs';
import { localDrafts } from '../scripts/drafts-dir.mjs';
import { countingTokenArt } from '../src/domain/countingTokens.ts';

// C75: figures are drawn from picture data. After a question with such a figure changes, run
//   node scripts/capture-figures.mjs --ids <id,...>
// Where the private drafts and pictures are not, as on GitHub's builds, these are skipped.
const skip = !localDrafts() || !existsSync(join(figuresDir(), 'toc.e1.n01.json'));
const sources = skip ? [] : await figureSources();
const pictured = sources.map(job => [job, withPicture(job.stageId, { id: job.id, question: job.story, diagram: job.diagram,
  ...(job.compact ? { clock: true } : {}) }).diagram.picture]);

test('every component figure has a picture made for it as it is now', { skip }, () => {
  assert.ok(sources.length > 900);
  assert.deepEqual(pictured.filter(([, picture]) => !picture).map(([job]) => job.id), [],
    'node scripts/capture-figures.mjs で写し直してください');
});

test('the things to touch in a counting picture are the things of the question', { skip }, () => {
  const wrong = pictured.filter(([job, picture]) => {
    const { kind, arrangement, rows } = job.diagram;
    if (!picture || kind !== 'countingBoard' || arrangement === 'position-row' || arrangement === 'vertical-position') return false;
    const names = rows.flatMap(row => row.tokens).filter(token => token !== 'empty').map(token => countingTokenArt[token][1]);
    return JSON.stringify((picture.taps ?? []).map(spot => spot.name).sort()) !== JSON.stringify(names.sort());
  });
  assert.deepEqual(wrong.map(([job]) => job.id), []);
});
