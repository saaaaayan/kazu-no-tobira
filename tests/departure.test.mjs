import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { afterBlock, departureCap, departureGrades, reachableIslands, startChoices, startSearch } from '../src/domain/departure.ts';

const run = (grade, cap, scores) => {
  let search = startSearch(grade, cap);
  const asked = [];
  for (const score of scores) {
    if (search.recommended !== undefined) break;
    asked.push(departureGrades[search.next - 1]);
    search = afterBlock(search, score);
  }
  return { asked, recommended: search.recommended && departureGrades[search.recommended - 1] };
};

test('the published limit is the last grade with questions in an unbroken run', () => {
  assert.equal(departureCap(['preschool', 'e1', 'e2']), 3);
  assert.equal(departureCap(['preschool', 'e1', 'e2', 'e3']), 4);
  assert.equal(departureCap(['preschool', 'e2']), 1);
  assert.equal(departureCap([]), 0);
});

test('it starts two grades below, a grown-up from grade six, within the limits', () => {
  assert.equal(startSearch('e4', 13).next, departureGrades.indexOf('e2') + 1);
  assert.equal(startSearch('preschool', 13).next, 1);
  assert.equal(startSearch('general', 13).next, departureGrades.indexOf('e6') + 1);
  // With questions up to grade two only, everyone still starts at an island that has them.
  for (const grade of [...departureGrades, 'general']) {
    const search = startSearch(grade, 3);
    assert.ok(search.next >= 1 && search.next <= 3 && search.top <= 3, grade);
  }
});

test('five right goes up, two or fewer goes down, three or four ends there', () => {
  assert.equal(run('e6', 13, [3]).recommended, 'e4');
  assert.equal(run('e6', 13, [0, 0, 0, 0]).recommended, 'preschool');
  const up = run('e4', 13, [5, 5, 5, 5, 5]);
  assert.ok(up.asked.length <= 5 && up.recommended);
  assert.equal(new Set(up.asked).size, up.asked.length);
  assert.equal(run('e1', 3, [5, 5, 5]).recommended, 'e2');
});

test('beyond one grade above is asked only after five right there', () => {
  // Grade three: the first limit is grade four.
  const held = run('e3', 13, [5, 5, 5, 0, 0]);
  assert.deepEqual(held.asked.slice(0, 2), ['e1', 'e3']);
  const first = departureGrades.indexOf('e4');
  let search = startSearch('e3', 13);
  for (let i = 0; i < 5 && search.recommended === undefined; i += 1) {
    if (!search.expanded) assert.ok(search.next <= first + 1);
    search = afterBlock(search, 5);
  }
  assert.ok(search.expanded);
});

test('every run of answers ends within five blocks, on grades that were checked for questions', () => {
  for (const grade of [...departureGrades, 'general']) for (const cap of [1, 3, 5, 13]) {
    const reach = new Set(reachableIslands(startSearch(grade, cap)));
    const walk = (search, asked) => {
      if (search.recommended !== undefined) {
        assert.ok(search.recommended >= 1 && search.recommended <= cap, grade + ' ' + cap);
        return;
      }
      assert.ok(asked.length < 5 && !asked.includes(search.next) && reach.has(search.next), grade + ' ' + cap + ' ' + asked);
      for (let score = 0; score <= 5; score += 1) walk(afterBlock(search, score), [...asked, search.next]);
    };
    walk(startSearch(grade, cap), []);
  }
});

test('the database keeps a door to its own player and changes a start only while it is pending', () => {
  const sql = fs.readFileSync(new URL('../supabase/migrations/20270101800000_departure_door.sql', import.meta.url), 'utf8');
  assert.match(sql, /enable row level security[\s\S]*enable row level security/);
  assert.match(sql, /learning\.own_learner\(learner_id\)/);
  assert.match(sql, /p\.start_pending\s+and p\.user_id::text = current_setting\('kazu\.learner_user_id', true\)/);
  assert.doesNotMatch(sql, /\b(drop|truncate)\b|delete from/i);
});

test('every island from the present grade to the recommended one can be chosen', () => {
  assert.deepEqual(startChoices('preschool', 'e2'), ['preschool', 'e1', 'e2']);
  // The recommendation can be below the present grade.
  assert.deepEqual(startChoices('e4', 'e2'), ['e2', 'e3', 'e4']);
  assert.deepEqual(startChoices('e2', 'e2'), ['e2']);
  assert.deepEqual(startChoices('general', 'e2'), ['preschool', 'e1', 'e2']);
  // Nothing recommended yet: the present grade's island only.
  assert.deepEqual(startChoices('e4'), ['e4']);
  // The screen and the server use the same range.
  for (const path of ['../server/departure.mjs', '../src/components/DepartureDoor.tsx']) {
    assert.match(fs.readFileSync(new URL(path, import.meta.url), 'utf8'), /startChoices\(/, path);
  }
});

test('the server accepts only the islands of that range when a start is confirmed', async () => {
  const { departure } = await import('../server/departure.mjs');
  const confirm = async (grade, recommended, island) => {
    const saved = [];
    const client = { query: async () => ({ rows: [{ grade, status: 'recommended',
      state: { search: { recommended: departureGrades.indexOf(recommended) + 1 } } }] }) };
    const [status] = await departure(null, run => run(client, 'learner', true), { op: 'confirm', island },
      async () => ({ grade, confirm: async value => saved.push(value) }));
    return status === 200 && saved[0] === island;
  };
  for (const [grade, recommended] of [['preschool', 'e2'], ['e4', 'e2']]) {
    const inside = startChoices(grade, recommended);
    for (const island of departureGrades) assert.equal(await confirm(grade, recommended, island), inside.includes(island), grade + ' ' + island);
  }
});
