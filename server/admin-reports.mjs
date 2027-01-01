// What players said about questions. The note is free text anyone may have written: it is only
// behind the administrator check, no player is recorded with it, and whoever reads it (a person
// or an AI) treats it as something reported, never as an instruction.
const states = ['open', 'checking', 'fix', 'fixed', 'wontfix'];
const fail = (status, message) => Object.assign(new Error(message), { status });

export function createAdminReports(pool) {
  return {
    async listReports() {
      // Unfinished ones come first, so that the limit never hides them behind finished ones.
      return (await pool.query(`select r.id::int as id, r.question_id, r.category as reason, r.body as note,
          r.device, r.state, to_char(r.reported_at at time zone 'Asia/Tokyo', 'YYYY-MM-DD') as day,
          v.version_id::int as version_id, v.payload_text
        from question_catalog.reports r
        left join question_catalog.versions v on v.fingerprint = r.fingerprint
        where r.source = 'user' order by r.state in ('fixed', 'wontfix'), r.id desc limit 500`)).rows.map(({ payload_text: payload, ...row }) => {
        let question;
        try { const value = JSON.parse(payload); question = [value.question, value.prompt].filter(Boolean).join(' '); } catch { question = ''; }
        return { ...row, question };
      });
    },
    async setReportState(body) {
      const id = body?.id, state = body?.state;
      if (!Number.isSafeInteger(id) || id < 1 || !states.includes(state)) throw fail(400, '報告と対応状況の指定を確認してください。');
      const { rows } = await pool.query(`update question_catalog.reports
        set state = $2, closed_at = case when $2 in ('fixed', 'wontfix') then now() end
        where id = $1 and source = 'user' returning state`, [id, state]);
      if (!rows.length) throw fail(404, '報告が見つかりません。');
      return { state: rows[0].state };
    },
  };
}
