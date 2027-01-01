// "Played and moved on" counts as the owner's check (DECISIONS, 2027-01-02). Two ways only: a guest
// on a browser the owner registered, which sends its key, or a player the administrator marked.
import { createHash, randomInt } from 'node:crypto';

export const ownerKeyPattern = /^[A-Za-z0-9_-]{43}$/;
export const inviteAlphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const invitePattern = /^[A-HJ-KM-NP-Z2-9]{8}$/;
export const inviteMinutes = 10;
export const deviceLimit = 10;
const ns = 'question_catalog';
const hash = value => createHash('sha256').update(value).digest('hex');
const fail = (status, message) => Object.assign(new Error(message), { status });
const kinds = ['phone', 'pc'];

// Inside the transaction that accepted the answers. A failure is taken back to the savepoint,
// so that it never loses an answer.
export async function markOwnerPlay(client, { member = false, ownerKey, ownerScreen }, attempt, seqs) {
  if (!kinds.includes(ownerScreen) || !seqs.length) return;
  if (!member && !(typeof ownerKey === 'string' && ownerKeyPattern.test(ownerKey))) return;
  await client.query('savepoint owner_play');
  try {
    if (member) await client.query(`select ${ns}.record_member_check_play($1, $2, $3)`, [attempt, seqs, ownerScreen]);
    else await client.query(`select ${ns}.record_owner_play($1, $2, $3, $4)`, [attempt, seqs, hash(ownerKey), ownerScreen]);
    await client.query('release savepoint owner_play');
  } catch (error) {
    await client.query('rollback to savepoint owner_play');
    console.error('Owner play was not recorded:', error?.code ?? error?.name);
  }
}

// A new browser shows the code the administrator made. `client` runs as the game's role.
export async function joinOwnerDevice(client, { code, key, screen }, name) {
  if (typeof code !== 'string' || !invitePattern.test(code) || typeof key !== 'string' || !ownerKeyPattern.test(key) || !kinds.includes(screen)) {
    return [400, { error: 'コードを確かめてください。' }];
  }
  const { rows: [row] } = await client.query(`select ${ns}.use_owner_invite($1, $2, $3, $4) as joined`, [hash(code), hash(key), name, screen]);
  return row?.joined ? [200, { joined: true }] : [404, { error: 'このコードは使えません。管理画面で作り直してください。' }];
}

// Behind the administrator check (online-question-review.mjs).
export function createOwnerDevices(pool) {
  return {
    async ownerDevice(body, actor) {
      const { action, key, id, name, screen, forget } = body ?? {};
      const badKey = key != null && !(typeof key === 'string' && ownerKeyPattern.test(key));
      const badName = name != null && !(typeof name === 'string' && name.trim().length <= 40);
      if (!['list', 'register', 'remove', 'invite'].includes(action) || badKey || badName ||
          (action === 'register' && !(key && kinds.includes(screen))) ||
          (action === 'remove' && !(typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id)))) throw fail(400, '端末の登録の内容を確かめてください。');
      const active = async () => (await pool.query(`select id, secret_hash, name, kind, registered_at, last_used_at
        from ${ns}.owner_devices where removed_at is null order by registered_at`)).rows;
      let invite;
      if (action === 'register') {
        const rows = await active();
        if (rows.length >= deviceLimit && !rows.some(row => row.secret_hash === hash(key))) {
          throw fail(409, '登録できる端末は' + deviceLimit + '台までです。使わない端末を解除してください。');
        }
        await pool.query(`insert into ${ns}.owner_devices (secret_hash, name, kind, registered_by) values ($1, $2, $3, $4)
          on conflict (secret_hash) do update set removed_at = null, plays_void = false, name = excluded.name, kind = excluded.kind`,
        [hash(key), name?.trim() || (screen === 'phone' ? 'スマホ' : 'PC'), screen, String(actor)]);
      }
      if (action === 'remove') await pool.query(`update ${ns}.owner_devices set removed_at = now(), plays_void = $2
        where id = $1 and removed_at is null`, [id, forget === true]);
      if (action === 'invite') {
        const code = Array.from({ length: 8 }, () => inviteAlphabet[randomInt(inviteAlphabet.length)]).join('');
        // One code at a time; an older one stops working.
        await pool.query(`delete from ${ns}.owner_invites`);
        await pool.query(`insert into ${ns}.owner_invites (code_hash, name, created_by, expires_at)
          values ($1, $2, $3, now() + interval '${inviteMinutes} minutes')`, [hash(code), name?.trim() || null, String(actor)]);
        invite = { code, minutes: inviteMinutes };
      }
      const rows = await active();
      return { invite, devices: rows.map(row => ({ id: row.id, name: row.name, kind: row.kind, registeredAt: row.registered_at,
        lastUsedAt: row.last_used_at, current: Boolean(key) && row.secret_hash === hash(key) })) };
    },
  };
}
