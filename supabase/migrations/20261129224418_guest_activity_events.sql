create schema if not exists guest_activity;
revoke all on schema guest_activity from public, anon, authenticated;
create table guest_activity.events (
  event_id uuid primary key, guest_id uuid not null, session_id uuid not null,
  event_type text not null check (event_type in ('access','stage_start','stage_complete')),
  stage_id text check (stage_id is null or stage_id ~ '^[a-z0-9][a-z0-9._-]{0,79}$'),
  recorded_at timestamptz not null default now(),
  check ((event_type = 'access' and stage_id is null) or (event_type <> 'access' and stage_id is not null))
);
alter table guest_activity.events enable row level security;
revoke all on table guest_activity.events from public, anon, authenticated;
create index guest_activity_events_time on guest_activity.events (recorded_at desc);
create index guest_activity_events_guest_time on guest_activity.events (guest_id, recorded_at desc);
create unique index guest_activity_one_access_per_session on guest_activity.events (guest_id,session_id) where event_type='access';
