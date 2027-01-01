// The owner's look at the study pages (C63): who may read and write, what is accepted, and what counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLessonReviews } from '../server/lesson-reviews.mjs';
import { onlineQuestionReview } from '../server/online-question-review.mjs';
import { lessonMark, lessonState } from '../src/domain/lessonReview.ts';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const press = { lessonId: 'e1.stage-n01', mark: 'a'.repeat(16), device: 'phone', result: 'fix', page: 2, note: ' ここを直して ' };

test('only the administrator reads and adds, and bad values never reach the database', async () => {
  const asked = [];
  const store = createLessonReviews({ query: async (sql, values) => { asked.push([sql, values]); return { rows: [{ lessonId: 'e1.stage-n01' }] }; } });
  const handler = onlineQuestionReview({ store, auth: { async authenticate(t) { return t === 'none' ? null : { subject: 'owner-id', isAdministrator: t === 'owner' }; } } });
  const call = (token, path, body) => handler(new Request('https://example.com/question-admin/' + path, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { Origin: 'https://saaaaayan.github.io', Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) } }));
  for (const [token, status] of [['none', 401], ['user', 403]]) {
    assert.equal((await call(token, 'lesson-reviews')).status, status);
    assert.equal((await call(token, 'lesson-review', press)).status, status);
  }
  for (const wrong of [{ lessonId: 'x' }, { mark: 'z' }, { device: 'tv' }, { result: 'ng' }, { page: 0 }, { page: 1.5 }, { note: 'あ'.repeat(1001) }, { note: 5 }]) {
    assert.equal((await call('owner', 'lesson-review', { ...press, ...wrong })).status, 400);
  }
  assert.equal((await call('owner', 'lesson-reviews?id=bad')).status, 400);
  assert.equal(asked.length, 0);
  assert.equal((await call('owner', 'lesson-review', press)).status, 200);
  assert.match(asked[0][0], /insert into question_catalog\.lesson_reviews/);
  assert.deepEqual(asked[0][1], ['e1.stage-n01', press.mark, 'phone', 'fix', 2, 'ここを直して', 'owner-id']);
  assert.equal((await call('owner', 'lesson-reviews')).status, 200);
  assert.equal((await call('owner', 'lesson-reviews?id=e1.stage-n01')).status, 200);
});

test('the table is only added to, and only by the administrator role', () => {
  const sql = read('supabase/migrations/20270102000000_lesson_reviews.sql');
  assert.match(sql, /enable row level security/);
  assert.match(sql, /from public, anon, authenticated, service_role;/);
  assert.match(sql, /grant select, insert on question_catalog\.lesson_reviews to kazu_catalog_review;/);
  assert.doesNotMatch(sql, /grant [^;]*(update|delete)/i);
});

test('a page changed since a press is looked at again', () => {
  const lessons = JSON.parse(read('src/content/stageLessons.e1.json'));
  const marks = lessons.map(lessonMark);
  assert.equal(new Set(marks).size, lessons.length);
  assert.ok(marks.every(mark => /^[a-f0-9]{16}$/.test(mark)));
  assert.notEqual(lessonMark({ ...lessons[0], title: lessons[0].title + '。' }), marks[0]);
  const review = { result: 'fix', mark: marks[0] };
  assert.equal(lessonState(review, marks[0]), 'fix');
  assert.equal(lessonState(review, marks[1]), 'changed');
  assert.equal(lessonState({ ...review, result: 'none' }, marks[0]), 'unchecked');
  assert.equal(lessonState(undefined, marks[0]), 'unchecked');
});
