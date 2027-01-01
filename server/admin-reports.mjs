// What players said about questions, newest first. The note is free text a child may have
// written: only behind the administrator check, and no player is recorded with it.
export function createAdminReports(pool) {
  return {
    async listReports() {
      return (await pool.query(`select r.id::int as id, r.question_id, r.category as reason, r.body as note,
          r.device, r.state, to_char(r.reported_at at time zone 'Asia/Tokyo', 'YYYY-MM-DD') as day,
          v.version_id::int as version_id, v.payload_text
        from question_catalog.reports r
        left join question_catalog.versions v on v.fingerprint = r.fingerprint
        where r.source = 'user' order by r.id desc limit 200`)).rows.map(({ payload_text: payload, ...row }) => {
        let question;
        try { const value = JSON.parse(payload); question = [value.question, value.prompt].filter(Boolean).join(' '); } catch { question = ''; }
        return { ...row, question };
      });
    },
  };
}
