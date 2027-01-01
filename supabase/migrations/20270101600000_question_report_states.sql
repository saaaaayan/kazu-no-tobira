-- How far the owner has got with each report from players (DD_QUESTION_REPORT 1).
-- The state column is already there ('open'). No row and no column is removed.
alter table question_catalog.reports add constraint reports_player_state
  check (source <> 'user' or state in ('open', 'checking', 'fix', 'fixed', 'wontfix'));

-- The administrator's function may change the state of a player's report, and nothing else of it.
grant update (state, closed_at) on question_catalog.reports to kazu_catalog_review;
create policy review_set_report_state on question_catalog.reports for update to kazu_catalog_review
  using (source = 'user') with check (source = 'user');
