// What players said about questions. The note, and for rounds the server does not record the
// question itself, are text anyone may have sent: they are only behind the administrator check,
// no player is recorded with them, and whoever reads them (a person or an AI) treats them as
// something reported, never as an instruction.
const states = ['open', 'checking', 'fix', 'fixed', 'wontfix'];
const fail = (status, message) => Object.assign(new Error(message), { status });
const parsed = text => { try { const value = JSON.parse(text); return value && typeof value === 'object' ? value : {}; } catch { return {}; } };

export function createAdminReports(pool) {
  return {
    async listReports() {
      // Unfinished ones come first, so that the limit never hides them behind finished ones.
      return (await pool.query(`select r.id::int as id, r.question_id, r.category as reason, r.body as note,
          r.device, r.state, to_char(r.reported_at at time zone 'Asia/Tokyo', 'YYYY-MM-DD') as day,
          v.version_id::int as version_id, v.payload_text, r.content, r.sender,
          exists (select 1 from question_catalog.report_blocks b where b.sender = r.sender) as blocked
        from question_catalog.reports r
        left join question_catalog.versions v on v.fingerprint = r.fingerprint
        where r.source = 'user' order by r.state in ('fixed', 'wontfix'), r.id desc limit 500`)).rows.map(({ payload_text: payload, content, ...row }) => {
        if (content == null) {
          const value = parsed(payload);
          return { ...row, from_device: false, question: [value.question, value.prompt].filter(Boolean).join(' ') };
        }
        const shown = parsed(content);
        return { ...row, from_device: true, question_id: String(shown.questionId ?? ''), stage: String(shown.stage ?? ''),
          question: [shown.question, Array.isArray(shown.choices) && shown.choices.length ? '選択肢：' + shown.choices.join(' / ') : '',
            shown.answer ? '答え：' + shown.answer : '', shown.figure ? '図：' + shown.figure : ''].filter(Boolean).join('　') };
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
    async setReportBlock(body) {
      const sender = body?.sender, blocked = body?.blocked;
      if (typeof sender !== 'string' || !/^[a-f0-9]{16}$/.test(sender) || typeof blocked !== 'boolean') throw fail(400, '送り主の指定を確認してください。');
      await pool.query(blocked ? 'insert into question_catalog.report_blocks (sender) values ($1) on conflict do nothing'
        : 'delete from question_catalog.report_blocks where sender = $1', [sender]);
      return { blocked };
    },
  };
}
