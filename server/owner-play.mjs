// "Played and moved on" counts as the owner's check (DECISIONS, 2027-01-02). The owner registers a
// browser once from the administrator screen; that browser sends its key with each answer.
// Development only: elsewhere no device is registered and no play is written.
import { createHash } from 'node:crypto';

export const ownerPlayOn = env => env.get('KAZU_WEB_ORIGIN') === 'https://dev-game.kazu-no-tobira.com';
export const ownerKeyPattern = /^[A-Za-z0-9_-]{43}$/;
export const deviceLimit = 10;
const ns = 'question_catalog';
const hash = value => createHash('sha256').update(value).digest('hex');
const fail = (status, message) => Object.assign(new Error(message), { status });

// After an answer was accepted. `within` runs as the guest who answered.
export async function recordOwnerPlay(within, { attempt, seq, ownerKey, ownerScreen }) {
  if (typeof ownerKey !== 'string' || !ownerKeyPattern.test(ownerKey) || !['phone', 'pc'].includes(ownerScreen)) return;
  await within(async client => {
    await client.query(`select ${ns}.record_owner_play($1, $2, $3, $4)`, [attempt, seq, hash(ownerKey), ownerScreen]);
    return [200, {}];
  });
}

export function createOwnerDevices(pool, on) {
  return {
    async ownerDevice(body, actor) {
      const { action, key } = body ?? {};
      if (!on) return { available: false, registered: false };
      if (!['status', 'register', 'remove'].includes(action) || (key != null && (typeof key !== 'string' || !ownerKeyPattern.test(key))) ||
          (action !== 'status' && !key)) throw fail(400, '端末の登録の内容を確かめてください。');
      const registered = async () => Boolean(key) && (await pool.query(`select 1 from ${ns}.owner_devices
        where secret_hash = $1 and removed_at is null`, [hash(key)])).rows.length > 0;
      if (action === 'register') {
        const { rows: [count] } = await pool.query(`select count(*)::int as active from ${ns}.owner_devices where removed_at is null`);
        if (count.active >= deviceLimit && !await registered()) throw fail(409, '登録できる端末の数をこえています。使わない端末の登録を解除してください。');
        await pool.query(`insert into ${ns}.owner_devices (secret_hash, registered_by) values ($1, $2)
          on conflict (secret_hash) do update set removed_at = null`, [hash(key), actor]);
      }
      if (action === 'remove') await pool.query(`update ${ns}.owner_devices set removed_at = now() where secret_hash = $1 and removed_at is null`, [hash(key)]);
      return { available: true, registered: await registered() };
    },
  };
}
