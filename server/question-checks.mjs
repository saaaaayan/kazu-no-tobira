// Per-question check results typed by the administrator (C37). One row per question.
const ns = 'question_catalog';
const invalid = message => Object.assign(new Error(message), { status: 400 });
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;

export function validateCheck(body) {
  const { questionId, stageId, fingerprint, result, comment = '' } = body ?? {};
  if (!text(questionId, 200) || !text(stageId, 80) || !text(fingerprint, 80) ||
      !['ok', 'fix'].includes(result) || typeof comment !== 'string' || comment.length > 2000 ||
      (result === 'fix' && !comment.trim())) {
    throw invalid('確認内容を確かめてください。要修正にはコメントが必要です。');
  }
  return { questionId, stageId, fingerprint, result, comment };
}

const columns = 'question_id as "questionId", stage_id as "stageId", fingerprint, result, comment, updated_at as "updatedAt"';

export function createQuestionChecks(pool) {
  return {
    async listChecks() {
      return (await pool.query(`select ${columns} from ${ns}.question_checks order by stage_id, question_id`)).rows;
    },
    async saveCheck(body, actor) {
      const value = validateCheck(body);
      return (await pool.query(`insert into ${ns}.question_checks
        (question_id, stage_id, fingerprint, result, comment, updated_by) values ($1,$2,$3,$4,$5,$6)
        on conflict (question_id) do update set stage_id=excluded.stage_id, fingerprint=excluded.fingerprint,
          result=excluded.result, comment=excluded.comment, updated_by=excluded.updated_by, updated_at=now()
        returning ${columns}`,
        [value.questionId, value.stageId, value.fingerprint, value.result, value.comment, actor])).rows[0];
    },
  };
}
