-- A sign-up that was not finished is removed after seven days (owner's decision,
-- 2027-01-02). Only a sign-up this server marked as started can ever be removed:
-- anyone from before this change, and anyone in doubt, is left. Applying this
-- removes nothing.

create table learner_accounts.signups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null default now()
);
alter table learner_accounts.signups enable row level security;
revoke all on learner_accounts.signups from public, anon, authenticated, service_role;

-- Marks a sign-up, or restarts its seven days when the person comes back to it.
-- A user is marked only if it was made just now, so that an older one who tries to
-- sign up again is never taken for a new one.
create function learner_accounts.note_signup(target uuid) returns void language sql security definer set search_path = ''
as $$
  insert into learner_accounts.signups(user_id)
    select u.id from auth.users u where u.id = target
      and (u.created_at > now() - interval '10 minutes'
        or exists (select 1 from learner_accounts.signups s where s.user_id = u.id))
    on conflict (user_id) do update set started_at = now()
$$;
revoke all on function learner_accounts.note_signup(uuid) from public, anon, authenticated, service_role;
grant execute on function learner_accounts.note_signup(uuid) to kazu_learner_api;

-- The marked sign-ups that may be removed. Everything else that says a person is
-- more than an unfinished sign-up keeps them.
create function learner_accounts.unfinished_signups() returns setof uuid language sql stable security definer set search_path = ''
as $$
  select u.id from learner_accounts.signups s join auth.users u on u.id = s.user_id
  where s.started_at < now() - interval '7 days'
    and u.created_at < now() - interval '7 days'
    and u.banned_until is null
    and coalesce(u.email, '') !~* '^test[0-9]+@example\.com$'
    -- Anything besides the sign-in method (a role, a test mark) was put there for a reason.
    and coalesce(u.raw_app_meta_data, '{}'::jsonb) - 'provider' - 'providers' = '{}'::jsonb
    and not exists (select 1 from learner_accounts.accounts a where a.user_id = u.id)
    and not exists (select 1 from learner_accounts.players p where p.user_id = u.id)
    and not exists (select 1 from learner_accounts.registrations r where r.user_id = u.id)
    and not exists (select 1 from learner_accounts.consent_events c where c.user_id = u.id)
    and not exists (select 1 from question_catalog.administrators q where q.user_id = u.id)
$$;
revoke all on function learner_accounts.unfinished_signups() from public, anon, authenticated, service_role;

-- With apply false it only counts. With apply true it removes, a few at a time,
-- and returns how many were removed. What was removed is kept by id only, like the
-- other deletions, so that it can be removed again after a restore.
create function learner_accounts.purge_unfinished_signups(apply boolean) returns integer language plpgsql security definer set search_path = ''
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
    end;
  end loop;
  return done;
end $$;
revoke all on function learner_accounts.purge_unfinished_signups(boolean) from public, anon, authenticated, service_role;
grant execute on function learner_accounts.purge_unfinished_signups(boolean) to kazu_learner_api;
