// The preschool questions as banks for the question database (C62). They are made in code
// (uiPreviewBank), not in draft files; each is taken as it is, under a number of its stage.
import { versionOf } from './dev-draft-banks.mjs';
import { withPicture } from './figure-pictures.mjs';

const { worldIslands } = await import('../src/domain/worldCatalog.ts');
const { uiPreviewBank } = await import('../src/domain/uiPreviewRound.ts');
const { devBankName } = await import('../src/domain/devDrafts.ts');
const { preparing } = await import('../src/domain/serverStages.ts');

export function preschoolBanks() {
  // Places still being made (K40) have no questions yet.
  const ready = stage => !preparing('preschool', stage.kind === 'extra' ? 't' : 'n', Number(stage.id.slice(-2)));
  return worldIslands.find(island => island.id === 'preschool').stages.filter(ready).map(stage => {
    const stageId = 'toc.' + devBankName(stage.order, 'preschool');
    const questions = uiPreviewBank(stage).map((source, i) => {
      const question = { ...source, id: 'draft:' + stageId + ':' + String(i + 1).padStart(3, '0') };
      // The review mark is of what the question says; the screen mark also of the picture made for it.
      const shown = withPicture(stageId, question);
      return { ...shown, reviewVersion: versionOf(question), screenVersion: versionOf(shown) };
    });
    if (!questions.length) throw new Error('No preschool questions: ' + stageId);
    return { stageId, questions };
  });
}
