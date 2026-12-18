-- Premium plans: Premium (₹299) and Premium Pro (₹799), 30-day passes bought
-- once (nothing renews). Either opens the whole Masterclass and every paid
-- course; the daily AI limit per plan is set in lib/ai-guards.ts.
-- Run in the Supabase SQL editor. Safe to run twice.

-- ------------------------------------------------------------------ kinds --
alter table public.products drop constraint if exists products_kind_check;
alter table public.products add constraint products_kind_check
  check (kind in ('plus', 'course', 'masterclass', 'premium', 'pro'));

alter table public.orders drop constraint if exists orders_kind_check;
alter table public.orders add constraint orders_kind_check
  check (kind in ('plus', 'course', 'masterclass', 'premium', 'pro'));

-- A plan lasts a set number of days.
alter table public.products drop constraint if exists products_plan_days_check;
alter table public.products add constraint products_plan_days_check
  check (kind not in ('premium', 'pro') or days is not null);

-- ---------------------------------------------------------------- the plan --
-- { "tier": "pro" | "premium" | null, "until": when that plan ends }.
-- Premium Pro wins when someone has both.
create or replace function public.premium_status(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select jsonb_build_object('tier', o.kind, 'until', max(o.access_until))
      from orders o
      where o.user_id = p_user_id and o.kind in ('premium', 'pro') and o.status = 'paid' and o.access_until > now()
      group by o.kind
      order by (o.kind = 'pro') desc
      limit 1
    ),
    jsonb_build_object('tier', null, 'until', null)
  );
$$;

revoke all on function public.premium_status(uuid) from public, anon, authenticated;
grant execute on function public.premium_status(uuid) to service_role;

-- ------------------------------------------------------------- Masterclass --
-- Buyers of the pass or a plan, staff and licensed college members.
create or replace function public.has_masterclass(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from orders o
    where o.user_id = p_user_id and o.kind in ('masterclass', 'premium', 'pro') and o.status = 'paid'
      and (o.access_until is null or o.access_until > now())
  ) or exists (
    select 1 from profiles f where f.id = p_user_id and f.role in ('admin', 'tutor')
  ) or exists (
    select 1 from organization_members m
    join organizations g on g.id = m.organization_id
    where m.user_id = p_user_id and g.license_until > now()
  );
$$;

revoke all on function public.has_masterclass(uuid) from public, anon, authenticated;
grant execute on function public.has_masterclass(uuid) to service_role;

-- ------------------------------------------------------------ paid courses --
-- As before, and members of either plan open every paid course.
create or replace function public.can_open_course(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from products p where p.course_id = p_course_id and p.active
  ) or exists (
    select 1 from profiles f where f.id = auth.uid() and f.role in ('admin', 'tutor')
  ) or exists (
    select 1 from orders o
    where o.user_id = auth.uid() and o.course_id = p_course_id and o.status = 'paid'
      and (o.access_until is null or o.access_until > now())
  ) or exists (
    select 1 from orders o
    where o.user_id = auth.uid() and o.kind in ('premium', 'pro') and o.status = 'paid'
      and o.access_until > now()
  ) or exists (
    select 1 from course_enrollments e
    where e.user_id = auth.uid() and e.course_id = p_course_id
      and e.enrolled_at < (
        select min(p.activated_at) from products p where p.course_id = p_course_id and p.active
      )
  ) or exists (
    select 1 from organization_members m
    join organizations g on g.id = m.organization_id
    where m.user_id = auth.uid() and g.license_until > now()
  );
$$;

grant execute on function public.can_open_course(uuid) to anon, authenticated;

-- ---------------------------------------------------------- the two plans --
-- Added off sale: put them on sale from the admin app once Razorpay is set up.
insert into public.products (kind, title, description, amount_paise, days, active)
select 'premium', 'Premium',
  E'Every Masterclass lecture, quiz, Lab exercise and certificate\nEvery paid course\n30 AI tutor messages a day (free: 10)',
  29900, 30, false
where not exists (select 1 from public.products where kind = 'premium');

insert into public.products (kind, title, description, amount_paise, days, active)
select 'pro', 'Premium Pro',
  E'Everything in Premium\n100 AI tutor messages a day',
  79900, 30, false
where not exists (select 1 from public.products where kind = 'pro');
