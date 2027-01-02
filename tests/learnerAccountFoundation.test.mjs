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
  assert.match(s,/select 1 from auth.sessions s where s.id=\$1 and s.user_id=\$2 and not exists\(select 1 from learner_accounts\.accounts a where a.user_id=s.user_id and a.sessions_not_before>=coalesce\(s\.created_at,\\?'-infinity\\?'\)\)/);
  assert.match(s,/set local role kazu_learner_api/);
  assert.ok(s.indexOf('select 1 from auth.sessions')<s.indexOf('set local role kazu_learner_api'));
  assert.ok(s.indexOf('set local role kazu_learner_api')<s.indexOf('const r=await work(c,liveSessions)'));
  assert.ok(s.indexOf('if(!active.rowCount)')<s.indexOf('set local role kazu_learner_api'));
  assert.match(s,/pg_advisory_xact_lock/);
  // Only an enrollment permit creates a player; the old direct paths are gone.
  assert.match(s,/if\(enrollmentWrite&&!Object.hasOwn\(data,'enrollment_grant'\)\)return json\(403/);
  assert.doesNotMatch(s,/insert into learner_accounts\.players/);
  // Signing in never creates an account; only the mail link's completion does.
  assert.match(s,/if\(!account&&data\?\.action==='initialize'\)return \{status:403,body:\{code:'registration_incomplete'/);
  assert.equal(s.match(/createAccount\(c,identity\.id,data\.kind\)/g).length,1);
  assert.match(read('server/account-registration.mjs'),/insert into learner_accounts\.accounts\(user_id,membership,kind\) values\(\$1,'free',\$2\) on conflict\(user_id\) do nothing/);
  assert.doesNotMatch(s,/insert into learner_accounts\.accounts/);
  assert.match(s,/!\['test','free'\]\.includes\(account.membership\)/);
  const enrollment=read('supabase/migrations/20261130234138_learner_free_registration.sql');
  assert.match(enrollment,/user_id::text=current_setting\('kazu\.learner_user_id',true\) and membership='free'/);
  assert.doesNotMatch(enrollment,/grant (update|delete|all)/i);
  assert.doesNotMatch(s,/service_role|user_metadata/);
});
