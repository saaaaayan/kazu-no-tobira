// DEV only (C37): copy K40's grade-one drafts into a development export.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { drawProposed, solutionFor } from './dev-draft-figures.mjs';

export function convertDraft(draft, number, road = 'n', grade = 'e1') {
  const stageId = 'toc.' + grade + '.' + road + String(number).padStart(2, '0');
  if (draft.stageId !== stageId || !Array.isArray(draft.questions) || !draft.questions.length) {
    throw new Error('Unexpected draft: ' + stageId);
  }
  const questions = draft.questions.map(source => {
    const solutionFigure = solutionFor(source);
    const question = solutionFigure ? { ...source, solutionFigure } : source;
    const ok = question.id && question.question && question.answer !== undefined && question.explanation &&
      question.hints?.length === 3 && Array.isArray(question.steps) && Array.isArray(question.mistakes) &&
      [1, 2, 3].includes(question.difficulty) &&
      (question.type === 'number' || (question.type === 'choice' && question.choices?.includes(question.answer)));
    if (!ok) throw new Error('Draft question cannot be shown: ' + question.id);
    if (question.diagram?.kind === 'matchstick') return { ...question, prompt: 'ぼうを タップして うごかしてね' };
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
  const stages = [...Array.from({ length: 50 }, (_, i) => ['n', i + 1]), ...Array.from({ length: 20 }, (_, i) => ['t', i + 1]),
    ...Array.from({ length: 5 }, (_, i) => ['s', i + 1])];
  for (const [road, number] of stages) {
    const name = 'e1.' + road + String(number).padStart(2, '0') + '.json';
    const bank = convertDraft(JSON.parse(readFileSync(resolve(draftsDir, 'toc.' + name), 'utf8')), number, road);
    writeFileSync(resolve(target, 'dev-drafts', name), JSON.stringify(bank) + '\n');
    count += bank.questions.length;
  }
  // Grade two has the fifty route stages so far.
  if (existsSync(resolve(draftsDir, 'toc.e2.n01.json'))) for (let number = 1; number <= 50; number++) {
    const name = 'e2.n' + String(number).padStart(2, '0') + '.json';
    const bank = convertDraft(JSON.parse(readFileSync(resolve(draftsDir, 'toc.' + name), 'utf8')), number, 'n', 'e2');
    writeFileSync(resolve(target, 'dev-drafts', name), JSON.stringify(bank) + '\n');
    count += bank.questions.length;
  }
  return count;
}
