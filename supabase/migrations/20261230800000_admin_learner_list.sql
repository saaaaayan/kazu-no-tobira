-- The administrator sees who is registered (user request, 2026-12-30). The review role gets no
-- access to the learner tables: it can only call these two functions, which return the fields
-- shown on the admin page. No password, PIN, PIN hash or session is ever returned.
create function question_catalog.admin_learners()
returns table (player_id uuid, email text, nickname text, grade text, grade_set_at timestamptz,
  registered_at timestamptz, last_played_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  -- An account that has no player yet is listed too, with an empty player.
  select p.id, u.email::text, p.nickname, p.grade, coalesce(p.grade_updated_at, p.created_at),
    coalesce(p.created_at, a.created_at),
    (select max(s.updated_at) from learner_accounts.stage_progress s where s.player_id = p.id)
  from learner_accounts.accounts a
  join auth.users u on u.id = a.user_id
  left join learner_accounts.players p on p.user_id = a.user_id
  order by coalesce(p.created_at, a.created_at) desc, p.slot
  limit 2000
$$;

create function question_catalog.admin_learner(target uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'player_id', p.id, 'email', u.email, 'nickname', p.nickname, 'grade', p.grade,
    'grade_set_at', coalesce(p.grade_updated_at, p.created_at), 'start_grade', p.start_grade, 'slot', p.slot,
    'membership', a.membership, 'account_registered_at', a.created_at, 'registered_at', p.created_at,
    'pin_set', p.pin_hash is not null,
    'progress', coalesce((select jsonb_agg(jsonb_build_object('stage_id', s.stage_id,
        'best_correct', s.best_correct, 'perfect', s.perfect, 'updated_at', s.updated_at) order by s.updated_at desc)
      from learner_accounts.stage_progress s where s.player_id = p.id), '[]'::jsonb))
  from learner_accounts.players p
  join learner_accounts.accounts a on a.user_id = p.user_id
  join auth.users u on u.id = a.user_id
  where p.id = target
$$;

revoke all on function question_catalog.admin_learners() from public, anon, authenticated, service_role;
revoke all on function question_catalog.admin_learner(uuid) from public, anon, authenticated, service_role;
grant execute on function question_catalog.admin_learners() to kazu_catalog_review;
grant execute on function question_catalog.admin_learner(uuid) to kazu_catalog_review;
