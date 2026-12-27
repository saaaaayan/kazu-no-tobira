// DEV only (C37): copy K40's grade-one drafts into a development export.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { drawProposed } from './dev-draft-figures.mjs';

export function convertDraft(draft, number) {
  const stageId = 'toc.e1.n' + String(number).padStart(2, '0');
  if (draft.stageId !== stageId || !Array.isArray(draft.questions) || !draft.questions.length) {
    throw new Error('Unexpected draft: ' + stageId);
  }
  const questions = draft.questions.map(question => {
    const ok = question.id && question.question && question.answer !== undefined && question.explanation &&
      question.hints?.length === 3 && Array.isArray(question.steps) && Array.isArray(question.mistakes) &&
      [1, 2, 3].includes(question.difficulty) &&
      (question.type === 'number' || (question.type === 'choice' && question.choices?.includes(question.answer)));
    if (!ok) throw new Error('Draft question cannot be shown: ' + question.id);
    if (question.diagram?.kind !== 'proposed') return question;
    const figure = drawProposed(question.diagram);
    if (figure) return { ...question, diagram: figure };
    // No drawing for this figure yet. Say so instead of hiding it.
    const { diagram, ...rest } = question;
    return { ...rest, prompt: question.prompt + '（図は まだ ありません）' };
  });
  return { stageId, unit: draft.unit, questions };
}

export function writeDevDrafts(draftsDir, target) {
  mkdirSync(resolve(target, 'dev-drafts'), { recursive: true });
  let count = 0;
  for (let number = 1; number <= 40; number++) {
    const name = 'e1.n' + String(number).padStart(2, '0') + '.json';
    const bank = convertDraft(JSON.parse(readFileSync(resolve(draftsDir, 'toc.' + name), 'utf8')), number);
    writeFileSync(resolve(target, 'dev-drafts', name), JSON.stringify(bank) + '\n');
    count += bank.questions.length;
  }
  return count;
}
