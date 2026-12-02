alter table learner_accounts.players
 add column pin_hash text,
 add column pin_version uuid,
 add column pin_failures integer not null default 0,
 add column pin_locked_until timestamptz,
 add constraint players_pin_pair_check check ((pin_hash is null) = (pin_version is null)),
 add constraint players_pin_hash_check check (pin_hash is null or pin_hash ~ '^[0-9a-f]{64}$'),
 add constraint players_pin_failures_check check (pin_failures between 0 and 5);
grant update(pin_hash,pin_version,pin_failures,pin_locked_until) on learner_accounts.players to kazu_learner_api;
