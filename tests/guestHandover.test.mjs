// Stage 3: a guest's record moves to the new account's first player, and a registered
// player's rounds are judged by the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guestKeyHash, mapStageId, mergeProgress, roundAllowed, servedStage } from '../server/member-play.mjs';
import { createPlayer, Refused } from '../server/account-players.mjs';
import { learnerStageIds, learnerGradeOrder } from '../server/learner-road.mjs';
import { worldIslands } from '../src/domain/worldCatalog.ts';
import { learnerStageAvailable } from '../src/domain/trialEntry.ts';
import { decodeLearnerProgress } from '../src/domain/learnerProgress.ts';
import { devBankName, hasDevDraftRound } from '../src/domain/devDrafts.ts';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const source = read('supabase/functions/learner-account/index.mjs');
const row = (stage_id, best_correct = 10, perfect = false) => ({ stage_id, best_correct, perfect, updated_at: '2027-01-01T00:00:00Z' });

test('every stage with a server round is named the same on the map and refuses a reported score', () => {
  for (const id of ['preschool', 'e1', 'e2']) {
    for (const stage of worldIslands.find(island => island.id === id).stages) {
      // Preschool's five tracing stages stay on the device; the other grades' trial and legend
      // stages are served even when the map of a build without drafts does not show them all.
      const served = id === 'preschool' ? !(stage.kind === 'normal' && stage.order >= 10 && stage.order < 15)
        : /\.(s0[1-5])$/.test(stage.id) || hasDevDraftRound(stage.gradeId, stage.kind, stage.order, true);
      assert.equal(servedStage(stage.id), served, stage.id);
      if (served && stage.kind !== 'secret') assert.equal(mapStageId('toc.' + devBankName(stage.order, id), learnerStageIds), stage.id);
    }
  }
  for (const id of ['preschool.n11', 'preschool.checkpoint3', 'e2.checkpoint1', 'e3.n01']) assert.equal(servedStage(id), false, id);
});

// The map of a signed-in player opens fewer stages than this today (no sample kind for some
// of grade one and two), so the server must allow at least what the map opens, and no more
// than the road: the stage after the last cleared one.
test('the server opens every stage the map opens, and nothing further along the road', () => {
  for (const grade of ['e1', 'e2']) {
    const ids = learnerStageIds(grade);
    const rows = [...ids.slice(0, 7).map(id => row(id)), row(grade + '.checkpoint1', 8)];
    // Without its first checkpoint grade one stops after five stages; grade two has no test yet.
    for (const [done, open] of [[[], 1], [rows, 8], [rows.slice(0, 7), grade === 'e1' ? 5 : 8]]) {
      const progress = decodeLearnerProgress(done);
      for (const [index, stage] of worldIslands.find(island => island.id === grade).stages.slice(0, 60).entries()) {
        const allowed = roundAllowed(grade, stage.id, done, learnerGradeOrder, learnerStageIds);
        assert.equal(allowed, index < open, stage.id);
        if (learnerStageAvailable(progress, grade, stage)) assert.ok(allowed, stage.id);
      }
    }
  }
  assert.equal(roundAllowed('e1', 'e2.n01', [], learnerGradeOrder, learnerStageIds), false);
});

test('the map shows the better of the saved score and the judged rounds', () => {
  const results = [row('toc.e1.n01', 7), row('toc.e1.n02', 10, true), row('toc.e1.t01', 8)];
  const merged = mergeProgress([row('e1.n04', 9, false)], results, learnerStageIds);
  assert.deepEqual(merged.map(({ stage_id, best_correct, perfect }) => [stage_id, best_correct, perfect]),
    [['e1.n04', 9, false], ['e1.n05', 10, true], ['e1.x01', 8, false]]);
  assert.equal(mapStageId('toc.e1.n51', learnerStageIds), undefined);
  assert.equal(decodeLearnerProgress(merged).stages['e1.n05'].bestCorrect, 10);
});

test('only a real key is hashed', () => {
  assert.match(guestKeyHash('A'.repeat(43)), /^[a-f0-9]{64}$/);
  for (const bad of ['A'.repeat(42), 'A'.repeat(42) + '=', undefined, 5, null]) assert.equal(guestKeyHash(bad), undefined);
});

test('a record that cannot be taken refuses the whole registration; no new record is made instead', async () => {
  const calls = [];
  const client = { query: async sql => { calls.push(sql); return { rows: [{ id: null }] }; } };
  await assert.rejects(createPlayer(client, { id: 'u' }, { relation: 'self', nickname: 'a', grade: 'adult', start_grade: 'preschool' }, [], 'f'.repeat(64)),
    error => error instanceof Refused && error.result.body.code === 'handover_unavailable');
  assert.deepEqual(calls, ['select learner_accounts.claim_guest_learner($1) as id']);
});

test('the screen asks only for a first player and forgets the key only after success', () => {
  const screen = read('account/screen.mjs'), html = read('account/index.html');
  assert.equal(html.split('id="handover-choice"').length, 2);
  assert.ok(html.indexOf('id="handover-choice"') < html.indexOf('id="add-player-form"'));
  assert.match(screen, /if\(mode==='first-player'&&!byId\('handover-choice'\)\.hidden\)/);
  assert.ok(screen.indexOf('forgetGuestKey(handed)') > screen.indexOf('result=await finishLearnerEnrollment('));
  assert.match(source, /if\(!guestKey\|\|data\.action!=='first-player'\)/);
});

test('the migration keeps the two play roles apart and removes nothing', () => {
  const sql = read('supabase/migrations/20270101000000_guest_handover.sql').replace(/--.*$/gm, '');
  assert.doesNotMatch(sql, /\b(delete from|truncate|drop table|drop column|drop function)\b/i);
  assert.match(sql, /using \(secret_hash is not null/);
  assert.match(sql, /learning\.own_learner/);
  assert.match(sql, /l\.secret_hash = key_hash and l\.last_used_at >= now\(\) - interval '90 days'/);
});
