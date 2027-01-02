// Writes server/figure-types.mjs: what each figure drawn on DEV draws, so that the owner's PC check
// can tell the types apart without changing the question data. Run after figures are added or changed.
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeDevDrafts } from './dev-draft-banks.mjs';
import { draftsDir } from './drafts-dir.mjs';

const root = join(import.meta.dirname, '..');
export function figureTypes() {
  const drafts = draftsDir(), target = mkdtempSync(join(tmpdir(), 'figure-types-'));
  try {
    writeDevDrafts(drafts, target);
    const proposed = new Map();
    for (const dir of [drafts, join(drafts, 'add')]) for (const file of existsSync(dir) ? readdirSync(dir).sort() : []) {
      if (!file.endsWith('.json')) continue;
      for (const question of JSON.parse(readFileSync(join(dir, file), 'utf8')).questions ?? []) {
        if (question.diagram?.proposedKind) proposed.set(question.id, question.diagram.proposedKind);
      }
    }
    const found = [];
    for (const file of readdirSync(join(target, 'dev-drafts')).sort()) {
      for (const question of JSON.parse(readFileSync(join(target, 'dev-drafts', file), 'utf8')).questions ?? []) {
        if (question.diagram?.kind === 'devFigure' && proposed.has(question.id)) found.push([question.id, proposed.get(question.id)]);
      }
    }
    return Object.fromEntries(found.sort(([a], [b]) => a.localeCompare(b)));
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const types = figureTypes();
  writeFileSync(join(root, 'server/figure-types.mjs'), '// Made by scripts/figure-types.mjs. Do not edit.\nexport const FIGURE_TYPES = '
    + JSON.stringify(types, null, 0).replaceAll('","', '",\n"') + ';\n');
  console.log(Object.keys(types).length, new Set(Object.values(types)).size);
}
