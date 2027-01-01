-- Players the administrator lets play everything (DECISIONS, 2027-01-01). Their
-- records are kept like anyone's; only the order of stages is not required of them.
-- The account role can only read its own players' rows. Nothing but the
-- administrator's function writes here.
create table learner_accounts.all_open_players (
  player_id uuid primary key references learner_accounts.players(id) on delete cascade,
  set_by text not null,
  set_at timestamptz not null default now()
);
alter table learner_accounts.all_open_players enable row level security;
revoke all on learner_accounts.all_open_players from public, anon, authenticated, service_role;
grant select on learner_accounts.all_open_players to kazu_learner_api;
create policy own_read on learner_accounts.all_open_players for select to kazu_learner_api
  using (exists (select 1 from learner_accounts.players p where p.id = player_id
    and p.user_id::text = current_setting('kazu.learner_user_id', true)));

create function question_catalog.admin_set_all_open(target uuid, wanted boolean, actor text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from learner_accounts.players where id = target) then
    return null;
  end if;
  if wanted then
    insert into learner_accounts.all_open_players (player_id, set_by) values (target, actor)
    on conflict (player_id) do nothing;
  else
    delete from learner_accounts.all_open_players where player_id = target;
  end if;
  return wanted;
end $$;

create function question_catalog.admin_all_open_players() returns setof uuid
language sql stable security definer set search_path = ''
as $$ select player_id from learner_accounts.all_open_players $$;

revoke all on function question_catalog.admin_set_all_open(uuid, boolean, text) from public, anon, authenticated, service_role;
revoke all on function question_catalog.admin_all_open_players() from public, anon, authenticated, service_role;
grant execute on function question_catalog.admin_set_all_open(uuid, boolean, text) to kazu_catalog_review;
grant execute on function question_catalog.admin_all_open_players() to kazu_catalog_review;
