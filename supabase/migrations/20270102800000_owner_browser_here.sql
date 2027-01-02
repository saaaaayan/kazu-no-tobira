-- The administrator switches on the very browser the admin page is open in, without a number to
-- type (user request, 2027-01-02). The browser keeps the key; only its hash is stored, as for the
-- other browsers. One function is added: no table, row, column or existing grant changes.
create function question_catalog.admin_set_owner_here(key_hash text, device_kind text, browser_name text, actor text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if key_hash is null or key_hash !~ '^[a-f0-9]{64}$' or device_kind is null or device_kind not in ('phone', 'pc')
    or browser_name is null or length(browser_name) not between 1 and 20 or actor is null then return false; end if;
  insert into question_catalog.owner_devices as d (secret_hash, kind, browser, registered_by)
    values (key_hash, device_kind, browser_name, actor)
    on conflict (secret_hash) do update set removed_at = null, kind = excluded.kind, browser = excluded.browser;
  return true;
end $$;
revoke all on function question_catalog.admin_set_owner_here(text, text, text, text) from public, anon, authenticated, service_role;
grant execute on function question_catalog.admin_set_owner_here(text, text, text, text) to kazu_catalog_review;
