-- A deleted child frees its place at once (owner, 2027-01-02). Its rows still stay
-- for thirty days, so a number is unique only among players that are not deleted.
-- Nothing is removed and a deletion still cannot be taken back.
alter table learner_accounts.players drop constraint players_user_id_slot_key;
create unique index players_live_slot on learner_accounts.players (user_id, slot) where delete_requested_at is null;
