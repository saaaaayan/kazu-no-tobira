// Who plays on an account (the guardian or a child), a child's consent, and the
// password re-check for sensitive operations. Every function here runs inside the
// caller's transaction, after the account lock and as kazu_learner_api.
// Nothing here logs a date of birth or a password.
import { ADULT_AGE, DOCUMENT_VERSIONS, ageInJapan } from './account-registration.mjs';

// The version of the consent text shown for a child. The screen sends the one it showed.
export const CONSENT_VERSION = 'draft-2026-12-31';
export const MAX_CHILDREN = 3;
export const REAUTH_SECONDS = 300;
export const REAUTH_LIMIT = 20;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Thrown to refuse a request and undo everything its transaction wrote.
export class Refused extends Error {
  constructor(status, code, message) { super(code); this.result = { status, body: { code, error: message } }; }
}
const refuse = (status, code, message) => { throw new Refused(status, code, message); };

// What each re-check is for. The same fields are hashed when the password is
// entered and when the operation runs, so nothing can be swapped in between.
const contentFields = {
  'add-child': ['nickname', 'grade', 'start_grade', 'birth_date', 'consent_version'],
  'confirm-players': ['birth_date', 'terms_version', 'privacy_version', 'agree_terms', 'confirm_privacy', 'players'],
  'delete-player': [],
  'withdraw-consent': ['previous_id'],
  'restore-consent': ['previous_id', 'consent_version'],
  'correct-birth-date': ['birth_date'],
};
export const reauthOperations = Object.keys(contentFields);

function stable(value) {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stable(value[key])).join(',') + '}';
  return JSON.stringify(value ?? null);
}
async function contentHash(operation, data) {
  const content = Object.fromEntries(contentFields[operation].map(key => [key, data?.[key] ?? null]));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(stable(content)));
  return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
}

export function reauthProblem(data) {
  const target = data.target ?? '';
  if (!reauthOperations.includes(data.operation) || !uuid.test(data.operation_id ?? '') ||
      typeof target !== 'string' || (target !== '' && !uuid.test(target))) {
    return { status: 400, body: { error: 'Invalid request' } };
  }
  return null;
}

async function sessionState(c, identity) {
  await c.query('insert into learner_accounts.sessions(session_id,user_id) values($1,$2) on conflict(session_id) do update set last_seen_at=now()', [identity.session, identity.id]);
  const found = await c.query(`select s.generation as session_generation,a.auth_generation from learner_accounts.sessions s
    join learner_accounts.accounts a on a.user_id=s.user_id where s.session_id=$1 and s.user_id=$2`, [identity.session, identity.id]);
  return found.rows[0];
}

// Called only after the password has been verified.
// The same lock as player creation, so a re-check and a cut-off cannot interleave.
const lockAccount = (c, userId) => c.query('select pg_advisory_xact_lock(hashtextextended($1,904217))', [userId]);

export async function issueProof(c, identity, data) {
  await lockAccount(c, identity.id);
  const state = await sessionState(c, identity);
  if (!state) refuse(401, 'login_required', '再ログインしてください。');
  await c.query('delete from learner_accounts.reauth_proofs where user_id=$1 and expires_at<=now()', [identity.id]);
  const inserted = await c.query(`insert into learner_accounts.reauth_proofs
    (user_id,session_id,session_generation,auth_generation,operation,target,content_hash,operation_id,expires_at)
    values($1,$2,$3,$4,$5,$6,$7,$8,now()+make_interval(secs => $9)) returning id`,
    [identity.id, identity.session, state.session_generation, state.auth_generation, data.operation, data.target ?? '',
      await contentHash(data.operation, data.content), data.operation_id, REAUTH_SECONDS]);
  return { status: 200, body: { proof_id: inserted.rows[0].id } };
}

const proofMissing = () => refuse(403, 'proof_required', 'もう一度パスワードを入力してください。');

// Marks the proof used in the same transaction as the operation it allows.
// 'replayed' means this exact operation already ran: answer with the result only.
export async function useProof(c, identity, operation, target, data) {
  if (!uuid.test(data.proof_id ?? '') || !uuid.test(data.operation_id ?? '')) proofMissing();
  const hash = await contentHash(operation, data);
  const match = [data.proof_id, identity.id, identity.session, operation, target, hash, data.operation_id];
  const same = 'p.id=$1 and p.user_id=$2 and p.session_id=$3 and p.operation=$4 and p.target=$5 and p.content_hash=$6 and p.operation_id=$7';
  const used = await c.query(`update learner_accounts.reauth_proofs p set used_at=now()
    from learner_accounts.sessions s, learner_accounts.accounts a
    where ${same} and p.expires_at>now() and p.used_at is null
      and s.session_id=p.session_id and s.generation=p.session_generation
      and a.user_id=p.user_id and a.auth_generation=p.auth_generation returning p.id`, match);
  if (used.rowCount === 1) return 'new';
  const before = await c.query(`select 1 from learner_accounts.reauth_proofs p where ${same} and p.used_at is not null`, match);
  if (before.rowCount) return 'replayed';
  return proofMissing();
}

export const playerColumns = `id,slot,nickname,grade,start_grade,created_at,grade_updated_at,pin_hash is not null as pin_required,relation,state,
  (select e.id from learner_accounts.consent_events e where e.player_id=p.id and e.purpose='learning' order by e.id desc limit 1) as consent_id`;

export async function listPlayers(c, userId) {
  return (await c.query(`select ${playerColumns} from learner_accounts.players p where p.user_id=$1 order by p.slot`, [userId])).rows;
}

// True until the guardian has agreed to the documents and said who every player is.
export async function needsConfirmation(c, userId, players) {
  if (players.some(p => p.relation === null)) return true;
  const agreed = await c.query("select 1 from learner_accounts.agreements where user_id=$1 and item='terms' limit 1", [userId]);
  return !agreed.rowCount;
}

// A held or unanswered player can neither play nor show its record.
export function playRefusal(player) {
  if (player.relation === null) return { status: 403, body: { code: 'player_unconfirmed', error: '保護者の確認がまだです。おうちの方に確認してもらってね。' } };
  if (player.state === 'held') return { status: 403, body: { code: 'player_held', error: 'いまは あそべないよ。おうちの方に確認してもらってね。' } };
  return null;
}

function checkChild(data) {
  const age = ageInJapan(data.birth_date);
  if (age === null) refuse(400, 'invalid_birth_date', '生年月日を確認してください。');
  if (age >= ADULT_AGE) refuse(400, 'child_age', 'お子さまとして登録できるのは18歳未満の方です。');
  if (data.consent_version !== CONSENT_VERSION) refuse(409, 'consent_outdated', '画面を読み込み直してから、もう一度お試しください。');
}

async function addConsentEvent(c, userId, playerId, action, version, previousId) {
  await c.query(`insert into learner_accounts.consent_events(user_id,player_id,purpose,version,actor_role,action,previous_id)
    values($1,$2,'learning',$3,'guardian',$4,$5)`, [userId, playerId, version, action, previousId]);
}

async function newLearner(c) {
  return (await c.query('select learner_accounts.new_learner() as id')).rows[0].id;
}

// Creates the player, its learning record and (for a child) the consent together.
export async function createPlayer(c, identity, data, occupied) {
  if (!['self', 'child'].includes(data.relation)) refuse(400, 'relation_required', 'だれが遊ぶかを選んでください。');
  let slot = 0;
  if (data.relation === 'self') {
    if (occupied.some(row => row.slot === 0)) refuse(409, 'limit', '自分のプレイヤーは登録済みです。');
  } else {
    checkChild(data);
    if (data.grade === 'adult') refuse(400, 'child_grade', '今の学年を確認してください。');
    slot = [1, 2, 3].find(n => !occupied.some(row => row.slot === n));
    if (slot === undefined) refuse(409, 'limit', 'お子さまは3人まで登録できます。');
    // The last check before writing, so a refusal never costs the guardian the proof.
    if (await useProof(c, identity, 'add-child', '', data) === 'replayed') refuse(409, 'already_done', 'この登録は完了しています。画面を読み込み直してください。');
  }
  const child = data.relation === 'child';
  const inserted = await c.query(`insert into learner_accounts.players(user_id,slot,nickname,grade,start_grade,relation,birth_date,state,learner_id)
    values($1,$2,$3,$4,$5,$6,$7,'active',$8) returning id`,
    [identity.id, slot, data.nickname, data.grade, data.start_grade, data.relation, child ? data.birth_date : null, await newLearner(c)]);
  const id = inserted.rows[0]?.id;
  if (!id) throw new Error('Enrollment insert failed');
  if (child) {
    await addConsentEvent(c, identity.id, id, 'consent', data.consent_version, null);
    await c.query("update learner_accounts.accounts set kind='family' where user_id=$1", [identity.id]);
  }
  return id;
}

// For players created before relations existed: the guardian gives their own age,
// agrees to the documents and says who each player is. An unanswered player stays held.
export async function confirmPlayers(c, identity, data) {
  const age = ageInJapan(data.birth_date);
  if (age === null) refuse(400, 'invalid_birth_date', '生年月日を確認してください。');
  if (age < ADULT_AGE) refuse(403, 'under_age', '保護者の方にお願いしてください。');
  if (data.terms_version !== DOCUMENT_VERSIONS.terms || data.privacy_version !== DOCUMENT_VERSIONS.privacy) {
    refuse(409, 'outdated_documents', '画面を読み込み直してから、もう一度お試しください。');
  }
  if (data.agree_terms !== true || data.confirm_privacy !== true) refuse(400, 'agreement_required', '利用規約への同意とプライバシーポリシーの確認が必要です。');
  const answers = data.players;
  if (!Array.isArray(answers) || answers.length > MAX_CHILDREN + 1 ||
      answers.some(a => !a || !uuid.test(a.id ?? '') || !['self', 'child'].includes(a.relation)) ||
      new Set(answers.map(a => a.id)).size !== answers.length) refuse(400, 'invalid_players', 'プレイヤーの答えを確認してください。');
  if (await useProof(c, identity, 'confirm-players', '', data) === 'replayed') return;
  const players = await listPlayers(c, identity.id);
  // Only for an account that still has something to answer.
  if (!await needsConfirmation(c, identity.id, players)) refuse(409, 'already_done', '確認は終わっています。画面を読み込み直してください。');
  let self = players.some(p => p.relation === 'self');
  for (const answer of answers) {
    const player = players.find(p => p.id === answer.id);
    if (!player || player.relation !== null) refuse(409, 'invalid_players', 'プレイヤーの状態が変わりました。画面を読み込み直してください。');
    const child = answer.relation === 'child';
    if (child) {
      checkChild(answer);
      if (player.grade === 'adult') refuse(400, 'child_grade', player.nickname + 'の今の学年を、先に直してください。');
    }
    else {
      if (self) refuse(409, 'limit', '「自分」にできるプレイヤーは1人だけです。');
      self = true;
    }
    await c.query(`update learner_accounts.players set relation=$3,birth_date=$4,slot=$5,state='active',learner_id=$6 where user_id=$1 and id=$2`,
      [identity.id, player.id, answer.relation, child ? answer.birth_date : null, child ? player.slot : 0, await newLearner(c)]);
    if (child) {
      await addConsentEvent(c, identity.id, player.id, 'consent', answer.consent_version, null);
      await c.query("update learner_accounts.accounts set kind='family' where user_id=$1", [identity.id]);
    }
  }
  const items = [['terms', 'required', data.terms_version], ['privacy', 'confirmed', data.privacy_version]];
  for (const [item, kind, version] of items) {
    await c.query('insert into learner_accounts.agreements(user_id,item,kind,version) values($1,$2,$3,$4) on conflict(user_id,item,version) do nothing', [identity.id, item, kind, version]);
  }
}

async function ownPlayer(c, identity, playerId) {
  const found = await c.query('select relation,state,birth_date::text as birth_date from learner_accounts.players where user_id=$1 and id=$2', [identity.id, playerId]);
  if (!found.rows[0]) refuse(404, 'player_missing', 'プレイヤーを確認できません。');
  return found.rows[0];
}

// action is 'withdraw' or 'consent'. previous_id is the event the guardian saw:
// a request prepared before a later change cannot overwrite it.
export async function changeConsent(c, identity, data, action) {
  if (action === 'consent' && data.consent_version !== CONSENT_VERSION) refuse(409, 'consent_outdated', '画面を読み込み直してから、もう一度お試しください。');
  const player = await ownPlayer(c, identity, data.player_id);
  if (player.relation !== 'child') refuse(400, 'not_child', 'お子さまのプレイヤーではありません。');
  const age = ageInJapan(player.birth_date);
  if (action === 'consent' && (age === null || age >= ADULT_AGE)) refuse(400, 'child_age', '18歳以上の方は、お子さまとして再開できません。');
  if (!Number.isInteger(data.previous_id)) refuse(409, 'consent_changed', '同意の状態が変わりました。画面を読み込み直してください。');
  if (await useProof(c, identity, action === 'withdraw' ? 'withdraw-consent' : 'restore-consent', data.player_id, data) === 'replayed') return;
  const latest = (await c.query(`select id,action from learner_accounts.consent_events
    where user_id=$1 and player_id=$2 and purpose='learning' order by id desc limit 1`, [identity.id, data.player_id])).rows[0];
  if (!latest || String(latest.id) !== String(data.previous_id) || latest.action === action) {
    refuse(409, 'consent_changed', '同意の状態が変わりました。画面を読み込み直してください。');
  }
  await addConsentEvent(c, identity.id, data.player_id, action, action === 'consent' ? data.consent_version : CONSENT_VERSION, latest.id);
  await c.query('update learner_accounts.players set state=$3 where user_id=$1 and id=$2', [identity.id, data.player_id, action === 'consent' ? 'active' : 'held']);
}

export async function correctBirthDate(c, identity, data) {
  const age = ageInJapan(data.birth_date);
  if (age === null) refuse(400, 'invalid_birth_date', '生年月日を確認してください。');
  if (age >= ADULT_AGE) refuse(400, 'child_age', 'お子さまとして登録できるのは18歳未満の方です。');
  if ((await ownPlayer(c, identity, data.player_id)).relation !== 'child') refuse(400, 'not_child', 'お子さまのプレイヤーではありません。');
  if (await useProof(c, identity, 'correct-birth-date', data.player_id, data) === 'replayed') return;
  await c.query('update learner_accounts.players set birth_date=$3 where user_id=$1 and id=$2', [identity.id, data.player_id, data.birth_date]);
}

// The guardian's own player goes only with the whole account.
export async function deletePlayer(c, identity, data) {
  const found = await c.query('select relation from learner_accounts.players where user_id=$1 and id=$2', [identity.id, data.player_id]);
  if (found.rows[0]?.relation === 'self') refuse(400, 'self_player', '自分のプレイヤーは削除できません。');
  if (await useProof(c, identity, 'delete-player', data.player_id, data) === 'replayed') return;
  const deleted = await c.query('delete from learner_accounts.players where user_id=$1 and id=$2 returning id', [identity.id, data.player_id]);
  if (!deleted.rowCount) refuse(404, 'player_missing', 'プレイヤーを確認できません。');
}

// After a password change or reset nothing signed in before it works any more,
// including this device, even if Auth could not be told to end those sessions.
export async function cutOffSessions(c, userId) {
  await lockAccount(c, userId);
  await c.query('update learner_accounts.accounts set auth_generation=auth_generation+1,sessions_not_before=now() where user_id=$1', [userId]);
  for (const table of ['sessions', 'enrollment_permits', 'reauth_proofs']) {
    await c.query('delete from learner_accounts.' + table + ' where user_id=$1', [userId]);
  }
}
