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
  return {
    async listLearners() {
      return (await pool.query('select * from question_catalog.admin_learners()')).rows.map(withGrade);
    },
    async learnerDetail(id) {
      if (!uuid.test(id ?? '')) throw fail(400, '利用者の指定が正しくありません。');
      const value = (await pool.query('select question_catalog.admin_learner($1) as detail', [id])).rows[0]?.detail;
      if (!value) throw fail(404, '利用者が見つかりません。');
      return withGrade(value);
    },
  };
}
