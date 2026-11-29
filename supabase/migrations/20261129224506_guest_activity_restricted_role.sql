create role kazu_guest_activity nologin noinherit;
grant kazu_guest_activity to postgres;
grant usage on schema guest_activity to kazu_guest_activity;
grant select,insert,delete on guest_activity.events to kazu_guest_activity;
create policy guest_activity_service_read on guest_activity.events for select to kazu_guest_activity using (true);
create policy guest_activity_service_insert on guest_activity.events for insert to kazu_guest_activity with check (recorded_at >= now() - interval '1 minute' and recorded_at <= now());
create policy guest_activity_service_expire on guest_activity.events for delete to kazu_guest_activity using (recorded_at < now() - interval '90 days');
