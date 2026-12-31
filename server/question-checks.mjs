// Per-question check results typed by the administrator (C37). One current row per question,
// and every record is also kept with the site where it was written.
import { sharedRead } from './shared-read.mjs';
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

/** The site a function runs for, from its KAZU_WEB_ORIGIN. Production sets none. */
export function siteOf(webOrigin) {
  if (!webOrigin) return 'prod';
  const first = new URL(webOrigin).hostname.split('.')[0];
  return first === 'dev-game' ? 'dev' : first === 'test-game' ? 'test' : first === 'game' ? 'prod' : '';
}

export function createQuestionChecks(pool, site = '') {
  const checks = {
    async listChecks() {
      return (await pool.query(`select ${columns} from ${ns}.question_checks order by stage_id, question_id`)).rows;
    },
    // What the records say about the current version of each question. The stage is worked out from these.
    async readProgress() {
      return (await pool.query(`select q.id, q.stage_id as "stageId", q.created_at as "createdAt", q.meta ->> 'editedAt' as "editedAt",
          exists (select 1 from ${ns}.machine_checks m where m.fingerprint = q.fingerprint and m.passed) as machine,
          exists (select 1 from ${ns}.publications p where p.question_id = q.id and p.version_id = v.version_id) as published,
          exists (select 1 from ${ns}.approval_items a where a.question_id = q.id and a.version_id = v.version_id) as approved,
          ${ns}.content_passed(q.id, v.review_mark) as "contentPassed",
          r.*
        from ${ns}.questions q
        join ${ns}.versions v on v.fingerprint = q.fingerprint
        cross join lateral (select
            count(*) filter (where kind = 'content')::int as "contentCount",
            coalesce(bool_or(kind = 'content' and result = 'fail'), false) as "contentFail",
            coalesce(bool_or(kind = 'screen' and result = 'pass'), false) as "screenPass",
            coalesce(bool_or(kind = 'screen' and result = 'fail'), false) as "screenFail"
          from (select distinct on (kind, ai) kind, ai, company, role, result from ${ns}.judged_reviews
                 where question_id = q.id and review_mark = v.review_mark
                 order by kind, ai, round desc, reviewed_at desc, id desc) latest) r
        where q.active`)).rows;
    },
    async checkHistory(questionId) {
      if (!text(questionId, 200)) throw invalid('問題を選んでください。');
      return (await pool.query(`select result, comment, fingerprint, environment, recorded_at as "recordedAt"
        from ${ns}.question_check_log where question_id=$1 order by recorded_at desc, id limit 50`, [questionId])).rows;
    },
    async saveCheck(body, actor) {
      const value = validateCheck(body);
      // One statement, so the current row and the history never differ.
      return (await pool.query(`with logged as (insert into ${ns}.question_check_log
          (question_id, stage_id, fingerprint, result, comment, environment) values ($1,$2,$3,$4,$5,$7))
        insert into ${ns}.question_checks
          (question_id, stage_id, fingerprint, result, comment, updated_by) values ($1,$2,$3,$4,$5,$6)
        on conflict (question_id) do update set stage_id=excluded.stage_id, fingerprint=excluded.fingerprint,
          result=excluded.result, comment=excluded.comment, updated_by=excluded.updated_by, updated_at=now()
        returning ${columns}`,
        [value.questionId, value.stageId, value.fingerprint, value.result, value.comment, actor, site])).rows[0];
    },
  };
  return { ...checks, questionProgress: sharedRead(() => checks.readProgress()) };
}
