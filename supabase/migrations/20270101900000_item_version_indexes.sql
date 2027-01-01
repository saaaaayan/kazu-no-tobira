-- Reading a fixed version asks whether any round of the player holds it (the read rules on
-- question_catalog.versions). Without an index on the version, every answer walked through
-- everything every player was ever asked (C66). Indexes only: nothing else changes.
create index if not exists attempt_items_by_version on learning.attempt_items (version_id);
create index if not exists departure_items_by_version on learning.departure_items (version_id);
