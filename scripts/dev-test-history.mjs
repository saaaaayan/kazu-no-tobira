// DEVELOPMENT ONLY. Made-up play history for the test users of dev-test-users.sql (user request,
// 2027-01-02: also an experiment on database size and speed). Rounds follow the game's own road
// rules (roundAllowed) and are stored the way play.mjs stores them. Same seed, same history.
//   node scripts/dev-test-history.mjs <players.json> <output folder>
// players.json: the "result" of dev-test-history-players.sql. Then, against DEVELOPMENT only:
//   supabase db query --remote=<development ref> --file <folder>/000-setup.sql --yes
//   ... and the other files in name order (1-*, 2-*, 3-* are the three sizes).
// Removed together with the users by dev-test-users-remove.sql (the records go with each player).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mapStageId, mergeProgress, roundAllowed } from '../server/member-play.mjs';
import { learnerGradeOrder, learnerStageIds } from '../server/learner-road.mjs';
import { passed, roundSize, serverBank } from '../src/domain/serverStages.ts';

const [playersFile, out] = process.argv.slice(2);
const { players, banks } = JSON.parse(readFileSync(playersFile, 'utf8'));
const NOW = Date.parse('2027-01-02T09:00:00+09:00'), DAY = 86400000;
const published = new Map(banks.map(bank => [bank.stage_id, bank.questions]));

// mulberry32
let state = 20270102;
const random = () => {
  state = (state + 0x6D2B79F5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (low, high) => low + random() * (high - low);
const whole = (low, high) => Math.floor(between(low, high + 1));

// How long each of the 400 played. Size 1, 2, 3: the order in which they are put in.
const profiles = [
  { name: '遊んでいない', people: 100, size: 1 },
  { name: '数日', people: 120, size: 1, days: [1, 20], rounds: [1, 15] },
  { name: '1〜6か月', people: 110, size: 1, days: [30, 180], rounds: [20, 140] },
  { name: '約1年', people: 35, size: 2, days: [200, 400], rounds: [150, 350] },
  { name: '2〜3年', people: 25, size: 2, days: [600, 1100], rounds: [400, 800] },
  { name: '約5年', people: 7, size: 3, days: [1500, 2000], rounds: [900, 1500] },
  { name: '約10年', people: 3, size: 3, days: [3300, 3640], rounds: [2200, 2800] },
];
const deck = profiles.flatMap(profile => Array(profile.people).fill(profile));
if (deck.length !== players.length) throw new Error('Expected ' + deck.length + ' players, got ' + players.length);
for (let i = deck.length - 1; i > 0; i -= 1) { const j = whole(0, i); [deck[i], deck[j]] = [deck[j], deck[i]]; }

// The places of one island in the order the road is walked.
const pad = n => String(n).padStart(2, '0');
function road(grade) {
  const list = [];
  const add = (letter, number) => {
    const bank = 'toc.' + grade + '.' + letter + pad(number);
    const known = letter === 'c' || letter === 'm' || letter === 'f' ? true : published.has(bank);
    if (serverBank(grade, letter, number) && known) list.push({ bank, grade, letter, id: mapStageId(bank, learnerStageIds) });
  };
  for (let n = 1; n <= 50; n += 1) {
    add('n', n);
    if (n % 5 === 0) add('c', n / 5);
    if (n === 25) add('m', 1);
  }
  add('f', 1);
  for (let n = 1; n <= 20; n += 1) add('t', n);
  for (let n = 1; n <= 5; n += 1) add('s', n);
  return list.filter(place => place.id);
}
const roads = Object.fromEntries(['preschool', 'e1', 'e2'].map(grade => [grade, road(grade)]));
const questionsIn = place => place.letter === 'n' || place.letter === 't' || place.letter === 's'
  ? Math.min(published.get(place.bank), roundSize(place.grade, place.letter) || published.get(place.bank))
  : roundSize(place.grade, place.letter);

// The moments of a player's rounds: visits of a few rounds, and for some long players a long rest.
function moments(count, from, to) {
  const rest = to - from > 300 * DAY && random() < 0.4
    ? (() => { const start = between(from + (to - from) * 0.2, from + (to - from) * 0.6); return [start, start + (to - from) * between(0.15, 0.3)]; })() : null;
  const times = [];
  while (times.length < count) {
    let visit = between(from, to);
    if (rest && visit > rest[0] && visit < rest[1]) continue;
    // Japan's day time: 7:00 to 21:00.
    visit = Math.floor((visit + 9 * 3600000) / DAY) * DAY - 9 * 3600000 + between(7, 21) * 3600000;
    for (let i = whole(1, 6); i > 0 && times.length < count; i -= 1) {
      if (visit > from && visit < to - 900000) times.push(visit);
      visit += between(240000, 600000);
    }
  }
  times.sort((a, b) => a - b);
  // One round at a time.
  for (let i = 1; i < times.length; i += 1) if (times[i] < times[i - 1] + 200000) times[i] = times[i - 1] + 200000;
  return times;
}

const people = [], rounds = { 1: [], 2: [], 3: [] }, summary = {};
players.forEach((player, index) => {
  const profile = deck[index];
  const deleted = player.deleted_at ? Date.parse(player.deleted_at) : null;
  const limit = (deleted ?? NOW) - 3600000;
  const person = { id: player.id, learner: player.learner_id, size: profile.size };
  let to, from;
  if (profile.rounds) {
    // Some play still, some stopped a while ago, some long ago.
    const idle = random() < 0.5 ? between(0, 14) : random() < 0.6 ? between(14, 120) : between(120, 500);
    to = limit - idle * DAY;
    from = to - between(...profile.days) * DAY;
    // Only three islands have questions: a player with records began on one of them.
    const start = profile.name === '約10年' || profile.name === '約5年' ? 'preschool'
      : ['preschool', 'preschool', 'e1', 'e1', 'e2'][whole(0, 4)];
    person.start = start;
    person.birthAge = { preschool: 5.5, e1: 6.8, e2: 7.8 }[start];
  } else {
    from = limit - between(1, 900) * DAY;
    to = from;
  }
  person.registered = from - between(0.01, 1) * DAY;
  person.used = person.registered;
  if (profile.rounds) {
    const count = whole(...profile.rounds), skill = between(0.68, 0.98);
    const scores = new Map(), times = moments(count, from, to);
    let rows = [];
    const order = learnerGradeOrder.slice(learnerGradeOrder.indexOf(person.start)).flatMap(grade => roads[grade] ?? []);
    const open = place => roundAllowed(person.start, place.id, rows, learnerGradeOrder, learnerStageIds);
    let at = 0;
    times.forEach((time, number) => {
      while (at < order.length && passedPlace(order[at])) at += 1;
      let place = order[at];
      // Sometimes, and once the road is done, an old place is played again.
      const done = [...scores.values()];
      if (!place || (done.length && random() < 0.18)) place = done[whole(0, done.length - 1)]?.place ?? order[0];
      if (!open(place)) throw new Error('The road does not allow ' + place.bank + ' from ' + person.start);
      const size = questionsIn(place);
      // A later try at the same place goes a little better.
      const tries = scores.get(place.id)?.tries ?? 0;
      const chance = Math.min(0.99, skill - (place.letter === 't' || place.letter === 's' ? 0.12 : 0) + tries * 0.06);
      const bits = Array.from({ length: size }, () => random() < chance ? '1' : '0').join('');
      // A round given up part way; never the last one, so that the last record is a result.
      const answered = number < times.length - 1 && random() < 0.03 ? whole(0, size - 1) : size;
      const step = whole(6, 25);
      const hint = random() < 0.08 && place.letter !== 'm' && place.letter !== 'f' ? whole(0, size - 1) : -1;
      rounds[profile.size].push([index, number, place.bank, Math.floor(time / 1000), step, bits, hint, answered]);
      person.used = Math.max(person.used, time + answered * step * 1000);
      if (answered === size) {
        const correct = [...bits].filter(bit => bit === '1').length;
        const old = scores.get(place.id);
        const best = Math.max(old?.best ?? 0, Math.floor(correct * 10 / size));
        scores.set(place.id, { place, best, tries: tries + 1 });
        rows = mergeProgress(rows, [{ stage_id: place.bank, best_correct: best, perfect: correct === size && hint < 0, updated_at: new Date(time).toISOString() }], learnerStageIds);
      }
    });
    function passedPlace(place) { return (scores.get(place.id)?.best ?? 0) >= 8; }
  }
  people.push(person);
  const line = summary[profile.name] ??= { players: 0, rounds: 0 };
  line.players += 1;
});
for (const size of [1, 2, 3]) for (const round of rounds[size]) summary[deck[round[0]].name].rounds += 1;

mkdirSync(out, { recursive: true });
const json = value => "$kazu$" + JSON.stringify(value) + "$kazu$";
const guard = `  if not exists (select 1 from auth.users where raw_app_meta_data->>'kazu_test_seed' = 'users-20270102') then
    raise exception 'No test users here';
  end if;`;
writeFileSync(out + '/000-setup.sql', `-- Registration dates go back as far as each history; only marked test users are touched.
do $$
begin
${guard}
  create temp table d on commit drop as select * from jsonb_to_recordset(${json(people.map(person => ({ id: person.id,
    registered: Math.floor(person.registered / 1000), used: Math.floor(person.used / 1000), start: person.start ?? null, age: person.birthAge ?? null })))}::jsonb)
    as x(id uuid, registered bigint, used bigint, start text, age numeric);
  if exists (select 1 from d left join learner_accounts.players p on p.id = d.id left join auth.users u on u.id = p.user_id
      where u.raw_app_meta_data->>'kazu_test_seed' is distinct from 'users-20270102') then
    raise exception 'A player is not a test user';
  end if;
  update learner_accounts.players p set created_at = to_timestamp(d.registered),
      grade = coalesce(d.start, p.grade), start_grade = coalesce(d.start, p.start_grade), grade_updated_at = null,
      birth_date = case when p.relation = 'child' and d.age is not null then (to_timestamp(d.registered) - d.age * interval '1 year')::date else p.birth_date end
    from d where d.id = p.id;
  update learning.learners l set created_at = to_timestamp(d.registered), last_used_at = to_timestamp(d.used)
    from d join learner_accounts.players p on p.id = d.id where l.id = p.learner_id;
  -- An account is as old as its oldest player.
  update learner_accounts.accounts a set created_at = m.made
    from (select p.user_id, min(p.created_at) as made from learner_accounts.players p join d on d.id = p.id group by p.user_id) m
    where a.user_id = m.user_id;
  update auth.users u set created_at = a.created_at, updated_at = a.created_at
    from learner_accounts.accounts a where a.user_id = u.id and u.raw_app_meta_data->>'kazu_test_seed' = 'users-20270102';
  -- The random scores put in with the users do not follow the road.
  delete from learner_accounts.stage_progress s using d where s.player_id = d.id;
end $$;
`);

const learners = people.map(person => person.learner);
const BATCH = 2000;
let files = 0;
for (const size of [1, 2, 3]) {
  for (let from = 0; from < rounds[size].length; from += BATCH) {
    const batch = rounds[size].slice(from, from + BATCH);
    const used = [...new Set(batch.map(round => round[0]))];
    writeFileSync(`${out}/${size}-${String(from / BATCH + 1).padStart(3, '0')}.sql`, `do $$
begin
${guard}
  create temp table r on commit drop as
    select (e->>0)::int as who, (e->>1)::int as number, e->>2 as bank, to_timestamp((e->>3)::bigint) as began,
        (e->>4)::int as step, e->>5 as bits, (e->>6)::int as hint, (e->>7)::int as answered,
        md5('kazu-test-history:' || (e->>0) || ':' || (e->>1))::uuid as attempt,
        split_part(e->>2, '.', 2) as grade, substr(split_part(e->>2, '.', 3), 1, 1) as letter,
        substr(split_part(e->>2, '.', 3), 2)::int as place
      from jsonb_array_elements(${json(batch)}::jsonb) e;
  create temp table w on commit drop as
    select key::int as who, value::uuid as learner from jsonb_each_text(${json(Object.fromEntries(used.map(i => [i, learners[i]])))}::jsonb);
  if exists (select 1 from w left join learner_accounts.players p on p.learner_id = w.learner left join auth.users u on u.id = p.user_id
      where u.raw_app_meta_data->>'kazu_test_seed' is distinct from 'users-20270102') then
    raise exception 'A record is not a test user''s';
  end if;
  -- Where each kind of round takes its questions from (play.mjs).
  create temp table q on commit drop as
    select p.stage_id, split_part(p.stage_id, '.', 2) as grade, substr(split_part(p.stage_id, '.', 3), 1, 1) as letter,
        substr(split_part(p.stage_id, '.', 3), 2)::int as place, p.question_id, v.version_id, v.difficulty,
        left(coalesce(v.payload_text::jsonb->>'answer', 'できた'), 200) as answer,
        (v.payload_text::jsonb ? 'preschoolTrace') as trace
      from question_catalog.publications p join question_catalog.versions v on v.version_id = p.version_id;
  create temp table bank on commit drop as
    select b.bank, q.question_id, q.version_id, q.difficulty, q.answer,
        case when b.letter = 'c' then q.stage_id else '' end as part,
        case when b.letter = 'c' then case when b.grade = 'preschool' then 1 else 2 end else 1000 end as per_part
      from (select distinct bank, grade, letter, place from r) b
      join q on q.grade = b.grade and case
        when b.letter in ('n', 't', 's') then q.stage_id = b.bank
        when b.letter = 'c' then q.letter = 'n' and q.place between b.place * 5 - 4 and b.place * 5
        else q.letter = 'n' and q.place <= case b.letter when 'm' then 25 else 50 end and q.difficulty between 2 and 4 and not q.trace end;
  create index on bank (bank);
  create temp table i on commit drop as
    select c.who, c.attempt, c.letter, c.began, c.step, c.hint, c.answered, (row_number() over (partition by c.attempt order by c.part, c.difficulty, c.mix) - 1)::int as seq,
        c.question_id, c.version_id, c.answer, c.bits
      from (select r.*, bank.question_id, bank.version_id, bank.answer, bank.part, bank.difficulty, bank.per_part,
            md5(r.attempt::text || bank.question_id) as mix,
            row_number() over (partition by r.attempt, bank.part order by md5(r.attempt::text || bank.question_id)) as in_part,
            row_number() over (partition by r.attempt order by case when r.letter = 'c' then '' else md5(r.attempt::text || bank.question_id) end) as drawn
          from r join bank on bank.bank = r.bank) c
      where c.in_part <= c.per_part and (c.letter = 'c' or c.drawn <= length(c.bits));
  insert into learning.attempts (id, learner_id, stage_id, status, started_at, ended_at, position, position_rev)
    select r.attempt, w.learner, r.bank, case when r.answered = length(r.bits) then 'confirmed' else 'abandoned' end,
        r.began, r.began + (r.answered + 1) * r.step * interval '1 second',
        case when r.letter in ('m', 'f') then length(r.bits) - 1 else 0 end, case when r.letter in ('m', 'f') then length(r.bits) else 0 end
      from r join w on w.who = r.who;
  insert into learning.attempt_items (attempt_id, seq, question_id, version_id)
    select attempt, seq, question_id, version_id from i;
  create temp table a on commit drop as
    select attempt, seq, letter, hint,
        case when substr(bits, seq + 1, 1) = '1' then answer
          when answer ~ '^-?[0-9]{1,9}$' then (answer::bigint + 1)::text else left(answer || '？', 200) end as input,
        substr(bits, seq + 1, 1) = '1' as right_,
        case when letter in ('m', 'f') then began + answered * step * interval '1 second' else began + (seq + 1) * step * interval '1 second' end as at_
      from i where seq < answered;
  insert into learning.attempt_drafts (attempt_id, seq, input, rev)
    select attempt, seq, input, seq + 1 from a where letter in ('m', 'f');
  insert into learning.attempt_answers (attempt_id, seq, input, is_correct, answered_at, used_hint)
    select attempt, seq, input, right_, at_, seq = hint from a;
  insert into learning.results (attempt_id, learner_id, stage_id, correct, total, confirmed_at)
    select r.attempt, w.learner, r.bank, count(*) filter (where a.right_), count(*), max(a.at_)
      from r join w on w.who = r.who join a on a.attempt = r.attempt
      where r.answered = length(r.bits) group by r.attempt, w.learner, r.bank;
end $$;
`);
    files += 1;
  }
}
console.log(JSON.stringify({ files, rounds: Object.fromEntries(Object.entries(rounds).map(([size, list]) => [size, list.length])), summary }));
