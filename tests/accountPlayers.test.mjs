import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as players from '../server/account-players.mjs';
import * as client from '../src/domain/learnerAccount.web.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8').replaceAll('\r\n','\n');
const identity={id:'11111111-1111-4111-8111-111111111111',session:'33333333-3333-4333-8333-333333333333'};
const uuid='44444444-4444-4444-8444-444444444444';
const child={nickname:'はな',grade:'e2',start_grade:'e1',relation:'child',birth_date:'2018-05-01',consent_version:players.CONSENT_VERSION};
function fake(answer=()=>undefined){
  const calls=[];
  return {calls,async query(sql,args=[]){
    calls.push({sql,args});
    return answer(sql,args)??(sql.startsWith('select learner_accounts.new_learner()')?{rows:[{id:uuid}]}:
      sql.startsWith('insert into learner_accounts.players')?{rows:[{id:uuid}],rowCount:1}:{rows:[],rowCount:1});
  }};
}
const refused=code=>error=>error instanceof players.Refused&&error.result.body.code===code;
const wrote=c=>c.calls.some(x=>/^(insert into learner_accounts\.(players|consent_events)|update learner_accounts\.players|delete from)/.test(x.sql));

test('the screen and the server show and expect the same consent text version',()=>{
  assert.equal(client.consentVersion,players.CONSENT_VERSION);
});

test('a child needs a real birth date and the current consent, without entering the password again',async()=>{
  for(const [change,code] of [[{relation:undefined},'relation_required'],[{birth_date:'2999-01-01'},'invalid_birth_date'],
    [{consent_version:'old'},'consent_outdated']]){
    const c=fake();
    await assert.rejects(players.createPlayer(c,identity,{...child,...change},[]),refused(code));
    assert.ok(!wrote(c),code);
  }
  const c=fake();
  await players.createPlayer(c,identity,child,[{slot:0},{slot:1}]);
  const inserted=c.calls.find(x=>x.sql.startsWith('insert into learner_accounts.players'));
  assert.equal(inserted.args[1],2);
  assert.ok(c.calls.some(x=>x.sql.startsWith('insert into learner_accounts.consent_events')));
});

test('three children and one self; a fourth child and a second self are refused',async()=>{
  await assert.rejects(players.createPlayer(fake(),identity,child,[{slot:1},{slot:2},{slot:3}]),refused('limit'));
  const self={nickname:'おや',grade:'adult',start_grade:'e1',relation:'self'};
  await assert.rejects(players.createPlayer(fake(),identity,self,[{slot:0}]),refused('limit'));
  const c=fake();
  await players.createPlayer(c,identity,self,[{slot:1},{slot:2},{slot:3}]);
  assert.equal(c.calls.find(x=>x.sql.startsWith('insert into learner_accounts.players')).args[1],0);
  assert.ok(!c.calls.some(x=>x.sql.startsWith('insert into learner_accounts.consent_events')));
});

test('the proof is bound to this session, operation, target and content',async()=>{
  const c=fake();
  await players.useProof(c,identity,'delete-player',uuid,{proof_id:uuid,operation_id:uuid});
  const {sql,args}=c.calls[0];
  for(const condition of ['p.session_id=$3','p.operation=$4','p.target=$5','p.content_hash=$6','p.expires_at>now()','p.used_at is null','s.generation=p.session_generation','a.auth_generation=p.auth_generation'])assert.ok(sql.includes(condition),condition);
  assert.deepEqual(args.slice(1,5),[identity.id,identity.session,'delete-player',uuid]);
  const hashes=[];
  for(const previous_id of [1,2]){
    const f=fake();await players.useProof(f,identity,'confirm-players','',{players:[previous_id],proof_id:uuid,operation_id:uuid});hashes.push(f.calls[0].args[5]);
  }
  assert.notEqual(hashes[0],hashes[1]);
});

test('a player without an answer or with a withdrawn consent cannot play',()=>{
  assert.equal(players.playRefusal({relation:null,state:'held'}).body.code,'player_unconfirmed');
  assert.equal(players.playRefusal({relation:'child',state:'held'}).body.code,'player_held');
  assert.equal(players.playRefusal({relation:'child',state:'active'}),null);
  assert.equal(client.playableLearnerPlayer({relation:null,state:'held'}),false);
  assert.equal(client.playableLearnerPlayer({relation:'child',state:'held'}),false);
  assert.equal(client.playableLearnerPlayer({relation:'self',state:'active'}),true);
});

test('the guardian cannot delete their own player',async()=>{
  const c=fake(sql=>sql.startsWith('select relation from')?{rows:[{relation:'self'}],rowCount:1}:undefined);
  await assert.rejects(players.deletePlayer(c,identity,{player_id:uuid,proof_id:uuid,operation_id:uuid}),refused('self_player'));
  assert.ok(!wrote(c));
});

test('answers about older players need both agreements and no declaration of age',async()=>{
  const good={terms_version:'draft-2026-12-31',privacy_version:'draft-2026-12-31',agree_terms:true,confirm_privacy:true,players:[],proof_id:uuid,operation_id:uuid};
  for(const [change,code] of [[{terms_version:'old'},'outdated_documents'],[{agree_terms:false},'agreement_required'],
    [{players:[{id:uuid,relation:'friend'}]},'invalid_players'],[{players:[{id:uuid,relation:'self'},{id:uuid,relation:'self'}]},'invalid_players']]){
    const c=fake();
    await assert.rejects(players.confirmPlayers(c,identity,{...good,...change}),refused(code));
    assert.equal(c.calls.length,0,code);
  }
});

test('the new tables are closed to browsers and the learner role cannot read learning records',()=>{
  const sql=read('supabase/migrations/20261231400000_account_players.sql');
  for(const table of ['consent_events','reauth_proofs'])assert.match(sql,new RegExp('alter table learner_accounts.'+table+' enable row level security'));
  assert.match(sql,/revoke all on learner_accounts\.consent_events, learner_accounts\.reauth_proofs from public, anon, authenticated/);
  assert.match(sql,/grant select, insert on learner_accounts\.consent_events to kazu_learner_api/);
  assert.doesNotMatch(sql,/grant[^;]*on learning\./);
  // The consent history survives the player and the account.
  const events=sql.slice(sql.indexOf('create table learner_accounts.consent_events'),sql.indexOf('create unique index consent_events_chain'));
  assert.doesNotMatch(events,/references learner_accounts\.(players|accounts)/);
});

test('children are added with the consent button, and self needs none',()=>{
  const screen=read('account/screen.mjs'),html=read('account/index.html');
  // Going on with a child's details is the consent: there is no box to tick.
  assert.doesNotMatch(html+screen,/child_consent/);
  assert.match(screen,/textContent=child\?'同意して追加する':'つぎへ'/);
  assert.doesNotMatch(screen,/consent_password|'add-child'/);
  assert.equal((html.match(/name="relation" value="child"/g)||[]).length,2);
  assert.match(html,/<section id="confirm-players" hidden>/);
});

test('the re-answer asks neither the age nor the guardian date of birth',async()=>{
  const c=fake();
  await assert.rejects(players.confirmPlayers(c,identity,{birth_date:'1980-01-01',players:[]}),refused('outdated_documents'));
  assert.ok(!wrote(c));
  const html=read('account/index.html'),section=html.slice(html.indexOf('<section id="confirm-players"'),html.indexOf('</form>',html.indexOf('<section id="confirm-players"')));
  assert.doesNotMatch(html,/18歳|name="adult"/);
  assert.match(section,/name="agree" required/);
  assert.doesNotMatch(section,/name="birth_date"/);
});

test('the way in without the quest is the island of the school grade, or the first one without a grade',()=>{
  const screen=read('account/screen.mjs');
  const code=screen.slice(screen.indexOf('function ownIsland('),screen.indexOf('function formIsland('));
  const own=new Function('childGradeOrder',code+';return ownIsland;')(['preschool','e1','e2','e3','adult']);
  assert.equal(own('e1'),'e1');
  assert.equal(own('adult'),'preschool');assert.equal(own('other'),'preschool');
});

test('one person\'s account takes no child; making it a family keeps the records and allows one (U06, U12)',async()=>{
  const c=fake();
  await assert.rejects(players.createPlayer(c,identity,child,[{slot:0}],undefined,'individual'),refused('family_only'));
  assert.ok(!wrote(c));
  await players.makeFamily(c,identity);
  assert.deepEqual(c.calls.map(x=>x.sql),["update learner_accounts.accounts set kind='family',kind_pending=false where user_id=$1"]);
});

test('the kind is chosen once, and an account with a child can only be a family',async()=>{
  const account=(kind,kind_pending,rows=[])=>fake(sql=>sql.startsWith('select kind,kind_pending')?{rows:[{kind,kind_pending}]}:sql.startsWith('select id,slot')?{rows}:undefined);
  const set=c=>c.calls.find(x=>x.sql.startsWith('update learner_accounts.accounts set kind=$2'))?.args[1];
  let c=account('individual',true);await players.chooseKind(c,identity,{kind:'family'});assert.equal(set(c),'family');
  await assert.rejects(players.chooseKind(account('individual',true,[{relation:'child'}]),identity,{kind:'individual'}),refused('family_only'));
  await assert.rejects(players.chooseKind(account('family',false),identity,{kind:'individual'}),refused('already_done'));
  await assert.rejects(players.chooseKind(account('individual',true),identity,{kind:'admin'}),refused('invalid_kind'));
});

test('children are not limited by age; an adult one is added, may be 成人 and can be corrected',async()=>{
  const adult={...child,birth_date:'1960-04-01',grade:'adult'};
  const c=fake();
  await players.createPlayer(c,identity,adult,[{slot:0}]);
  assert.deepEqual(c.calls.find(x=>x.sql.startsWith('insert into learner_accounts.players')).args.slice(3,4),['adult']);
  assert.ok(c.calls.some(x=>x.sql.startsWith('insert into learner_accounts.consent_events')));
  const screen=read('account/screen.mjs'),server=read('server/account-players.mjs'),api=read('supabase/functions/learner-account/index.mjs');
  for(const source of [screen,server,api])assert.doesNotMatch(source,/child_age|child_grade|age>=18|ADULT_AGE/);
});

test('an unanswered player keeps an old account from being one person\'s',async()=>{
  const c=fake(sql=>sql.startsWith('select kind,kind_pending')?{rows:[{kind:'individual',kind_pending:true}]}:sql.startsWith('select id,slot')?{rows:[{relation:null}]}:undefined);
  await assert.rejects(players.chooseKind(c,identity,{kind:'individual'}),refused('confirm_required'));
});
