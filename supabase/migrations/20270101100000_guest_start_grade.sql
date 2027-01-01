-- The island a guest first chose, so that the server opens stages in order for guests too.
-- A new column only: no row and no column is removed.
alter table learning.learners
  add column start_grade text check (start_grade ~ '^(preschool|e[1-6]|j[1-3]|h[1-3])$');
