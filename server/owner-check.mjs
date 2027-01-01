// The owner looks at one representative question per kind (C27_OWNER_CHECK_SCREEN, a trial on DEV).
// A kind is stage + way of answering + kind of figure: the phone looks at one of every kind.
// The PC looks at one of every type (way of answering + kind of figure), whatever the stage. The figures
// drawn on DEV are told apart by what they draw (figure-types.mjs). Decisions are kept as approval records,
// which are only added: "seen by the owner" is the sample, "approved by the representative" the rest.
// A phone and a PC are judged apart: a question is approved when its kind's phone question and its
// type's PC question are OK. A send-back on the phone stops its kind; on the PC, the PC check of its type.
import { randomUUID } from 'node:crypto';
import { sharedRead } from './shared-read.mjs';
import { reviewState } from './review-state.mjs';
import { SCREEN_FIXES } from './screen-fixes.mjs';
import { FIGURE_TYPES } from './figure-types.mjs';

const ns = 'question_catalog';
export const PREFIX = '代表確認:';
export const REASONS = ['見にくい', 'おかしい', 'むずかしい', 'その他'];
export const DEVICES = ['phone', 'pc'];
const invalid = message => Object.assign(new Error(message), { status: 400 });

export const kindOf = row => [row.stageId, row.type ?? '', row.figure ?? ''].join('|');
// A drawn figure that is not in the list is a type of its own, rather than share one unseen.
const typeFrom = (type, figure, id) => type + '|' + (figure === 'devFigure' ? 'devFigure:' + (FIGURE_TYPES[id] ?? id) : figure);
const typeOfRow = row => typeFrom(row.type ?? '', row.figure ?? '', row.id);
// The PC type of the question a press was made on.
const typeOfRecord = record => {
  const [, type, figure] = record.label.slice(PREFIX.length).split('|');
  return typeFrom(type, figure, record.sample[0]?.id);
};

// The one most likely to break on screen: long text, large numbers, many choices, a figure with much in it.
export function weight(row) {
  const text = String(row.question ?? '') + String(row.choices ?? '');
  const digits = Math.max(0, ...(text.match(/\d+/g) ?? []).map(number => number.length));
  return text.length + digits * 10 + Math.min(Number(row.figureSize) || 0, 2000) / 40;
}
const heaviest = rows => [...rows].sort((a, b) => weight(b) - weight(a) || a.id.localeCompare(b.id))[0];
// Sent back for something to be made later, for this question alone (K00-018, 2027-01-01): it holds no
// kind and no type, and is neither asked nor approved until it is taken off this list. The send-back stays,
// so what was passed before it does not count and the owner looks at another question.
export const LATER = new Map([['draft:toc.e1.t13:009', 'カードを動かして答える形にする']]);
const same = (row, mark) => row.review === mark.review && row.screen === mark.screen;
// A press that sent a question back, and a fix of the screen alone made after it on that device.
const screenFixed = (sent, fixes) => Boolean(sent.at) && fixes.some(fix => fix.id === sent.id
  && fix.devices.includes(sent.device) && Date.parse(fix.at) > Date.parse(sent.at));
// Still held: the question is as it was when sent back, and nothing about its screen was fixed since.
const stillSent = (row, sent, fixes) => row.id === sent.id && !LATER.has(row.id) && same(row, sent) && !screenFixed(sent, fixes);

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

// The records of one kind since the last time it was sent back on that device, and that decision.
function sinceFix(records, device) {
  const at = records.map(record => record.sample[0]?.device === device && record.sample[0].result).lastIndexOf('fix');
  return { sent: at < 0 ? undefined : records[at].sample[0], records: records.slice(at + 1) };
}

// What the PC has said about a type: sent back last, or passed since then.
function pcOfType(records) {
  const sent = effective(records).map(record => record.sample[0]).filter(item => item.device === 'pc');
  const at = sent.map(item => item.result).lastIndexOf('fix');
  return { sent: at < 0 ? undefined : sent[at], ok: sent.slice(at + 1).some(item => item.result === 'ok') };
}
// The kind's latest phone OK on a question that is still the same, since the kind was last sent back.
const phoneOk = (records, rows) => [...records].reverse().map(record => record.sample[0])
  .find(sent => sent.device === 'phone' && sent.result === 'ok' && rows.some(row => row.id === sent.id && same(row, sent)));

/** rows: the questions shown now, with their AI results. records: this screen's decisions, oldest first.
    device: where the owner is looking, so that what is still open there comes first. */
export function planOwnerCheck(rows, records, device = 'phone', fixes = SCREEN_FIXES) {
  const kinds = new Map();
  for (const row of rows) {
    const key = kindOf(row);
    (kinds.get(key) ?? kinds.set(key, { key, rows: [], records: [] }).get(key)).rows.push(row);
  }
  for (const record of records) kinds.get(record.label.slice(PREFIX.length))?.records.push(record);
  const types = new Map();
  const typeFor = key => types.get(key) ?? types.set(key, { records: [], eligible: [] }).get(key);
  for (const record of records) typeFor(typeOfRecord(record)).records.push(record);
  for (const row of rows) typeFor(typeOfRow(row));
  // A send-back on the PC stops the PC check of that type until that question has changed.
  for (const [key, type] of types) {
    Object.assign(type, pcOfType(type.records));
    type.held = Boolean(type.sent) && rows.some(row => typeOfRow(row) === key && stillSent(row, type.sent, fixes));
  }
  const queue = [], approved = [], entries = new Map();
  let held = 0, waiting = 0;
  // One entry per question: done says on which devices nothing is asked of it.
  const ask = (kind, row, which, since) => {
    let entry = entries.get(row.id);
    if (!entry) {
      entry = { kind: kind.key, id: row.id, done: { phone: true, pc: true }, state: statesOf(kind.records, row) };
      entries.set(row.id, entry);
      queue.push(entry);
    }
    entry.done[which] = passedOn(since, row)[which];
  };
  for (const kind of [...kinds.values()].sort((a, b) => a.key.localeCompare(b.key))) {
    const eligible = kind.rows.filter(row => row.passed && !LATER.has(row.id));
    const since = sinceFix(effective(kind.records), 'phone');
    // On hold until the question that was sent back on the phone has changed.
    if (since.sent && kind.rows.some(row => stillSent(row, since.sent, fixes))) { held++; continue; }
    for (const row of eligible) typeFor(typeOfRow(row)).eligible.push({ ...row, kind, since });
    if (!eligible.length) { waiting++; continue; }
    const listed = new Map();
    for (const record of since.records) for (const item of record.items) listed.set(item.id, item);
    // Approved. A question that was approved and has changed since is asked again.
    const changed = eligible.filter(row => listed.has(row.id) && !same(row, listed.get(row.id)));
    const passed = changed.length ? undefined : listed.size || phoneOk(since.records, eligible);
    if (passed) {
      for (const row of eligible) {
        const type = types.get(typeOfRow(row));
        if (type.ok && !type.held) approved.push({ kind: kind.key, id: row.id });
      }
      continue;
    }
    // A question already OK on a device is never asked for on that device again.
    const unpassed = eligible.filter(row => statesOf(kind.records, row).phone !== 'ok');
    // The question already passed on the PC is the one to look at on the phone.
    let next = changed.length ? heaviest(changed) : since.records.map(record => record.sample[0]).reverse()
      .map(sent => sent && unpassed.find(row => row.id === sent.id && same(row, sent))).find(Boolean);
    // After a send-back another one is shown, if there is one.
    const others = unpassed.filter(row => row.id !== since.sent?.id);
    next = next && unpassed.includes(next) ? next : heaviest(others.length ? others : unpassed);
    if (next) ask(kind, next, 'phone', since.records); else waiting++;
  }
  for (const type of types.values()) {
    if (type.held || type.ok) continue;
    // Another one than those already passed on the PC, also when a send-back took their OK from the type.
    const unpassed = type.eligible.filter(row => statesOf(row.kind.records, row).pc !== 'ok');
    const others = unpassed.filter(row => row.id !== type.sent?.id);
    const next = heaviest(others.length ? others : unpassed);
    if (next) ask(next.kind, next, 'pc', next.since.records);
  }
  queue.sort((a, b) => a.kind.localeCompare(b.kind));
  // Now and then one more from what was approved without being seen, to test the method.
  const seen = new Set(records.flatMap(record => record.sample.map(item => item.id)));
  const unseen = approved.filter(item => !seen.has(item.id));
  const spot = records.length % 20 === 19 && unseen.length
    ? { ...unseen[(records.length * 7919) % unseen.length], done: { phone: false, pc: false }, state: { phone: 'none', pc: 'none' } } : undefined;
  // Only what is still open on the device in hand: one already judged on it is not shown again.
  return { queue, next: spot ?? queue.find(item => !item.done[device]),
    spot: Boolean(spot), kinds: kinds.size, held, heldTypes: [...types.values()].filter(type => type.held).length,
    types: types.size, later: rows.filter(row => LATER.has(row.id)).length, waiting, approved: approved.length,
    remaining: Object.fromEntries(DEVICES.map(item => [item, queue.filter(entry => !entry.done[item]).length])) };
}

// Questions the owner sent back that have changed since, and have not been judged again.
export function fixedSince(rows, records, fixes = SCREEN_FIXES) {
  const latest = new Map();
  for (const record of records) { const sent = record.sample[0]; if (sent) latest.set(sent.device + '|' + sent.id, sent); }
  const found = {};
  for (const row of rows) {
    const old = DEVICES.map(device => latest.get(device + '|' + row.id)).filter(sent => sent?.result === 'fix' && (!same(row, sent) || screenFixed(sent, fixes)));
    if (old.length) found[row.id] = { devices: old.map(sent => sent.device), review: old[0].review };
  }
  return found;
}

// Questions answered in play by the owner (owner-play.mjs), added to what the
// check screen says, which comes first. An unfinished report of the same version turns the play into a
// send-back. A press taken back after the play keeps it off until the question is played again.
// None of this approves any other question.
export function withPlays(rows, records, states, plays) {
  const byId = new Map(rows.map(row => [row.id, row]));
  const latest = new Map();
  for (const record of records) { const sent = record.sample[0]; if (sent) latest.set(sent.device + '|' + versionOf(sent), sent); }
  const merged = { ...states }, played = {};
  for (const item of plays) {
    const row = byId.get(item.id);
    if (!row || !same(row, item)) continue;
    const pressed = latest.get(item.device + '|' + versionOf(item));
    if (pressed && (pressed.result !== 'none' || Date.parse(pressed.at) > Date.parse(item.at))) continue;
    merged[item.id] = { phone: 'none', pc: 'none', ...merged[item.id], [item.device]: item.reported ? 'fix' : 'ok' };
    (played[item.id] ??= []).push(item.device);
  }
  return { states: merged, played };
}

export function createOwnerCheck(pool) {
  const columns = `q.id, q.stage_id as "stageId", v.review_mark as review, v.screen_mark as screen,
        p.body ->> 'question' as question, p.body ->> 'choices' as choices, p.body ->> 'type' as type,
        p.body -> 'diagram' ->> 'kind' as figure, length(coalesce(p.body ->> 'diagram', '')) as "figureSize"`;
  const from = `from ${ns}.questions q
      join ${ns}.versions v on v.fingerprint = q.fingerprint`;
  const body = 'cross join lateral (select v.payload_text::jsonb as body) p';
  // Preschool questions are served from the database (C62) but are not in this check yet.
  const active = "q.active and q.id like 'draft:%' and q.id not like 'draft:toc.preschool.%'";
  // The rows with their AI results. Reading every one walks all the reviews, which can pass the
  // time limit while the database is busy, so one question is read by itself.
  const rowsOf = async (which = '', values) => (await pool.query(`${reviewState(active + which)}
      select ${columns},
        st.content_passed and st.screen_pass and not st.screen_fail as passed
      ${from}
      join state st on st.question_id = q.id
      ${body}`, values)).rows;
  // Each press carries when it was made, to know whether a fix of the screen came after it.
  const decisions = async () => (await pool.query(`select label, items, sample, approved_at from ${ns}.question_approvals
      where label like $1 order by approved_at, id`, [PREFIX + '%'])).rows.map(record => ({ ...record,
    sample: record.sample.map(sent => ({ ...sent, at: record.approved_at && new Date(record.approved_at).toISOString() })) }));
  // Extra to the check itself: if it cannot be read, the screen and its presses work without it.
  const playsOf = async (which = '', values) => {
    try {
      return (await pool.query(`select p.question_id as id, p.review_mark as review, p.screen_mark as screen,
          p.device, p.played_at as at, o.fingerprint is not null as reported
        from ${ns}.owner_plays p
        left join ${ns}.owner_devices d on d.id = p.owner_device
        left join (select distinct fingerprint from ${ns}.reports
          where source = 'user' and state not in ('fixed', 'wontfix')) o on o.fingerprint = p.fingerprint
        where d.plays_void is not true${which}`, values)).rows.map(item => ({ ...item, at: new Date(item.at).toISOString() }));
    } catch (error) {
      console.error('Owner plays were not read:', error?.code ?? error?.name);
      return [];
    }
  };
  async function readNow() {
    return { rows: await rowsOf(), records: await decisions() };
  }
  async function readOne(id) {
    const rows = await rowsOf(' and q.id = $1', [id]);
    return { rows, row: rows.find(item => item.id === id), records: await decisions() };
  }
  // The AI results of some kinds only, for the press that approves them.
  async function kindRows(keys) {
    const all = (await pool.query(`select ${columns}
      ${from}
      ${body}
      where ${active}`)).rows;
    const ids = all.filter(item => keys.includes(kindOf(item))).map(item => item.id);
    return (await rowsOf(' and q.id = any($1)', [ids])).filter(item => item.passed && keys.includes(kindOf(item)));
  }
  // A save reads for itself: it must not be handed an answer begun before the last press.
  const read = sharedRead(readNow);
  const view = (rows, plan) => {
    const row = plan.next && rows.find(item => item.id === plan.next.id);
    return { next: row ? { id: row.id, stageId: row.stageId, review: row.review, screen: row.screen,
      sameKind: rows.filter(item => item.passed && kindOf(item) === plan.next.kind).length, spot: plan.spot, done: plan.next.done, state: plan.next.state } : null,
    remaining: plan.remaining, kinds: plan.kinds, held: plan.held, waiting: plan.waiting, approved: plan.approved };
  };
  // The next question, and what would be asked once that one is OK on this device: worked out from the
  // same read, so the screen can show it at the press without waiting for another one.
  const ahead = (rows, records, device) => {
    const plan = planOwnerCheck(rows, records, device);
    const shown = view(rows, plan);
    if (!shown.next) return shown;
    const { id, review, screen } = shown.next;
    const pressed = { label: PREFIX + plan.next.kind, items: [], sample: [{ id, review, screen, result: 'ok', device }] };
    const { next, remaining } = view(rows, planOwnerCheck(rows, [...records, pressed], device));
    return { ...shown, after: { next, remaining } };
  };
  return {
    // One question looked at from the list: which devices have passed this version of it.
    async ownerCheckQuestion(id) {
      const { row, records } = await readOne(id);
      if (!row) return { question: null };
      const own = records.filter(item => item.label === PREFIX + kindOf(row));
      const { states, played } = withPlays([row], own, { [id]: statesOf(own, row) }, await playsOf(' and p.question_id = $1', [id]));
      return { question: { review: row.review, screen: row.screen, state: states[id], played: played[id] ?? [] } };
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
      return { ...withPlays(rows, records, states, await playsOf()),
        remaining: planOwnerCheck(rows, records).remaining, fixed: fixedSince(rows, records) };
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
      return ahead(rows, records, DEVICES.includes(device) ? device : 'phone');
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
      const pressed = { label: PREFIX + key, items: [], sample: [{ ...mark(row), result, device }] };
      const all = [...records, pressed];
      const own = kind => sinceFix(effective(all.filter(item => item.label === PREFIX + kind)), 'phone').records;
      const type = typeOfRow(row);
      const pcPassed = pcOfType(all.filter(item => typeOfRecord(item) === type)).ok;
      const eligible = async keys => (list ? await kindRows(keys) : rows.filter(item => item.passed && keys.includes(kindOf(item))))
        .filter(item => !LATER.has(item.id));
      const phonePassed = kind => own(kind).some(item => item.sample[0].device === 'phone' && item.sample[0].result === 'ok');
      // Approved with the phone OK of its kind and the PC OK of its type.
      const completed = result === 'ok' && !LATER.has(id) && pcPassed && (device === 'phone' || phonePassed(key));
      if (completed && row.passed) pressed.items = (await eligible([key])).map(mark);
      const added = [pressed];
      // A PC OK also approves the kinds of the same type that were waiting for it.
      if (result === 'ok' && device === 'pc' && pcPassed) {
        // Kinds that can hold questions of this type: the same way of answering and kind of figure.
        const waiting = [...new Set(records.map(item => item.label.slice(PREFIX.length)))]
          .filter(kind => kind !== key && kind.slice(kind.indexOf('|')) === key.slice(key.indexOf('|')))
          .filter(kind => own(kind).every(item => !item.items.length) && phonePassed(kind));
        const found = waiting.length ? await eligible(waiting) : [];
        for (const kind of waiting) {
          const members = found.filter(item => kindOf(item) === kind);
          const sent = members.some(item => typeOfRow(item) === type) && phoneOk(own(kind), members);
          // The phone press is written again, now with what it approves.
          if (sent) added.push({ label: PREFIX + kind, items: members.map(mark),
            sample: [{ ...mark(sent), result: sent.result, device: sent.device }], stageId: members[0].stageId });
        }
      }
      for (const record of added) {
        await pool.query(`insert into ${ns}.question_approvals
          (id, trial, grade_id, label, items, excluded, sample, seconds, approved_by) values ($1,false,$2,$3,$4,'[]',$5,$6,$7)`,
        [randomUUID(), (record.stageId ?? row.stageId).split('.')[1], record.label, JSON.stringify(record.items),
          JSON.stringify(record.sample), Math.min(seconds, 86400), actor]);
      }
      // What play says about the other device stays on the screen; it approves nothing here.
      const shown = withPlays([row], records.filter(item => item.label === PREFIX + key), { [id]: before },
        await playsOf(' and p.question_id = $1', [id])).states[id];
      const saved = { completed, state: { ...shown, [device]: result } };
      return list ? saved : { ...view(rows, planOwnerCheck(rows, [...records, ...added], DEVICES.includes(on) ? on : device)), ...saved };
    },
  };
}
