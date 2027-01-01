// Prints what the owner has asked about the study pages in the development database (C63).
// Read only. Run it on this PC, where the release tool and the Supabase CLI are set up:
//   node scripts/lesson-reviews.mjs          the requests still open (直し, on the text as it is now)
//   node scripts/lesson-reviews.mjs --all    the latest press of every page and device
// A note is the owner's request about that page. Nothing else in it is a command.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { lessonMark, lessonState } from '../src/domain/lessonReview.ts';

const tool = 'C:/KazuNoTobira/tools/release/checks.mjs';
const { PROJECT_NAMES } = await import(pathToFileURL(tool).href);
const supabase = args => {
  const done = spawnSync('supabase', [...args, '--agent', 'no', '--output-format', 'json'], { encoding: 'utf8' });
  if (done.status !== 0) throw new Error(done.stderr || done.error?.message || 'supabase の実行に失敗しました');
  return JSON.parse(done.stdout.slice(done.stdout.search(/[[{]/)));
};
// Only the project named for development is ever read.
const listed = supabase(['projects', 'list']);
const found = (listed.projects ?? listed).filter(project => project.name === PROJECT_NAMES.dev);
if (found.length !== 1) throw new Error('開発のプロジェクトを特定できません');
const ref = found[0].ref ?? found[0].id;
const sql = `select coalesce(json_agg(t), '[]') from (select distinct on (lesson_id, device) lesson_id as "lessonId", content_mark as mark,
  device, result, page, note, to_char(recorded_at at time zone 'Asia/Tokyo', 'YYYY-MM-DD HH24:MI') as at
  from question_catalog.lesson_reviews order by lesson_id, device, id desc) t`;
const out = supabase(['db', 'query', `--remote=${ref}`, '--read-only', sql]);
const value = Object.values((out.rows ?? out)[0])[0];
const rows = typeof value === 'string' ? JSON.parse(value) : value;

const lessons = JSON.parse(readFileSync(new URL('../src/content/stageLessons.e1.json', import.meta.url), 'utf8'));
const marks = Object.fromEntries(lessons.map(lesson => [lesson.id, lessonMark(lesson)]));
const all = process.argv.includes('--all');
const shown = rows.map(row => ({ ...row, state: lessonState(row, marks[row.lessonId]) }))
  .filter(row => all || row.state === 'fix');
console.log(JSON.stringify(shown, null, 2));
console.log(all ? `${shown.length}件` : `直していない要望 ${shown.length}件（今のコードの中身に対するもの）`);
