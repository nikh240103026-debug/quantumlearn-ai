-- ============================================================================
-- Account centre: "Your devices".
--
-- Lets a signed-in person see where their account is signed in and sign one
-- device out. Supabase keeps sessions in auth.sessions, which the API does not
-- expose, so these functions read and delete rows there.
--
-- Only the server (service role) may call them; the API route passes the id of
-- the verified user, never one sent by the browser. Safe to run more than once.
-- ============================================================================

create or replace function public.account_list_sessions(p_user_id uuid)
returns table (
  id uuid,
  created_at timestamptz,
  last_active_at timestamptz,
  user_agent text,
  ip text,
  aal text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.created_at,
    coalesce(s.refreshed_at at time zone 'utc', s.updated_at, s.created_at),
    s.user_agent,
    host(s.ip),
    s.aal::text
  from auth.sessions s
  where s.user_id = p_user_id
    and (s.not_after is null or s.not_after > now())
  order by 3 desc
  limit 50;
$$;

-- Signs one device out. Returns false when the session isn't this user's.
create or replace function public.account_revoke_session(p_user_id uuid, p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from auth.sessions where id = p_session_id and user_id = p_user_id;
  get diagnostics removed = row_count;
  return removed > 0;
end;
$$;

-- Signs every other device out. Returns how many were signed out.
create or replace function public.account_revoke_other_sessions(p_user_id uuid, p_keep uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from auth.sessions where user_id = p_user_id and id <> p_keep;
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.account_list_sessions(uuid) from public, anon, authenticated;
revoke all on function public.account_revoke_session(uuid, uuid) from public, anon, authenticated;
revoke all on function public.account_revoke_other_sessions(uuid, uuid) from public, anon, authenticated;
grant execute on function public.account_list_sessions(uuid) to service_role;
grant execute on function public.account_revoke_session(uuid, uuid) to service_role;
grant execute on function public.account_revoke_other_sessions(uuid, uuid) to service_role;
