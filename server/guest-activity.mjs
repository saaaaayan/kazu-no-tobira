// Keeps one event of a guest's use, within the limits of one day. Until C66 every event took
// one lock for the whole service, deleted the old rows and counted the whole day, so events
// waited in one line that grew slower with use. Now only one guest's events wait for each
// other, old rows are deleted at most once an hour, and the day's total is counted at most
// once a minute by each instance and added to in between (so it may be passed a little).
// A day known to be full is refused without reaching the database.
export const dayLimit = 20000, guestLimit = 500;

export function eventRecorder(clock = Date.now) {
  let day = { at: -Infinity, total: 0 }, expired = -Infinity;
  const record = async (client, event) => {
    const now = clock();
    // The same guest written in capitals waits in the same line.
    await client.query('select pg_advisory_xact_lock(75419822, hashtext($1::uuid::text))', [event.guest_id]);
    if (now - expired >= 3600000) {
      // Marked first, so that a delete that fails is not tried again by every event after it.
      expired = now;
      // Only one transaction deletes at a time; the others do not wait for it.
      const { rows: [lock] } = await client.query('select pg_try_advisory_xact_lock(75419823, 0) as held');
      if (lock.held) await client.query("delete from guest_activity.events where recorded_at < now()-interval '90 days'");
    }
    if (now - day.at >= 60000) {
      const { rows: [row] } = await client.query(
        "select count(*)::int as total from guest_activity.events where recorded_at >= now()-interval '24 hours'");
      day = { at: now, total: row.total };
    }
    if (day.total >= dayLimit) return false;
    const { rows: [own] } = await client.query(`select count(*)::int as total from guest_activity.events
      where guest_id = $1 and recorded_at >= now()-interval '24 hours'`, [event.guest_id]);
    if (own.total >= guestLimit) return false;
    if (event.event_type !== 'access') {
      const found = await client.query(
        "select 1 from guest_activity.events where guest_id = $1 and session_id = $2 and event_type = 'access' limit 1",
        [event.guest_id, event.session_id]);
      if (!found.rowCount) return false;
    }
    const added = await client.query(`insert into guest_activity.events (event_id, guest_id, session_id, event_type, stage_id)
      values ($1, $2, $3, $4, $5) on conflict do nothing`,
      [event.event_id, event.guest_id, event.session_id, event.event_type, event.stage_id]);
    day.total += added.rowCount ?? 0;
    return true;
  };
  record.full = () => clock() - day.at < 60000 && day.total >= dayLimit;
  return record;
}
