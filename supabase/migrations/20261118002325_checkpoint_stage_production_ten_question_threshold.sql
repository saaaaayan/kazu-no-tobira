-- Reconstructed on 2026-12-27 from production. Checkpoints need 10 questions where normal stages need 100.
alter table question_catalog.stage_production add constraint production_count_threshold check (
  (status not in ('ten_created','creator_reviewed') or authored_count >= 10)
  and (status not in ('hundred_created','final_creator_reviewed','child_tested')
       or authored_count >= case when is_checkpoint then 10 else 100 end)
);
