import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('learner data is private, has three constrained slots and cannot set membership through client role',()=>{
  const schema=read('supabase/migrations/20261130091029_learner_account_player_foundation.sql');
  const role=read('supabase/migrations/20261130091139_learner_account_restricted_api_role.sql');
  assert.match(schema,/slot between 1 and 3/);
  assert.match(schema,/unique \(user_id,slot\)/);
  assert.match(schema,/revoke all on all tables in schema learner_accounts from public, anon, authenticated/);
  assert.equal((schema.match(/enable row level security/g)||[]).length,2);
  assert.match(role,/grant insert\(user_id\) on learner_accounts.accounts/);
  assert.doesNotMatch(role,/grant (update|delete|all)/i);
  assert.equal((role.match(/current_setting\('kazu\.learner_user_id',true\)/g)||[]).length,4);
});
test('account API verifies Auth and live session before accepting scoped operations',()=>{
  const s=read('supabase/functions/learner-account/index.mjs');
  assert.match(s,/fetch\(backend\+'\/auth\/v1\/user'/);
  assert.match(s,/user\.is_anonymous\|\|!user\.email_confirmed_at/);
  assert.match(s,/select 1 from auth.sessions where id=\$1 and user_id=\$2/);
  assert.match(s,/set local role kazu_learner_api/);
  assert.match(s,/pg_advisory_xact_lock/);
  assert.match(s,/if\(!identity.recent\)/);
  assert.match(s,/if\(existing.rowCount\)/);
  assert.match(s,/account.membership!=='test'/);
  assert.doesNotMatch(s,/insert into learner_accounts\.accounts/);
  assert.doesNotMatch(s,/service_role|user_metadata/);
});
