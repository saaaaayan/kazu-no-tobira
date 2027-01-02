// Registered users for the admin page. Personal data: only behind the administrator check.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (status, message) => Object.assign(new Error(message), { status });

// The same school-year rule as the learner-account function: the grade goes up on April 1 (JST)
// counted from the registration or the last manual correction.
const grades = ['e1','e2','e3','e4','e5','e6','j1','j2','j3','h1','h2','h3'];
const schoolYear = value => {
  const tokyo = new Date(new Date(value).getTime() + 9 * 60 * 60 * 1000);
  return tokyo.getUTCFullYear() - (tokyo.getUTCMonth() < 3 ? 1 : 0);
};
export function currentGrade(grade, setAt, now = new Date()) {
  const index = grades.indexOf(grade);
  if (index < 0 || !setAt) return grade;
  return grades[index + Math.max(0, schoolYear(now) - schoolYear(setAt))] ?? 'graduated';
}
const withGrade = ({ grade_set_at: setAt, ...row }) => ({ ...row, grade: currentGrade(row.grade, setAt) });

export function createAdminLearners(pool) {
  // Players whose answers in play count as the owner's check (owner-play.mjs).
  // Extra to the learner screen: if it cannot be read, the rest is still shown.
  const checkers = async () => {
    try {
      return new Set((await pool.query('select * from question_catalog.admin_question_check_players() as player_id')).rows.map(row => row.player_id));
    } catch (error) {
      console.error('Question checkers were not read:', error?.code ?? error?.name);
      return new Set();
    }
  };
  // When each user booked for removal was booked: by player, and by address for a closed
  // account that has no player.
  const deletions = async () => {
    const byPlayer = new Map(), byEmail = new Map();
    for (const row of (await pool.query('select * from question_catalog.admin_deletion_marks()')).rows) {
      if (row.player_id) byPlayer.set(row.player_id, row.requested_at);
      else if (row.email) byEmail.set(row.email, row.requested_at);
    }
    return row => (row.player_id ? byPlayer.get(row.player_id) : byEmail.get(row.email)) ?? null;
  };
  return {
    async listLearners() {
      const open = new Set((await pool.query('select * from question_catalog.admin_all_open_players() as player_id')).rows.map(row => row.player_id));
      const checking = await checkers();
      const deletedAt = await deletions();
      return (await pool.query('select * from question_catalog.admin_learners()')).rows
        .map(row => ({ ...withGrade(row), all_open: open.has(row.player_id), question_check: checking.has(row.player_id), deleted_at: deletedAt(row) }));
    },
    async learnerDetail(id) {
      if (!uuid.test(id ?? '')) throw fail(400, '利用者の指定が正しくありません。');
      const value = (await pool.query('select question_catalog.admin_learner($1) as detail', [id])).rows[0]?.detail;
      if (!value) throw fail(404, '利用者が見つかりません。');
      const { rows } = await pool.query('select * from question_catalog.admin_all_open_players() as player_id');
      return { ...withGrade(value), all_open: rows.some(row => row.player_id === String(id).toLowerCase()),
        question_check: (await checkers()).has(String(id).toLowerCase()),
        deleted_at: (await deletions())({ player_id: String(id).toLowerCase() }) };
    },
    // Lets one player play everything, or takes that back. Only behind the administrator check.
    async setAllOpen(body, actor) {
      if (!uuid.test(body?.player_id ?? '') || typeof body.all_open !== 'boolean') throw fail(400, '利用者の指定が正しくありません。');
      const value = (await pool.query('select question_catalog.admin_set_all_open($1, $2, $3) as all_open',
        [body.player_id, body.all_open, String(actor)])).rows[0]?.all_open;
      if (typeof value !== 'boolean') throw fail(404, '利用者が見つかりません。');
      return { all_open: value };
    },
    async setQuestionCheck(body, actor) {
      if (!uuid.test(body?.player_id ?? '') || typeof body.question_check !== 'boolean') throw fail(400, '利用者の指定が正しくありません。');
      const value = (await pool.query('select question_catalog.admin_set_question_check($1, $2, $3, $4) as question_check',
        [body.player_id, body.question_check, body.forget === true, String(actor)])).rows[0]?.question_check;
      if (typeof value !== 'boolean') throw fail(404, '利用者が見つかりません。');
      return { question_check: value };
    },
  };
}
