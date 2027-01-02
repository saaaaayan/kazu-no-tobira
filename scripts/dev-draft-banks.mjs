// DEV only (C37): copy K40's grade-one drafts into a development export.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { drawProposed, solutionFor } from './dev-draft-figures.mjs';
import { SERVER_GRADES } from '../src/domain/serverStages.ts';
import { withPicture } from './figure-pictures.mjs';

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
    // A tape diagram is drawn to scale, so a □ that stands alone needs to know how long it is.
    const figure = drawProposed(question.diagram.proposedKind === 'tapeDiagram' ? { ...question.diagram, answerNumber: parseFloat(question.answer) }
      // What the question names is drawn: its words go with the figure.
      : ['placeValueBlocks', 'multiplicationGrid', 'lengthCompare', 'indirectComparePair', 'capacityMeasure', 'unitMeasureBar'].includes(question.diagram.proposedKind) ? { ...question.diagram, story: question.question } : question.diagram);
    if (figure) return { ...question, diagram: figure, ...(figure.judge ? { prompt: 'ぜんぶの ○に すうじを おいてね' } : {}) };
    // No drawing for this figure yet. Say so instead of hiding it.
    const { diagram, ...rest } = question;
    return { ...rest, prompt: question.prompt + '（図は まだ ありません）' };
  });
  // The review mark is taken from the draft itself, the screen mark from what is shown.
  return { stageId, unit: draft.unit, questions: questions.map((question, i) => {
    const shown = withPicture(stageId, question);
    return { ...shown, reviewVersion: versionOf(draft.questions[i]), screenVersion: versionOf(shown) };
  }) };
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
  // Every grade the server asks (preschool questions are made in code). Each road of a grade
  // is added as its drafts arrive.
  const grades = SERVER_GRADES.filter(grade => grade !== 'preschool').map(grade => [grade,
    [['n', 50], ['t', 20], ['s', 5]].flatMap(([letter, length]) =>
      existsSync(resolve(draftsDir, 'toc.' + grade + '.' + letter + '01.json')) ? road(letter, length) : [])]);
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
  // For the reviewers: the marks their results must name.
  writeFileSync(resolve(target, 'dev-drafts', 'question-versions.json'), JSON.stringify(versions) + '\n');
  return count;
}
