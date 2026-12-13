-- ============================================================================
-- Notes a learner takes while watching a video. Safe to run more than once.
-- entries: [{"t": 83, "text": "..."}], t is the second in the video or null.
-- ============================================================================

create table if not exists public.video_notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  entries jsonb not null check (jsonb_typeof(entries) = 'array' and pg_column_size(entries) <= 60000),
  updated_at timestamptz not null default now(),
  primary key (user_id, video_id)
);

alter table public.video_notes enable row level security;
revoke all on public.video_notes from anon, authenticated;
grant select, insert, update, delete on public.video_notes to authenticated;
grant all on public.video_notes to service_role;

drop policy if exists "Learners manage their video notes" on public.video_notes;
create policy "Learners manage their video notes"
  on public.video_notes for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create or replace function public.video_notes_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists video_notes_touch on public.video_notes;
create trigger video_notes_touch
  before insert or update on public.video_notes
  for each row
  execute function public.video_notes_touch();
