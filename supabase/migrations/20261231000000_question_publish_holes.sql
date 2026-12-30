-- Fixes from the other company's review before the test release (2026-12-30):
-- 1. only a Codex review of an EARLIER version lets a fixed version pass with one more company;
-- 2. a failed screen review is found by the same mark the admin page uses (not only the fingerprint);
-- 3. a decision of only spaces no longer skips the checks.
create or replace function question_catalog.content_passed(target_question text, target_mark text)
returns boolean language sql stable set search_path = ''
as $$
  with latest as (
    select distinct on (review_mark, ai) review_mark, ai, company, role, result, meta ->> 'codexChecked' as checked
      from question_catalog.reviews
     where question_id = target_question and kind = 'content'
     order by review_mark, ai, round desc, reviewed_at desc, id desc),
  current_version as (select * from latest where review_mark = target_mark),
  -- Versions are numbered in the order they were made.
  codex_before as (select * from latest l where l.ai ilike 'codex%' and exists (
    select 1 from question_catalog.versions v
     where v.question_id = target_question and v.review_mark = l.review_mark
       and v.version_id < (select min(t.version_id) from question_catalog.versions t
                            where t.question_id = target_question and t.review_mark = target_mark)))
  select not exists (select 1 from current_version where result = 'fail') and (
    (select count(distinct company) from current_version where role = 'independent' and result = 'pass') >= 2
    or (exists (select 1 from codex_before) and exists (
      select 1 from current_version a
        join current_version o on o.role = 'independent' and o.result = 'pass' and o.company <> a.company
          and o.ai not ilike 'codex%'
       where a.role = 'author' and a.result = 'pass' and not exists (
         select 1 from codex_before e where e.result <> 'pass'
            and (a.checked is distinct from e.review_mark or o.checked is distinct from e.review_mark)))))
$$;

create or replace function question_catalog.publish(release text, actor text, approval text, commit_sha text,
  items jsonb, unreviewed_decision text default '')
returns integer language plpgsql security definer set search_path = ''
as $$
declare total integer;
begin
  create temporary table incoming on commit drop as
    select i.stage_id, i.question_id, v.version_id
      from jsonb_to_recordset(items) as i(stage_id text, question_id text, fingerprint text)
      join question_catalog.versions v on v.fingerprint = i.fingerprint and v.question_id = i.question_id;
  select count(*) into total from incoming;
  if total <> jsonb_array_length(items) then
    raise exception 'A question or version to publish does not exist';
  end if;
  if btrim(coalesce(unreviewed_decision, '')) = '' and exists (
    select 1 from incoming i
      join question_catalog.versions v on v.version_id = i.version_id
     where not exists (select 1 from question_catalog.approval_items a
             where a.question_id = i.question_id and a.version_id = i.version_id)
        or not question_catalog.content_passed(i.question_id, v.review_mark)
        -- The latest screen review of each reviewer, as the admin page reads it.
        or exists (select 1 from (select distinct on (r.ai) r.result from question_catalog.reviews r
                 where r.question_id = i.question_id and r.review_mark = v.review_mark and r.kind = 'screen'
                 order by r.ai, r.round desc, r.reviewed_at desc, r.id desc) screen where screen.result = 'fail')) then
    raise exception 'Only reviewed and approved versions can be published';
  end if;
  insert into question_catalog.publication_states (stage_id)
    select distinct stage_id from incoming on conflict do nothing;
  perform 1 from question_catalog.publication_states
    where stage_id in (select stage_id from incoming) order by stage_id for update;
  insert into question_catalog.releases (id, actor, approval, commit_sha, question_count, unreviewed_decision)
    values (release, actor, approval, commit_sha, total, btrim(coalesce(unreviewed_decision, '')))
    on conflict (id) do nothing;
  insert into question_catalog.release_items (release_id, stage_id, question_id, version_id)
    select release, stage_id, question_id, version_id from incoming on conflict do nothing;
  insert into question_catalog.publications (stage_id, question_id, version_id, release_id)
    select stage_id, question_id, version_id, release from incoming
    on conflict (stage_id, question_id) do update
      set version_id = excluded.version_id, release_id = excluded.release_id, published_at = now()
      where question_catalog.publications.version_id <> excluded.version_id;
  update question_catalog.publication_states set state = 'published', changed_at = now()
    where stage_id in (select stage_id from incoming) and state = 'hidden';
  drop table incoming;
  return total;
end $$;
