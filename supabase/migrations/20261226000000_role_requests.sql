-- Role requests ("I'm a professor") and one alert per new account.
-- People ask; only an admin's approval changes profiles.role (the
-- protect_profile_role trigger still blocks everyone else).
-- Safe to run more than once. Until it is run, asking for a role says it
-- isn't switched on yet and new accounts are not announced.

create table if not exists public.role_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- What the admin app shows in lists, e.g. "Priya Rao asks to be: Professor".
  title text not null check (char_length(title) between 1 and 240),
  designation text not null check (char_length(designation) between 1 and 60),
  organisation text check (char_length(organisation) <= 160),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  granted_role text check (granted_role in ('student', 'tutor', 'researcher')),
  admin_notes text check (char_length(admin_notes) <= 4000),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One open request per person: asking again changes it.
create unique index if not exists role_requests_one_pending on public.role_requests (user_id) where status = 'pending';
create index if not exists role_requests_user_idx on public.role_requests (user_id, created_at desc);

create table if not exists public.signup_alerts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Server only.
alter table public.role_requests enable row level security;
alter table public.signup_alerts enable row level security;
revoke all on public.role_requests, public.signup_alerts from anon, authenticated;
grant all on public.role_requests, public.signup_alerts to service_role;

-- Accounts that already exist are not news.
insert into public.signup_alerts (user_id) select id from auth.users on conflict do nothing;
