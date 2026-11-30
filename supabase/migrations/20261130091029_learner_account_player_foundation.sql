create schema learner_accounts;
revoke all on schema learner_accounts from public, anon, authenticated;
create table learner_accounts.accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  membership text not null default 'test' check (membership in ('test','free'))
);
create table learner_accounts.players (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references learner_accounts.accounts(user_id) on delete cascade,
  slot smallint not null check (slot between 1 and 3),
  nickname text not null check (char_length(btrim(nickname)) between 1 and 24 and nickname=btrim(nickname)),
  grade text not null check (grade in ('preschool','e1','e2','e3','e4','e5','e6','j1','j2','j3','h1','h2','h3','adult','other')),
  start_grade text not null check (start_grade in ('preschool','e1','e2','e3','e4','e5','e6','j1','j2','j3','h1','h2','h3')),
  created_at timestamptz not null default now(),
  unique (user_id,slot),
  unique (user_id,id)
);
alter table learner_accounts.accounts enable row level security;
alter table learner_accounts.players enable row level security;
revoke all on all tables in schema learner_accounts from public, anon, authenticated;
