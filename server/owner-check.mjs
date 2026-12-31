// The owner looks at one representative question per kind (C27_OWNER_CHECK_SCREEN, a trial on DEV).
// A kind is stage + way of answering + kind of figure. Decisions are kept as approval records,
// which are only added: "seen by the owner" is the sample, "approved by the representative" the rest.
import { randomUUID } from 'node:crypto';

const ns = 'question_catalog';
export const PREFIX = '代表確認:';
export const REASONS = ['見にくい', 'おかしい', 'むずかしい', 'その他'];
const invalid = message => Object.assign(new Error(message), { status: 400 });

export const kindOf = row => [row.stageId, row.type ?? '', row.figure ?? ''].join('|');

// The one most likely to break on screen: long text, large numbers, many choices, a figure with much in it.
export function weight(row) {
  const text = String(row.question ?? '') + String(row.choices ?? '');
  const digits = Math.max(0, ...(text.match(/\d+/g) ?? []).map(number => number.length));
  return text.length + digits * 10 + Math.min(Number(row.figureSize) || 0, 2000) / 40;
}
const heaviest = rows => [...rows].sort((a, b) => weight(b) - weight(a) || a.id.localeCompare(b.id))[0];
const same = (row, mark) => row.review === mark.review && row.screen === mark.screen;

/** rows: the questions shown now, with their AI results. records: this screen's decisions, oldest first. */
export function planOwnerCheck(rows, records) {
  const kinds = new Map();
  for (const row of rows) {
    const key = kindOf(row);
    (kinds.get(key) ?? kinds.set(key, { key, rows: [], records: [] }).get(key)).rows.push(row);
  }
  for (const record of records) kinds.get(record.label.slice(PREFIX.length))?.records.push(record);
  const queue = [], approved = [];
  let held = 0, waiting = 0;
  for (const kind of [...kinds.values()].sort((a, b) => a.key.localeCompare(b.key))) {
    const eligible = kind.rows.filter(row => row.passed);
    const last = kind.records.at(-1);
    if (last?.sample[0]?.result === 'fix') {
      // On hold until the question that was sent back has changed. Then another one is shown.
      const sent = last.sample[0];
      if (kind.rows.some(row => row.id === sent.id && same(row, sent))) { held++; continue; }
      const others = eligible.filter(row => row.id !== sent.id);
      const next = heaviest(others.length ? others : eligible);
      if (next) queue.push({ kind: kind.key, id: next.id }); else waiting++;
      continue;
    }
    if (!last) {
      const next = heaviest(eligible);
      if (next) queue.push({ kind: kind.key, id: next.id }); else waiting++;
      continue;
    }
    // Approved. A question that was approved and has changed since is asked again.
    const listed = new Map();
    const since = kind.records.map(record => record.sample[0]?.result).lastIndexOf('fix') + 1;
    for (const record of kind.records.slice(since)) for (const item of record.items) listed.set(item.id, item);
    const changed = eligible.filter(row => listed.has(row.id) && !same(row, listed.get(row.id)));
    if (changed.length) queue.push({ kind: kind.key, id: heaviest(changed).id });
    else for (const row of eligible) approved.push({ kind: kind.key, id: row.id });
  }
  // Now and then one more from what was approved without being seen, to test the method.
  const seen = new Set(records.flatMap(record => record.sample.map(item => item.id)));
  const unseen = approved.filter(item => !seen.has(item.id));
  const spot = records.length % 10 === 9 && unseen.length ? unseen[(records.length * 7919) % unseen.length] : undefined;
  return { queue, next: spot ?? queue[0], spot: Boolean(spot), kinds: kinds.size, held, waiting,
    approved: approved.length };
}

export function createOwnerCheck(pool) {
  async function read() {
    const rows = (await pool.query(`select q.id, q.stage_id as "stageId", v.review_mark as review, v.screen_mark as screen,
        p.body ->> 'question' as question, p.body ->> 'choices' as choices, p.body ->> 'type' as type,
        p.body -> 'diagram' ->> 'kind' as figure, length(coalesce(p.body ->> 'diagram', '')) as "figureSize",
        ${ns}.content_passed(q.id, v.review_mark) and s.screen as passed
      from ${ns}.questions q
      join ${ns}.versions v on v.fingerprint = q.fingerprint
      cross join lateral (select v.payload_text::jsonb as body) p
      cross join lateral (select coalesce(bool_or(result = 'pass') and not bool_or(result = 'fail'), false) as screen
        from (select distinct on (ai) ai, result from ${ns}.judged_reviews
               where question_id = q.id and review_mark = v.review_mark and kind = 'screen'
               order by ai, round desc, reviewed_at desc, id desc) latest) s
      where q.active and q.id like 'draft:%'`)).rows;
    const records = (await pool.query(`select label, items, sample from ${ns}.question_approvals
      where label like $1 order by approved_at, id`, [PREFIX + '%'])).rows;
    return { rows, records };
  }
  const view = (rows, plan) => {
    const row = plan.next && rows.find(item => item.id === plan.next.id);
    return { next: row ? { id: row.id, stageId: row.stageId, review: row.review, screen: row.screen,
      sameKind: rows.filter(item => item.passed && kindOf(item) === plan.next.kind).length, spot: plan.spot } : null,
    remaining: plan.queue.length, kinds: plan.kinds, held: plan.held, waiting: plan.waiting, approved: plan.approved };
  };
  return {
    async ownerCheck() {
      const { rows, records } = await read();
      return view(rows, planOwnerCheck(rows, records));
    },
    async saveOwnerCheck(body, actor) {
      const { id, result, review, screen, seconds } = body ?? {};
      if (typeof id !== 'string' || !['ok', 'fix'].includes(result) || !Number.isInteger(seconds) || seconds < 0) {
        throw invalid('確認の内容を確かめてください。');
      }
      const { rows, records } = await read();
      const row = rows.find(item => item.id === id);
      if (!row || !row.passed || row.review !== review || row.screen !== screen) {
        throw Object.assign(new Error('この問題は変わりました。開き直してください。'), { status: 409 });
      }
      const key = kindOf(row), mark = item => ({ id: item.id, review: item.review, screen: item.screen });
      const items = result === 'ok' ? rows.filter(item => item.passed && kindOf(item) === key).map(mark) : [];
      const record = { label: PREFIX + key, items, sample: [{ ...mark(row), result }] };
      await pool.query(`insert into ${ns}.question_approvals
          (id, trial, grade_id, label, items, excluded, sample, seconds, approved_by) values ($1,false,$2,$3,$4,'[]',$5,$6,$7)`,
        [randomUUID(), row.stageId.split('.')[1], record.label, JSON.stringify(items), JSON.stringify(record.sample),
          Math.min(seconds, 86400), actor]);
      return view(rows, planOwnerCheck(rows, [...records, record]));
    },
  };
}
