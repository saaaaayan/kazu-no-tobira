// "Played and moved on" counts as the owner's check (DECISIONS, 2027-01-02). Two ways only: a guest
// on a browser the administrator switched on, or a player the administrator marked.
import { createHash } from 'node:crypto';

export const ownerKeyPattern = /^[A-Za-z0-9_-]{43}$/;
const ns = 'question_catalog';
const hash = value => createHash('sha256').update(value).digest('hex');
const fail = (status, message) => Object.assign(new Error(message), { status });
const kinds = ['phone', 'pc'];
// The kind of machine played on, not how wide its window is: a narrow PC window is still a PC, and a
// phone held sideways a phone. Tablets count as PC.
export function screenKindOf(userAgent) {
  const agent = String(userAgent ?? '');
  if (!agent) return null;
  return /iPhone|iPod|Windows Phone|Android.*Mobile/.test(agent) ? 'phone' : 'pc';
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Inside the transaction that accepted the answers. A failure is taken back to the savepoint,
// so that it never loses an answer. Returns how a guest's browser stands (see the migration).
export async function markOwnerPlay(client, { member = false, ownerKey, screen, browser = 'other' }, attempt, seqs) {
  if (!kinds.includes(screen) || !seqs.length) return null;
  await client.query('savepoint owner_play');
  try {
    let state = null;
    if (member) await client.query(`select ${ns}.record_member_check_play($1, $2, $3)`, [attempt, seqs, screen]);
    else {
      const key = typeof ownerKey === 'string' && ownerKeyPattern.test(ownerKey) ? hash(ownerKey) : null;
      const { rows } = await client.query(`select ${ns}.record_owner_play($1, $2, $3, $4, $5) as owner`, [attempt, seqs, key, screen, browser]);
      state = rows[0]?.owner ?? null;
    }
    await client.query('release savepoint owner_play');
    return state;
  } catch (error) {
    await client.query('rollback to savepoint owner_play');
    console.error('Owner play was not recorded:', error?.code ?? error?.name);
    return null;
  }
}

// Behind the administrator check (online-question-review.mjs).
export function createOwnerDevices(pool) {
  const list = async () => (await pool.query(`select ${ns}.admin_owner_guests() as view`)).rows[0]?.view ?? { devices: [], guests: [] };
  return {
    async ownerDevice(body, actor) {
      const { action, learner = null, device = null, on, forget = false, name, kind } = body ?? {};
      if (action === 'list') return list();
      if (action === 'kind') {
        if (!uuid.test(device ?? '') || !kinds.includes(kind)) throw fail(400, '端末の指定を確認してください。');
        const { rows } = await pool.query(`select ${ns}.admin_set_owner_kind($1, $2) as done`, [device, kind]);
        if (!rows[0]?.done) throw fail(404, 'この端末の記録がもうありません。読み直してください。');
        return list();
      }
      // The number a browser's settings show, pasted by the owner. Nothing is switched unless exactly one has it.
      if (action === 'number') {
        const number = String(body.number ?? '').normalize('NFKC').trim().toUpperCase();
        if (!/^[0-9A-F]{6}$/.test(number)) throw fail(400, '番号は、0〜9とA〜Fの6文字です。「せってい」の「コピー」で写してください。');
        const { rows } = await pool.query(`select ${ns}.admin_set_owner_number($1, $2) as done`, [number, String(actor)]);
        if (rows[0]?.done === 'many') throw fail(409, '同じ番号の端末が2件以上あるため、オンにしていません。開発の担当に知らせてください。');
        if (rows[0]?.done !== 'on') throw fail(404, 'その番号の端末は見つかりません。遊ぶブラウザの「せってい」をもう一度開いて、番号を確かめてください。');
        return list();
      }
      const label = typeof name === 'string' && name.trim() ? name.trim() : null;
      if (action !== 'set' || typeof on !== 'boolean' || typeof forget !== 'boolean' || (label && label.length > 40) ||
          !(device === null ? uuid.test(learner ?? '') : uuid.test(device))) throw fail(400, '端末の指定を確認してください。');
      const { rows } = await pool.query(`select ${ns}.admin_set_owner_guest($1, $2, $3, $4, $5, $6) as done`,
        [device === null ? learner : null, device, on, forget, label, String(actor)]);
      if (!rows[0]?.done) throw fail(404, 'この端末の記録がもうありません。読み直してください。');
      return list();
    },
  };
}
