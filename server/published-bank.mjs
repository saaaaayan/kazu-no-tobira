// The published questions of one stage, for the game (C47). Only what has been published
// and not suspended is used, and only under the read-only role. The game receives a
// question without its answer; the answer is judged here.
import { checkMathAnswer, isValidMathAnswer } from '../src/domain/mathAnswer.ts';
import { isMatchstickSolution } from '../src/domain/matchstick.ts';

const stagePattern = /^toc\.[a-z]\d\.[nts]\d\d$/;
const questionPattern = /^[A-Za-z0-9._:-]{1,250}$/;
const versionPattern = /^[a-f0-9]{64}$/;
const notSuspended = `not exists (select 1 from question_catalog.suspensions s
  where s.lifted_at is null and (s.question_id = p.question_id or s.stage_id = p.stage_id
    or s.island_id = split_part(p.stage_id, '.', 2)))`;
const published = `select v.payload_text from question_catalog.publications p
  join question_catalog.versions v on v.fingerprint = p.fingerprint`;

async function read(pool, sql, values) {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('begin read only');
    await client.query('set local role kazu_question_serve');
    await client.query("set local statement_timeout = '5s'");
    const { rows } = await client.query(sql, values);
    await client.query('commit');
    return rows.map(row => JSON.parse(row.payload_text));
  } catch (error) {
    try { await client.query('rollback'); } catch { broken = true; }
    throw error;
  } finally { client.release(broken); }
}

// What a player may see before answering: no answer, explanation, worked steps,
// mistake notes or solution drawing.
export function presentation(question) {
  const { answer, answers, explanation, steps, mistakes, solutionFigure, clock, ...shown } = question;
  return { ...shown, answer: '', explanation: '', steps: [], mistakes: [], serverGraded: true,
    // The handwriting pad is offered only for whole numbers from zero up.
    wholeAnswer: question.type === 'number' && Number.isInteger(Number(answer)) && Number(answer) >= 0,
    ...(clock && { clock: { start: clock.start, read: clock.read } }) };
}

// An administrator checking questions receives them whole.
export async function publishedBank(pool, stageId, { whole = false } = {}) {
  if (!stagePattern.test(stageId)) return [400, { error: '地点の指定を確認してください。' }];
  const questions = await read(pool, `${published}
    where p.stage_id = $1 and ${notSuspended} order by p.question_id limit 200`, [stageId]);
  if (!questions.length) return [404, { error: '問題を準備中です。' }];
  return [200, { stageId, questions: whole ? questions : questions.map(presentation) }];
}

export async function gradePublished(pool, body) {
  const { question_id: id, version, answer } = body ?? {};
  if (!questionPattern.test(id ?? '') || !versionPattern.test(version ?? '') ||
      typeof answer !== 'string' || !answer || answer.length > 200) return [400, { error: 'こたえを確認してください。' }];
  const [question] = await read(pool, `${published} where p.question_id = $1 and ${notSuspended}`, [id]);
  if (!question) return [404, { error: 'この問題は、いま出していません。' }];
  if (question.screenVersion !== version) return [409, { error: '問題が新しくなりました。地図にもどって、もういちど始めてね。' }];
  const sticks = question.diagram?.kind === 'matchstick' ? question.diagram : undefined;
  if (!sticks && !isValidMathAnswer(question, answer)) return [400, { error: 'こたえを確認してください。' }];
  return [200, {
    correct: sticks ? isMatchstickSolution(sticks, answer) : checkMathAnswer(question, answer),
    answer: question.answer, explanation: question.explanation, steps: question.steps, mistakes: question.mistakes,
    solutionFigure: question.solutionFigure, clock: question.clock,
  }];
}
