-- Admin mobile app (QuantumLearn Admin).
--
--   admin_messages     every direct email / notification / push an admin sent
--                      (to one user, a list of users, a role or a college)
--   admin_user_notes   internal notes admins keep about an account
--   admin_devices      admin phones that receive "needs attention" alerts
--
-- Only the server (service role) reads or writes these tables; the admin
-- API checks the admin role (and two-factor sign-in) first.
-- Idempotent: safe to run more than once.

create table if not exists public.admin_messages (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references auth.users (id) on delete set null,
  audience text not null check (audience in ('users', 'all', 'students', 'tutors', 'admins', 'organization')),
  recipient_ids uuid[] not null default '{}',
  organization_id uuid,
  channels text[] not null check (channels <@ array['in_app', 'push', 'email']::text[] and cardinality(channels) > 0),
  subject text not null check (char_length(subject) between 1 and 160),
  body text not null check (char_length(body) between 1 and 5000),
  link text check (link is null or char_length(link) <= 500),
  status text not null default 'sending' check (status in ('sending', 'sent', 'partial', 'failed')),
  recipient_total integer not null default 0,
  in_app_count integer not null default 0,
  push_count integer not null default 0,
  email_count integer not null default 0,
  email_failed integer not null default 0,
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists admin_messages_created_idx on public.admin_messages (created_at desc);
create index if not exists admin_messages_recipients_idx on public.admin_messages using gin (recipient_ids);

create table if not exists public.admin_user_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists admin_user_notes_user_idx on public.admin_user_notes (user_id, created_at desc);

create table if not exists public.admin_devices (
  token text primary key check (char_length(token) <= 200),
  admin_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('android', 'ios')),
  -- Alert kinds this phone wants, e.g. {"support": true, "errors": false}.
  alerts jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists admin_devices_admin_idx on public.admin_devices (admin_id);

do $$
declare
  t text;
begin
  foreach t in array array['admin_messages', 'admin_user_notes', 'admin_devices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end
$$;
