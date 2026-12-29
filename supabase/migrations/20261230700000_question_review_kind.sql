-- A review is either of the content (data) or of the screen. The two are judged separately
-- (owner's decision 2026-12-30), so one AI may record both for the same version.
alter table question_catalog.reviews
  add column kind text not null default 'content' check (kind in ('content','screen'));
alter table question_catalog.reviews
  drop constraint reviews_question_id_review_mark_ai_task_id_round_key;
alter table question_catalog.reviews
  add constraint reviews_once unique (question_id, review_mark, ai, task_id, round, kind);

-- As before, except that only content reviews count towards the two companies.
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
  if coalesce(unreviewed_decision, '') = '' and exists (
    select 1 from incoming i
     where not exists (select 1 from question_catalog.approval_items a
             where a.question_id = i.question_id and a.version_id = i.version_id)
        or (select count(distinct r.company) from question_catalog.reviews r
              join question_catalog.versions v on v.fingerprint = r.fingerprint
             where v.version_id = i.version_id and r.kind = 'content' and r.role = 'independent' and r.result = 'pass') < 2
        or exists (select 1 from question_catalog.reviews r
              join question_catalog.versions v on v.fingerprint = r.fingerprint
             where v.version_id = i.version_id and r.result = 'fail')) then
    raise exception 'Only reviewed and approved versions can be published';
  end if;
  insert into question_catalog.publication_states (stage_id)
    select distinct stage_id from incoming on conflict do nothing;
  perform 1 from question_catalog.publication_states
    where stage_id in (select stage_id from incoming) order by stage_id for update;
  insert into question_catalog.releases (id, actor, approval, commit_sha, question_count, unreviewed_decision)
    values (release, actor, approval, commit_sha, total, coalesce(unreviewed_decision, ''))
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
