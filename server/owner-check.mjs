// The owner looks at one representative question per kind (C27_OWNER_CHECK_SCREEN, a trial on DEV).
// A kind is stage + way of answering + kind of figure. Decisions are kept as approval records,
// which are only added: "seen by the owner" is the sample, "approved by the representative" the rest.
// A phone and a PC are judged apart: a kind is approved only when the same question is OK on both.
import { randomUUID } from 'node:crypto';
import { sharedRead } from './shared-read.mjs';
import { reviewState } from './review-state.mjs';

const ns = 'question_catalog';
export const PREFIX = '代表確認:';
export const REASONS = ['見にくい', 'おかしい', 'むずかしい', 'その他'];
export const DEVICES = ['phone', 'pc'];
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

// The devices on which this very version of the question has been passed.
const passedOn = (records, row) => Object.fromEntries(DEVICES.map(device => [device, records.some(record => {
  const sent = record.sample[0];
  return sent?.device === device && sent.result === 'ok' && sent.id === row.id && same(row, sent);
})]));

const versionOf = sent => [sent.id, sent.review, sent.screen].join('|');

// The latest press of each device on each version counts; "none" takes an earlier press back.
function effective(records) {
  const latest = new Map();
  for (const record of records) {
    const sent = record.sample[0];
    if (sent) latest.set(sent.device + '|' + versionOf(sent), record);
  }
  // An approval is taken back with the press of either device on that version.
  const notOk = new Set([...latest.values()].map(record => record.sample[0]).filter(sent => sent.result !== 'ok').map(versionOf));
  const kept = new Set(latest.values());
  return records.filter(record => kept.has(record) && record.sample[0].result !== 'none')
    .map(record => notOk.has(versionOf(record.sample[0])) ? { ...record, items: [] } : record);
}

// What each device says about this version of the question.
const statesOf = (records, row) => Object.fromEntries(DEVICES.map(device => [device, effective(records)
  .map(record => record.sample[0]).find(sent => sent.device === device && sent.id === row.id && same(row, sent))?.result ?? 'none']));

// The records of one kind since the last time it was sent back, and that decision.
function sinceFix(records) {
  const at = records.map(record => record.sample[0]?.result).lastIndexOf('fix');
  return { sent: at < 0 ? undefined : records[at].sample[0], records: records.slice(at + 1) };
}

/** rows: the questions shown now, with their AI results. records: this screen's decisions, oldest first.
    device: where the owner is looking, so that what is still open there comes first. */
export function planOwnerCheck(rows, records, device = 'phone') {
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
    const since = sinceFix(effective(kind.records));
    // On hold until the question that was sent back has changed, whichever device sent it back.
    if (since.sent && kind.rows.some(row => row.id === since.sent.id && same(row, since.sent))) { held++; continue; }
    const listed = new Map();
    for (const record of since.records) for (const item of record.items) listed.set(item.id, item);
    let next;
    if (listed.size) {
      // Approved. A question that was approved and has changed since is asked again.
      const changed = eligible.filter(row => listed.has(row.id) && !same(row, listed.get(row.id)));
      if (!changed.length) { for (const row of eligible) approved.push({ kind: kind.key, id: row.id }); continue; }
      next = heaviest(changed);
    } else {
      // The question already passed on one device is the one to look at on the other.
      next = since.records.map(record => record.sample[0]).reverse()
        .map(sent => sent && eligible.find(row => row.id === sent.id && same(row, sent))).find(Boolean);
      // After a send-back another one is shown, if there is one.
      const others = eligible.filter(row => row.id !== since.sent?.id);
      next ??= heaviest(others.length ? others : eligible);
    }
    if (next) queue.push({ kind: kind.key, id: next.id, done: passedOn(since.records, next), state: statesOf(kind.records, next) }); else waiting++;
  }
  // Now and then one more from what was approved without being seen, to test the method.
  const seen = new Set(records.flatMap(record => record.sample.map(item => item.id)));
  const unseen = approved.filter(item => !seen.has(item.id));
  const spot = records.length % 20 === 19 && unseen.length
    ? { ...unseen[(records.length * 7919) % unseen.length], done: { phone: false, pc: false }, state: { phone: 'none', pc: 'none' } } : undefined;
  const other = DEVICES.find(item => item !== device);
  return { queue, next: spot ?? queue.find(item => !item.done[device]) ?? queue.find(item => !item.done[other]),
    spot: Boolean(spot), kinds: kinds.size, held, waiting, approved: approved.length,
    remaining: Object.fromEntries(DEVICES.map(item => [item, queue.filter(entry => !entry.done[item]).length])) };
}

// Questions the owner sent back that have changed since, and have not been judged again.
export function fixedSince(rows, records) {
  const latest = new Map();
  for (const record of records) { const sent = record.sample[0]; if (sent) latest.set(sent.device + '|' + sent.id, sent); }
  const found = {};
  for (const row of rows) {
    const old = DEVICES.map(device => latest.get(device + '|' + row.id)).filter(sent => sent?.result === 'fix' && !same(row, sent));
    if (old.length) found[row.id] = { devices: old.map(sent => sent.device), review: old[0].review };
  }
  return found;
}

export function createOwnerCheck(pool) {
  const columns = `q.id, q.stage_id as "stageId", v.review_mark as review, v.screen_mark as screen,
        p.body ->> 'question' as question, p.body ->> 'choices' as choices, p.body ->> 'type' as type,
        p.body -> 'diagram' ->> 'kind' as figure, length(coalesce(p.body ->> 'diagram', '')) as "figureSize"`;
  const from = `from ${ns}.questions q
      join ${ns}.versions v on v.fingerprint = q.fingerprint`;
  const body = 'cross join lateral (select v.payload_text::jsonb as body) p';
  const active = "q.active and q.id like 'draft:%'";
  // The rows with their AI results. Reading every one walks all the reviews, which can pass the
  // time limit while the database is busy, so one question is read by itself.
  const rowsOf = async (which = '', values) => (await pool.query(`${reviewState(active + which)}
      select ${columns},
        st.content_passed and st.screen_pass and not st.screen_fail as passed
      ${from}
      join state st on st.question_id = q.id
      ${body}`, values)).rows;
  const decisions = async () => (await pool.query(`select label, items, sample from ${ns}.question_approvals
      where label like $1 order by approved_at, id`, [PREFIX + '%'])).rows;
  async function readNow() {
    return { rows: await rowsOf(), records: await decisions() };
  }
  async function readOne(id) {
    const rows = await rowsOf(' and q.id = $1', [id]);
    return { rows, row: rows.find(item => item.id === id), records: await decisions() };
  }
  // The AI results of one kind only, for the press that approves it.
  async function kindRows(key) {
    const all = (await pool.query(`select ${columns}
      ${from}
      ${body}
      where ${active}`)).rows;
    const ids = all.filter(item => kindOf(item) === key).map(item => item.id);
    return (await rowsOf(' and q.id = any($1)', [ids])).filter(item => item.passed && kindOf(item) === key);
  }
  // A save reads for itself: it must not be handed an answer begun before the last press.
  const read = sharedRead(readNow);
  const view = (rows, plan) => {
    const row = plan.next && rows.find(item => item.id === plan.next.id);
    return { next: row ? { id: row.id, stageId: row.stageId, review: row.review, screen: row.screen,
      sameKind: rows.filter(item => item.passed && kindOf(item) === plan.next.kind).length, spot: plan.spot, done: plan.next.done, state: plan.next.state } : null,
    remaining: plan.remaining, kinds: plan.kinds, held: plan.held, waiting: plan.waiting, approved: plan.approved };
  };
  return {
    // One question looked at from the list: which devices have passed this version of it.
    async ownerCheckQuestion(id) {
      const { row, records } = await readOne(id);
      if (!row) return { question: null };
      return { question: { review: row.review, screen: row.screen,
        state: statesOf(records.filter(item => item.label === PREFIX + kindOf(row)), row) } };
    },
    // For the list: every question with a press, as each device says about the version shown now.
    async ownerCheckAll() {
      const { rows, records } = await read();
      const byKind = new Map();
      for (const record of records) (byKind.get(record.label) ?? byKind.set(record.label, []).get(record.label)).push(record);
      const states = {};
      for (const row of rows) {
        const own = byKind.get(PREFIX + kindOf(row));
        const state = own && statesOf(own, row);
        if (state && DEVICES.some(device => state[device] !== 'none')) states[row.id] = state;
      }
      // The counts of the owner's check come from the same read, so the list asks only once.
      return { states, remaining: planOwnerCheck(rows, records).remaining, fixed: fixedSince(rows, records) };
    },
    // What the question said when the owner sent it back.
    async ownerCheckBefore(id) {
      const { rows, records } = await readOne(id);
      const sent = fixedSince(rows.filter(row => row.id === id), records)[id];
      if (!sent) return { before: null };
      const found = await pool.query(`select payload_text from ${ns}.versions where review_mark = $1 limit 1`, [sent.review]);
      return { before: found.rows[0] ? JSON.parse(found.rows[0].payload_text) : null };
    },
    async ownerCheck(device) {
      const { rows, records } = await read();
      return view(rows, planOwnerCheck(rows, records, DEVICES.includes(device) ? device : 'phone'));
    },
    async saveOwnerCheck(body, actor) {
      const { id, result, review, screen, seconds, device, on, list } = body ?? {};
      if (typeof id !== 'string' || !['ok', 'fix', 'none'].includes(result) || !DEVICES.includes(device) || !Number.isInteger(seconds) || seconds < 0) {
        throw invalid('確認の内容を確かめてください。');
      }
      // A press from the list needs only its own question; the owner's check also asks what is next.
      const { rows, row, records } = list ? await readOne(id)
        : await readNow().then(read => ({ ...read, row: read.rows.find(item => item.id === id) }));
      // From the list the owner may judge a question the AI checks have not passed; it approves no other one.
      if (!row || (!row.passed && !list) || row.review !== review || row.screen !== screen) {
        throw Object.assign(new Error('この問題は変わりました。開き直してください。'), { status: 409 });
      }
      const key = kindOf(row), mark = item => ({ id: item.id, review: item.review, screen: item.screen });
      const before = statesOf(records.filter(item => item.label === PREFIX + key), row);
      // Only the second OK approves the kind.
      const completed = result === 'ok' && DEVICES.every(item => item === device || before[item] === 'ok');
      const items = completed && row.passed
        ? (list ? await kindRows(key) : rows.filter(item => item.passed && kindOf(item) === key)).map(mark) : [];
      const record = { label: PREFIX + key, items, sample: [{ ...mark(row), result, device }] };
      await pool.query(`insert into ${ns}.question_approvals
          (id, trial, grade_id, label, items, excluded, sample, seconds, approved_by) values ($1,false,$2,$3,$4,'[]',$5,$6,$7)`,
        [randomUUID(), row.stageId.split('.')[1], record.label, JSON.stringify(items), JSON.stringify(record.sample),
          Math.min(seconds, 86400), actor]);
      const saved = { completed, state: { ...before, [device]: result } };
      return list ? saved : { ...view(rows, planOwnerCheck(rows, [...records, record], DEVICES.includes(on) ? on : device)), ...saved };
    },
  };
}
