// Bundled approvals by the administrator (C47). Records are added, never changed.
// The AI review results are not in the database yet, so the screen (not this
// server) keeps unreviewed questions out of a formal approval.
const ns = 'question_catalog';
const invalid = () => Object.assign(new Error('承認の内容を確かめてください。'), { status: 400 });
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
const list = (value, max, valid) => Array.isArray(value) && value.length <= max &&
  value.every(item => item && valid(item)) && new Set(value.map(item => item.id)).size === value.length;

export function validateApproval(body) {
  const { id, trial, gradeId, label, items, excluded, sample, seconds } = body ?? {};
  if (!uuid(id) || typeof trial !== 'boolean' || !text(gradeId, 40) || !text(label, 100) ||
      !Number.isInteger(seconds) || seconds < 0 || seconds > 86400 ||
      !list(items, 400, item => text(item.id, 200) && hash(item.review) && hash(item.screen)) || !items.length ||
      !list(excluded, 400, item => text(item.id, 200) && text(item.reason, 40)) ||
      !list(sample, 100, item => text(item.id, 200) && ['ok', 'fix'].includes(item.result)) || !sample.length) {
    throw invalid();
  }
  // An excluded or to-be-fixed question is never among the approved ones.
  const out = new Set([...excluded.map(item => item.id), ...sample.filter(item => item.result === 'fix').map(item => item.id)]);
  if (items.some(item => out.has(item.id))) throw invalid();
  return { id, trial, gradeId, label, seconds,
    items: items.map(({ id, review, screen }) => ({ id, review, screen })),
    excluded: excluded.map(({ id, reason }) => ({ id, reason })),
    sample: sample.map(({ id, result }) => ({ id, result })) };
}

const columns = 'id, trial, grade_id as "gradeId", label, items, excluded, sample, seconds, approved_at as "approvedAt"';

export function createQuestionApprovals(pool) {
  return {
    async listApprovals() {
      return (await pool.query(`select ${columns} from ${ns}.question_approvals order by approved_at desc limit 5000`)).rows;
    },
    async saveApproval(body, actor) {
      const value = validateApproval(body);
      return (await pool.query(`insert into ${ns}.question_approvals
        (id, trial, grade_id, label, items, excluded, sample, seconds, approved_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        returning ${columns}`,
        [value.id, value.trial, value.gradeId, value.label, JSON.stringify(value.items), JSON.stringify(value.excluded),
          JSON.stringify(value.sample), value.seconds, actor])).rows[0];
    },
  };
}
