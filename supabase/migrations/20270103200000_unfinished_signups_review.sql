-- Fixes from the review of 20270103100000 (unfinished sign-ups). Only a sign-up
-- in progress is marked, a finished one loses its mark, coming back restarts the
-- seven days, and more signs of anyone else keep a user. Applying this removes no
-- user.

create index signups_by_start on learner_accounts.signups (started_at);

-- A finished sign-up is no longer one: without this, an account closed much later
-- (an administrator's sign-in stays) would look unfinished again.
create function learner_accounts.drop_signup_mark() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from learner_accounts.signups where user_id = new.user_id;
  return null;
end $$;
revoke all on function learner_accounts.drop_signup_mark() from public, anon, authenticated, service_role;
create trigger accounts_drop_signup_mark after insert on learner_accounts.accounts
  for each row execute function learner_accounts.drop_signup_mark();

-- Marking and restarting hold the lock the removal tries for, so neither passes the other.
create or replace function learner_accounts.note_signup(target uuid) returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(target::text, 904217));
  insert into learner_accounts.signups(user_id)
    select u.id from auth.users u where u.id = target
      and not exists (select 1 from learner_accounts.accounts a where a.user_id = u.id)
      and (u.created_at > now() - interval '10 minutes'
        or exists (select 1 from learner_accounts.signups s where s.user_id = u.id))
    on conflict (user_id) do update set started_at = now();
end $$;

-- Restarts the seven days of a marked sign-up. It never marks anyone.
create function learner_accounts.touch_signup(target uuid) returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(target::text, 904217));
  update learner_accounts.signups set started_at = now() where user_id = target;
end $$;
revoke all on function learner_accounts.touch_signup(uuid) from public, anon, authenticated, service_role;
grant execute on function learner_accounts.touch_signup(uuid) to kazu_learner_api;

-- The same for someone who only gives the address again on the sign-up screen.
-- The address itself is not sent: only its SHA-256, in lower case.
create function learner_accounts.touch_signup_email(digest text) returns void language plpgsql security definer set search_path = ''
as $$
declare
  found uuid;
begin
  for found in
    select s.user_id from learner_accounts.signups s join auth.users u on u.id = s.user_id
    where encode(sha256(convert_to(lower(u.email), 'UTF8')), 'hex') = digest
  loop
    perform learner_accounts.touch_signup(found);
  end loop;
end $$;
revoke all on function learner_accounts.touch_signup_email(text) from public, anon, authenticated, service_role;
grant execute on function learner_accounts.touch_signup_email(text) to kazu_learner_api;

create or replace function learner_accounts.unfinished_signups() returns setof uuid language sql stable security definer set search_path = ''
as $$
  select u.id from learner_accounts.signups s join auth.users u on u.id = s.user_id
  where s.started_at < now() - interval '7 days'
    and u.created_at < now() - interval '7 days'
    and coalesce(u.last_sign_in_at, '-infinity') < now() - interval '7 days'
    and u.banned_until is null
    -- Made by the sign-up screen: by mail, not invited, not given a phone or a higher role.
    and u.email is not null and u.email !~* '@example\.(com|org|net)$'
    and u.invited_at is null and u.phone is null and u.is_super_admin is not true
    and u.raw_app_meta_data->>'provider' = 'email'
    and coalesce(u.raw_app_meta_data->'providers', '["email"]'::jsonb) = '["email"]'::jsonb
    -- Anything besides the sign-in method (a role, a test mark) was put there for a reason.
    and u.raw_app_meta_data - 'provider' - 'providers' = '{}'::jsonb
    and not exists (select 1 from learner_accounts.accounts a where a.user_id = u.id)
    and not exists (select 1 from learner_accounts.players p where p.user_id = u.id)
    and not exists (select 1 from learner_accounts.registrations r where r.user_id = u.id)
    and not exists (select 1 from learner_accounts.consent_events c where c.user_id = u.id)
    and not exists (select 1 from question_catalog.administrators q where q.user_id = u.id)
$$;

create or replace function learner_accounts.purge_unfinished_signups(apply boolean) returns integer language plpgsql security definer set search_path = ''
as $$
declare
  gone record;
  done integer := 0;
begin
  if not apply then
    return (select count(*) from learner_accounts.unfinished_signups());
  end if;
  for gone in
    select user_id, started_at from learner_accounts.signups
    where user_id in (select learner_accounts.unfinished_signups())
    order by started_at limit 10 for update skip locked
  loop
    -- The lock a registration being completed holds. Taken, then checked again.
    continue when not pg_try_advisory_xact_lock(hashtextextended(gone.user_id::text, 904217));
    continue when gone.user_id not in (select learner_accounts.unfinished_signups());
    begin
      insert into learner_accounts.deletions(user_id, requested_at) values (gone.user_id, gone.started_at);
      delete from auth.users where id = gone.user_id;
      done := done + 1;
    exception when others then
      raise warning 'An unfinished sign-up was not removed: %', sqlstate;
      -- Tried again in seven days, so that it cannot hold back the others.
      update learner_accounts.signups set started_at = now() where user_id = gone.user_id;
    end;
  end loop;
  return done;
end $$;

-- Sign-ups finished between the two changes lose their mark too. No user is removed.
delete from learner_accounts.signups s where exists (select 1 from learner_accounts.accounts a where a.user_id = s.user_id);
