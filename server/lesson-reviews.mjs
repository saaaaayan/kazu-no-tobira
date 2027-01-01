// The owner's look at the study page of each stage (C63). The note is the owner's request to whoever
// fixes the page. Nothing is changed or removed: each press is added, and the latest one counts.
const fail = message => Object.assign(new Error(message), { status: 400 });
const LESSON = /^[a-z0-9]{2,12}\.stage-[nts]\d\d$/;
const columns = `lesson_id as "lessonId", content_mark as mark, device, result, page, note,
  to_char(recorded_at at time zone 'Asia/Tokyo', 'YYYY-MM-DD HH24:MI') as at`;

export function createLessonReviews(pool) {
  return {
    // The latest press of each page on each device.
    async lessonReviews() {
      return { rows: (await pool.query(`select distinct on (lesson_id, device) ${columns}
        from question_catalog.lesson_reviews order by lesson_id, device, id desc`)).rows };
    },
    async lessonReviewHistory(id) {
      if (typeof id !== 'string' || !LESSON.test(id)) throw fail('学習ページの指定を確認してください。');
      return { rows: (await pool.query(`select ${columns} from question_catalog.lesson_reviews
        where lesson_id = $1 order by lesson_reviews.id desc limit 50`, [id])).rows };
    },
    async saveLessonReview(body, actor) {
      const { lessonId, mark, device, result, page, note = '' } = body ?? {};
      if (typeof lessonId !== 'string' || !LESSON.test(lessonId) || typeof mark !== 'string' || !/^[a-f0-9]{16}$/.test(mark) ||
        !['phone', 'pc'].includes(device) || !['ok', 'fix', 'none'].includes(result) ||
        !Number.isInteger(page) || page < 1 || page > 100 || typeof note !== 'string' || note.length > 1000) {
        throw fail('確認の内容を確かめてください。');
      }
      return { row: (await pool.query(`insert into question_catalog.lesson_reviews
        (lesson_id, content_mark, device, result, page, note, actor) values ($1,$2,$3,$4,$5,$6,$7)
        returning ${columns}`, [lessonId, mark, device, result, page, note.trim(), actor])).rows[0] };
    },
  };
}
