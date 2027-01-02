-- The administrator's list says which users are booked for removal (user request, 2027-01-02).
-- Only a function is added and one is narrowed: no row, column or grant on a table changes.
create function question_catalog.admin_deletion_marks()
returns table (player_id uuid, email text, requested_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  -- A child removed by itself, or every player of a closed account (one without a player too).
  -- least() skips an empty date.
  select p.id, u.email::text, least(p.delete_requested_at, a.delete_requested_at)
  from learner_accounts.accounts a
  join auth.users u on u.id = a.user_id
  left join learner_accounts.players p on p.user_id = a.user_id
  where p.delete_requested_at is not null or a.delete_requested_at is not null
$$;
revoke all on function question_catalog.admin_deletion_marks() from public, anon, authenticated, service_role;
grant execute on function question_catalog.admin_deletion_marks() to kazu_catalog_review;

-- A user booked for removal cannot be marked for checking questions.
create or replace function question_catalog.admin_set_question_check(target uuid, wanted boolean, forget boolean, actor text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if wanted is null then return null; end if;
  if not exists (select 1 from learner_accounts.players where id = target) then
    return null;
  end if;
  if wanted then
    if exists (select 1 from learner_accounts.players p join learner_accounts.accounts a on a.user_id = p.user_id
      where p.id = target and (p.delete_requested_at is not null or a.delete_requested_at is not null)) then
      return null;
    end if;
    insert into learner_accounts.question_check_players (player_id, set_by) values (target, actor)
    on conflict (player_id) do nothing;
  else
    delete from learner_accounts.question_check_players where player_id = target;
    if forget then delete from question_catalog.owner_plays where player = target; end if;
  end if;
  return wanted;
end $$;
