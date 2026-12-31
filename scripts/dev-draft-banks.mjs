// DEV only (C37): copy K40's grade-one drafts into a development export.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { drawProposed, solutionFor } from './dev-draft-figures.mjs';

// Version marks for the bundled approval (C47): SHA-256 of the question with sorted keys.
// The shape mark `pattern` and the level `difficulty` are not part of the content:
// changing only them keeps the reviews and approvals (owner's decision 2026-12-31).
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
export function versionOf(question) {
  const { pattern, difficulty, ...content } = question;
  return createHash('sha256').update(JSON.stringify(canonical(content))).digest('hex');
}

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
      [1, 2, 3, 4, 5, 6].includes(question.difficulty) &&
      (question.type === 'number' || (question.type === 'choice' && question.choices?.includes(question.answer)));
    if (!ok) throw new Error('Draft question cannot be shown: ' + question.id);
    if (question.diagram?.kind === 'matchstick') return { ...question, prompt: 'ぼうを タップして うごかしてね' };
    // Red beads or balloons are not drawn in the frame's usual first color.
    if (question.diagram?.kind === 'tenFrame' && !question.diagram.third && /^あかい/.test(question.question)) {
      return { ...question, diagram: { ...question.diagram, firstColor: 'red' } };
    }
    if (question.diagram?.kind !== 'proposed') return question;
    const figure = drawProposed(question.diagram);
    if (figure) return { ...question, diagram: figure };
    // No drawing for this figure yet. Say so instead of hiding it.
    const { diagram, ...rest } = question;
    return { ...rest, prompt: question.prompt + '（図は まだ ありません）' };
  });
  // The review mark is taken from the draft itself, the screen mark from what is shown.
  return { stageId, unit: draft.unit, questions: questions.map((question, i) =>
    ({ ...question, reviewVersion: versionOf(draft.questions[i]), screenVersion: versionOf(question) })) };
}

// Extra questions and shape marks come in a separate add/ folder.
export function mergeAdditions(draft, added, patterns) {
  const questions = [...draft.questions, ...(added?.questions ?? [])];
  if (new Set(questions.map(question => question.id)).size !== questions.length) throw new Error('Duplicate draft id: ' + draft.stageId);
  return { ...draft, questions: questions.map(question => patterns[question.id] && !question.pattern
    ? { ...question, pattern: patterns[question.id] } : question) };
}

export function writeDevDrafts(draftsDir, target, { banks = true } = {}) {
  mkdirSync(resolve(target, 'dev-drafts'), { recursive: true });
  const read = path => JSON.parse(readFileSync(resolve(draftsDir, path), 'utf8'));
  const optional = path => existsSync(resolve(draftsDir, path)) ? read(path) : undefined;
  const road = (letter, length) => Array.from({ length }, (_, i) => [letter, i + 1]);
  let count = 0;
  const versions = [];
  const grades = [['e1', [...road('n', 50), ...road('t', 20), ...road('s', 5)]]];
  // Grade two: the trial and legend roads are added as their drafts arrive.
  if (existsSync(resolve(draftsDir, 'toc.e2.n01.json'))) grades.push(['e2',
    [...road('n', 50), ...(existsSync(resolve(draftsDir, 'toc.e2.t01.json')) ? road('t', 20) : []),
      ...(existsSync(resolve(draftsDir, 'toc.e2.s01.json')) ? road('s', 5) : [])]]);
  for (const [grade, stages] of grades) {
    const patterns = optional('add/patterns.' + grade + '.json') ?? {};
    for (const [letter, number] of stages) {
      const name = grade + '.' + letter + String(number).padStart(2, '0') + '.json';
      const draft = mergeAdditions(read('toc.' + name), optional('add/toc.' + name), patterns);
      const bank = convertDraft(draft, number, letter, grade);
      if (banks) writeFileSync(resolve(target, 'dev-drafts', name), JSON.stringify(bank) + '\n');
      count += bank.questions.length;
      versions.push(...bank.questions.map(question => ({ id: question.id, stageId: bank.stageId,
        review: question.reviewVersion, screen: question.screenVersion })));
    }
  }
  // For the reviewers: the marks their results must name, and the results gathered so far.
  writeFileSync(resolve(target, 'dev-drafts', 'question-versions.json'), JSON.stringify(versions) + '\n');
  writeFileSync(resolve(target, 'dev-drafts', 'question-reviews.json'),
    JSON.stringify(optional('question-reviews.json') ?? { schema: 1, reviews: [], responses: [] }) + '\n');
  return count;
}
