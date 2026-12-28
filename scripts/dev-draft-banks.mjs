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

// Extra questions and shape marks come in a separate add/ folder.
export function mergeAdditions(draft, added, patterns) {
  const questions = [...draft.questions, ...(added?.questions ?? [])];
  if (new Set(questions.map(question => question.id)).size !== questions.length) throw new Error('Duplicate draft id: ' + draft.stageId);
  return { ...draft, questions: questions.map(question => patterns[question.id] && !question.pattern
    ? { ...question, pattern: patterns[question.id] } : question) };
}

export function writeDevDrafts(draftsDir, target) {
  mkdirSync(resolve(target, 'dev-drafts'), { recursive: true });
  const read = path => JSON.parse(readFileSync(resolve(draftsDir, path), 'utf8'));
  const optional = path => existsSync(resolve(draftsDir, path)) ? read(path) : undefined;
  const road = (letter, length) => Array.from({ length }, (_, i) => [letter, i + 1]);
  let count = 0;
  const grades = [['e1', [...road('n', 50), ...road('t', 20), ...road('s', 5)]]];
  // Grade two has the route and the trial road, no legend questions yet.
  if (existsSync(resolve(draftsDir, 'toc.e2.n01.json'))) grades.push(['e2',
    [...road('n', 50), ...(existsSync(resolve(draftsDir, 'toc.e2.t01.json')) ? road('t', 20) : [])]]);
  for (const [grade, stages] of grades) {
    const patterns = optional('add/patterns.' + grade + '.json') ?? {};
    for (const [letter, number] of stages) {
      const name = grade + '.' + letter + String(number).padStart(2, '0') + '.json';
      const draft = mergeAdditions(read('toc.' + name), optional('add/toc.' + name), patterns);
      const bank = convertDraft(draft, number, letter, grade);
      writeFileSync(resolve(target, 'dev-drafts', name), JSON.stringify(bank) + '\n');
      count += bank.questions.length;
    }
  }
  return count;
}
