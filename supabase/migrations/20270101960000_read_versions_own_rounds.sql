-- Which stored question versions a player's transaction may read (C66, owner, 2027-01-01).
-- The rules asked whether any visible round holds the version. To answer, the database went
-- through the rounds of every player who was ever asked it, so each answer grew slower as the
-- service grew. The rules now start from the player of the transaction: the versions of the
-- newest twenty rounds, and of the player's own departure door. The round being played is
-- always the newest one (a start gives up any unfinished one), so nothing the game reads is
-- left out, and nothing is readable that was not readable before.
alter policy play_read_versions on question_catalog.versions using (exists (
  select 1 from (select a.id from learning.attempts a
      where a.learner_id = nullif(current_setting('kazu.learner', true), '')::uuid
      order by a.started_at desc limit 20) mine
    join learning.attempt_items i on i.attempt_id = mine.id
  where i.version_id = versions.version_id));

alter policy member_read_versions on question_catalog.versions using (exists (
  select 1 from (select a.id from learning.attempts a
      where a.learner_id = nullif(current_setting('kazu.learner', true), '')::uuid
      order by a.started_at desc limit 20) mine
    join learning.attempt_items i on i.attempt_id = mine.id
  where i.version_id = versions.version_id));

alter policy departure_read_versions on question_catalog.versions using (exists (
  select 1 from learning.departure_items i
  where i.learner_id = nullif(current_setting('kazu.learner', true), '')::uuid
    and i.version_id = versions.version_id));
