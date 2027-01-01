// "This question looks wrong" (DD_QUESTION_REPORT 1): what is accepted, and what is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { browserKind, deviceKind, playRound, shownContent } from '../server/play.mjs';
import { createAdminReports } from '../server/admin-reports.mjs';
import { csvLine } from '../src/domain/questionChecks.ts';
import { onlineQuestionReview } from '../server/online-question-review.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const attempt = '11111111-1111-4111-8111-111111111111';
function server(outcome) {
  const sent = [];
  const within = async run => run({ query: async (sql, values) => { sent.push([sql, values]); return { rows: [{ outcome }] }; } });
  return { sent, report: body => playRound(null, within, 'report', body, 'Mozilla/5.0 (Linux; Android 17) Mobile') };
}

test('only the kind of device is kept, never the browser name', () => {
  assert.equal(deviceKind('Mozilla/5.0 (iPad; CPU OS 20_0)', false), 'ios/web');
  assert.equal(deviceKind('Mozilla/5.0 (Windows NT 10.0)', true), 'windows/app');
  assert.equal(deviceKind(undefined, 'yes'), 'other/web');
});

test('a report carries the round, the place, a reason and at most 200 characters', async () => {
  const { sent, report } = server('saved');
  assert.deepEqual(await report({ attempt, seq: 2, reason: 'figure', note: '  😀'.concat('あ'.repeat(199)) }), [200, { saved: true }]);
  assert.deepEqual(sent[0][1].slice(0, 3), [attempt, 2, 'figure']);
  assert.equal(sent[0][1][4], 'android/web other - -');
  for (const body of [{ attempt, seq: 0, reason: 'answer', note: 'あ'.repeat(201) }, { attempt, seq: 0, reason: 'else' },
    { attempt: 'x', seq: 0, reason: 'answer' }, { attempt: [attempt], seq: 0, reason: 'answer' },
    { attempt, seq: 0, reason: 'answer', note: 5 }, { attempt, seq: -1, reason: 'answer' }]) {
    assert.equal((await report(body))[0], 400);
  }
  assert.equal(sent.length, 1);
  assert.equal((await server('unknown').report({ attempt, seq: 0, reason: 'other' }))[0], 404);
  assert.equal((await server('full').report({ attempt, seq: 0, reason: 'other' }))[0], 429);
});

test('only the game roles may add a report, and only through the function', () => {
  const sql = read('supabase/migrations/20270101500000_question_reports.sql');
  assert.match(sql, /from public, anon, authenticated, service_role;/);
  assert.match(sql, /to kazu_play, kazu_member_play;/);
  assert.doesNotMatch(sql, /grant (select|insert|update|delete)/i);
  assert.match(read('account/screen.mjs'), /'play-report'/);
  assert.match(read('supabase/functions/learner-account/index.mjs'), /'play-start','play-answer','play-report'/);
});

test('reports are read by the administrator only', async () => {
  let calls = 0;
  const handler = onlineQuestionReview({ store: { async listReports() { calls++; return []; } },
    auth: { async authenticate(t) { return t === 'owner' ? { subject: 'o', isAdministrator: true } : t === 'user' ? { subject: 'u', isAdministrator: false } : null; } } });
  const get = token => handler(new Request('https://example.com/question-admin/reports',
    { headers: { Origin: 'https://saaaaayan.github.io', ...(token ? { Authorization: 'Bearer ' + token } : {}) } }));
  assert.equal((await get()).status, 401);
  assert.equal((await get('user')).status, 403);
  assert.equal(calls, 0);
  assert.equal((await get('owner')).status, 200);
  const store = createAdminReports({ query: async () => ({ rows: [{ id: 1, payload_text: '{"question":"1+1","prompt":"こたえ"}' }] }) });
  assert.deepEqual(await store.listReports(), [{ id: 1, from_device: false, question: '1+1 こたえ' }]);
});

test('only the administrator changes how far a report has got, to one of the five states', async () => {
  const asked = [];
  const store = createAdminReports({ query: async (sql, values) => { asked.push(values); return { rows: values[0] === 7 ? [{ state: values[1] }] : [] }; } });
  const handler = onlineQuestionReview({ store, auth: { async authenticate(t) { return { subject: t, isAdministrator: t === 'owner' }; } } });
  const post = (token, body) => handler(new Request('https://example.com/question-admin/report-state', { method: 'POST',
    headers: { Origin: 'https://saaaaayan.github.io', Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
  assert.equal((await post('user', { id: 7, state: 'fixed' })).status, 403);
  for (const body of [{ id: 7, state: 'done' }, { id: '7', state: 'fix' }, { id: 0, state: 'fix' }, {}]) assert.equal((await post('owner', body)).status, 400);
  assert.equal(asked.length, 0);
  assert.equal((await post('owner', { id: 8, state: 'fix' })).status, 404);
  assert.deepEqual(await (await post('owner', { id: 7, state: 'checking' })).json(), { state: 'checking' });
  assert.match(read('supabase/migrations/20270101600000_question_report_states.sql'), /grant update \(state, closed_at\)/);
});

test('a note cannot become a formula in the saved CSV', () => {
  for (const note of ['=1+1', ' =1+1', '\n=1+1', '\uFEFF=1+1', '　@x', '|cmd', '\tx']) {
    assert.ok(csvLine([note]).startsWith('"\''), JSON.stringify(note));
  }
  assert.equal(csvLine(['えが 3こ']), '"えが 3こ"');
});

test('where it was played: browser name and major version, screen size and game version', async () => {
  const agents = { safari17: 'Mozilla/5.0 (iPhone) AppleWebKit/605 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    chrome140: 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36',
    edge140: 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0.0.0 Safari/537.36 Edg/140.0', other: 'curl/8' };
  for (const [kind, agent] of Object.entries(agents)) assert.equal(browserKind(agent), kind);
  const { sent, report } = server('saved');
  await report({ attempt, seq: 0, reason: 'other', screen: '390x844', version: '0.2.184' });
  await report({ attempt, seq: 0, reason: 'other', screen: 'x'.repeat(99), version: { v: 1 } });
  assert.deepEqual(sent.map(item => item[1][4].split(' ').slice(2)), [['390x844', '0.2.184'], ['-', '-']]);
});

test('a round the server does not record sends what was shown, bounded to the listed fields', async () => {
  const shown = { stage: 'preschool-01', questionId: 'p1', question: 'いくつ？', choices: ['1', '2'], answer: '2', secret: 'x' };
  const { sent, report } = server('saved');
  assert.equal((await report({ shown, reason: 'other' }))[0], 200);
  assert.match(sent[0][0], /add_device_report/);
  assert.deepEqual(JSON.parse(sent[0][1][0]), { stage: 'preschool-01', questionId: 'p1', question: 'いくつ？', choices: ['1', '2'], answer: '2' });
  for (const bad of [{ ...shown, question: 'あ'.repeat(1001) }, { ...shown, stage: 'a b' }, { ...shown, choices: Array(12).fill('あ'.repeat(200)), figure: 'x'.repeat(3000) }, {}, 'x']) {
    assert.equal((await report({ shown: bad, reason: 'other' }))[0], 400);
  }
  assert.equal(shownContent(undefined), undefined);
});

test('a sender is blocked and unblocked only by the administrator, by its code', async () => {
  const asked = [];
  const store = createAdminReports({ query: async (sql, values) => { asked.push([sql, values]); return { rows: [] }; } });
  await assert.rejects(store.setReportBlock({ sender: 'x', blocked: true }), { status: 400 });
  assert.deepEqual(await store.setReportBlock({ sender: '0123456789abcdef', blocked: true }), { blocked: true });
  await store.setReportBlock({ sender: '0123456789abcdef', blocked: false });
  assert.deepEqual(asked.map(([sql]) => sql.split(' ')[0]), ['insert', 'delete']);
  const handler = onlineQuestionReview({ store, auth: { async authenticate(t) { return { subject: t, isAdministrator: false }; } } });
  assert.equal((await handler(new Request('https://example.com/question-admin/report-block', { method: 'POST',
    headers: { Origin: 'https://saaaaayan.github.io', Authorization: 'Bearer user', 'Content-Type': 'application/json' }, body: '{}' }))).status, 403);
});
