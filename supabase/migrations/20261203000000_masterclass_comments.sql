-- Comments and doubts on Quantum Lab Masterclass lectures, each pinned to a
-- moment of the video, with one level of replies. Learners never touch these
-- tables directly: the site's API reads and writes them with the service
-- role, so it can check the lecture, the author and the rate limit.

create table if not exists public.masterclass_comments (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^L[0-9]{3}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  parent_id uuid references public.masterclass_comments (id) on delete cascade,
  -- Seconds into the video; null for replies and comments with no time.
  t integer check (t is null or t between 0 and 86400),
  kind text not null default 'comment' check (kind in ('comment', 'doubt')),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  -- A doubt its author or the team marked as answered.
  resolved_at timestamptz,
  -- Set by an admin, or by three reports; only admins see it then.
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  -- A reply is a plain comment with no time of its own.
  constraint masterclass_comments_reply_shape check (parent_id is null or (kind = 'comment' and t is null))
);

create index if not exists masterclass_comments_code_idx on public.masterclass_comments (code, created_at);
create index if not exists masterclass_comments_parent_idx on public.masterclass_comments (parent_id);
create index if not exists masterclass_comments_user_idx on public.masterclass_comments (user_id);
create index if not exists masterclass_comments_doubts_idx on public.masterclass_comments (created_at desc)
  where kind = 'doubt' and resolved_at is null;

create table if not exists public.masterclass_comment_reports (
  comment_id uuid not null references public.masterclass_comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

alter table public.masterclass_comments enable row level security;
alter table public.masterclass_comment_reports enable row level security;
revoke all on public.masterclass_comments from anon, authenticated;
revoke all on public.masterclass_comment_reports from anon, authenticated;
grant all on public.masterclass_comments to service_role;
grant all on public.masterclass_comment_reports to service_role;

-- One report per person; the third hides the comment until an admin decides.
create or replace function public.report_masterclass_comment(p_comment_id uuid, p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  reports integer;
begin
  insert into public.masterclass_comment_reports (comment_id, user_id)
  values (p_comment_id, p_user_id)
  on conflict do nothing;

  select count(*) into reports from public.masterclass_comment_reports where comment_id = p_comment_id;
  if reports >= 3 then
    update public.masterclass_comments set hidden_at = coalesce(hidden_at, now()) where id = p_comment_id;
  end if;
  return reports;
end;
$$;

revoke all on function public.report_masterclass_comment(uuid, uuid) from public, anon, authenticated;
grant execute on function public.report_masterclass_comment(uuid, uuid) to service_role;