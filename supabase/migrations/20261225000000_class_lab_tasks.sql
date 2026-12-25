-- Quantum Lab tasks inside classes. A teacher adds a task made in the Lab;
-- the server checks each learner's circuit and records who solved it.
-- Safe to run more than once. Until it is run, everything else in Classes
-- keeps working and adding a lab task says it isn't switched on yet.

alter table public.class_assignments drop constraint if exists class_assignments_kind_check;
alter table public.class_assignments add constraint class_assignments_kind_check
  check (kind in ('lesson', 'assessment', 'lab'));

-- The task itself (model solution included), so it never goes to learners.
alter table public.class_assignments add column if not exists task text;
alter table public.class_assignments drop constraint if exists class_assignments_task_check;
alter table public.class_assignments add constraint class_assignments_task_check
  check ((kind = 'lab') = (task is not null) and char_length(coalesce(task, '')) <= 40000);

create table if not exists public.class_lab_results (
  assignment_id uuid not null references public.class_assignments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  attempts integer not null default 0 check (attempts >= 0),
  solved_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (assignment_id, user_id)
);

create index if not exists class_lab_results_user_idx on public.class_lab_results (user_id);

-- Server only, like the other class tables: learners can't mark themselves done.
alter table public.class_lab_results enable row level security;
revoke all on public.class_lab_results from anon, authenticated;
grant all on public.class_lab_results to service_role;
