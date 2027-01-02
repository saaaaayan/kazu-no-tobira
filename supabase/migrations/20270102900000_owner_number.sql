-- The owner switches a browser on by pasting the number its settings show (user request,
-- 2027-01-02), also before that browser has played. This replaces switching on the browser of the
-- administrator page. One function is added and the one it replaces removed; no table, row,
-- column or existing grant changes.
drop function question_catalog.admin_set_owner_here(text, text, text, text);
create function question_catalog.admin_set_owner_number(device_number text, actor text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  hashes text[];
begin
  if device_number is null or device_number !~ '^[0-9A-F]{6}$' or actor is null then return 'none'; end if;
  -- The number is the start of the hash of the key; two keys may share it.
  select array_agg(t.secret_hash) into hashes from (
    select l.secret_hash from learning.learners l where upper(left(l.secret_hash, 6)) = device_number
    union
    select d.secret_hash from question_catalog.owner_devices d where upper(left(d.secret_hash, 6)) = device_number
    limit 2) t;
  if hashes is null then return 'none'; end if;
  if cardinality(hashes) > 1 then return 'many'; end if;
  insert into question_catalog.owner_devices as d (secret_hash, kind, browser, registered_by)
    select hashes[1], s.kind, s.browser, actor from (select 1) one
      left join learning.learners l on l.secret_hash = hashes[1]
      left join question_catalog.guest_screens s on s.learner_id = l.id
    on conflict (secret_hash) do update set removed_at = null;
  return 'on';
end $$;
revoke all on function question_catalog.admin_set_owner_number(text, text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.admin_set_owner_number(text, text) to kazu_catalog_review;
