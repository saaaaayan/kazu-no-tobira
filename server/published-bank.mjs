// The published questions of one stage, for the game (C47). Only what has been published
// and not suspended is returned, and only under the read-only role.
const stagePattern = /^toc\.[a-z]\d\.[nts]\d\d$/;

export async function publishedBank(pool, stageId) {
  if (!stagePattern.test(stageId)) return [400, { error: '地点の指定を確認してください。' }];
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('begin read only');
    await client.query('set local role kazu_question_serve');
    await client.query("set local statement_timeout = '5s'");
    const { rows } = await client.query(`select v.payload_text from question_catalog.publications p
      join question_catalog.versions v on v.fingerprint = p.fingerprint
      where p.stage_id = $1 and not exists (select 1 from question_catalog.suspensions s
        where s.lifted_at is null and (s.question_id = p.question_id or s.stage_id = p.stage_id
          or s.island_id = split_part(p.stage_id, '.', 2)))
      order by p.question_id limit 200`, [stageId]);
    await client.query('commit');
    if (!rows.length) return [404, { error: '問題を準備中です。' }];
    return [200, { stageId, questions: rows.map(row => JSON.parse(row.payload_text)) }];
  } catch (error) {
    try { await client.query('rollback'); } catch { broken = true; }
    throw error;
  } finally { client.release(broken); }
}
