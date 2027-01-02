// C75: which questions have a figure drawn by a component, and the picture data made for them.
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { availableDrafts, draftsDir } from './drafts-dir.mjs';

// The pictures carry what the questions say, so they are kept with the drafts, outside this public
// repository (C76): KAZU_QUESTION_FIGURES, or the figures folder beside the drafts.
export const figuresDir = () => process.env.KAZU_QUESTION_FIGURES || join(draftsDir(), '..', 'figures');

// A matchstick puzzle is answered by touching it, and a picture drawn at import is one already.
export const needsPicture = diagram => Boolean(diagram) && diagram.kind !== 'devFigure' && diagram.kind !== 'matchstick';

// A picture stands for this figure under this story; when either changes it is no longer used.
export const figureMark = ({ diagram, story, compact }) => {
  const { picture, ...data } = diagram;
  return createHash('sha256').update(JSON.stringify([data, story, compact])).digest('hex').slice(0, 16);
};

const jobOf = (stageId, question) => ({ id: question.id, stageId, diagram: question.diagram, story: question.question, compact: Boolean(question.clock) });

const read = new Map();
export function withPicture(stageId, question) {
  if (!needsPicture(question.diagram)) return question;
  if (!read.has(stageId)) {
    // Never fetches the private repository: building a question in a test must not need it. The tools
    // that need the pictures (the import, the measurements) call draftsDir() before building.
    const drafts = availableDrafts();
    if (!process.env.KAZU_QUESTION_FIGURES && !drafts) return question;
    const path = join(process.env.KAZU_QUESTION_FIGURES || join(drafts, '..', 'figures'), stageId + '.json');
    read.set(stageId, existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {});
  }
  const entry = read.get(stageId)[question.id];
  if (!entry || entry.of !== figureMark(jobOf(stageId, question))) return question;
  const { of, ...picture } = entry;
  return { ...question, diagram: { ...question.diagram, picture } };
}

// Every shown question whose figure a component draws.
export async function figureSources() {
  return (await loadBanks()).flatMap(bank => bank.questions.filter(question => needsPicture(question.diagram))
    .map(question => { const { picture, ...diagram } = question.diagram; return jobOf(bank.stageId, { ...question, diagram }); }));
}

async function loadBanks() {
  const { writeDevDrafts } = await import('./dev-draft-banks.mjs');
  const { preschoolBanks } = await import('./preschool-banks.mjs');
  const temp = mkdtempSync(join(tmpdir(), 'figure-sources-'));
  try {
    writeDevDrafts(draftsDir(), temp);
    const banks = new Map(readdirSync(join(temp, 'dev-drafts')).filter(name => /^[a-z]\d\.[nts]\d\d\.json$/.test(name))
      .map(name => JSON.parse(readFileSync(join(temp, 'dev-drafts', name), 'utf8'))).map(bank => [bank.stageId, bank]));
    for (const bank of preschoolBanks()) banks.set(bank.stageId, bank);
    return [...banks.values()];
  } finally { rmSync(temp, { recursive: true, force: true }); }
}
