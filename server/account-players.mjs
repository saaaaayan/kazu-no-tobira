// Who plays on an account (the guardian or a child), a child's consent, and the
// password re-check for sensitive operations. Every function here runs inside the
// caller's transaction, after the account lock and as kazu_learner_api.
// Nothing here logs a date of birth or a password.
import { DOCUMENT_VERSIONS, ageInJapan, gradeAbove } from './account-registration.mjs';

// The version of the consent text shown for a child. The screen sends the one it showed.
export const CONSENT_VERSION = 'draft-2026-12-31-2';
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
  'confirm-players': ['terms_version', 'privacy_version', 'agree_terms', 'confirm_privacy', 'players'],
  'delete-player': [],
  'restart-adventure': ['start'],
  'delete-account': [],
  'set-device-kind': ['device_kind'],
};
// How long a booked deletion can be taken back.
export const DELETE_DAYS = 30;
export const deletionDate = requested => requested ? new Date(new Date(requested).getTime() + DELETE_DAYS * 86400000).toISOString() : null;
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

// How one sign-in's device is used. Nothing chosen means children use it too (DD_ACCOUNT 5).
export const deviceKinds = ['guardian', 'shared', 'kid'];
export async function deviceKindOf(c, identity) {
  const row = (await c.query('select device_kind from learner_accounts.sessions where session_id=$1 and user_id=$2', [identity.session, identity.id])).rows[0];
  return deviceKinds.includes(row?.device_kind) ? row.device_kind : 'shared';
}
// The browser's random value is kept only as a hash bound to the account.
async function markHash(identity, mark) {
  if (typeof mark !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(mark)) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('device-mark-v1:' + identity.id + ':' + mark));
  return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
}
// A marked browser keeps its setting across logouts. Only a sign-in to the same account finds it,
// and only a sign-in nobody has set yet takes it: a mark never changes a setting already made.
export async function applyDeviceMark(c, identity, mark) {
  const hash = await markHash(identity, mark);
  // A sign-in is settled the first time it is seen, so a mark sent later changes nothing.
  const settle = () => c.query("update learner_accounts.sessions set device_kind='shared' where session_id=$1 and user_id=$2 and device_kind is null", [identity.session, identity.id]);
  if (!hash) { await settle(); return; }
  await c.query(`update learner_accounts.sessions s set device_kind=m.mode from learner_accounts.device_marks m
    where s.session_id=$1 and s.user_id=$2 and s.device_kind is null and m.user_id=s.user_id and m.mark_hash=$3`, [identity.session, identity.id, hash]);
  await settle();
}

export async function setDeviceKind(c, identity, data) {
  // Opening without a password takes the password once, and so does leaving a child's device.
  // Going back to asking, or restricting the device, does not.
  // A request sent again must not change the setting back to what it was then.
  const leavingKid = data.device_kind !== 'kid' && await deviceKindOf(c, identity) === 'kid';
  if ((data.device_kind === 'guardian' || leavingKid) && await useProof(c, identity, 'set-device-kind', '', data) === 'replayed') return;
  await c.query('insert into learner_accounts.sessions(session_id,user_id,device_kind) values($1,$2,$3) on conflict(session_id) do update set device_kind=excluded.device_kind,last_seen_at=now()',
    [identity.session, identity.id, data.device_kind]);
  const hash = await markHash(identity, data.device_mark);
  if (!hash) return;
  if (data.device_kind === 'shared') await c.query('delete from learner_accounts.device_marks where user_id=$1 and mark_hash=$2', [identity.id, hash]);
  else await c.query('insert into learner_accounts.device_marks(user_id,mark_hash,mode) values($1,$2,$3) on conflict(user_id,mark_hash) do update set mode=excluded.mode', [identity.id, hash, data.device_kind]);
}

export const playerColumns = `id,slot,nickname,grade,start_grade,created_at,grade_updated_at,pin_hash is not null as pin_required,relation,state,delete_requested_at,start_pending,record_epoch`;

export async function listPlayers(c, userId) {
  return (await c.query(`select ${playerColumns} from learner_accounts.players p where p.user_id=$1 order by p.slot`, [userId])).rows;
}

// True until the guardian has agreed to the documents and said who every player is.
export async function needsConfirmation(c, userId, players) {
  if (players.some(p => p.relation === null && !p.delete_requested_at)) return true;
  const agreed = await c.query("select 1 from learner_accounts.agreements where user_id=$1 and item='terms' limit 1", [userId]);
  return !agreed.rowCount;
}

// A held or unanswered player can neither play nor show its record.
export function playRefusal(player) {
  if (player.delete_requested_at) return { status: 403, body: { code: 'player_deleting', error: 'いまは あそべないよ。おうちの方に きいてね。' } };
  if (player.relation === null) return { status: 403, body: { code: 'player_unconfirmed', error: '保護者の確認がまだです。おうちの方に確認してもらってね。' } };
  if (player.state === 'held') return { status: 403, body: { code: 'player_held', error: 'いまは あそべないよ。おうちの方に確認してもらってね。' } };
  return null;
}

function checkChild(data) {
  if (ageInJapan(data.birth_date) === null) refuse(400, 'invalid_birth_date', '生年月日を確認してください。');
  if (data.consent_version !== CONSENT_VERSION) refuse(409, 'consent_outdated', '画面を読み込み直してから、もう一度お試しください。');
}

// The record of the guardian's consent. It stays after the player is deleted,
// which is how a consent is taken back.
async function addConsentEvent(c, userId, playerId, version) {
  await c.query(`insert into learner_accounts.consent_events(user_id,player_id,purpose,version,actor_role,action)
    values($1,$2,'learning',$3,'guardian','consent')`, [userId, playerId, version]);
}

async function newLearner(c) {
  return (await c.query('select learner_accounts.new_learner() as id')).rows[0].id;
}

// The guest record this device's key opens, made the new player's own. Nothing changes
// when it cannot be taken: the whole registration is undone and the guest plays on.
async function claimedLearner(c, keyHash) {
  const id = (await c.query('select learner_accounts.claim_guest_learner($1) as id', [keyHash])).rows[0]?.id;
  if (!id) refuse(409, 'handover_unavailable', 'ゲストの記録は引き継げませんでした（90日以上使っていないか、引き継ぎ済みです）。「引き継がない」を選んで登録してください。');
  return id;
}

// Creates the player, its learning record and (for a child) the consent together.
export async function createPlayer(c, identity, data, occupied, guestKey, kind = 'family') {
  if (!['self', 'child'].includes(data.relation)) refuse(400, 'relation_required', 'だれが遊ぶかを選んでください。');
  // One person's account has only that person (DD_ACCOUNT_IMPL 13.1.1).
  if (data.relation === 'child' && kind !== 'family') refuse(403, 'family_only', '家族アカウントにすると、お子さまを追加できます。');
  // A deleted player frees its place at once (owner, 2027-01-02), though its rows stay for DELETE_DAYS.
  const live = occupied.filter(row => !row.delete_requested_at);
  let slot = 0;
  if (data.relation === 'self') {
    if (live.some(row => row.slot === 0)) refuse(409, 'limit', '保護者のプレイヤーは登録済みです。');
  } else {
    checkChild(data);
    if (gradeAbove(data.grade, data.birth_date)) refuse(400, 'grade_above', '学年は、生年月日の学年か、それより下を選んでください。');
    slot = [1, 2, 3].find(n => !live.some(row => row.slot === n));
    if (slot === undefined) refuse(409, 'limit', 'お子さまは3人まで登録できます。');
  }
  const child = data.relation === 'child';
  const inserted = await c.query(`insert into learner_accounts.players(user_id,slot,nickname,grade,start_grade,relation,birth_date,state,learner_id,start_pending)
    values($1,$2,$3,$4,$5,$6,$7,'active',$8,$9) returning id`,
    [identity.id, slot, data.nickname, data.grade, data.start_grade, data.relation, child ? data.birth_date : null, guestKey ? await claimedLearner(c, guestKey) : await newLearner(c), data.departure === true]);
  const id = inserted.rows[0]?.id;
  if (!id) throw new Error('Enrollment insert failed');
  if (child) await addConsentEvent(c, identity.id, id, data.consent_version);
  return id;
}

// Makes one person's account a family (13.1.1). The person becomes the guardian and the
// records stay. Asking again changes nothing.
export async function makeFamily(c, identity) {
  await c.query("update learner_accounts.accounts set kind='family',kind_pending=false where user_id=$1", [identity.id]);
}

export async function forgetSingleSettings(c, identity) {
  await c.query("update learner_accounts.sessions set device_kind='shared' where user_id=$1", [identity.id]);
  await c.query('delete from learner_accounts.device_marks where user_id=$1', [identity.id]);
  await c.query('update learner_accounts.players set pin_hash=null,pin_version=null,pin_failures=0,pin_locked_until=null where user_id=$1', [identity.id]);
}

// For an account from before the choice existed. Taken once; a child player means family.
export async function chooseKind(c, identity, data) {
  if (!['individual', 'family'].includes(data.kind)) refuse(400, 'invalid_kind', '使い方を選んでください。');
  const account = (await c.query('select kind,kind_pending from learner_accounts.accounts where user_id=$1', [identity.id])).rows[0];
  if (!account?.kind_pending) {
    if (account?.kind === data.kind) return;
    refuse(409, 'already_done', '確認は終わっています。画面を読み込み直してください。');
  }
  if (data.kind === 'individual') {
    const players = await listPlayers(c, identity.id);
    if (players.some(p => p.relation === 'child')) refuse(409, 'family_only', 'お子さまがいるので、保護者として使ってください。');
    // An unanswered player could only ever become a child here.
    if (players.some(p => !p.relation && !p.delete_requested_at)) refuse(409, 'confirm_required', 'まだ確かめていないプレイヤーがいます。「保護者として使う」を選んでください。');
  }
  await c.query('update learner_accounts.accounts set kind=$2,kind_pending=false where user_id=$1', [identity.id, data.kind]);
}

// For players created before relations existed: the guardian agrees to the documents
// and says who each player is. An unanswered player stays held.
export async function confirmPlayers(c, identity, data) {
  // An old screen still sends the date of birth: it must be read again.
  if (data.birth_date !== undefined) refuse(409, 'outdated_documents', '画面を読み込み直してから、もう一度お試しください。');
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
    if (!player || player.relation !== null || player.delete_requested_at) refuse(409, 'invalid_players', 'プレイヤーの状態が変わりました。画面を読み込み直してください。');
    const child = answer.relation === 'child';
    if (child) {
      checkChild(answer);
    }
    else {
      if (self) refuse(409, 'limit', '「保護者」にできるプレイヤーは1人だけです。');
      self = true;
    }
    await c.query(`update learner_accounts.players set relation=$3,birth_date=$4,slot=$5,state='active',learner_id=$6 where user_id=$1 and id=$2`,
      [identity.id, player.id, answer.relation, child ? answer.birth_date : null, child ? player.slot : 0, await newLearner(c)]);
    if (child) {
      await addConsentEvent(c, identity.id, player.id, answer.consent_version);
      await makeFamily(c, identity);
    }
  }
  const items = [['terms', 'required', data.terms_version], ['privacy', 'confirmed', data.privacy_version]];
  for (const [item, kind, version] of items) {
    await c.query('insert into learner_accounts.agreements(user_id,item,kind,version) values($1,$2,$3,$4) on conflict(user_id,item,version) do nothing', [identity.id, item, kind, version]);
  }
}

async function ownPlayer(c, identity, playerId) {
  const found = await c.query('select relation from learner_accounts.players where user_id=$1 and id=$2', [identity.id, playerId]);
  if (!found.rows[0]) refuse(404, 'player_missing', 'プレイヤーを確認できません。');
  return found.rows[0];
}

export async function correctBirthDate(c, identity, data) {
  if (ageInJapan(data.birth_date) === null) refuse(400, 'invalid_birth_date', '生年月日を確認してください。');
  if ((await ownPlayer(c, identity, data.player_id)).relation !== 'child') refuse(400, 'not_child', 'お子さまのプレイヤーではありません。');
  await c.query('update learner_accounts.players set birth_date=$3 where user_id=$1 and id=$2', [identity.id, data.player_id, data.birth_date]);
}

// Deleting is final for the guardian: the player leaves every screen at once and cannot be
// taken back. The rows are removed by learner_accounts.purge_deletions DELETE_DAYS later; the
// place of a child is free for another at once. The guardian's own player goes only with the account.
export async function deletePlayer(c, identity, data) {
  const found = await c.query('select relation from learner_accounts.players where user_id=$1 and id=$2', [identity.id, data.player_id]);
  if (found.rows[0]?.relation === 'self') refuse(400, 'self_player', '保護者のプレイヤーは削除できません。');
  if (await useProof(c, identity, 'delete-player', data.player_id, data) === 'replayed') return;
  if (!found.rows[0]) refuse(404, 'player_missing', 'プレイヤーを確認できません。');
  // Asking again keeps the first date.
  await c.query('update learner_accounts.players set delete_requested_at=coalesce(delete_requested_at,now()) where user_id=$1 and id=$2', [identity.id, data.player_id]);
}

// A player begins again: its learning record goes and the start is chosen once more,
// as at registration (`island` is the present grade's, or null for the departure door). It cannot be taken back, so the password is asked every time.
export async function restartAdventure(c, identity, data, island) {
  if (await useProof(c, identity, 'restart-adventure', data.player_id, data) === 'replayed') return;
  const done = (await c.query('select learner_accounts.restart_adventure($1,$2) as done', [data.player_id, island])).rows[0]?.done;
  if (!done) refuse(404, 'player_missing', 'プレイヤーを確認できません。');
}

// A withdrawal can be taken back until its date.
const tooLate = () => refuse(409, 'deletion_due', '元に戻せる期限を過ぎました。');

export async function requestWithdrawal(c, identity, data) {
  if (await useProof(c, identity, 'delete-account', '', data) === 'replayed') return;
  await c.query('update learner_accounts.accounts set delete_requested_at=coalesce(delete_requested_at,now()) where user_id=$1', [identity.id]);
  // A registration left open must not add a player to an account that is closing.
  await c.query('delete from learner_accounts.enrollment_permits where user_id=$1', [identity.id]);
}

export async function cancelWithdrawal(c, identity) {
  const restored = await c.query(`update learner_accounts.accounts set delete_requested_at=null
    where user_id=$1 and (delete_requested_at is null or delete_requested_at>now()-make_interval(days => $2)) returning user_id`,
    [identity.id, DELETE_DAYS]);
  if (!restored.rowCount) tooLate();
}

// After a password change or reset nothing signed in before it works any more,
// including this device, even if Auth could not be told to end those sessions.
export async function cutOffSessions(c, userId) {
  await lockAccount(c, userId);
  await c.query('update learner_accounts.accounts set auth_generation=auth_generation+1,sessions_not_before=now() where user_id=$1', [userId]);
  for (const table of ['sessions', 'enrollment_permits', 'reauth_proofs']) {
    await c.query('delete from learner_accounts.' + table + ' where user_id=$1', [userId]);
  }
  // A changed password asks again everywhere. A child's device stays restricted.
  await c.query("delete from learner_accounts.device_marks where user_id=$1 and mode='guardian'", [userId]);
}
