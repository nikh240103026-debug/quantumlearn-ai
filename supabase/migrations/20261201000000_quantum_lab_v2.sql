-- ============================================================================
-- Quantum Lab v2: guided-challenge progress and circuits saved to an account.
-- Safe to run more than once.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. CHALLENGE PROGRESS: one row per learner per challenge.
-- ----------------------------------------------------------------------------

create table if not exists public.quantum_lab_challenge_progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  challenge_id text not null check (char_length(challenge_id) between 1 and 80),
  attempts integer not null default 0 check (attempts >= 0),
  completed_at timestamptz,
  best_gate_count integer check (best_gate_count >= 0),
  used_solution boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, challenge_id)
);

alter table public.quantum_lab_challenge_progress enable row level security;
revoke all on public.quantum_lab_challenge_progress from anon, authenticated;
grant select, insert, update, delete on public.quantum_lab_challenge_progress to authenticated;
grant all on public.quantum_lab_challenge_progress to service_role;

drop policy if exists "Learners manage their challenge progress" on public.quantum_lab_challenge_progress;
create policy "Learners manage their challenge progress"
  on public.quantum_lab_challenge_progress for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 2. SAVED CIRCUITS: private by default. A share token makes a read-only copy
--    reachable through the server (never through direct table access).
-- ----------------------------------------------------------------------------

create table if not exists public.quantum_lab_circuits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 2000),
  qubits smallint not null check (qubits between 1 and 12),
  document jsonb not null check (pg_column_size(document) <= 262144),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists quantum_lab_circuits_user_idx
  on public.quantum_lab_circuits (user_id, updated_at desc);

alter table public.quantum_lab_circuits enable row level security;
revoke all on public.quantum_lab_circuits from anon, authenticated;
grant select, insert, update, delete on public.quantum_lab_circuits to authenticated;
grant all on public.quantum_lab_circuits to service_role;

drop policy if exists "Owners manage their circuits" on public.quantum_lab_circuits;
create policy "Owners manage their circuits"
  on public.quantum_lab_circuits for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Cap saved circuits per account so the table can't be used as free storage.
create or replace function public.quantum_lab_circuits_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' and (
    select count(*) from public.quantum_lab_circuits where user_id = new.user_id
  ) >= 200 then
    raise exception 'You can save up to 200 circuits. Delete some to save more.';
  end if;
  return new;
end;
$$;

drop trigger if exists quantum_lab_circuits_guard on public.quantum_lab_circuits;
create trigger quantum_lab_circuits_guard
  before insert or update on public.quantum_lab_circuits
  for each row
  execute function public.quantum_lab_circuits_guard();

create or replace function public.quantum_lab_progress_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists quantum_lab_progress_touch on public.quantum_lab_challenge_progress;
create trigger quantum_lab_progress_touch
  before insert or update on public.quantum_lab_challenge_progress
  for each row
  execute function public.quantum_lab_progress_touch();

-- ----------------------------------------------------------------------------
-- 3. Suspended accounts are blocked here too (same rule as 20261125000500).
-- ----------------------------------------------------------------------------

do $$
declare
  t text;
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'account_active'
  ) then
    foreach t in array array['quantum_lab_challenge_progress', 'quantum_lab_circuits'] loop
      execute format('drop policy if exists "Suspended accounts blocked" on public.%I', t);
      execute format(
        'create policy "Suspended accounts blocked" on public.%I
           as restrictive for all to authenticated
           using ((select public.account_active()))
           with check ((select public.account_active()))',
        t
      );
    end loop;
  end if;
end
$$;
